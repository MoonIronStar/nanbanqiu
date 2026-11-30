#!/usr/bin/env python3
"""元素库查询与引用。登记表 = marketing/elements/README.md（唯一出处），这里不另存数据。
  python3 marketing/el.py                列全部元素
  python3 marketing/el.py 居中           按编号 / 名字 / 序号（03 = M-03）查：文件、规则、代码、给 AI 的一句话
海报里：import el  →  el.use('M-03', 540, 1226, 300)   # 中心点 x, y, 宽；浅底 on='light'
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROW = re.compile(r'^\| \*\*([A-Z]-\d\d(?:-v\d+)?)\*\* \| (.+?) \| `(.+?)` \| (.+?) \| (.+?) \|$', re.M)
DEEP = '#0B3B2A'


def load():
    text = open(os.path.join(HERE, 'elements', 'README.md'), encoding='utf-8').read()
    return [dict(zip(('id', 'name', 'ref', 'rule', 'src'), m)) for m in ROW.findall(text)]


def _norm(s):
    return re.sub(r'[\s·\-_「」（）()，,]', '', s).lower()


def find(q):
    """编号或名字完全一致 → 只给那一个；否则按名字 / 规则里包含来找（名字优先）。"""
    items, n = load(), _norm(q)
    if n.isdigit(): n = 'm%02d' % int(n)
    exact = [e for e in items if n in (_norm(e['id']), _norm(e['name']))]
    return exact or [e for e in items if n in _norm(e['name'])] or [e for e in items if n in _norm(e['rule'])]


def use(key, x, y, w, anchor='center', on='dark'):
    """把一个 SVG 元素放进海报：返回嵌套 <svg>。anchor='center'（x, y 是中心）或 'topleft'。"""
    hit = find(key)
    if len(hit) != 1: raise KeyError(f'「{key}」匹配 {len(hit)} 个元素：{[e["id"] for e in hit]}，请写编号')
    e = hit[0]
    if not e['ref'].endswith('.svg'): raise ValueError(f'{e["id"]} 不是 SVG 文件，按调用方式用：{e["ref"]}')
    s = open(os.path.join(HERE, e['ref']), encoding='utf-8').read()
    if on == 'light':
        if f'fill="{DEEP}"' in s: raise ValueError(f'{e["id"]} 自带深底，不换浅底配色')
        s = re.sub(r'"(#C6EA3D|#FFFFFF|#F7EBD6)"', f'"{DEEP}"', s)   # 蒙版里的 #fff 是小写简写，不会被换掉
    vw, vh = [float(v) for v in re.search(r'viewBox="([^"]+)"', s).group(1).split()][2:]
    h = w * vh / vw
    if anchor == 'center': x, y = x - w / 2, y - h / 2
    return s.replace('<svg ', f'<svg x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" ', 1)


def show(e):
    ref = e['ref']
    isfile = '/' in ref
    print(f'{e["id"]} {e["name"]}\n  {"文件：marketing/" if isfile else "调用："}{ref}\n  规则：{e["rule"]}\n  出处：{e["src"]}')
    if ref.endswith('.svg'): print(f"  代码：import el  →  {{el.use('{e['id']}', 540, 1226, 300)}}   # 中心 x, y, 宽；浅底加 on='light'")
    print(f'  给 AI 的话：海报：<编号> ｜ 元素：{e["id"]} {e["name"]}（位置、大小）｜ 改什么：… ｜ 出什么：小红书高清')


if __name__ == '__main__':
    q = ' '.join(sys.argv[1:])
    hit = find(q) if q else load()
    if not hit: sys.exit(f'没找到「{q}」。不带参数运行可列全部。')
    if len(hit) == 1: show(hit[0])
    else:
        for e in hit: print(f'{e["id"]}  {e["name"]}  ·  {e["ref"]}')
        print('查详情：python3 marketing/el.py <编号>')
