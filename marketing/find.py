#!/usr/bin/env python3
"""一条命令查全部已生成的图：正式海报、专题草稿、小红书推广稿、公共网球场海报（G 编号）、可复用元素。
只读现有登记表，不另存数据：posters.json、status.json、topics/*/topic.json、wallmap/海报索引.md、elements/README.md。
  python3 marketing/find.py 地图                 关键词（几个词 = 都要有）：编号、状态、图、怎么重出
  python3 marketing/find.py 地图 绿 --sheet      另把结果拼成一张小图 /tmp/找图-看.jpg，只读这一张（最多 24 张）
  python3 marketing/find.py G33                  按编号查，给全部细节
  python3 marketing/find.py                      各库有多少张
"""
import glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(HERE, *a)
J = lambda f: json.load(open(f, encoding='utf-8'))
flat = lambda v: ' '.join(map(str, v)) if isinstance(v, list) else str(v or '')


def load():
    out, status = [], J(P('status.json'))
    for p in J(P('posters.json')):
        n = str(p['id']).zfill(2); f = f'{n}-{p["slug"]}.webp'; src = f'posters/p{n}_{p["slug"].replace("-", "_")}.py'
        out.append(dict(lib='正式海报', id=n, name=p['title'], st=status.get(str(p['id']), ''), img=f'img/{f}', thumb=f'thumb/{f}', src=src,
                        how=f'python3 marketing/build.py --only {n} --force', text=[flat(p.get(k)) for k in ('lines', 'style', 'tone', 'concept', 'use', 'size')]))
    for t in sorted(glob.glob(P('topics', '*', 'topic.json'))):
        d = os.path.basename(os.path.dirname(t)); top = J(t)
        for i in top['items']:
            th = f'topics/{d}/thumb/{i["f"]}'
            out.append(dict(lib='推广稿' if i.get('code') else '专题稿', id=i.get('code') or f'{d}/{os.path.splitext(i["f"])[0]}', name=i['title'], st=i.get('status', ''), img=f'topics/{d}/{i["f"]}',
                            thumb=th if os.path.exists(P(th)) else f'topics/{d}/{i["f"]}', src=flat(i.get('source')), how=flat(i.get('use')), text=[top['title'], *(flat(i.get(k)) for k in ('lines', 'concept', 'note', 'size'))]))
    head = []
    for l in open(P('wallmap', '海报索引.md'), encoding='utf-8'):                # 表格行：表头各不相同，按表头名取
        if not l.startswith('|'): head = []; continue
        c = [x.strip() for x in l.strip().strip('|').split('|')]; m = re.search(r'!\[\]\((索引图/(g[\d-]+)\.webp)\)', l)
        if not m: head = head or c; continue
        r = dict(zip(head, c)); name = next((r[k] for k in ('标题 · 画面', '这一版改了什么', '版式', '方案') if k in r), ''); cmd = r.get('命令', '').replace('`', '')
        full = re.search(r'\[成品\]\((.+?)\)', l); run = 'cd marketing/wallmap && python3 -B '
        if full: how = f'{run}p8_展签排版.py {r["代号"]} 输出.png'
        elif m[2].startswith('g30'): how = f'{run}p8_题字方案.py 输出.png（方案函数在同一文件）'
        elif '代号' in r: how = f'当时的脚本 git show {r["提交"]}:marketing/wallmap/p8_展签排版.py，代号 {r["代号"]}（先 git fetch origin refs/pull/2144/head）'
        elif '这一版改了什么' in r: how = f'{run}p8_雅拉江山.py far 输出.png 900 18（要 bpy；重出的是最新画面，旧版图按提交取）'
        else: how = f'{run}{cmd.replace("③ ", "")}{"（要 bpy）" if "③" in cmd else ""}'
        out.append(dict(lib='公共网球场海报', id=m[2].upper(), name=name.replace('*', ''), st=r.get('状态', '').replace('*', ''), img='wallmap/' + (full[1] if full else m[1]), thumb='wallmap/' + m[1], src=f'提交 {r["提交"]}' if '提交' in r else '', how=how,
                        text=['墨尔本公共网球场 地图 江山 山水 远眺', *(f'{k}：{re.sub(r"[*`]", "", v)}' for k, v in r.items() if k not in ('图', '编号', '状态', '命令', '提交'))]))
    sys.path.insert(0, HERE); import el
    for e in el.load(): out.append(dict(lib='元素', id=e['id'], name=e['name'], st='', img=e['ref'], thumb=e['ref'], src=e['src'], how=f'python3 marketing/el.py {e["id"]}', text=[e['rule']]))
    return out


def find(words, items):
    n = lambda s: re.sub(r'\s', '', s).lower(); ws = [n(w) for w in words]
    exact = [i for i in items if len(ws) == 1 and n(i['id']) == ws[0]]
    if exact: return exact
    hit = [i for i in items if all(w in n(' '.join([i['lib'], i['id'], i['name'], i['st'], *i['text']])) for w in ws)]
    return sorted(hit, key=lambda i: -sum(w in n(i['name']) for w in ws))        # 标题里就有的排前面


def sheet(hit, out='/tmp/找图-看.jpg'):
    from PIL import Image, ImageDraw
    pics = [i for i in hit if i['thumb'].endswith(('.webp', '.png', '.jpg')) and os.path.exists(P(i['thumb']))][:24]
    if not pics: return print('这些结果没有能拼的图')
    w = min(6, len(pics)); W = Image.new('RGB', (w * 180, -(-len(pics) // w) * 250), 'white'); D = ImageDraw.Draw(W)
    for k, i in enumerate(pics):
        im = Image.open(P(i['thumb'])).convert('RGB'); im.thumbnail((172, 228)); x, y = k % w * 180 + 4, k // w * 250; W.paste(im, (x, y + 16)); D.text((x, y + 2), i['id'].encode('ascii', 'ignore').decode()[-28:], fill='black')
    W.save(out, quality=72); print(f'拼图 {len(pics)} 张：{out}')


if __name__ == '__main__':
    A = [a for a in sys.argv[1:] if a != '--sheet']; items = load()
    if not A:
        for k in dict.fromkeys(i['lib'] for i in items): print(k, sum(i['lib'] == k for i in items))
        sys.exit()
    hit = find(A, items)
    if not hit: sys.exit(f'没找到「{" ".join(A)}」：换个短一点的词。不带参数看各库数量')
    print(f'共 {len(hit)} 个' + ('，只列前 20 个；多加一个词可以收窄' if len(hit) > 20 else ''))
    for i in hit[:20]:
        print(f'{i["id"]}｜{i["name"]}' + (f'｜{i["st"]}' if i['st'] else '') + f'｜{i["lib"]}')
        if len(hit) <= 3:
            for t in filter(None, i['text']): print('  ', t[:200])
            print(f'   图 marketing/{i["img"]}\n   源 {i["src"] or "未登记"}\n   重出 / 用法 {i["how"]}')
    if len(hit) > 3: print('看细节和重出命令：find.py <编号>；看图：加 --sheet')
    if '--sheet' in sys.argv: sheet(hit)
