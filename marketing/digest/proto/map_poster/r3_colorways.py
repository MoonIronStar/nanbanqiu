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
def mapl(pal, box, K, lng_c, lat_c, cid, chip=True, avoid=(), chip_dx=40, chip_dy=-98):
    x0, y0, x1, y1 = box; CX, CY = (x0 + x1) / 2, (y0 + y1) / 2
    P = lambda lng, lat: (CX + (lng - lng_c) * K, CY + (lat_c - lat) * K / COS)
    poly = lambda rs: ' '.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), r)) + 'Z' for r in rs)
    pth = lambda k: ''.join(poly(p) for p in OSM.get(k, []))
    lin = lambda k: ''.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), l)) for l in OSM.get(k, []))
    random.seed(7)
    m = f'<clipPath id="{cid}"><rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}"/></clipPath><g clip-path="url(#{cid})"><rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}" fill="{pal['land']}"/>'
    m += ''.join(f'<path d="{pth(k)}" fill="{pal['green']}" fill-rule="evenodd"/>' for k in ('grass', 'wood', 'park'))
    m += f'<path d="{pth("ocean")}" fill="{pal['sea']}" fill-rule="evenodd"/><path d="{pth("water")}" fill="{pal['sea']}" fill-rule="evenodd"/><path d="{lin("river")}" stroke="{pal['sea']}" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
    if pal.get('rail', True): m += f'<path d="{lin("rail")}" fill="none" stroke="{pal['road']}" stroke-opacity=".28" stroke-width=".8" stroke-dasharray="6 4"/>'
    for k, w, o in [('n', .6, .3), ('r', .8, .32), ('s', 1.3, .6), ('p', 1.9, .78), ('t', 2.4, .9), ('m', 3.0, .95)]:
        if k not in pal.get('rc', 'nrsptm'): continue
        w *= pal.get('rw', 1)
        m += f'<path d="{lin(k)}" fill="none" stroke="{pal['road']}" stroke-opacity="{o*pal.get('ro',1)}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    pins = []
    for nm, sb, lng, lat, gm, sp in sorted(DEMO, key=lambda v: v[5]):
        x, y = P(lng, lat)
        if x0 + 50 < x < x1 - 50 and y0 + 50 < y < y1 - 50 and not any(a[0] < x < a[2] and a[1] < y < a[3] for a in avoid): pins.append((x, y, sp))
    if pal.get('npins'):
        keep = []
        for p_ in sorted(pins, key=lambda p: -p[2]):
            if all(math.hypot(p_[0] - q[0], p_[1] - q[1]) > pal.get('gap', 110) for q in keep): keep.append(p_)
        pins = sorted(keep[:pal['npins']], key=lambda p: p[2])
    for i, (x, y, sp) in enumerate(pins):
        r = 8 + sp * 1.8; t = random.random()
        for j in range(2):
            u = (t + j / 2) % 1
            m += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*(1.25+u*3.6)*pal.get('rs',1):.0f}" fill="none" stroke="{pal['ping']}" stroke-opacity="{.95*(1-u):.2f}" stroke-width="{3.2-u*1.4:.1f}"/>'
        m += (f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{3+sp*.8:.1f}" fill="{pal["ping"]}" fill-opacity=".75"/>' if pal.get('ghost') else ball(f'{cid}v{i}', round(x), round(y), r, -22))
    taken = [(x - 70, y - 40, x + 70, y + 40) for x, y, _ in pins] + list(avoid); lab = ''
    for nm, cl, lng, lat in OSM['places']:
        t = nm.upper()
        if t not in ('MELBOURNE', 'ST KILDA', 'RICHMOND', 'BRIGHTON', 'BOX HILL', 'GLEN WAVERLEY', 'FOOTSCRAY', 'NORTHCOTE', 'CAULFIELD', 'DONCASTER', 'CLAYTON', 'BRUNSWICK', 'PRAHRAN', 'HAWTHORN', 'CAMBERWELL', 'MALVERN', 'FITZROY', 'COBURG', 'WILLIAMSTOWN', 'DANDENONG', 'PRESTON', 'MOONEE PONDS'): continue
        x, y = P(lng, lat); w = len(t) * 12 + 8; rc = (x - w / 2, y - 14, x + w / 2, y + 6)
        if x0 + 40 < rc[0] and rc[2] < x1 - 40 and y0 + 30 < rc[1] and rc[3] < y1 - 30 and not any(not (rc[2] < a[0] or rc[0] > a[2] or rc[3] < a[1] or rc[1] > a[3]) for a in taken):
            taken.append((rc[0] - 24, rc[1] - 10, rc[2] + 24, rc[3] + 10))
            lab += f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="13" letter-spacing="5" fill="{pal['ink']}" opacity=".62">{t}</text>'
    if pal.get('labels', True): m += lab
    if chip:
        hx, hy, _ = max(pins, key=lambda p: p[2]); cw, ch = 268, 52
        cx0 = min(max(hx + chip_dx, x0 + 24), x1 - 24 - cw); cy0 = hy + chip_dy
        m += f'<path d="M{hx+14:.0f} {hy-14:.0f} L{cx0+24:.0f} {cy0+ch:.0f}" stroke="{pal['chip']}" stroke-width="1.8" fill="none"/><rect x="{cx0:.0f}" y="{cy0:.0f}" width="{cw}" height="{ch}" rx="26" fill="{pal['chip']}"/><circle cx="{cx0+26:.0f}" cy="{cy0+26:.0f}" r="7" fill="{pal['chipdot']}"/><text x="{cx0+44:.0f}" y="{cy0+33:.0f}" font-family="{SANS}" font-weight="700" font-size="21" letter-spacing="1" fill="{pal['chiptx']}">周六 08:00 · 缺 2 位</text>'
    return m + '</g>'
def qr(x, y, s=116, ink=SAND):
    ty = y + s + 30
    return f'<g>{qr_svg(x, y, s, ink=ink, hole=None)}<circle cx="{x+6}" cy="{ty-5.5}" r="6" fill="{LIME}" stroke="{ink}" stroke-opacity=".6" stroke-width="1.2"/><text x="{x+19}" y="{ty}" textLength="{s-19}" lengthAdjust="spacing" font-family="{SANS}" font-weight="600" font-size="15.5" fill="{ink}">扫码加入球局</text></g>'
def card(x, y, w, h): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{CREAM}"/>'
def coord(x, y, col=SAND): return f'<text x="{x}" y="{y}" font-family="{SANS}" font-weight="600" font-size="14" letter-spacing="5" fill="{col}" opacity=".85">MELBOURNE · 37.8136° S 144.9631° E</text>'


def Y(pal):
    k = pal; b = f'<rect width="{W}" height="{H}" fill="{k['bg']}"/>' + mapl(k, (0, 470, W, H), 3300, 145.075, -37.865, 'my', chip_dy=-92)
    fs = 156; ls = 2
    b += f'<text x="70" y="262" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="{ls}" fill="{k['t1']}">附近有局<tspan>，</tspan></text>'
    b += f'<text x="70" y="420" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="{ls}" fill="{k['t2']}">随时开打</text>' + ball('yd', 70 + 4 * (fs + ls) + 36, 420 - 24, 26, -22)
    b += footer.top_lockup(color=k['t1'], y=84)
    b += f'<rect x="64" y="1130" width="952" height="170" rx="10" fill="{k['card']}"/>'
    b += f'<g transform="translate(-300 -40)">{footer.mark(1236, k['cink'], ring=k['card'], dots=k['cdot'])}</g>'
    b += f'<text x="104" y="1268" font-family="{SANS}" font-weight="600" font-size="13" letter-spacing="4.5" fill="{k['cink']}" opacity=".7">MELBOURNE · 37.8136° S 144.9631° E</text>'
    b += qr(884, 1150, 100, k['cink']).replace('fill="#C6EA3D"', f'fill="{k['cdot']}"')
    return b

PAL = {
 'clay':  dict(bg='#C95F36', land='#C95F36', green='#BE5530', sea='#F4E7D0', road='#FFE9D0', ping='#F4E7D0', ink='#0B3B2A', t1='#F4E7D0', t2='#0B3B2A', chip='#0B3B2A', chipdot='#C6EA3D', chiptx='#F4E7D0', card='#F4E7D0', cink='#0B3B2A', cdot='#0B3B2A', light=True),
 'blue':  dict(bg='#2C68AE', land='#2C68AE', green='#265F9F', sea='#D9E8F5', road='#F2F8FF', ping='#F2F8FF', ink='#0E2A4D', t1='#F2F8FF', t2='#C6EA3D', chip='#0E2A4D', chipdot='#C6EA3D', chiptx='#F2F8FF', card='#F2F8FF', cink='#0E2A4D', cdot='#0E2A4D', light=False),
 'grass': dict(bg='#F3EEDC', land='#DDE6C8', green='#C8D7A8', sea='#FBF8EC', road='#FFFEF6', ping='#12452F', ink='#12452F', t1='#12452F', t2='#5B3E8F', chip='#12452F', chipdot='#C6EA3D', chiptx='#F3EEDC', card='#12452F', cink='#F3EEDC', cdot='#C6EA3D', light=True),
 'blush': dict(bg='#F4DDD3', land='#F1D3C6', green='#E9C0AF', sea='#FFFAF4', road='#FFFFFF', ping='#0B3B2A', ink='#0B3B2A', t1='#0B3B2A', t2='#C2410C', chip='#0B3B2A', chipdot='#C6EA3D', chiptx='#F4DDD3', card='#FFFAF4', cink='#0B3B2A', cdot='#0B3B2A', light=True),
 'jade':  dict(bg='#176B4D', land='#176B4D', green='#1D7857', sea='#0F5A41', road='#E9F7E0', ro=.8, ping='#C6EA3D', ink='#E9F7E0', t1='#F4E7D0', t2='#C6EA3D', chip='#C6EA3D', chipdot='#0B3B2A', chiptx='#0B3B2A', card='#0F5A41', cink='#F4E7D0', cdot='#C6EA3D', light=False),
 'lime':  dict(bg='#C6EA3D', land='#C6EA3D', green='#B6DB2C', sea='#0B3B2A', road='#0B3B2A', ping='#0B3B2A', ink='#0B3B2A', t1='#0B3B2A', t2='#0B3B2A', chip='#0B3B2A', chipdot='#C6EA3D', chiptx='#F4E7D0', card='#F4E7D0', cink='#0B3B2A', cdot='#0B3B2A', light=True),
 'paper': dict(bg='#F4ECDB', land='#EADFC4', green='#D9DFB6', sea='#BCD6C9', road='#FFFBF0', ping='#0B3B2A', ink='#0B3B2A', t1='#0B3B2A', t2='#C2410C', chip='#0B3B2A', chipdot='#C6EA3D', chiptx='#F4ECDB', card='#0B3B2A', cink='#F4ECDB', cdot='#C6EA3D', light=True),
}

if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    from PIL import Image, ImageDraw, ImageFont
    out = sys.argv[1]; names = sys.argv[2:] or list(PAL)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for n in names:
            open(f'{out}/C_{n}.html', 'w', encoding='utf-8').write(page(Y(PAL[n]) + grain(.1, light=PAL[n]['light']), bg=PAL[n]['bg'])); pg.goto(f'file://{out}/C_{n}.html'); pg.screenshot(path=f'{out}/C_{n}.png')
        br.close()
    tiles = [('0 上一版 261 红土', Image.open(os.path.join(MK, 'img', '261-map-ping.webp')).convert('RGB'))] + [(f'{i+1} {n}', Image.open(f'{out}/C_{n}.png').convert('RGB')) for i, n in enumerate(names)]
    tw, th = 450, 562; cols = 4; rows = math.ceil(len(tiles) / cols)
    sh = Image.new('RGB', (tw * cols, (th + 30) * rows), '#222'); d = ImageDraw.Draw(sh)
    ft = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc', 18, index=2)
    for i, (t, im) in enumerate(tiles):
        x, y = (i % cols) * tw, (i // cols) * (th + 30); sh.paste(im.resize((tw, th)), (x, y + 30)); d.text((x + 10, y + 4), t, fill='#fff', font=ft)
    sh.save(f'{out}/sheet3.jpg', quality=84)
