"""把每日球局海报的样稿 / 过程稿导出成预览站「宣传物料 → 专题」用的专题（marketing/topics/<目录>/topic.json + webp）。
  python3 marketing/digest/topics.py      重新生成 daily-digest-overview（S01–S12）和 daily-digest-process（P001–）
D01–D28 在 marketing/topics/daily-digest/（另一会话 PR #566 建的，这里不动）。专题按目录名排序编号，
新目录名都排在 daily-digest 之后，所以 D01–D28 的站内编号 2001–2028 不变。
来源：marketing/digest/样稿/编号.md（S 表）、marketing/digest/过程稿/digest/<批次>/*.jpg；可重复运行，只覆盖这两个目录里的同名文件。"""
import json, os, re
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); TOP = os.path.join(HERE, '..', 'topics')
BATCH = {'out': '第一版样稿', 'v2': '第二版：HTML 时刻表 / 寻宝图 / 怎么加入', 'v3': '「一天」版', 'v4': '编辑排版 Noir / Atelier', 'v4f': '编辑排版对比',
         'v5': 'Rally', 'v5f': 'Rally 对比', 'v6': '邀请函 春 / 暮', 'v6f': '邀请函对比', 'v7': '黑板「体育课」', 'v8': '黑板四版（应用题 / 点名册 / 倒计时 / 战术板）',
         'v9': '挂板「体育课。」', 'v10': '立式小黑板三版', 'v11': '六套皮肤 × 三个创意', 'v12': '教室墙场景', 'v13': '电影镜头初版', 'v14': '标语库 13 句',
         'v15': '电影镜头安静版', 'v16': '电影镜头实木框版', 'v17': '动画画风', 'v18': '斜角初版', 'v19': '改成教室后墙', 'v20': '聚焦黑板（最新）',
         'tr2': '寻宝图新方向①：航海藏宝图 / 热度地形 / 层叠纸雕 / 点阵（待深化）', 'tr3': '寻宝图新方向②：荧光满版 / 球即地图 / 剪贴拼贴 / 等距沙盘 / 巨字（待深化）',
         'neg': '反例：故意做坏、验证出图检查会报错（不是可用稿）'}

def export(src, d, name):
    im = Image.open(src).convert('RGB'); w, h = im.size
    big = im if w <= 1080 else im.resize((1080, round(h * 1080 / w)), Image.LANCZOS)
    big.save(os.path.join(d, name), 'WEBP', quality=82, method=6)
    os.makedirs(os.path.join(d, 'thumb'), exist_ok=True)
    big.resize((360, round(big.height * 360 / big.width)), Image.LANCZOS).save(os.path.join(d, 'thumb', name), 'WEBP', quality=78, method=6)
    return f'{big.width}:{big.height}'

def write(dirname, title, desc, items):
    d = os.path.join(TOP, dirname); os.makedirs(d, exist_ok=True)
    json.dump({'title': title, 'desc': desc, 'items': items}, open(os.path.join(d, 'topic.json'), 'w'), ensure_ascii=False, indent=1)
    print(dirname, len(items))

def overview():
    d = os.path.join(TOP, 'daily-digest-overview'); os.makedirs(d, exist_ok=True); items = []
    for line in open(os.path.join(HERE, '样稿', '编号.md'), encoding='utf-8'):
        m = re.match(r'\| (S\d\d) \| (.+?) \| (.+?) \|', line)
        if not m: continue
        no, fn, desc = m.groups(); f = f'{no}.webp'
        items.append({'f': f, 'title': f'{no} {desc}', 'lines': '', 'concept': f'对比 / 总览拼图：{desc}', 'use': f'挑选用；原图 marketing/digest/样稿/{fn}', 'demo': True,
                      'size': export(os.path.join(HERE, '样稿', fn), d, f)})
    write('daily-digest-overview', '每日球局推广图 · 总览', '每日球局海报的对比 / 总览拼图 S01–S12（演示数据，ADR 0018 待定）', items)

def process():
    d = os.path.join(TOP, 'daily-digest-process'); os.makedirs(d, exist_ok=True); items = []; k = 0
    root = os.path.join(HERE, '过程稿', 'digest')
    for b in BATCH:
        bd = os.path.join(root, b)
        if not os.path.isdir(bd): continue
        for fn in sorted(os.listdir(bd)):
            if not fn.endswith('.jpg'): continue
            k += 1; no = f'P{k:03d}'; f = f'{no}.webp'
            kind = '信息流对比' if fn == '_feed.jpg' else ('拼图' if fn.startswith('_') else fn[:-4])
            items.append({'f': f, 'title': f'{no} {b} · {kind}', 'lines': '', 'concept': f'批次 {b}：{BATCH[b]}', 'use': f'过程稿；原图 marketing/digest/过程稿/digest/{b}/{fn}',
                          'demo': True, 'size': export(os.path.join(bd, fn), d, f)})
    write('daily-digest-process', '每日球局推广图 · 过程稿', '2026-11-08 会话里其余全部出图，按批次排（含反例图；演示数据）', items)

if __name__ == '__main__':
    overview(); process()
