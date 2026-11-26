import json, os, ast, re
from lib import *
import footer
from footer_qr import qr_svg

META = dict(
    id=261, slug='map-ping', title='附近有局', lines=['附近有局，', '随时开打。'],
    style=['信息图', '地图', '红土'], tone='亮色', demo=True,
    concept='真实的墨尔本地图（OSM）：红土色底、奶油色道路和海湾，球场是一颗颗荧光球，涟漪此起彼伏；标题句号是一颗球，只标一处「周六 08:00 · 缺 2 位」',
    use='讲「地图找附近球局」；每日球局推广图 S14 热度地形的宣传版',
)
HERE = os.path.dirname(os.path.abspath(__file__))
OSM = json.load(open(os.path.join(HERE, '..', 'digest', 'osm_melb.json'), encoding='utf-8'))
_src = open(os.path.join(HERE, '..', 'digest', 'treasure.py'), encoding='utf-8').read()
DEMO = ast.literal_eval(re.search(r'DEMO = (\[.*?\])\n', _src, re.S).group(1))  # (名, 区, lng, lat, 局数, 空位)
COS = math.cos(math.radians(37.87))
BY0, BY1 = 404, 1112                           # 地图带（通栏，左右出血）
CX, CY = 540, (BY0 + BY1) / 2
K, LNG_C, LAT_C = 3000, 145.075, -37.846
CLAY, CREAM, DEEP, LIME = '#C95F36', '#F4E7D0', '#0B3B2A', '#C6EA3D'
def P(lng, lat): return (CX + (lng - LNG_C) * K, CY + (LAT_C - lat) * K / COS)
def poly(rings): return ' '.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in map(lambda c: P(*c), r)) + 'Z' for r in rings)
def pth(k): return ''.join(poly(p) for p in OSM.get(k, []))
def lin(k): return ''.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in map(lambda c: P(*c), l)) for l in OSM.get(k, []))

def svg():
    random.seed(7)
    roads = [('n', .6, .3), ('r', .8, .32), ('s', 1.3, .6), ('p', 1.9, .78), ('t', 2.4, .9), ('m', 3.0, .95)]
    m = f'<clipPath id="band"><rect x="0" y="{BY0}" width="{W}" height="{BY1-BY0}"/></clipPath><g clip-path="url(#band)">'
    m += f'<rect x="0" y="{BY0}" width="{W}" height="{BY1-BY0}" fill="{CLAY}"/>'
    m += ''.join(f'<path d="{pth(k)}" fill="#BE5530" fill-rule="evenodd"/>' for k in ('grass', 'wood', 'park'))
    m += f'<path d="{pth("ocean")}" fill="{CREAM}" fill-rule="evenodd"/><path d="{pth("water")}" fill="{CREAM}" fill-rule="evenodd"/>'
    m += f'<path d="{lin("river")}" stroke="{CREAM}" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
    m += f'<path d="{lin("rail")}" fill="none" stroke="#FFE9D0" stroke-opacity=".28" stroke-width=".8" stroke-dasharray="6 4"/>'
    for k, w, o in roads: m += f'<path d="{lin(k)}" fill="none" stroke="#FFE9D0" stroke-opacity="{o}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    # 球场（按空位排序，最热的最后画在上层）
    pins = []
    for nm, sb, lng, lat, gm, sp in sorted(DEMO, key=lambda v: v[5]):
        x, y = P(lng, lat)
        if 60 < x < W - 60 and BY0 + 50 < y < BY1 - 50: pins.append((x, y, sp, nm))
    hot = max(pins, key=lambda p: p[2]); out = ''
    for i, (x, y, sp, nm) in enumerate(pins):
        r = 8 + sp * 1.8; t = random.random()
        for j in range(2):
            u = (t + j / 2) % 1
            out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*(1.25+u*3.6):.0f}" fill="none" stroke="{CREAM}" stroke-opacity="{.95*(1-u)**1.0:.2f}" stroke-width="{3.2-u*1.4:.1f}"/>'
        out += ball(f'v{i}', round(x), round(y), r, -22)
    m += out
    # 区名小字（避开球场和彼此）
    taken = [(x - 70, y - 40, x + 70, y + 40) for x, y, *_ in pins]; lab = ''
    for nm, cl, lng, lat in OSM['places']:
        if nm.upper() not in ('MELBOURNE', 'ST KILDA', 'RICHMOND', 'BRIGHTON', 'BOX HILL', 'GLEN WAVERLEY', 'FOOTSCRAY', 'NORTHCOTE', 'CAULFIELD', 'DONCASTER', 'CLAYTON', 'BRUNSWICK', 'PRAHRAN', 'HAWTHORN', 'CAMBERWELL', 'MALVERN', 'FITZROY', 'COBURG', 'MORDIALLOC', 'WILLIAMSTOWN'): continue
        x, y = P(lng, lat); t = nm.upper(); w = len(t) * 12 + 8; rc = (x - w / 2, y - 14, x + w / 2, y + 6)
        if 70 < rc[0] and rc[2] < W - 70 and BY0 + 30 < rc[1] and rc[3] < BY1 - 36 and not any(not (rc[2] < a[0] or rc[0] > a[2] or rc[3] < a[1] or rc[1] > a[3]) for a in taken):
            taken.append((rc[0] - 24, rc[1] - 10, rc[2] + 24, rc[3] + 10))
            lab += f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="13" letter-spacing="5" fill="{DEEP}" opacity=".62">{esc(t)}</text>'
    m += lab
    m += f'<text x="124" y="1040" text-anchor="middle" font-family="{SERIF}" font-style="italic" font-size="16" letter-spacing="5" fill="{DEEP}" opacity=".55">PORT PHILLIP<tspan x="124" dy="24">BAY</tspan></text>'
    # 唯一的标注：最热的那一处
    hx, hy = hot[0], hot[1]; cw, chh = 268, 52
    cx0 = min(max(hx + 40, 70), W - 70 - cw); cy0 = hy - 98
    m += f'<path d="M{hx+14:.0f} {hy-14:.0f} L{cx0+24:.0f} {cy0+chh:.0f}" stroke="{DEEP}" stroke-width="1.8" fill="none"/>'
    m += f'<rect x="{cx0:.0f}" y="{cy0:.0f}" width="{cw}" height="{chh}" rx="{chh/2}" fill="{DEEP}"/><circle cx="{cx0+26:.0f}" cy="{cy0+chh/2:.0f}" r="7" fill="{LIME}"/>'
    m += f'<text x="{cx0+44:.0f}" y="{cy0+33:.0f}" font-family="{SANS}" font-weight="700" font-size="21" letter-spacing="1" fill="{CREAM}">周六 08:00 · 缺 2 位</text></g>'
    # 标题：第二行末尾的句号是一颗球
    ls, fs = 3, 92; endx = 80 + 4 * (fs + ls) - ls
    head = (f'<text x="80" y="214" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="{ls}" fill="{CREAM}">附近有局<tspan>，</tspan></text>'
            f'<text x="80" y="318" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="{ls}" fill="{DEEP}">随时开打</text>'
            + ball('dot', round(endx + 30), 318 - 14, 15, -22))
    qs = 116; qx = 578; qy = 1160; ty = qy + qs + 30
    ribbon = f'<g>{qr_svg(qx, qy, qs, ink="#FFE9D0", hole=None)}<circle cx="{qx+6}" cy="{ty-5.5}" r="6" fill="{LIME}" stroke="#FFE9D0" stroke-opacity=".6" stroke-width="1.2"/><text x="{qx+19}" y="{ty}" textLength="{qs-19}" lengthAdjust="spacing" font-family="{SANS}" font-weight="600" font-size="15.5" fill="#FFE9D0">扫码加入球局</text></g>'
    cap = f'<text x="80" y="{BY1+36}" font-family="{SANS}" font-weight="600" font-size="14" letter-spacing="5" fill="#FFE9D0" opacity=".85">MELBOURNE · 37.8136° S 144.9631° E</text>'
    body = f'''<rect width="{W}" height="{H}" fill="{CLAY}"/>{m}
{footer.top_lockup(color=CREAM)}{head}{cap}{ribbon}
<g transform="translate(-80 0)">{footer.mark(1226, CREAM, ring=CLAY, dots=LIME)}</g>
<text x="1000" y="{BY1+36}" text-anchor="end" font-family="{SANS}" font-size="12" fill="#FFE9D0" opacity=".5">© OpenStreetMap contributors</text>{grain(.10, light=True)}'''
    return page(body, bg=CLAY)

def esc(s): return str(s).replace('&', '&amp;').replace('<', '&lt;')
