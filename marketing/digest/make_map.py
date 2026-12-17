#!/usr/bin/env python3
"""任意一批球局数据 → 一张寻宝图。地图范围、缩放级别、要不要带上 CBD 都按数据自动定。
用法：python3 marketing/digest/make_map.py 数据.txt [--skin paper|topo] [--out 目录] [--name 文件名]
数据.txt（球场名按仓库球场库查坐标；也可写区名；库里没有的写「名字 @ 纬度 经度」）：
    日期: 2026-12-14 ~ 2026-12-20        （单天只写一个）
    标题: 本周，墨尔本附近                （可省）
    Fawkner Park, 3, 5                   球场, 局数（省略=1）, 缺位数（省略=不显示）
也直接吃原始 JSON（{"city","games":[{venue,lat,lng,starts_at,…}]}）：日期按开场时间算，已开场的自动去掉，并在图旁写小红书文案 .txt。
剪贴板一条命令：pbpaste | python3 marketing/digest/make_map.py -
首次用：pip install --target ~/.cache/nbq-digest/pylib Pillow segno shapely mapbox-vector-tile playwright（浏览器用本机 Chrome）。"""
import argparse, datetime, difflib, json, math, os, re, sys, tempfile
from zoneinfo import ZoneInfo
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.expanduser('~/.cache/nbq-digest')
sys.path[:0] = [HERE, os.path.dirname(HERE), os.path.join(CACHE, 'pylib')]

def norm(s): return re.sub(r'[^0-9a-z一-鿿]', '', s.lower().replace('tennis club', '').replace('tennis centre', '').replace('tennis center', ''))

def places():
    """球场库 + 区中心 → (球场 [(全名, 简称, 区, lng, lat)], {区: (lng, lat)})。"""
    sql = open(os.path.join(ROOT, 'server', 'seed', 'venues_seed.sql'), encoding='utf-8').read()
    q = r"'((?:[^']|'')*)'"; pt = r"st_setsrid\(st_makepoint\(([\d.\-]+), ([\d.\-]+)\)"
    vs = [(a.replace("''", "'"), b.replace("''", "'"), c.replace("''", "'"), float(x), float(y))
          for a, b, c, x, y in re.findall(rf"\({q}, {q}, {q}, {q}?, {pt}".replace(f"{q}?, ", "'[^']*', "), sql)]
    sb = {a.replace("''", "'"): (float(x), float(y)) for a, x, y in re.findall(rf"\({q}, '\d{{4}}', {pt}", sql)}
    assert len(vs) > 200 and len(sb) > 100, f'球场库解析异常：{len(vs)} 球场 / {len(sb)} 区'
    return vs, sb

def lookup(name, vs, sb):
    """返回 (显示名, 区, lng, lat)；认不准就报错并给候选，绝不猜。"""
    n = norm(name)
    hit = [v for v in vs if n in (norm(v[0]), norm(v[1]))] or [v for v in vs if n and (n in norm(v[0]) or n in norm(v[1]))]
    if len(hit) == 1: v = hit[0]; return name, v[2], v[3], v[4]
    for s, (x, y) in sb.items():
        if norm(s) == n: return name, s, x, y
    near = [v[0] for v in hit] or difflib.get_close_matches(name, [v[0] for v in vs] + list(sb), 4, .4)
    raise ValueError(f'「{name}」认不准，候选：{"；".join(near[:6]) or "无（写成 名字 @ 纬度 经度）"}')

CITY = {'melb': ('墨尔本', 'Australia/Melbourne'), 'syd': ('悉尼', 'Australia/Sydney')}

def from_raw(snap, now=None):
    """原始 JSON → (快照, 结束日期, 标题)。for_date / 结束日按开场时间（当地）算；已开场的去掉。没有 starts_at 的原样放行。"""
    city, tz = CITY[snap.get('city', 'melb')]
    games = snap['games']
    if not all(g.get('starts_at') for g in games): return snap, None, None
    now = now or datetime.datetime.now(datetime.timezone.utc)
    when = lambda g: datetime.datetime.fromisoformat(g['starts_at']).astimezone(ZoneInfo(tz))
    left = sorted((g for g in games if when(g) > now), key=when)
    if not left: sys.exit('这批球局都已开场，没有可出的图')
    return (dict(snap, games=left, for_date=when(left[0]).date().isoformat(), dropped=len(games) - len(left)),
            when(left[-1]).date(), f'本周，{city}附近')

def caption(snap):
    """小红书标题 + 正文。"""
    city, tz = CITY[snap.get('city', 'melb')]
    rows = [(datetime.datetime.fromisoformat(g['starts_at']).astimezone(ZoneInfo(tz)), g) for g in snap['games']]
    wk = '周一 周二 周三 周四 周五 周六 周日'.split(); n = len(rows)
    weekend = all(t.weekday() >= 4 for t, _ in rows)
    spots = {g.get('spots_left') for _, g in rows}
    head = f'{wk[rows[0][0].weekday()]}到{wk[rows[-1][0].weekday()]}，' if rows[0][0].date() != rows[-1][0].date() else ''
    lead = f'{head}{n} 场都还差 {spots.pop()} 位 🎾' if len(spots) == 1 and n > 1 else f'{head}{n} 场球局在找人 🎾'
    out = [f'标题：{"这周末" if weekend else "这几天"}{city}有 {n} 场球局缺人', '', lead]
    day = None
    for t, g in rows:
        if t.date() != day: day = t.date(); out += ['', f'{wk[t.weekday()]} {t.month}/{t.day}']
        kind = {'singles': '单打', 'doubles': '双打', 'rally': '拉球'}.get(g.get('game_type'), '球局')
        if g.get('duration_min') not in (None, 90): kind += f' {g["duration_min"] / 60:g} 小时'
        if g.get('utr_min') is not None and g.get('utr_max') is not None: kind += f' UTR {g["utr_min"]:g}–{g["utr_max"]:g}'
        tags = '、'.join(v for k, v in (('newbie', '新手友好'), ('relax', '轻松')) if k in (g.get('tags') or []))
        out.append('｜'.join(filter(None, [f'· {t:%H:%M} {g["venue"]}', kind, tags])))
    tag = f'#{city}网球 #{city}生活 #网球搭子 #约球 #南伴球'
    return '\n'.join(out + ['', '哪个离你近？去 nanbanqiu.app 看看，想打就报名。', '', tag]) + '\n'

def read(path):
    """→ (快照 dict, 结束日期, 标题或 None)"""
    if path == '-' or path.endswith('.json'):
        return from_raw(json.load(sys.stdin if path == '-' else open(path, encoding='utf-8')))
    vs, sb = places(); games, errs, dates, title = [], [], [], None
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if not line or line.startswith('#'): continue
        m = re.match(r'(日期|标题)\s*[:：]\s*(.+)', line)
        if m:
            if m[1] == '标题': title = m[2]
            else: dates = [datetime.date.fromisoformat(d) for d in re.findall(r'\d{4}-\d\d-\d\d', m[2])]
            continue
        at = re.match(r'(.+?)\s*@\s*(-?[\d.]+)[ ,]+([\d.]+)(.*)', line)
        parts = [p.strip() for p in re.split(r'[,，\t|]', at[1] + at[4] if at else line)]
        try:
            g = int(parts[1]) if len(parts) > 1 and parts[1] else 1
            s = int(re.sub(r'\D', '', parts[2]) or 0) if len(parts) > 2 else 0
            name, suburb, lng, lat = (parts[0], parts[0], float(at[3]), float(at[2])) if at else lookup(parts[0], vs, sb)
        except ValueError as e: errs.append(str(e)); continue
        for i in range(g): games.append(dict(venue=name, suburb=suburb, lat=lat, lng=lng, spots_left=s if i == 0 else 0))
    if errs: sys.exit('\n'.join(errs))
    if not dates or not games: sys.exit('缺「日期:」行或没有任何球场')
    return dict(for_date=dates[0].isoformat(), games=games), dates[-1], title

def smooth(ocean, r):
    """海岸线圆滑：先抹掉小于 r（度）的尖刺和细缝（码头、防波堤），再切角成曲线。"""
    from shapely.geometry import Polygon
    def chaikin(ring):
        pts = list(ring.coords)[:-1]
        for _ in range(1):
            pts = [(a[0] * u + b[0] * (1 - u), a[1] * u + b[1] * (1 - u)) for a, b in zip(pts, pts[1:] + pts[:1]) for u in (.75, .25)]
        return pts + pts[:1]
    out = []
    for rings in ocean:
        g = Polygon(rings[0], rings[1:]).buffer(0).buffer(-r).buffer(2 * r).buffer(-r).simplify(r / 4)
        out += [[chaikin(p.exterior)] + [chaikin(h) for h in p.interiors] for p in getattr(g, 'geoms', [g]) if not p.is_empty]
    return out

def basemap(bb):
    """只下画面需要的瓦片；范围越大缩放级别越低。瓦片缓存在 ~/.cache/nbq-digest/tiles。"""
    import osm_base
    from shapely.geometry import box
    span = max(bb[2] - bb[0], bb[3] - bb[1])
    osm_base.Z = 12 if span < .7 else 11 if span < 1.5 else 10
    osm_base.CACHE = os.path.join(CACHE, 'tiles')
    osm_base.BB = bb; osm_base.KEEP = box(*bb)
    osm_base.OUT = os.path.join(CACHE, 'base_%d_%.3f_%.3f_%.3f_%.3f.json' % (osm_base.Z, *bb))
    if not os.path.exists(osm_base.OUT): osm_base.build()
    d = json.load(open(osm_base.OUT, encoding='utf-8'))
    import treasure_map as M
    M.RIVER_W = max(4, min(10, 3.6 / span))     # 视野越大河画得越细
    d['ocean'] = smooth(d.get('ocean', []), 2.5 / M.T.FIT[2])     # 约 2.5 像素：只去毛刺，保留岸线形状
    # 河只画 Yarra 主河道（和周报同一份）。别用瓦片里的河线：是上百段碎线，按单段长度过滤会把河画断（12-16）
    return d, [M.YARRA]

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('data'); ap.add_argument('--skin', default='paper', choices=['paper', 'topo'])
    ap.add_argument('--out', default=os.path.join(HERE, '出图')); ap.add_argument('--name')
    a = ap.parse_args()
    snap, end, title = read(a.data)
    with tempfile.TemporaryDirectory() as tmp:
        sp = os.path.join(tmp, 's.json'); json.dump(snap, open(sp, 'w'))
        os.environ['DIGEST_SNAPSHOT'] = sp
        import treasure_map as M
        lngs = sorted(g['lng'] for g in snap['games']); lats = sorted(g['lat'] for g in snap['games'])
        mx, my = lngs[len(lngs) // 2], lats[len(lats) // 2]
        near_cbd = math.hypot(mx - M.T.CBD[0], my - M.T.CBD[1]) < .16      # 球场集中在远郊时，不为带上 CBD 把画面拉大
        M.KEEP = (M.T.CBD,) if near_cbd else ()
        M.FAR = .55; M.END = end; M.LOADER = basemap
        if title: M.TITLE = title
        doc = M.svg(a.skin)
        os.makedirs(a.out, exist_ok=True)
        name = a.name or f'寻宝图-{snap["for_date"]}'
        h = os.path.join(tmp, 'm.html'); open(h, 'w', encoding='utf-8').write(doc)
        from playwright.sync_api import sync_playwright
        from PIL import Image
        check = open(os.path.join(HERE, '..', 'build.py')).read().split("TEXT_CHECK = '''")[1].split("'''")[0].replace('H = 1350', 'H = 1440')
        with sync_playwright() as p:
            b = p.chromium.launch(channel='chrome') if sys.platform == 'darwin' else p.chromium.launch()
            pg = b.new_page(viewport={'width': 1080, 'height': 1440}, device_scale_factor=2)
            pg.goto('file://' + h); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(300)
            warn = pg.evaluate(check, [1080, 1440])
            png = os.path.join(a.out, name + '.png'); pg.screenshot(path=png); b.close()
        jpg = os.path.join(a.out, name + '.jpg'); Image.open(png).convert('RGB').save(jpg, quality=92, subsampling=0)
    print(f'图：{jpg}（2160×2880，无损版同名 .png）')
    if snap.get('dropped'): print(f'已去掉 {snap["dropped"]} 场开过场的')
    if all(g.get('starts_at') for g in snap['games']):
        text = caption(snap); open(os.path.join(a.out, name + '.txt'), 'w', encoding='utf-8').write(text)
        print('\n' + text)
    if M.UNLABELED: print('只画了球、没地方写名字：' + '、'.join(M.UNLABELED))
    if warn: print('文字检查：', warn)

if __name__ == '__main__': main()
