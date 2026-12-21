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
MG = 72
BAR_Y = 1318                           # 底栏顶边（中间）
BOX = (MG, 470, W - MG, 1250)           # 球场钉的取景框（上面是标题，下面是页脚卡）
SKINS = {
    # 层叠纸雕：奶白纸 + 海湾一层层浅→深的纸片
    'paper': dict(land='#F4EEE0', park='#DCE5C6', sea='#CFE3E1', coast='#6FA3A6', river='#A9CBCD', rail='#BDB29B', minor='#E9E1CF', minor_op=.7, road='#FFFFFF', casing='#DDD3BC',
                  ink='#0B3B2A', clay='#C95F36', paper='#F4EEE0', court='#D98A5F', name='#0B3B2A', suburb='#0B3B2A', card='#FBF6EA', card_op=.94, info='#C95F36', dark=False,
                  shells=()),
    # 热度地形：深绿夜图，空位越多光晕越大
    'topo': dict(land='#0C3F2E', park='#10533B', sea='#061F17', coast='#5FB79A', river='#1B6A53', rail='#2E7A5C', minor='#1C5C46', minor_op=.9, road='#25705A', casing='#0B3A2A',
                 ink='#E9F4D8', clay='#C8F23A', paper='#082E21', court='#C8F23A', name='#F7EBD6', suburb='#E9F4D8', card='#0A3426', card_op=.92, info='#C8F23A', dark=True, shells=()),
}
PAL = dict(SKINS['paper'])

YARRA = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'yarra_main.json')))   # 只留 Yarra 主河道（由 osm_melb.json 的河线按最短路连出）

# make_map.py（任意数据出图）改这几项；默认值 = 每周球局海报原样
KEEP = (T.CBD,)            # 取景时一定要装进画面的点
FAR = .30                  # 离中位点多远（度）算「远处」，改成边缘箭头
END = None                 # 结束日期，默认开始日 + 6 天
TITLE = '本周，墨尔本附近'
RIVERS = [YARRA]
RIVER_W = 10
LOADER = None              # LOADER(bbox) -> (底图 dict, 河线列表)：按画面范围现取底图
UNLABELED = []             # 只画了钉、没放下名字的球场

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
    g += f'<path d="{path(RIVERS)}" fill="none" stroke="{PAL["river"]}" stroke-width="{RIVER_W:.1f}" stroke-linecap="round" stroke-linejoin="round"/>'
    g += f'<path d="{path(lines("rail", bb))}" fill="none" stroke="{PAL["rail"]}" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="7 5"/>'
    # 海报化：只留两级干道，细、淡、无描边；不画小路 / 铁路 / 球场小点
    for k, w, op in (('t', 2.2, .55), ('m', 3.6, .9)):
        g += f'<path d="{path(lines(k, bb))}" fill="none" stroke="{PAL["road"]}" stroke-opacity="{op}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    # 海岸线 + 贴岸的一圈浅色水晕
    g += f'<path d="{sea}" fill="none" stroke="#fff" stroke-opacity="{.10 if dark else 0}" stroke-width="10" stroke-linejoin="round" clip-path="url(#seaclip)"/>'
    g += f'<path d="{sea}" fill="none" stroke="{PAL["coast"]}" stroke-width="{2.2 if dark else 2.6}" stroke-linejoin="round"/>'
    return g, sea

def mark_top(pins):
    """缺位最多的钉画大；并列第一就都不放大（别看起来像在主推某一个）。"""
    best = max(p['s'] for p in pins)
    lead = [p for p in pins if p['s'] == best]
    if len(lead) == 1: lead[0]['top'] = True

def svg(skin='paper'):
    global PAL, OSM, RIVERS
    PAL = dict(SKINS[skin]); dark = PAL['dark']
    vs, total_games = data(); near, far = outliers(vs, FAR)
    if total_games > 40: near = by_suburb(near)
    T.fit([(v['lng'], v['lat']) for v in near], box=BOX, pad=.05, keep=KEEP); KX = T.FIT[2]
    bb = view_bbox()
    if LOADER: OSM, RIVERS = LOADER(bb)
    spots = sum(v['s'] for v in vs)
    land, sea = basemap(bb)
    b = f'<defs><clipPath id="seaclip"><path d="{sea}"/></clipPath></defs>' + land
    pins = cluster(near, mind=34)
    mark_top(pins)
    blocked = [(0, 0, W, 450), (0, BAR_Y - 40, W, H)]
    rad = lambda p: 25 if p.get('top') else 12 + min(p['s'], 5) * 2.2
    info = lambda p: f'{p["g"]} 局' + (f' · 缺 {p["s"]} 位' if p['s'] else '')
    nm = lambda p: short(p['names'][0], 22, 320, True) + (f' 等 {len(p["names"])} 处' if len(p['names']) > 1 else '')
    tw = lambda p: max(text_w(nm(p), 22, True), text_w(info(p), 16)) + 6
    lab = place_labels(pins, tw, blocked, bounds=(MG, 450, W - MG, BAR_Y - 40), rad=rad, h=50)
    UNLABELED[:] = [n for i, p in enumerate(pins) if i not in lab for n in p['names']]
    # 热度光晕（topo）
    if dark:
        for p in pins:
            for k in range(1, 4):
                b += f'<circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="{(14 + p["s"] * 3) * k * .8:.0f}" fill="none" stroke="{C["lime"]}" stroke-opacity="{.5 - k * .12:.2f}" stroke-width="1.4"/>'
            b += f'<circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="{(14 + p["s"] * 3) * 1.5:.0f}" fill="{C["lime"]}" opacity=".10" filter="url(#bl14)"/>'
    # 球钉：小而精，淡淡落影；多局的钉右上角一个小数字
    for i, p in enumerate(pins):
        r = rad(p)
        b += f'<ellipse cx="{p["x"] + 2:.0f}" cy="{p["y"] + r * .92:.0f}" rx="{r * .85:.0f}" ry="{r * .22:.0f}" fill="#3A2A12" opacity=".26" filter="url(#bl6)"/>'
        b += ball(f'p{i}', round(p['x']), round(p['y']), r)
        if p['g'] > 1:
            cx, cy = p['x'] + r * .8, p['y'] - r * .8
            b += f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="10.5" fill="{PAL["ink"] if not dark else C["lime"]}" stroke="{PAL["paper"]}" stroke-width="2"/><text x="{cx:.0f}" y="{cy + 4:.5f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="12" fill="{C["lime"] if not dark else "#0A3426"}">{p["g"]}</text>'
    # 标签：无框，纸色描边托底（paint-order），球场名 + 一行小字
    halo = PAL['paper']
    for i, p in enumerate(pins):
        if i not in lab: continue
        x0, y0, anc, lx = lab[i]
        b += (f'<text x="{x0:.0f}" y="{y0 + 19:.0f}" font-family="{SANS}" font-weight="700" font-size="22" fill="{PAL["name"]}" paint-order="stroke" stroke="{halo}" stroke-width="4.5" stroke-linejoin="round">{esc(nm(p))}</text>'
              f'<text x="{x0:.0f}" y="{y0 + 42:.0f}" font-family="{SANS}" font-size="16" fill="{PAL["info"]}" paint-order="stroke" stroke="{halo}" stroke-width="4" stroke-linejoin="round">{info(p)}</text>')
    for e in edge_arrows(far, box=BOX):
        b += f'<text x="{e["x"]:.0f}" y="{e["y"]:.0f}" text-anchor="{e["anc"]}" font-family="{SANS}" font-weight="700" font-size="15" fill="{PAL["info"]}" paint-order="stroke" stroke="{PAL["paper"]}" stroke-width="5">{e["arrow"]} {esc(e["name"])} {e["g"]} 局</text>'
    # 比例尺（很小）+ 底图来源（极淡）
    km5 = 5 / (111.32 * COS) * KX
    b += f'<g opacity=".55"><path d="M{W - MG - km5:.0f} {BAR_Y - 36} v-7 h{km5:.0f} v7" fill="none" stroke="{PAL["ink"]}" stroke-width="1.5"/><text x="{W - MG - km5 / 2:.0f}" y="{BAR_Y - 50}" text-anchor="middle" font-family="{SANS}" font-size="16" letter-spacing="1" fill="{PAL["ink"]}">5 KM</text></g>'
    b += f'<text x="{MG}" y="{BAR_Y - 30}" font-family="{SANS}" font-size="14" letter-spacing=".5" fill="{PAL["ink"]}" opacity=".55">© OpenStreetMap contributors{"" if SNAP else " · 示意数据"}</text>'
    # 顶部：纸色渐隐托住标题
    b += f'<defs><linearGradient id="fadeT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{PAL["paper"]}"/><stop offset=".7" stop-color="{PAL["paper"]}"/><stop offset="1" stop-color="{PAL["paper"]}" stop-opacity="0"/></linearGradient></defs><rect width="{W}" height="470" fill="url(#fadeT)"/>'
    if not SNAP: b += demo_badge(ink=PAL['ink'])
    # 标题：一个字号（衬线），只有数字用强调色；上面一行小日期，下面一行小说明
    e = END or TOMORROW + datetime.timedelta(days=6)
    day = lambda d: f'{d.month}月{d.day}日 周{WD[d.weekday()]}'
    date = day(TOMORROW) if e == TOMORROW else f'{day(TOMORROW)}　—　{day(e)}'
    b += f'<text x="{MG + 2}" y="152" font-family="{SANS}" font-size="27" font-weight="500" letter-spacing="4" fill="{PAL["ink"]}" opacity=".6">{esc(date)}</text>'
    b += f'<rect x="{MG + 4.5}" y="176" width="36" height="2.5" fill="{PAL["clay"]}"/>'
    b += (f'<text x="{MG}" y="268" font-family="{SERIF}" font-weight="700" font-size="66" letter-spacing="3" fill="{PAL["ink"]}">{esc(TITLE)}</text>'
          f'<text x="{MG + 2}" y="350" font-family="{SERIF}" font-weight="700" font-size="66" letter-spacing="3" fill="{PAL["ink"]}">有 <tspan id="hn" fill="{PAL["clay"]}">{total_games}</tspan> 场球局。</text>')
    b += f'<text x="{MG + 11.5}" y="404" font-family="{SANS}" font-size="28" letter-spacing="3" fill="{PAL["ink"]}" opacity=".7">分布在 {len(vs)} 个球场</text>'
    b += grain(.08, light=True)
    b += bar()
    return page(b, bg=PAL['paper'], size='3:4')

def bar():
    """窄弧线底栏：深色，只有 logo + 字标，下面贴一行极细的网址。顶边是很浅的弧（两侧只比中间低 12px）。"""
    y = BAR_Y; fill = '#0B3B2A' if not PAL['dark'] else '#04170F'; cy = y + (H - y) / 2 - 3
    o = f'<path d="M0 {y + 12} Q{W / 2} {y - 12} {W} {y + 12} L{W} {H} L0 {H} Z" fill="{fill}"/>'
    o += f'<g transform="translate({W / 2 - 65} {cy - 8})"><circle cx="0" cy="-4" r="10" fill="{C["lime"]}"/><circle cx="14" cy="9" r="6.5" fill="{C["lime"]}" stroke="{fill}" stroke-width="2"/></g>'
    o += f'<text x="{W / 2 - 35}" y="{cy + 2}" font-family="{SANS}" font-weight="700" font-size="30" letter-spacing="9" fill="#F4EEE0">南伴球</text>'
    o += f'<text x="{W / 2 + 3}" y="{cy + 34}" text-anchor="middle" font-family="{SANS}" font-weight="300" font-size="18" letter-spacing="6" fill="#F4EEE0" opacity=".48">www.nanbanqiu.app</text>'
    return o

html = svg
def EXPECT():
    vs, n = data(); return ['本周墨尔本附近', f'{n}场球局', f'{len(vs)}个球场']
def HEADLINE():
    vs, n = data(); return (str(n), '#hn')
