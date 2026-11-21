#!/usr/bin/env python3
"""配置 + 资产 → 海报（#518）。一张海报 = specs/pNN.py 里的 SPEC（约 15 行数据）。

  python3 marketing/render.py p85                    出 360 宽草稿（按「配置+资产源码」哈希缓存，没变不重画）
  python3 marketing/render.py p85 --sheet s.jpg      基础版 + VARIANTS 里每个变体并排成一张对比表（一次 Read 看完）
  python3 marketing/render.py p85 --full out.png     出 1080 定稿
  python3 marketing/render.py p85 --svg              只打印 SVG（不需要浏览器，测试用）
SPEC = dict(seed=85, bg='#000', layers=[(资产名, 参数), ...])；VARIANTS = {名: {层序号: {参数: 新值}}}。
"""
import argparse, copy, hashlib, importlib, inspect, json, os, random, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib  # noqa: E402
from assets import REG  # noqa: E402

CACHE = os.path.join(HERE, '.cache')


def compose(spec):
    random.seed(spec['seed'])
    return lib.page('\n'.join(REG[n](**p) for n, p in spec['layers']), spec.get('bg', '#000'))


def key(spec, scale):
    srcs = ''.join(inspect.getsource(REG[n]) for n, _ in spec['layers']) + inspect.getsource(lib)
    return hashlib.sha1((json.dumps(spec, sort_keys=True, default=str) + srcs + str(scale)).encode()).hexdigest()[:16]


def variant(spec, diff):
    s = copy.deepcopy(spec)
    for i, kv in diff.items(): s['layers'][i][1].update(kv)
    return s


def shoot(spec, out, width=360):
    """渲染到 out（PNG）；缓存命中直接复制。"""
    k = os.path.join(CACHE, key(spec, width) + '.png'); os.makedirs(CACHE, exist_ok=True)
    if not os.path.exists(k):
        from playwright.sync_api import sync_playwright
        with tempfile.TemporaryDirectory() as t, sync_playwright() as p:
            pre = '/opt/pw-browsers/chromium'
            b = p.chromium.launch(executable_path=pre, args=['--no-sandbox']) if os.path.exists(pre) else p.chromium.launch()
            pg = b.new_page(viewport={'width': lib.W, 'height': lib.H}, device_scale_factor=width / lib.W)
            h = os.path.join(t, 'a.html'); open(h, 'w').write(compose(spec)); pg.goto('file://' + h); pg.wait_for_timeout(300)
            pg.screenshot(path=k); b.close()
    else:
        print('缓存命中，没重画')
    import shutil; shutil.copy(k, out)


def sheet(items, path, cols=4):
    from PIL import Image, ImageDraw
    ims = [(n, Image.open(f)) for n, f in items]; w, h = ims[0][1].size
    s = Image.new('RGB', (cols * w, -(-len(ims) // cols) * (h + 22)), '#222'); d = ImageDraw.Draw(s)
    for i, (n, im) in enumerate(ims):
        x, y = (i % cols) * w, (i // cols) * (h + 22); s.paste(im, (x, y + 22)); d.text((x + 6, y + 4), n, fill='#fff')
    s.save(path, quality=72); print('对比表：', path, s.size)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('name'); ap.add_argument('--sheet'); ap.add_argument('--full'); ap.add_argument('--svg', action='store_true')
    a = ap.parse_args()
    m = importlib.import_module('specs.' + a.name)
    if a.svg: print(compose(m.SPEC)); sys.exit(0)
    tmp = tempfile.mkdtemp()
    if a.full: shoot(m.SPEC, a.full, lib.W); sys.exit(0)
    if a.sheet:
        todo = [('基础', m.SPEC)] + [(n, variant(m.SPEC, d)) for n, d in getattr(m, 'VARIANTS', {}).items()]
        items = []
        for i, (n, sp) in enumerate(todo): f = os.path.join(tmp, f'{i}.png'); shoot(sp, f); items.append((n, f))
        sheet(items, a.sheet)
    else:
        shoot(m.SPEC, os.path.join(tmp, 'd.png')); print('草稿：', os.path.join(tmp, 'd.png'))
