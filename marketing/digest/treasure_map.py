"""明日寻宝图 v2（真实 OSM 底图版）：在 D03 寻宝图的基础上，底图改用 osm_melb.json 的真实数据（海岸 / 河 / 公园 / 铁路 / 道路 / 网球场 / 168 个真实郊区名），
不再用手描近似的 base_melb.json；球场钉、聚合、标签避让、取景全部复用 treasure.py 的纯函数。
版面：整幅地图出血 → 顶部纸色渐隐压住标题区 → 底部悬浮奶白页脚卡（替代原来的深绿弧形底栏）。
出图：python3 marketing/digest/render.py treasure_map（HTML = SVG；DIGEST_SNAPSHOT 有真快照就用真球场，否则 treasure.DEMO 演示数据）。"""
from common import *
import treasure as T
import footer
import json, math, os
from treasure import data, outliers, by_suburb, cluster, place_labels, edge_arrows, overlap, COS

OSM = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'osm_melb.json'), encoding='utf-8'))
BOX = (60, 560, 1020, 1130)           # 球场钉的取景框（上面是标题，下面是页脚卡）
FOOT = (44, 1222, 1036, 1392)          # 页脚卡
SKINS = {
    # 层叠纸雕：奶白纸 + 海湾一层层浅→深的纸片
    'paper': dict(land='#F4EEE0', park='#DCE5C6', sea='#2F7F86', coast='#8DB3B4', river='#A9CBCD', rail='#BDB29B', minor='#E9E1CF', minor_op=.7, road='#FFFFFF', casing='#DDD3BC',
                  ink='#0B3B2A', clay='#C95F36', paper='#F4EEE0', court='#D98A5F', name='#0B3B2A', suburb='#0B3B2A', card='#FBF6EA', card_op=.94, info='#C95F36', dark=False,
                  shells=('#CFE5E1', '#A9D2CF', '#7FB8B8', '#55A0A4', '#3B8A90')),
    # 热度地形：深绿夜图，空位越多光晕越大
    'topo': dict(land='#0C3F2E', park='#10533B', sea='#061F17', coast='#5FB79A', river='#1B6A53', rail='#2E7A5C', minor='#1C5C46', minor_op=.9, road='#25705A', casing='#0B3A2A',
                 ink='#E9F4D8', clay='#C8F23A', paper='#082E21', court='#C8F23A', name='#F7EBD6', suburb='#E9F4D8', card='#0A3426', card_op=.92, info='#C8F23A', dark=True, shells=()),
}
PAL = dict(SKINS['paper'])

def view_bbox(pad=60):
    """画布四角（加 pad）反投影回经纬度，用来只取画面附近的底图数据。"""
    lng0, lat0, k, ox, oy = T.FIT
    inv = lambda x, y: (lng0 + (x - ox) / k, lat0 - (y - oy) * COS / k)
    (a, b), (c, d) = inv(-pad, H + pad), inv(W + pad, -pad)
    return a, b, c, d                     # lng 小, lat 小, lng 大, lat 大

def _in(l, bb): return any(bb[0] <= p[0] <= bb[2] and bb[1] <= p[1] <= bb[3] for p in l)
def lines(key, bb): return [l for l in OSM.get(key, []) if _in(l, bb)]                      # 折线（路 / 河 / 铁路）
def polys(key, bb): return [rings for rings in OSM.get(key, []) if _in(rings[0], bb)]       # 面（每项 = 一圈外环 + 若干内环）
def path(ls, close=False):
    return ''.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in map(lambda c: T.P(*c), l)) + ('Z' if close else '') for l in ls)
def ppath(ps): return ''.join(path(rings, True) for rings in ps)

def basemap(bb):
    g = f'<rect width="{W}" height="{H}" fill="{PAL["land"]}"/>'
    dark = PAL['dark']
    greens = ''.join(ppath(polys(k, bb)) for k in ('grass', 'wood', 'park'))
    g += f'<path d="{greens}" fill="{PAL["park"]}" fill-rule="evenodd"/>'
    sea = ppath(polys('ocean', bb))
    g += f'<path d="{sea}" fill="{PAL["sea"]}" fill-rule="evenodd"/>'
    if PAL['shells']:   # 纸雕：从岸边往海里，一层比一层深；每层压一道软影
        n = len(PAL['shells'])
        for i, c in enumerate(PAL['shells']):
            wd = (n - i) * 2 * 17
            g += f'<g clip-path="url(#seaclip)"><path d="{sea}" fill="none" stroke="#06302F" stroke-opacity=".18" stroke-width="{wd + 5}" stroke-linejoin="round" filter="url(#bl6)" transform="translate(2 4)"/><path d="{sea}" fill="none" stroke="{c}" stroke-width="{wd}" stroke-linejoin="round"/></g>'
    g += f'<path d="{ppath(polys("water", bb))}" fill="{PAL["river"]}" fill-rule="evenodd"/>'
    g += f'<path d="{path(lines("river", bb))}" fill="none" stroke="{PAL["river"]}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'
    g += f'<path d="{path(lines("rail", bb))}" fill="none" stroke="{PAL["rail"]}" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="7 5"/>'
    # 道路：先画细的小路，再叠有描边的干道（描边让干道在公园 / 水边也分明）
    g += f'<path d="{path(lines("r", bb))}" fill="none" stroke="{PAL["minor"]}" stroke-opacity="{PAL["minor_op"]}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>'
    for k, w in (('s', 3.4), ('p', 4.6), ('t', 5.6), ('m', 7.0)):
        d = path(lines(k, bb))
        g += f'<path d="{d}" fill="none" stroke="{PAL["casing"]}" stroke-width="{w + 2.2}" stroke-linecap="round" stroke-linejoin="round"/>'
        g += f'<path d="{d}" fill="none" stroke="{PAL["road"]}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    # 海岸线 + 贴岸的一圈浅色水晕
    g += f'<path d="{sea}" fill="none" stroke="#fff" stroke-opacity="{.10 if dark else .55}" stroke-width="10" stroke-linejoin="round" clip-path="url(#seaclip)"/>'
    g += f'<path d="{sea}" fill="none" stroke="{PAL["coast"]}" stroke-width="2.2" stroke-linejoin="round"/>'
    # 墨尔本所有网球场：很小的赤土色点（真实 OSM 数据）；有球局的球场另有大钉
    cs = []
    for rings in polys('pitch', bb):
        xs = [T.P(*c) for c in rings[0]]; cx = sum(p[0] for p in xs) / len(xs); cy = sum(p[1] for p in xs) / len(xs)
        if 0 < cx < W and 0 < cy < H: cs.append(f'M{cx - 2.6:.1f} {cy:.1f}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0')
    g += f'<path d="{"".join(cs)}" fill="{PAL["court"]}" fill-opacity=".55"/>'
    return g, sea

def svg(skin='paper'):
    global PAL
    PAL = dict(SKINS[skin]); dark = PAL['dark']
    vs, total_games = data(); near, far = outliers(vs)
    if total_games > 40: near = by_suburb(near)
    T.fit([(v['lng'], v['lat']) for v in near], box=BOX, pad=.07); KX = T.FIT[2]
    bb = view_bbox(); spots = sum(v['s'] for v in vs); P_ = T.P
    land, sea = basemap(bb); BAYC = PAL['coast'] if dark else '#DDEFEA'
    b = f'<defs><clipPath id="seaclip"><path d="{sea}"/></clipPath></defs>' + land
    pins = cluster(near, mind=38)
    top = max(pins, key=lambda p: p['s']); top['top'] = True
    blocked = [(0, 0, W, 520), (0, FOOT[1] - 30, W, H)]
    rad = lambda p: 44 if p.get('top') else 16 + min(p['s'], 5) * 2.6
    info = lambda p: f'{p["g"]} 局 · 缺 {p["s"]} 位'
    nm = lambda p: short(p['names'][0], 17, 210, True) + (f' 等 {len(p["names"])} 处' if len(p['names']) > 1 else '')
    tw = lambda p: max(text_w(nm(p), 17, True), text_w(info(p), 14)) + 22
    lab = place_labels(pins, tw, blocked, bounds=(24, 530, 1056, 1190), rad=rad, h=46)
    taken = [(p['x'] - 64, p['y'] - 56, p['x'] + 64, p['y'] + 56) for p in pins] + blocked + [(r[0], r[1], r[0] + tw(pins[i]), r[1] + 46) for i, r in lab.items()]
    # 区名：真实郊区，只放不压东西的
    for n, cl, lng, lat in OSM['places']:
        x, y = P_(lng, lat); t = n.upper(); w = len(t) * 11 + 10; r = (x - w / 2, y - 14, x + w / 2, y + 6); city = cl == 'city'
        if 36 < r[0] and r[2] < W - 36 and 540 < r[1] and r[3] < FOOT[1] - 40 and not any(overlap(r, q) for q in taken) and (city or len(t) <= 14):
            taken.append((r[0] - 14, r[1] - 8, r[2] + 14, r[3] + 8))
            b += f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="{700 if city else 500}" font-size="{15 if city else 12.5}" letter-spacing="{6 if city else 4}" fill="{PAL["suburb"]}" opacity="{.62 if city else .38}">{esc(t)}</text>'
    b += f'<text x="150" y="{FOOT[1] - 56}" font-family="{SERIF}" font-style="italic" font-size="20" letter-spacing="7" fill="{BAYC}" transform="rotate(-14 150 {FOOT[1] - 56})">Port Phillip Bay</text>'
    # 热度光晕（topo）：空位越多圈越大，同心细环
    if dark:
        for p in pins:
            for k in range(1, 4):
                rr = (16 + p['s'] * 3.2) * k * .8
                b += f'<circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="{rr:.0f}" fill="none" stroke="{C["lime"]}" stroke-opacity="{.5 - k * .12:.2f}" stroke-width="1.6"/>'
            b += f'<circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="{(16 + p["s"] * 3.2) * 1.5:.0f}" fill="{C["lime"]}" opacity=".10" filter="url(#bl14)"/>'
    # 钉子
    for i, p in enumerate(pins):
        r = 36 if p.get('top') else rad(p)
        b += f'<ellipse cx="{p["x"] + 3:.0f}" cy="{p["y"] + r * .9:.0f}" rx="{r * .9:.0f}" ry="{r * .26:.0f}" fill="#3A2A12" opacity=".3" filter="url(#bl6)"/>'
        if p.get('top'): b += f'<circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="{r * 1.9:.0f}" fill="{C["lime"]}" opacity=".35" filter="url(#bl14)"/>'
        b += ball(f'p{i}', round(p['x']), round(p['y']), r)
        if p['g'] > 1:
            cx, cy = p['x'] + r * .78, p['y'] - r * .78
            b += f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="13" fill="{PAL["ink"]}" stroke="{PAL["paper"]}" stroke-width="2.5"/><text x="{cx:.0f}" y="{cy + 5:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="14" fill="{C["lime"]}">{p["g"]}</text>'
    # 标签：奶白小卡片（盖住下面的路，读起来干净）
    for i, p in enumerate(pins):
        if i not in lab: continue
        x0, y0, anc, lx = lab[i]; w = tw(p)
        qx, qy = min(max(p['x'], x0), x0 + w), min(max(p['y'], y0), y0 + 44)      # 卡片上离钉最近的点
        if math.hypot(qx - p['x'], qy - p['y']) > rad(p) + 6:
            d = math.hypot(qx - p['x'], qy - p['y']); ux, uy = (qx - p['x']) / d, (qy - p['y']) / d
            b += f'<line x1="{p["x"] + ux * rad(p):.0f}" y1="{p["y"] + uy * rad(p):.0f}" x2="{qx:.0f}" y2="{qy:.0f}" stroke="{PAL["ink"]}" stroke-opacity=".5" stroke-width="1.6"/>'
        b += f'<rect x="{x0:.0f}" y="{y0:.0f}" width="{w:.0f}" height="44" rx="12" fill="{PAL["card"]}" fill-opacity="{PAL["card_op"]}" stroke="{PAL["ink"]}" stroke-opacity=".16"/>'
        b += f'<text x="{x0 + 11:.0f}" y="{y0 + 19:.0f}" font-family="{SANS}" font-weight="700" font-size="17" fill="{PAL["name"]}">{esc(nm(p))}</text><text x="{x0 + 11:.0f}" y="{y0 + 37:.0f}" font-family="{SANS}" font-size="14" fill="{PAL["info"]}">{info(p)}</text>'
    for e in edge_arrows(far, box=BOX):
        b += f'<text x="{e["x"]:.0f}" y="{e["y"]:.0f}" text-anchor="{e["anc"]}" font-family="{SANS}" font-weight="700" font-size="17" fill="{PAL["info"]}" paint-order="stroke" stroke="{PAL["paper"]}" stroke-width="5">{e["arrow"]} {esc(e["name"])} {e["g"]} 局</text>'
    # 批注：空位最多的地方（细环 + 虚线箭头，不压钉和标签）
    tx, ty = top['x'], top['y']; rr = 36 * 1.9
    b += f'<circle cx="{tx:.0f}" cy="{ty:.0f}" r="{rr:.0f}" fill="none" stroke="{PAL["clay"]}" stroke-width="2.6" stroke-dasharray="3 7" stroke-linecap="round"/>'
    nx, ny = 64, 596
    b += f'<path d="M{nx + 190} {ny + 14} C {nx + 270} {ny + 30}, {tx - rr - 70:.0f} {ty - rr - 20:.0f}, {tx - rr * .72:.0f} {ty - rr * .72:.0f}" fill="none" stroke="{PAL["clay"]}" stroke-width="2.2" stroke-dasharray="5 7" stroke-linecap="round"/><text x="{nx}" y="{ny}" font-family="{SERIF}" font-weight="700" font-size="27" fill="{PAL["clay"]}">这里明天最热闹。</text>'
    # 比例尺 + 指北
    km5 = 5 / (111.32 * COS) * KX
    b += f'<g opacity=".7"><path d="M{W - 70 - km5:.0f} {FOOT[1] - 34} v-9 h{km5:.0f} v9" fill="none" stroke="{PAL["ink"]}" stroke-width="2"/><text x="{W - 70 - km5 / 2:.0f}" y="{FOOT[1] - 52}" text-anchor="middle" font-family="{SANS}" font-size="14" fill="{PAL["ink"]}">5 km</text></g>'
    b += f'<g transform="translate({W - 74} 598)" opacity=".72"><circle r="24" fill="{PAL["paper"]}" fill-opacity=".85" stroke="{PAL["ink"]}" stroke-width="1.4"/><path d="M0 -17 L5.5 3 L0 0 L-5.5 3Z" fill="{PAL["ink"]}"/><text y="-30" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="15" fill="{PAL["ink"]}">N</text></g>'
    # 顶部渐隐 + 标题
    b += f'<defs><linearGradient id="fadeT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{PAL["paper"]}"/><stop offset=".62" stop-color="{PAL["paper"]}"/><stop offset="1" stop-color="{PAL["paper"]}" stop-opacity="0"/></linearGradient></defs><rect width="{W}" height="520" fill="url(#fadeT)"/>'
    b += footer.top_lockup(color=PAL['ink'], y=86) + demo_badge(ink=PAL['ink'])
    b += f'<text x="84" y="170" font-family="{SANS}" font-size="16" font-weight="500" letter-spacing="9" fill="{PAL["clay"]}">TREASURE MAP · NO.{ISSUE}</text>'
    b += headline(['明天，墨尔本', f'有 <tspan id="hn" font-size="104">{spots}</tspan> 个空位。'], x=80, y=272, size=76, lh=108, colors=(PAL['ink'], PAL['clay']), ls=3)
    # 信息条：日期 / 局数 / 球场 / 天气，四颗小胶囊
    chips = [DATE_ZH.replace(' · ', ' ', 1), f'{total_games} 局在找人', f'{len(vs)} 个球场'] + ([] if SNAP else [WEATHER.split(' · ')[0]])
    x = 84
    for c in chips:
        w = text_w(c, 21) + 34
        b += f'<rect x="{x:.0f}" y="414" width="{w:.0f}" height="46" rx="23" fill="none" stroke="{PAL["ink"]}" stroke-opacity=".28" stroke-width="1.6"/><text x="{x + w / 2:.0f}" y="445" text-anchor="middle" font-family="{SANS}" font-size="21" fill="{PAL["ink"]}">{esc(c)}</text>'
        x += w + 12
    b += footer_card()
    b += f'<text x="{W / 2:.0f}" y="1418" text-anchor="middle" font-family="{SANS}" font-size="12.5" letter-spacing=".6" fill="{PAL["ink"]}" opacity=".5">底图 © OpenStreetMap contributors · 球场位置示意{"" if SNAP else " · 示意数据"}</text>'
    b += grain(.10, light=True)
    return page(b, bg=PAL['paper'], size='3:4')

def footer_card():
    """悬浮奶白页脚卡：左 logo + 字标，中间细线，右边「往后翻」+ 搜索提示（替代原来的深绿弧形底栏）。"""
    x0, y0, x1, y1 = FOOT; cy = (y0 + y1) / 2
    o = f'<rect x="{x0}" y="{y0 + 10}" width="{x1 - x0}" height="{y1 - y0}" rx="38" fill="#3A2A12" opacity=".22" filter="url(#bl14)"/>'
    fc = PAL['card']; fink = PAL['ink']; pill, pilltx = (PAL['ink'], C['lime']) if not PAL['dark'] else (C['lime'], '#0A3426')
    o += f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" rx="38" fill="{fc if PAL["dark"] else "#FBF6EA"}" stroke="{PAL["ink"]}" stroke-opacity=".10" stroke-width="1.5"/>'
    o += f'<g transform="translate(112 {cy - 8})"><circle cx="-6" cy="-12" r="17" fill="{C["lime"]}"/><circle cx="14" cy="10" r="11" fill="{C["lime"]}" stroke="{fc if PAL["dark"] else "#FBF6EA"}" stroke-width="3.5"/></g>'
    o += f'<text x="160" y="{cy + 4}" font-family="{SANS}" font-weight="700" font-size="44" letter-spacing="12" fill="{PAL["ink"]}">南伴球</text>'
    o += f'<text x="162" y="{cy + 38}" font-family="{SANS}" font-weight="500" font-size="12.5" letter-spacing="4" fill="{PAL["ink"]}" opacity=".5">NANBANQIU · MELBOURNE</text>'
    o += f'<line x1="470" y1="{y0 + 34}" x2="470" y2="{y1 - 34}" stroke="{PAL["ink"]}" stroke-opacity=".18" stroke-width="1.5"/>'
    o += f'<text x="504" y="{y0 + 66}" font-family="{SANS}" font-weight="700" font-size="25" fill="{PAL["ink"]}">想去哪一局，往后翻。</text>'
    o += f'<text x="504" y="{y0 + 98}" font-family="{SANS}" font-size="18" fill="{PAL["ink"]}" opacity=".62">几点开打 · 什么水平 · 球局码，都在下一页</text>'
    o += f'<rect x="504" y="{y0 + 112}" width="214" height="38" rx="19" fill="{pill}"/><text x="611" y="{y0 + 137}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="18" letter-spacing="1" fill="{pilltx}">搜索「南伴球」</text>'
    o += f'<text x="736" y="{y0 + 137}" font-family="{SANS}" font-size="18" fill="{PAL["ink"]}" opacity=".6">nanbanqiu.app</text>'
    return o

html = svg
def EXPECT():
    vs, n = data(); return [f'{sum(v["s"] for v in vs)}个空位', f'{n}局在找人']
def HEADLINE():
    vs, n = data(); return (str(sum(v['s'] for v in vs)), '#hn')
