#!/usr/bin/env python3
"""南伴球宣传物料：渲染 + 检查 + 出图 + 登记。用法见 .claude/skills/nanbanqiu-poster/SKILL.md。

  python3 marketing/build.py --list                  列出所有海报（编号 标题 风格 创意），新设计前先看这个，避免重复
  python3 marketing/build.py --only 17,18            只画这几张（默认全部）；出 img/ 和 thumb/ 的 webp，登记到 posters.json
  python3 marketing/build.py --only 17 --sheet /tmp/s.jpg   额外拼一张小图总览（一次 Read 看完，省 token）
  python3 marketing/build.py --hires ~/out           额外存 1620×2025 的 PNG（给你电脑文件夹用，不进仓库）
  python3 marketing/build.py --only 85 --variants /tmp/v.jpg   不写 img/，把配置里 VARIANTS 的每个变体画成 360 宽草稿，拼成一张对比表
  python3 marketing/build.py --force                 忽略缓存（默认：配置 + 资产源码没变就不重画）
  python3 marketing/build.py --audit                 不画图，用已有 img/ 跑像素自检（字标圆点 / 缩略图 / 下半部空白）
  python3 marketing/build.py --brief                 开工摘要（最大编号 / 当前系列 / 骨架 / 资产目录 / 自检 10 条，约 500 字），取代读 --list + 总纲 + SKILL 全文
  python3 marketing/build.py --props                 资产目录：已登记的全部图层（名字 签名 说明），出图前先查有没有，别手写（Issue #629 B1）
  python3 marketing/build.py --check                 只核对：posters.json、源文件、图片三者一致（不画图，测试用）

画完会自动检查文字：出画布 / 文字互相压住 / 离边太近，只警告不中断。
依赖：playwright（chromium）、Pillow、字体 Noto CJK。Linux 缺了自动补装；Mac 要 Python 3.12+，缺什么会打印一次性安装说明（不自动下载）。
"""
import argparse, glob, hashlib, importlib.util, json, os, re, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib  # noqa: E402
import render as cfg  # noqa: E402
import checks  # noqa: E402

IMG, THUMB, MANIFEST = (os.path.join(HERE, d) for d in ('img', 'thumb', 'posters.json'))
CACHE = os.path.join(HERE, '.cache', 'keys.json')
MAC_FONT_DIRS = [os.path.expanduser('~/Library/Fonts'), '/Library/Fonts']
OPT = ('size',)  # 选填；只有非默认 4:5 的海报写（posters.json 里没有就是 4:5）
FIELDS = ('id', 'slug', 'title', 'lines', 'style', 'tone', 'demo', 'concept', 'use')


def load_posters():
    out = {}
    for f in sorted(glob.glob(os.path.join(HERE, 'posters', 'p[0-9][0-9]*_*.py'))):
        spec = importlib.util.spec_from_file_location(os.path.basename(f)[:-3], f)
        m = importlib.util.module_from_spec(spec)
        try: spec.loader.exec_module(m)
        except SyntaxError:                  # 部分海报源文件 / 公共模块用了 3.12 才支持的 f-string
            if sys.version_info >= (3, 12): raise
            why = f'Python 3.12+（现在 {".".join(map(str, sys.version_info[:3]))}，编译不过 {os.path.basename(f)} 或它引用的模块）'
            sys.exit(mac_help([why]) if sys.platform == 'darwin' else f'出图要用 {why}')
        meta = m.META
        missing = [k for k in FIELDS if k not in meta]
        if missing: sys.exit(f'{os.path.basename(f)}：META 缺 {missing}')
        if meta['id'] in out: sys.exit(f'编号重复：{meta["id"]}')
        if os.path.basename(f).split('_')[0][1:] != f'{meta["id"]:02d}' or meta['slug'].replace('-', '_') not in f:
            sys.exit(f'{os.path.basename(f)}：文件名要写成 p{meta["id"]:02d}_{meta["slug"].replace("-", "_")}.py')
        out[meta['id']] = (meta, m)
    return out


def names(meta):
    n = f'{meta["id"]:02d}-{meta["slug"]}'
    return os.path.join(IMG, n + '.webp'), os.path.join(THUMB, n + '.webp')


TEXT_CHECK = '''([W, H]) => {
  const M = 24, out = [];
  const t = [...document.querySelectorAll('svg text')].map(e => { const r = e.getBoundingClientRect(); return { s: (e.textContent || '').trim(), x: r.left, y: r.top, r: r.right, b: r.bottom } }).filter(o => o.s);
  for (const o of t) { if (o.x < M - 1 || o.r > W - M + 1 || o.y < M - 1 || o.b > H - M + 1) out.push(`出边/太靠边：「${o.s.slice(0, 14)}」 x ${Math.round(o.x)}–${Math.round(o.r)}, y ${Math.round(o.y)}–${Math.round(o.b)}`) }
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
    const a = t[i], b = t[j], w = Math.min(a.r, b.r) - Math.max(a.x, b.x), h = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (w > 6 && h > 6 && (w * h) / Math.min((a.r - a.x) * (a.b - a.y), (b.r - b.x) * (b.b - b.y)) > .45) out.push(`文字压住：「${a.s.slice(0, 10)}」和「${b.s.slice(0, 10)}」`) }
  return out }'''


def key_of(meta, mod):
    """缓存键：配置海报 = 配置 + 全部资产源码；老式手写海报 = 源文件 + 公共源码。"""
    if hasattr(mod, 'SPEC'): return cfg.cache_key(mod.SPEC, json.dumps(meta, sort_keys=True, ensure_ascii=False).encode())
    return hashlib.sha1(open(mod.__file__, 'rb').read() + cfg._sources()).hexdigest()[:16]


def load_cache():
    return json.load(open(CACHE)) if os.path.exists(CACHE) else {}


def drafts(items, path):
    """不写 img/：每项 (名字, svg) 画成 360×450 草稿拼成一张表。"""
    from playwright.sync_api import sync_playwright
    from PIL import Image
    ims = []
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        b = launch(p); pg = b.new_page(viewport={'width': lib.W, 'height': lib.H})
        for n, (name, svg) in enumerate(items):
            import re; vw, vh = map(int, re.search(r'<svg[^>]*width="(\d+)" height="(\d+)"', svg).groups()); pg.set_viewport_size({'width': vw, 'height': vh})
            html = os.path.join(tmp, f'{n}.html'); open(html, 'w').write(svg)
            pg.goto('file://' + html); pg.wait_for_timeout(300); png = os.path.join(tmp, f'{n}.png'); pg.screenshot(path=png)
            ims.append(Image.open(png).convert('RGB').resize((360, round(360 * vh / vw)), Image.LANCZOS)); print(f'  草稿：{name}')
        b.close()
    s = Image.new('RGB', (360 * len(ims), max(i.size[1] for i in ims)), '#222')
    for i, im in enumerate(ims): s.paste(im, (i * 360, 0))
    s.save(path, quality=72); print(f'变体对比表：{path}（{s.size[0]}×{s.size[1]}，从左到右：{" / ".join(n for n, _ in items)}）')


def launch(p):
    # 容器里 pip 的 playwright 与预装浏览器版本对不上：有预装就直接指过去
    _pre = '/opt/pw-browsers/chromium'
    if os.path.exists(_pre): return p.chromium.launch(executable_path=_pre, args=['--no-sandbox'])
    try: return p.chromium.launch()
    except Exception as e:
        if sys.platform != 'darwin': raise
        sys.exit(mac_help([f'playwright 的 chromium（{str(e).splitlines()[0][:80]}）']))


def render(selected, hires, review_png):
    from playwright.sync_api import sync_playwright
    from PIL import Image
    warns = {}
    os.makedirs(IMG, exist_ok=True); os.makedirs(THUMB, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        b = launch(p)
        for pid, (meta, mod) in selected.items():
            sw, sh = lib.size_of(meta.get('size', '4:5'))
            pg = b.new_page(viewport={'width': sw, 'height': sh}, device_scale_factor=1)
            pg_hi = b.new_page(viewport={'width': sw, 'height': sh}, device_scale_factor=1.5) if hires else None
            html = os.path.join(tmp, f'{pid}.html'); open(html, 'w').write(mod.svg())
            pg.goto('file://' + html); pg.wait_for_timeout(300)
            png = os.path.join(tmp, f'{pid}.png'); pg.screenshot(path=png)
            im = Image.open(png).convert('RGB'); full, th = names(meta)
            warns[pid] = pg.evaluate(TEXT_CHECK, [sw, sh]) + checks.pixel_checks(im, mod.svg())
            im.save(full, 'WEBP', quality=82, method=6)
            im.resize((360, round(360 * sh / sw)), Image.LANCZOS).save(th, 'WEBP', quality=78, method=6)
            if hires:
                pg_hi.goto('file://' + html); pg_hi.wait_for_timeout(300)
                os.makedirs(hires, exist_ok=True)
                pg_hi.screenshot(path=os.path.join(hires, f'{pid:02d}-{meta["slug"]}.png'))
            print(f'  {pid:02d} {meta["title"]}  {os.path.getsize(full) // 1024}KB + {os.path.getsize(th) // 1024}KB')
        b.close()
    return warns


def sheet(selected, path, cols=4):
    from PIL import Image
    ims = [Image.open(names(m)[1]) for m, _ in selected.values()]
    rows = -(-len(ims) // cols); tw, th = 270, 338
    s = Image.new('RGB', (cols * tw, rows * th), '#222')
    for i, im in enumerate(ims): s.paste(im.resize((tw, th)), ((i % cols) * tw, (i // cols) * th))
    s.save(path, quality=72); print(f'总览图：{path}（{s.size[0]}×{s.size[1]}）')


def row(meta):
    return {k: meta[k] for k in FIELDS + tuple(k for k in OPT if k in meta)}


def write_manifest(allp):
    data = [row(allp[i][0]) for i in sorted(allp)]
    open(MANIFEST, 'w').write(json.dumps(data, ensure_ascii=False, indent=1) + '\n')


def check(allp):
    errs = []
    man = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else []
    if [m['id'] for m in man] != sorted(allp): errs.append('posters.json 里的编号和 posters/ 源文件对不上（跑一次 build.py 登记）')
    for m in man:
        if m['id'] in allp and row(allp[m['id']][0]) != m: errs.append(f'{m["id"]:02d}：posters.json 和源文件的 META 不一致（重跑 build.py）')
    for pid, (meta, _) in allp.items():
        for f in names(meta):
            if not os.path.exists(f): errs.append(f'缺图：{os.path.relpath(f, HERE)}（重跑 build.py --only {pid}）')
    return errs


BRIEF_SKELETON = """from lib import *   # W H SERIF SANS C、ball/headline/tag/sub/grain/page
import footer       # 落款：footer.mark / footer.with_footer，不再手放 wordmark
META = dict(id=N, slug='a-b', title='', lines=['上半句，', '下半句。'], style=['系列名', '画风'], tone='深色|浅色|亮色', demo=False, concept='一句话画面', use='')
def svg():
    random.seed(N)                       # 有随机必须定种子
    return page(f'<rect width="{W}" height="{H}" fill="#0B3B2A"/>{tag("TAG")}{headline(META["lines"], y=330)}{ball("a", 540, 800, 200)}{footer.mark(1262, "#fff")}{grain(.18)}')"""
BRIEF_CHECKS = """1 一句话说得清？删字成立？ 2 文案无口号/哲理/「A，才B」 3 梗装在网球自己的东西里 4 有「看一会儿才笑」的小细节
5 事实查证（虚构数据 demo=True） 6 不和已有撞题（--list） 7 无脏点/硬边色带/前景大黑块，线不压标题
8 文字不出界、离边≥24、不互压 9 字标圆点对比≥1.5（否则底部加深条） 10 缩略图明暗跨度≥45、下半部纯色格≤68%"""


def brief(allp):
    """开工摘要：约 500 字，省去读 --list + 设计总纲 + SKILL 全文（Issue #629 A2）。"""
    import re
    last = max(allp); m = allp[last][0]; ser = m['style'][0]
    same = [i for i, (x, _) in allp.items() if x['style'][0] == ser]
    print(f'最大编号 {last:02d}（下一张 {last + 1}；多会话并行先查别的分支 git ls-remote 防撞号）｜共 {len(allp)} 张')
    print(f'当前系列「{ser}」：{len(same)} 张，最近 {last:02d}《{m["title"]}》· 文案 {"".join(m["lines"])}')
    print('骨架（新图照抄，文件 marketing/posters/pNN_slug.py）：\n' + BRIEF_SKELETON)
    print('资产目录（场景/道具别手写；定稿不改，另起 _v2；带说明的完整目录用 --props）：')
    for f in sorted(glob.glob(os.path.join(HERE, 'assets', '[a-z]*.py'))):
        if os.path.basename(f) == '__init__.py': continue
        defs = re.findall(r'^def (\w+)\(([^,)=]*)', open(f).read(), re.M)
        print(f'  {os.path.basename(f)[:-3]}: ' + '、'.join(f'{n}({a.strip()}…)' if a.strip() else f'{n}()' for n, a in defs if not n.startswith('_')))
    print('元素（标志 / 落款 / 场景，别手画）：python3 marketing/el.py <编号|名字>；海报里 import el → el.use(\'M-03\', x, y, w)')
    print('先画前三步：①3–4 个文字候选（一句画面+一句文案）按下面 1–7 自检，选定再画 ②--only NN --sheet /tmp/s.jpg 只读总览 ③只重读被改的图')
    print('自检 10 条（详见 自检卡.md）：\n' + BRIEF_CHECKS)
    print('收尾：bash marketing/poster_ship.sh <批次名>（check → site.js → 推送 → 草稿 PR → Ready → 自动合并），推完结束本轮')


def props_catalog():
    """目录一屏：每个已登记图层一行（模块 · 名字(签名) · 首行说明），数据来自 assets.REGISTRY，不另维护。"""
    import inspect
    from assets import REGISTRY
    for n, fn in sorted(REGISTRY.items(), key=lambda kv: (kv[1].__module__, kv[0])):
        doc = (inspect.getdoc(fn) or '').split('\n')[0]
        print(f'{fn.__module__.split(".")[-1]:<11}{n}{inspect.signature(fn)}' + (f'  # {doc}' if doc else ''))
    print(f'共 {len(REGISTRY)} 个；用法 from assets import REGISTRY 或 from assets.props import xxx；遇到库里没有的元素先抽成资产再用')


def mac_missing():
    """Mac 缺哪些：思源字体（family 名要带 CJK，Google Fonts 的 Noto Serif SC 对不上）和 Python 包。只查本地，不联网。"""
    have = [f for d in MAC_FONT_DIRS for _, _, fs in os.walk(d) for f in fs]
    out = [f'字体 Noto {k} CJK' for k in ('Sans', 'Serif') if not any(re.match(rf'Noto{k}CJK.*\.(ttc|otf|ttf)$', f) for f in have)]
    return out + [pkg for mod, pkg in (('playwright', 'playwright'), ('PIL', 'Pillow'), ('qrcode', 'qrcode')) if not importlib.util.find_spec(mod)]


def mac_help(missing):
    return f"""本机出图缺：{'、'.join(missing)}
一次性安装（会联网下载，同意后自己在终端运行；本脚本不自动下载）：
  brew install python@3.12
  brew install --cask font-noto-sans-cjk font-noto-serif-cjk
  "$(brew --prefix python@3.12)/bin/python3.12" -m venv ~/.venvs/nbq
  ~/.venvs/nbq/bin/pip install playwright Pillow qrcode
  ~/.venvs/nbq/bin/python -m playwright install chromium
以后每个新终端先运行下面这行（之后 python3 就是 3.12，poster_ship.sh 也用它）：
  source ~/.venvs/nbq/bin/activate"""


def ensure_render_deps():
    """出图前自检：Linux 容器自动补装思源字体、playwright、Pillow（新容器每次都缺）；Mac 只报缺什么 + 安装说明。"""
    if sys.platform == 'darwin':
        miss = mac_missing()
        if miss: sys.exit(mac_help(miss))
        return
    import subprocess
    def run(*c): return subprocess.run(c, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    n = subprocess.run('fc-list :lang=zh | grep -c Noto', shell=True, capture_output=True, text=True).stdout.strip()
    if n in ('', '0'):
        print('装字体 fonts-noto-cjk …'); sudo = [] if os.geteuid() == 0 else ['sudo']
        run(*sudo, 'apt-get', 'install', '-y', '-q', 'fonts-noto-cjk', 'fonts-noto-cjk-extra')
        if subprocess.run('fc-list :lang=zh | grep -c Noto', shell=True, capture_output=True, text=True).stdout.strip() in ('', '0'):
            sys.exit('思源字体没装上（海报会退成文泉驿，字形不对）：apt-get install -y fonts-noto-cjk fonts-noto-cjk-extra')
    for mod, pkg in (('playwright', 'playwright'), ('PIL', 'Pillow')):
        if not run(sys.executable, '-c', f'import {mod}'):
            print(f'装 {pkg} …')
            run(sys.executable, '-m', 'pip', 'install', '-q', '--break-system-packages', pkg) or run(sys.executable, '-m', 'pip', 'install', '-q', pkg)
            if not run(sys.executable, '-c', f'import {mod}'): sys.exit(f'{pkg} 没装上：pip install {pkg}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--only'); ap.add_argument('--list', action='store_true'); ap.add_argument('--check', action='store_true')
    ap.add_argument('--sheet'); ap.add_argument('--hires'); ap.add_argument('--variants'); ap.add_argument('--force', action='store_true'); ap.add_argument('--audit', action='store_true'); ap.add_argument('--brief', action='store_true'); ap.add_argument('--props', action='store_true')
    a = ap.parse_args()
    allp = load_posters()
    if a.props: props_catalog(); sys.exit(0)
    if a.brief: brief(allp); sys.exit(0)
    if a.list:
        for i, (m, _) in sorted(allp.items()): print(f'{i:02d} {m["title"]}｜{"/".join(m["style"])}·{m["tone"]}｜{m["concept"]}')
        sys.exit(0)
    if a.audit:
        ensure_render_deps()
        from PIL import Image
        n = 0
        for i, (m, mod) in sorted(allp.items()):
            for w in checks.pixel_checks(Image.open(names(m)[0]).convert('RGB'), mod.svg()): print(f'  ⚠ {i:02d} {w}'); n += 1
        print(f'自检完成：{len(allp)} 张，{n} 条提示'); sys.exit(0)
    if a.check:
        errs = check(allp)
        print('\n'.join(errs) if errs else f'物料一致：{len(allp)} 张'); sys.exit(1 if errs else 0)
    ensure_render_deps()
    ids = [int(x) for x in a.only.split(',')] if a.only else sorted(allp)
    bad = [i for i in ids if i not in allp]
    if bad: sys.exit(f'没有这些编号：{bad}')
    if a.variants:
        items = []
        for i in ids:
            meta, mod = allp[i]
            if not hasattr(mod, 'SPEC'): sys.exit(f'{i:02d} 不是配置海报，没有变体')
            items += [(f'{i:02d} 基础', mod.svg())] + [(f'{i:02d} {n}', mod.svg(cfg.apply_variant(mod.SPEC, d))) for n, d in getattr(mod, 'VARIANTS', {}).items()]
        drafts(items, a.variants); sys.exit(0)
    cache, keys = load_cache(), {i: key_of(*allp[i]) for i in ids}
    todo = [i for i in ids if a.hires or a.force or cache.get(str(i)) != keys[i] or not all(os.path.exists(f) for f in names(allp[i][0]))]
    for i in ids:
        if i not in todo: print(f'  {i:02d} 没变，跳过（缓存）')
    sel = {i: allp[i] for i in ids}
    warns = render({i: allp[i] for i in todo}, a.hires, None) if todo else {}
    os.makedirs(os.path.dirname(CACHE), exist_ok=True); cache.update({str(i): keys[i] for i in todo}); json.dump(cache, open(CACHE, 'w'))
    write_manifest(allp)
    for pid, w in warns.items():
        for x in w: print(f'  ⚠ {pid:02d} {x}')
    if a.sheet: sheet(sel, a.sheet)
    print(f'完成：画 {len(todo)} / 选 {len(sel)} 张，posters.json 共 {len(allp)} 张')
