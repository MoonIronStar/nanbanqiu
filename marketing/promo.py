#!/usr/bin/env python3
"""推广稿（小红书等发帖图）的编号查询与登记。登记表 = marketing/topics/xhs-*/topic.json（预览站「专题」tab 也读它），这里不另存数据。
  python3 marketing/promo.py                       列全部推广稿（编号 · 状态 · 标题）
  python3 marketing/promo.py v19-1                 按编号查（AO-v19-1、ao-v19-1、v19-1 都行）：文件、高清版、状态、备注
  python3 marketing/promo.py 澳网 定稿              多个词 = 都要包含（专题名 / 标题 / 状态 / 备注里找）
  python3 marketing/promo.py add <专题目录> <编号> <原图> --title "…" --lines "…" --status 备选 [--note "…"] [--hires]
                                                   新稿登记：转 1080 宽 webp + 360 宽缩略图，追加进 topic.json；--hires 另存高清到 marketing/hires/
编号规则见 marketing/资源索引.md「推广稿」一节：<活动>-<版本>-<序>，只增不改，淘汰改状态不删。
"""
import argparse, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOP = os.path.join(HERE, 'topics')
STATUS = ('定稿', '主推', '推荐留', '备选', '待改', '上一版', '早期稿', '停用')


def topics():
    for d in sorted(os.listdir(TOP)):
        f = os.path.join(TOP, d, 'topic.json')
        if d.startswith('xhs-') and os.path.isfile(f):
            yield d, f, json.load(open(f, encoding='utf-8'))


def items():
    for d, _, t in topics():
        for it in t['items']:
            if it.get('code'): yield {**it, 'dir': d, 'topic': t['title']}


def _n(s):
    return re.sub(r'[\s·_「」（）()，,]', '', s).lower()


def find(words):
    all_ = list(items())
    if len(words) == 1:
        q = _n(words[0])
        hit = [i for i in all_ if q in (_n(i['code']), _n(i['code'].split('-', 1)[1]))]
        if hit: return hit
    return [i for i in all_ if all(_n(w) in _n(' '.join([i['code'], i['topic'], i['dir'], i['title'], i.get('lines', ''), i['status'], i.get('note', '')])) for w in words)]


def show(i, full=False):
    print(f"{i['code']:<14} {i['status']:<4} {i['title']}")
    if full:
        print(f"  文件   marketing/topics/{i['dir']}/{i['f']}（缩略图 thumb/{i['f']}）")
        if i.get('hires'): print(f"  高清   marketing/{i['hires']}")
        if i.get('lines'): print(f"  图上字 {i['lines']}")
        if i.get('note'): print(f"  备注   {i['note']}")
        print(f"  来源   {i.get('source', '')}")


def export(src, d, name, hires=None):
    from PIL import Image
    im = Image.open(src).convert('RGB'); w, h = im.size
    big = im if w <= 1080 else im.resize((1080, round(h * 1080 / w)), Image.LANCZOS)
    big.save(os.path.join(d, name), 'WEBP', quality=82, method=6)
    os.makedirs(os.path.join(d, 'thumb'), exist_ok=True)
    big.resize((360, round(big.height * 360 / big.width)), Image.LANCZOS).save(os.path.join(d, 'thumb', name), 'WEBP', quality=78, method=6)
    if hires:
        hi = im if w <= 2160 else im.resize((2160, round(h * 2160 / w)), Image.LANCZOS)
        hi.save(os.path.join(HERE, hires), 'WEBP', quality=90, method=6)
    return f'{big.width}:{big.height}'


def add(a):
    if a.status not in STATUS: sys.exit(f'状态只能是：{"、".join(STATUS)}')
    if any(i['code'] == a.code for i in items()): sys.exit(f'{a.code} 已有，编号只增不改')
    d = os.path.join(TOP, a.dir); f = os.path.join(d, 'topic.json')
    if not os.path.isfile(f): sys.exit(f'没有专题 {a.dir}：先建 topics/{a.dir}/topic.json（{{"title","desc","items":[]}}）')
    t = json.load(open(f, encoding='utf-8'))
    name = a.code.split('-', 1)[1].lower() + '.webp'
    hires = f'hires/{a.code}.webp' if a.hires else None
    size = export(a.src, d, name, hires)
    it = {'code': a.code, 'f': name, 'title': f'{a.code} · {a.title}', 'lines': a.lines, 'status': a.status, 'concept': f'（状态：{a.status}）' + (a.note or ''),
          'use': '小红书推广稿；查编号 python3 marketing/promo.py ' + a.code, 'demo': True, 'size': size, 'note': a.note or '', 'source': a.source}
    if hires: it['hires'] = hires
    t['items'].append(it)
    json.dump(t, open(f, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open(f, 'a').write('\n')
    print('已登记'); show({**it, 'dir': a.dir, 'topic': t['title']}, True)
    print('再跑 node marketing/check_manifest.mjs')


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'add':
        p = argparse.ArgumentParser(prog='promo.py add')
        p.add_argument('dir'); p.add_argument('code'); p.add_argument('src')
        p.add_argument('--title', required=True); p.add_argument('--lines', default=''); p.add_argument('--status', required=True)
        p.add_argument('--note'); p.add_argument('--source', default=''); p.add_argument('--hires', action='store_true')
        add(p.parse_args(sys.argv[2:]))
    elif len(sys.argv) == 1:
        for i in items(): show(i)
    else:
        hit = find(sys.argv[1:])
        if not hit: sys.exit('没找到；不带参数列全部')
        for i in hit: show(i, len(hit) <= 3)
