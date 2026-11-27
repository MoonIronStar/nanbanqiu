import sys, json, math, ast, re, os, random
MK = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')); sys.path.insert(0, MK)
from lib import *
import footer
from footer_qr import qr_svg
OSM = json.load(open(os.path.join(MK, 'digest', 'osm_melb.json')))
src = open(os.path.join(MK, 'digest', 'treasure.py'), encoding='utf-8').read()
DEMO = ast.literal_eval(re.search(r'DEMO = (\[.*?\])\n', src, re.S).group(1))
COS = math.cos(math.radians(37.87))
CLAY, CREAM, DEEP, LIME, SAND = '#C95F36', '#F4E7D0', '#0B3B2A', '#C6EA3D', '#FFE9D0'
def esc(s): return str(s).replace('&', '&amp;')
def mapl(box, K, lng_c, lat_c, cid, chip=True, avoid=(), chip_dx=40, chip_dy=-98):
    x0, y0, x1, y1 = box; CX, CY = (x0 + x1) / 2, (y0 + y1) / 2
    P = lambda lng, lat: (CX + (lng - lng_c) * K, CY + (lat_c - lat) * K / COS)
    poly = lambda rs: ' '.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), r)) + 'Z' for r in rs)
    pth = lambda k: ''.join(poly(p) for p in OSM.get(k, []))
    lin = lambda k: ''.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), l)) for l in OSM.get(k, []))
    random.seed(7)
    m = f'<clipPath id="{cid}"><rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}"/></clipPath><g clip-path="url(#{cid})"><rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}" fill="{CLAY}"/>'
    m += ''.join(f'<path d="{pth(k)}" fill="#BE5530" fill-rule="evenodd"/>' for k in ('grass', 'wood', 'park'))
    m += f'<path d="{pth("ocean")}" fill="{CREAM}" fill-rule="evenodd"/><path d="{pth("water")}" fill="{CREAM}" fill-rule="evenodd"/><path d="{lin("river")}" stroke="{CREAM}" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
    m += f'<path d="{lin("rail")}" fill="none" stroke="{SAND}" stroke-opacity=".28" stroke-width=".8" stroke-dasharray="6 4"/>'
    for k, w, o in [('n', .6, .3), ('r', .8, .32), ('s', 1.3, .6), ('p', 1.9, .78), ('t', 2.4, .9), ('m', 3.0, .95)]:
        m += f'<path d="{lin(k)}" fill="none" stroke="{SAND}" stroke-opacity="{o}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    pins = []
    for nm, sb, lng, lat, gm, sp in sorted(DEMO, key=lambda v: v[5]):
        x, y = P(lng, lat)
        if x0 + 50 < x < x1 - 50 and y0 + 50 < y < y1 - 50 and not any(a[0] < x < a[2] and a[1] < y < a[3] for a in avoid): pins.append((x, y, sp))
    for i, (x, y, sp) in enumerate(pins):
        r = 8 + sp * 1.8; t = random.random()
        for j in range(2):
            u = (t + j / 2) % 1
            m += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*(1.25+u*3.6):.0f}" fill="none" stroke="{CREAM}" stroke-opacity="{.95*(1-u):.2f}" stroke-width="{3.2-u*1.4:.1f}"/>'
        m += ball(f'{cid}v{i}', round(x), round(y), r, -22)
    taken = [(x - 70, y - 40, x + 70, y + 40) for x, y, _ in pins] + list(avoid); lab = ''
    for nm, cl, lng, lat in OSM['places']:
        t = nm.upper()
        if t not in ('MELBOURNE', 'ST KILDA', 'RICHMOND', 'BRIGHTON', 'BOX HILL', 'GLEN WAVERLEY', 'FOOTSCRAY', 'NORTHCOTE', 'CAULFIELD', 'DONCASTER', 'CLAYTON', 'BRUNSWICK', 'PRAHRAN', 'HAWTHORN', 'CAMBERWELL', 'MALVERN', 'FITZROY', 'COBURG', 'WILLIAMSTOWN', 'DANDENONG', 'PRESTON', 'MOONEE PONDS'): continue
        x, y = P(lng, lat); w = len(t) * 12 + 8; rc = (x - w / 2, y - 14, x + w / 2, y + 6)
        if x0 + 40 < rc[0] and rc[2] < x1 - 40 and y0 + 30 < rc[1] and rc[3] < y1 - 30 and not any(not (rc[2] < a[0] or rc[0] > a[2] or rc[3] < a[1] or rc[1] > a[3]) for a in taken):
            taken.append((rc[0] - 24, rc[1] - 10, rc[2] + 24, rc[3] + 10))
            lab += f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="13" letter-spacing="5" fill="{DEEP}" opacity=".62">{t}</text>'
    m += lab
    if chip:
        hx, hy, _ = max(pins, key=lambda p: p[2]); cw, ch = 268, 52
        cx0 = min(max(hx + chip_dx, x0 + 24), x1 - 24 - cw); cy0 = hy + chip_dy
        m += f'<path d="M{hx+14:.0f} {hy-14:.0f} L{cx0+24:.0f} {cy0+ch:.0f}" stroke="{DEEP}" stroke-width="1.8" fill="none"/><rect x="{cx0:.0f}" y="{cy0:.0f}" width="{cw}" height="{ch}" rx="26" fill="{DEEP}"/><circle cx="{cx0+26:.0f}" cy="{cy0+26:.0f}" r="7" fill="{LIME}"/><text x="{cx0+44:.0f}" y="{cy0+33:.0f}" font-family="{SANS}" font-weight="700" font-size="21" letter-spacing="1" fill="{CREAM}">周六 08:00 · 缺 2 位</text>'
    return m + '</g>'
def qr(x, y, s=116, ink=SAND):
    ty = y + s + 30
    return f'<g>{qr_svg(x, y, s, ink=ink, hole=None)}<circle cx="{x+6}" cy="{ty-5.5}" r="6" fill="{LIME}" stroke="{ink}" stroke-opacity=".6" stroke-width="1.2"/><text x="{x+19}" y="{ty}" textLength="{s-19}" lengthAdjust="spacing" font-family="{SANS}" font-weight="600" font-size="15.5" fill="{ink}">扫码加入球局</text></g>'
def card(x, y, w, h): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{CREAM}"/>'
def coord(x, y, col=SAND): return f'<text x="{x}" y="{y}" font-family="{SANS}" font-weight="600" font-size="14" letter-spacing="5" fill="{col}" opacity=".85">MELBOURNE · 37.8136° S 144.9631° E</text>'

def X():   # 竖排栏
    CW = 262
    v = lambda x, t: f'<text x="{x}" y="120" writing-mode="vertical-rl" font-family="{SERIF}" font-weight="700" font-size="92" letter-spacing="4" fill="{CREAM if t==1 else DEEP}">{"附近有局，" if t==1 else "随时开打"}</text>'
    b = f'<rect width="{W}" height="{H}" fill="{CLAY}"/>' + mapl((CW, 0, W, H), 4300, 145.085, -37.855, 'mx', avoid=[(CW, 0, CW + 10, H)], chip_dy=-90)
    b += v(192, 1) + v(84, 2) + ball('xd', 84, 120 + 4 * 96 + 40, 17, -22)
    b += f'<rect x="{CW}" y="0" width="2" height="{H}" fill="{CREAM}" opacity=".5"/>'
    b += qr(72, 980, 116) + f'<g transform="translate(-410 0)">{footer.mark(1262, CREAM, size=.8, ring=CLAY, dots=LIME)}</g>'
    b += f'<text x="44" y="70" font-family="{SANS}" font-weight="500" font-size="15" letter-spacing="3" fill="{CREAM}" opacity=".85">www.NanBanQiu.app</text>'
    return b
def Y():   # 巨字 + 地图出血
    b = f'<rect width="{W}" height="{H}" fill="{CLAY}"/>' + mapl((0, 470, W, H), 3300, 145.075, -37.865, 'my', chip_dy=-92)
    fs = 156; ls = 2
    b += f'<text x="70" y="262" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="{ls}" fill="{CREAM}">附近有局<tspan>，</tspan></text>'
    b += f'<text x="70" y="420" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="{ls}" fill="{DEEP}">随时开打</text>' + ball('yd', 70 + 4 * (fs + ls) + 36, 420 - 24, 26, -22)
    b += footer.top_lockup(color=CREAM, y=84)
    b += card(64, 1138, 952, 160).replace('rx="6"', 'rx="10"') + f'<g transform="translate(-292 -12)">{footer.mark(1236, DEEP, ring=CREAM, dots=DEEP)}</g>'
    b += qr(842, 1152, 96, DEEP).replace('fill="#C6EA3D"', f'fill="{DEEP}"') + coord(96, 1258, DEEP)
    return b
def Z():   # 满版 + 标题是图例
    b = f'<rect width="{W}" height="{H}" fill="{CLAY}"/>' + mapl((0, 0, W, H), 4300, 145.08, -37.862, 'mz', avoid=[(40, 70, 780, 430), (40, 1090, 1040, 1310)], chip_dy=-92)
    b += card(64, 96, 700, 300) + f'<text x="104" y="252" font-family="{SERIF}" font-weight="700" font-size="100" letter-spacing="3" fill="{DEEP}">附近有局<tspan>，</tspan></text>'
    b += f'<text x="104" y="360" font-family="{SERIF}" font-weight="700" font-size="100" letter-spacing="3" fill="{CLAY}">随时开打</text>' + ball('zd', 104 + 4 * 103 + 30, 360 - 18, 17, -22)
    b += footer.top_lockup(x=104, y=148, color=DEEP, size=19).replace('stroke-opacity="0.26"', 'stroke-opacity=".3"')
    b += card(64, 1100, 952, 170) + f'<g transform="translate(-300 -22)">{footer.mark(1236, DEEP, ring=CREAM, dots=DEEP)}</g>' + qr(842, 1114, 96, DEEP).replace('fill="#C6EA3D"', f'fill="{DEEP}"') + coord(96, 1250, DEEP)
    return b
if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    out = sys.argv[1]; names = sys.argv[2:] or ['X', 'Y', 'Z']
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for n in names:
            open(f'{out}/L_{n}.html', 'w', encoding='utf-8').write(page(globals()[n]() + grain(.1, light=True), bg=CLAY)); pg.goto(f'file://{out}/L_{n}.html'); pg.screenshot(path=f'{out}/L_{n}.png')
        br.close()
    from PIL import Image
    ims = [Image.open(f'{out}/L_{n}.png').convert('RGB').resize((540, 675)) for n in names]
    sh = Image.new('RGB', (540 * len(ims), 675)); [sh.paste(im, (540 * i, 0)) for i, im in enumerate(ims)]; sh.save(f'{out}/sheet2-看.jpg', quality=84)
