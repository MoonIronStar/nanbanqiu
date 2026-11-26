import json, os, ast, re
from lib import *
import footer

META = dict(
    id=261, slug='map-ping', title='地图上闪着的', lines=['地图上闪着的，', '都是球局。'],
    style=['信息图', '地图', '热度地形'], tone='深色', demo=True,
    concept='真实的墨尔本夜图铺满画面、边缘羽化进深绿背景，每个有球局的球场像灯一样一圈圈闪，空位越多光越亮',
    use='讲「地图找附近球局」；每日球局推广图 S14 热度地形的宣传版',
)
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = json.load(open(os.path.join(HERE, '..', 'digest', 'base_melb.json')))
_src = open(os.path.join(HERE, '..', 'digest', 'treasure.py'), encoding='utf-8').read()
DEMO = ast.literal_eval(re.search(r'DEMO = (\[.*?\])\n', _src, re.S).group(1))  # (名, 区, lng, lat, 局数, 空位)
COS = math.cos(math.radians(37.87))
CX, CY = 540, 790                              # 地图中心
K, LNG_C, LAT_C = 2700, 145.075, -37.845       # 像素/经度；中心对应的经纬度
def P(lng, lat): return (CX + (lng - LNG_C) * K, CY + (LAT_C - lat) * K / COS)
def sm(pts, close=False):
    d = f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i-1, 0)], pts[i], pts[i+1], pts[min(i+2, len(pts)-1)]
        d += f' C{p1[0]+(p2[0]-p0[0])/6:.1f} {p1[1]+(p2[1]-p0[1])/6:.1f} {p2[0]-(p3[0]-p1[0])/6:.1f} {p2[1]-(p3[1]-p1[1])/6:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return d + (' Z' if close else '')
def pl(l): return [P(*p) for p in l]
def vis(l): return [p for p in l if abs(P(*p)[0] - CX) < 700 and abs(P(*p)[1] - CY) < 520]

def svg():
    random.seed(261)
    L = C['lime']
    land = ''.join(f'<path d="{sm(pl(r), True)}" fill="url(#land)"/>' for r in BASE['land'])
    coast = ''.join(f'<path d="{sm(pl(r), True)}" fill="none" stroke="#D9FBE6" stroke-opacity=".7" stroke-width="2" stroke-linejoin="round"/>' for r in BASE['land'])
    depth = ''.join(f'<path d="{sm(pl(l))}" fill="none" stroke="#8FE0B4" stroke-opacity="{.18-i*.03:.2f}" stroke-width="1.2"/>' for i, ls in enumerate(BASE['depth']) for l in ls if len(l) > 3)
    burbs = ''.join(f'<path d="{sm(pl(vis(l)))}" fill="none"/>' for l in BASE['burbs'] if len(vis(l)) > 2)
    river = sm(pl(vis(BASE['yarra'])))
    g = BASE['cbd']; x0, x1 = P(g['ns'][0], 0)[0], P(g['ns'][-1], 0)[0]; y0, y1 = P(0, g['ew'][0])[1], P(0, g['ew'][-1])[1]
    grid = ''.join(f'M{x0:.1f} {P(0,la)[1]:.1f}H{x1:.1f}' for la in g['ew']) + ''.join(f'M{P(lo,0)[0]:.1f} {y0:.1f}V{y1:.1f}' for lo in g['ns'])
    mapl = (f'<rect x="0" y="380" width="{W}" height="800" fill="#0F5A40"/>{depth}{land}'
            f'<g stroke="#BFEFD3" stroke-opacity=".28" stroke-width="1" fill="none">{burbs}</g>'
            f'<path d="{river}" fill="none" stroke="#9FE8C4" stroke-opacity=".75" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="{grid}" stroke="{L}" stroke-opacity=".28" stroke-width="1.1" fill="none"/>{coast}')
    heat = rip = balls = ''
    for i, (nm, sb, lng, lat, gm, sp) in enumerate(sorted(DEMO, key=lambda v: -v[5])):
        x, y = P(lng, lat)
        if not (70 < x < W - 70 and 450 < y < 1110): continue
        r = 10 + sp * 2
        heat += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*3.6:.0f}" fill="url(#heat)" opacity="{min(.4 + sp * .12, 1):.2f}"/>'
        t = random.random()
        for j in range(3):                                   # 三圈涟漪，各球场相位不同 = 此起彼伏地闪
            u = (t + j / 3) % 1
            rip += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*(1.0+u*3.4):.0f}" fill="none" stroke="{L}" stroke-opacity="{.8*(1-u)**1.4:.2f}" stroke-width="{2.4-u*1.4:.1f}"/>'
        balls += ball(f'v{i}', round(x), round(y), r, -22)
    from footer_qr import qr_svg
    qs = 116; qx = 578; qy = 1160; ink = '#B5D3BF'; ty = qy + qs + 30
    ribbon = f'<g>{qr_svg(qx, qy, qs, ink=ink, hole=None)}<circle cx="{qx+6}" cy="{ty-5.5}" r="6" fill="{L}" stroke="{ink}" stroke-opacity=".55" stroke-width="1.2"/><text x="{qx+19}" y="{ty}" textLength="{qs-19}" lengthAdjust="spacing" font-family="{SANS}" font-weight="600" font-size="15.5" fill="{ink}" opacity=".92">扫码加入球局</text></g>'
    body = f'''
<defs>
<linearGradient id="bg261" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B7554"/><stop offset=".55" stop-color="#176B4D"/><stop offset="1" stop-color="#11573F"/></linearGradient>
<linearGradient id="land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A8A63"/><stop offset="1" stop-color="#238059"/></linearGradient>
<radialGradient id="heat"><stop offset="0" stop-color="{L}" stop-opacity=".6"/><stop offset=".4" stop-color="{L}" stop-opacity=".16"/><stop offset="1" stop-color="{L}" stop-opacity="0"/></radialGradient>
<linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".12" stop-color="#fff"/><stop offset=".88" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
<mask id="fade" maskUnits="userSpaceOnUse" x="0" y="380" width="{W}" height="800"><rect x="0" y="380" width="{W}" height="800" fill="url(#fg)"/></mask>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg261)"/>
<g mask="url(#fade)">{mapl}{heat}{rip}{balls}</g>
<g fill="#F7EBD6">
 {footer.top_lockup()}
 <text x="80" y="222" font-family="{SERIF}" font-weight="700" font-size="70" letter-spacing="3">地图上闪着的<tspan>，</tspan></text>
 <text x="80" y="310" font-family="{SERIF}" font-weight="700" font-size="70" letter-spacing="3" fill="{L}">都是球局。</text>
 <text x="84" y="364" font-family="{SANS}" font-size="25" font-weight="500" letter-spacing="6" fill="#F7EBD6" opacity=".82">在南伴球<tspan dx="-9">，</tspan><tspan dx="-12">看见附近的网球局</tspan></text>
</g>
{ribbon}
<g transform="translate(-80 0)">{wordmark(1226, "#fff", sub=False)}</g>
{grain(.18)}'''
    return page(body)
