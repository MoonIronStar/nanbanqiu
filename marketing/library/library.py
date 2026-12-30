#!/usr/bin/env python3
"""南伴球海报图库（本机）：把散落各处的海报按内容去重，复制进一个库，生成可搜索的页面。只复制，不移动、不删除原文件。
  python3 marketing/library/library.py scan            扫描 → 复制进库 → 写 目录.json 和 图库.html
  python3 marketing/library/library.py find 澳网 定稿   找图（词都要包含），加 --reveal 在访达显示、--open 打开
  python3 marketing/library/library.py install         在桌面放「海报图库」
说明见同目录 README.md。库位置默认 ~/Pictures/南伴球海报库（NBQ_POSTER_LIB 可改）。
"""
import glob, hashlib, json, os, re, shutil, struct, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser('~')
LIB = os.environ.get('NBQ_POSTER_LIB') or os.path.join(HOME, 'Pictures', '南伴球海报库')
EXT = ('.png', '.jpg', '.jpeg', '.webp')
# 不是海报的目录 / 文件名（素材、截图、过程稿、对比拼版）
SKIP_DIRS = {'.git', 'node_modules', '.wrangler', 'site', '__pycache__', 'thumb', 'tests', 'icons', 'elements', 'assets', 'qr', 'logos',
             'pr_shots', '过程稿', 'proto', 'app-screens', 'brand'}
GENERIC = re.compile(r'img|hires|v\d+|[a-z]|第.+批|低清|系列|成图|小红书|发布页|样稿|出图|marketing|digest|docs|prototypes')
SKIP_NAME = re.compile(r'对比|总览|缩略|拼图|差异|参考|sheet|contact', re.I)


def roots():
    if os.environ.get('NBQ_POSTER_ROOTS'): return os.environ['NBQ_POSTER_ROOTS'].split(os.pathsep)
    d = os.path.join(HOME, 'Documents')
    return sorted({p for g in ('nanbanqiu', 'nanbanqiu-wt-*', 'nbq-*') for p in glob.glob(os.path.join(d, g)) if os.path.isdir(p)})


def dims(path):
    with open(path, 'rb') as f: b = f.read(131072)
    if b[:8] == b'\x89PNG\r\n\x1a\n': return struct.unpack('>II', b[16:24])
    if b[:4] == b'RIFF' and b[8:12] == b'WEBP':
        if b[12:16] == b'VP8X': return 1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little')
        if b[12:16] == b'VP8 ': return tuple(v & 0x3fff for v in struct.unpack('<HH', b[26:30]))
        v = int.from_bytes(b[21:25], 'little'); return (v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1
    if b[:2] == b'\xff\xd8':
        i = 2
        while i + 9 < len(b):
            if b[i] != 0xff: i += 1; continue
            if b[i + 1] in (0xc0, 0xc1, 0xc2): return struct.unpack('>HH', b[i + 5:i + 9])[::-1]
            i += 2 + int.from_bytes(b[i + 2:i + 4], 'big')
    return 0, 0


def wanted(root, path):
    """没登记的图按规则挑：竖版 / 方图、够大、不在素材和过程稿目录里。"""
    rel = os.path.relpath(path, root); parts = rel.split(os.sep); name = parts[-1]
    if SKIP_NAME.search(rel): return False
    if 'docs' in parts and '小红书' not in rel: return False
    stem = os.path.splitext(name)[0]
    if stem.endswith('-看') and any(os.path.exists(os.path.join(os.path.dirname(path), stem[:-2] + e)) for e in EXT): return False
    w, h = dims(path)
    return min(w, h) >= 600 and 0.95 <= h / w <= 1.9


def registry(root):
    """posters.json 和专题 topic.json 里登记过的图：路径 → 元数据（这两处仍是数据源）。"""
    out, mk = {}, os.path.join(root, 'marketing')
    try:
        for p in json.load(open(os.path.join(mk, 'posters.json'), encoding='utf-8')):
            out[os.path.join(mk, 'img', f"{p['id']:02d}-{p['slug']}.webp")] = dict(
                no=str(p['id']), title=p['title'], text=' '.join(p.get('lines') or []), group='编号海报', tags=p.get('style', []) + [p.get('tone', '')],
                status='', note=f"{p.get('concept', '')} {p.get('use', '')}".strip())
    except (OSError, ValueError): pass
    for f in glob.glob(os.path.join(mk, 'topics', '*', 'topic.json')):
        try: t = json.load(open(f, encoding='utf-8'))
        except (OSError, ValueError): continue
        for it in t.get('items', []):
            out[os.path.join(os.path.dirname(f), it['f'])] = dict(
                no=it.get('code', ''), title=it.get('title', it['f']), text=it.get('lines', ''), group=t.get('title', ''), tags=[],
                status=it.get('status', ''), note=f"{it.get('concept', '')} {it.get('use', '')}".strip())
    return out


def group_of(path):
    """系列名 = 最近的有意义目录（跳过 img、v7、第五批 这类）。"""
    for d in reversed(os.path.dirname(path).split(os.sep)):
        if not GENERIC.fullmatch(d): return d
    return '其他'


def git_dates(root):
    """入库图片第一次提交的日期（检出文件的修改时间不代表出图时间）。"""
    r = subprocess.run(['git', '-C', root, '-c', 'core.quotepath=false', 'log', '--all', '--diff-filter=A', '--name-only', '--format=@%as', '--',
                        'marketing'], capture_output=True, text=True)
    out, day = {}, ''
    for line in r.stdout.splitlines():   # git log 新的在前，越往后越早，后写覆盖
        if line.startswith('@'): day = line[1:]
        elif line: out[line] = day
    return out


def load(name, default):
    try: return json.load(open(os.path.join(LIB, name), encoding='utf-8'))
    except (OSError, ValueError): return default


def save(name, text):
    tmp = os.path.join(LIB, name + '.tmp')
    with open(tmp, 'w', encoding='utf-8') as f: f.write(text)
    os.replace(tmp, os.path.join(LIB, name))


def thumb(src, sha):
    out = os.path.join(LIB, 'thumb', sha + '.jpg')
    if os.path.exists(out): return f'thumb/{sha}.jpg'
    if not shutil.which('sips'): return ''
    subprocess.run(['sips', '-s', 'format', 'jpeg', '-Z', '480', src, '--out', out], capture_output=True)
    return f'thumb/{sha}.jpg' if os.path.exists(out) else ''


def scan():
    os.makedirs(os.path.join(LIB, 'thumb'), exist_ok=True)
    cache, items = load('.cache.json', {}), {i['id']: i for i in load('目录.json', [])}
    reg, dates, found = {}, {}, {}
    for root in roots():
        if os.path.exists(os.path.join(root, '.git')): dates.update(git_dates(root))
    for root in roots():
        for d, dirs, files in os.walk(root):
            dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
            if os.path.basename(d) == 'marketing' and 'posters.json' in files: reg.update(registry(os.path.dirname(d)))   # 分支工作区里新登记的也认
            for name in files:
                path = os.path.join(d, name)
                if not name.lower().endswith(EXT) or os.path.islink(path): continue
                st = os.stat(path); key = [st.st_size, int(st.st_mtime)]
                c = cache.get(path)
                if not c or c[:2] != key:
                    ok = path in reg or wanted(root, path)
                    c = cache[path] = key + [hashlib.sha1(open(path, 'rb').read()).hexdigest()[:12] if ok else '']
                elif not c[2] and path in reg: c[2] = hashlib.sha1(open(path, 'rb').read()).hexdigest()[:12]
                if c[2]: found.setdefault(c[2], []).append(path)
    new = 0
    for sha, paths in found.items():
        paths.sort(key=lambda p: ('/.claude/' in p, p not in reg, len(p)))   # 主目录优先：分支工作区里的可能是旧的
        meta, src = next((reg[p] for p in paths if p in reg), None), paths[0]
        it = items.get(sha)
        if not it:
            added = [dates[p[k + 1:]] for p in paths for k in [p.find('/marketing/')] if k >= 0 and p[k + 1:] in dates]
            date = min(added or [time.strftime('%Y-%m-%d', time.localtime(os.path.getmtime(p))) for p in paths])
            stem, ext = os.path.splitext(os.path.basename(src))
            rel = os.path.join(date[:7], f'{stem}__{sha}{ext.lower()}')
            os.makedirs(os.path.join(LIB, date[:7]), exist_ok=True)
            shutil.copy2(src, os.path.join(LIB, rel))
            w, h = dims(src)
            it = items[sha] = dict(id=sha, file=rel, date=date, w=w, h=h, name=stem, no='', title=stem, text='', group=group_of(src), tags=[], status='', note='')
            new += 1
        if meta: it.update(meta)
        it['thumb'] = it.get('thumb') or thumb(os.path.join(LIB, it['file']), sha)
        it['src'] = [p.replace(HOME, '~', 1) for p in paths[:4]]
    write(items)
    save('.cache.json', json.dumps(cache, ensure_ascii=False))
    print(f'库里 {len(items)} 张（本次新增 {new}）：{LIB}')


def write(items):
    out = sorted(items.values(), key=lambda i: (i['date'], i['no']), reverse=True)
    save('目录.json', json.dumps(out, ensure_ascii=False, indent=0))
    page = open(os.path.join(HERE, 'page.html'), encoding='utf-8').read()
    save('图库.html', page.replace('/*DATA*/[]', json.dumps(out, ensure_ascii=False).replace('<', '\\u003c')))


def search(items, words):
    hay = lambda i: json.dumps([i[k] for k in ('no', 'title', 'text', 'group', 'tags', 'status', 'note', 'name', 'date', 'src')] + [i.get('ocr', '')], ensure_ascii=False).lower()
    return [i for i in items if all(w.lower() in hay(i) for w in words)]


def find(args):
    words = ' '.join(a for a in args if not a.startswith('--')).split()
    hit = search(load('目录.json', []), words)
    for i in hit[:20]:
        print(f"{i['date']}  {i['no'] or '-':<8} {i['status'] or '草稿':<4} {i['title']}\n    {os.path.join(LIB, i['file'])}")
    print(f'共 {len(hit)} 张' + ('（只列前 20）' if len(hit) > 20 else ''))
    for flag, cmd in (('--reveal', ['open', '-R']), ('--open', ['open'])):
        if flag in args and hit: subprocess.run(cmd + [os.path.join(LIB, hit[0]['file'])])


APP = r'''on run
	do shell script "open " & quoted form of ("__LIB__" & "/图库.html")
end run

-- nbqposter://reveal/<id>：id 只认十六进制，只在库里找、只做「在访达显示」
on open location theURL
	set i to do shell script "printf %s " & quoted form of theURL & " | sed -n 's|^nbqposter://reveal/\\([0-9a-f]\\{12\\}\\)$|\\1|p'"
	if i is "" then return
	do shell script "find " & quoted form of "__LIB__" & " -name " & quoted form of ("*__" & i & ".*") & " -not -path '*/thumb/*' -exec open -R {} \\;"
end open location
'''


def install():
    """桌面放一个「海报图库」小应用：双击打开图库页；页面里的「在访达显示」经 nbqposter:// 回到它。"""
    app = os.path.join(os.environ.get('NBQ_DESKTOP') or os.path.join(HOME, 'Desktop'), '海报图库.app')
    code = APP.replace('__LIB__', LIB.replace('\\', '\\\\').replace('"', '\\"'))
    tmp = os.path.join(LIB, '.app.applescript'); os.makedirs(LIB, exist_ok=True); open(tmp, 'w', encoding='utf-8').write(code)
    subprocess.run(['osacompile', '-o', app, tmp], check=True)
    plist = os.path.join(app, 'Contents', 'Info.plist')
    for c in ('Add :CFBundleIdentifier string app.nanbanqiu.posters', 'Add :CFBundleURLTypes array', 'Add :CFBundleURLTypes:0 dict',
              'Add :CFBundleURLTypes:0:CFBundleURLSchemes array', 'Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string nbqposter'):
        subprocess.run(['/usr/libexec/PlistBuddy', '-c', c, plist], capture_output=True)
    subprocess.run(['codesign', '--force', '--sign', '-', app], capture_output=True)
    subprocess.run(['/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', '-f', app])
    print('已放到', app)


if __name__ == '__main__':
    cmd, rest = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ('', [])
    if cmd == 'scan': scan()
    elif cmd == 'find': find(rest)
    elif cmd == 'install': install()
    else: sys.exit(__doc__)
