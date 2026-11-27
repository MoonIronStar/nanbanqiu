import sys
from r3_colorways import *
CLAY, CREAM, DEEP, LIME = '#C95F36', '#F4E7D0', '#0B3B2A', '#C6EA3D'

def footer_row(ink, dot, bg, qink=None):
    return (f'<g transform="translate(-80 0)">{footer.mark(1226, ink, ring=bg, dots=dot)}</g>' + qr(578, 1160, 116, qink or ink).replace('fill="#C6EA3D"', f'fill="{dot}"'))

def GLYPH():    # 「局」字取景
    pal = dict(bg=CLAY, land=DEEP, green='#14503A', sea=CREAM, road='#F4E7D0', ro=.9, ping=LIME, ink=CREAM, chip=LIME, chipdot=DEEP, chiptx=DEEP)
    fs = 1010; gx, gy = 28, 1110
    g = f'<text x="{gx}" y="{gy}" font-family="{SERIF}" font-weight="900" font-size="{fs}" textLength="1010" lengthAdjust="spacingAndGlyphs">局</text>'
    b = f'<rect width="{W}" height="{H}" fill="{CLAY}"/>'
    b += f'<g transform="translate(16 16)" fill="none" stroke="{CREAM}" stroke-width="3" opacity=".9"><text x="{gx}" y="{gy}" font-family="{SERIF}" font-weight="900" font-size="{fs}" textLength="1010" lengthAdjust="spacingAndGlyphs">局</text></g>'
    b += f'<clipPath id="gl">{g}</clipPath><g clip-path="url(#gl)">{mapl(pal, (0, 250, W, 1130), 3600, 145.06, -37.85, "gm", chip=False)}</g>'
    b += footer.top_lockup(color=CREAM, y=84)
    b += f'<text x="84" y="172" font-family="{SERIF}" font-weight="700" font-size="58" letter-spacing="3" fill="{CREAM}">附近有局，<tspan fill="{DEEP}">随时开打</tspan>。</text>'
    b += footer_row(CREAM, LIME, CLAY, '#FFE9D0')
    return b, CLAY, False

def COURT():    # 球场城
    BL, CT = '#1F4F8F', '#2C68AE'
    pal = dict(bg=CT, land=CT, green='#265F9F', sea='#D9E8F5', road='#F2F8FF', ro=.75, ping='#F2F8FF', ink='#0E2A4D', chip='#0E2A4D', chipdot=LIME, chiptx='#F2F8FF')
    cx0, cy0, cw, chh = -90, 470, 1260, 580            # 横向球场（出血）
    b = f'<rect width="{W}" height="{H}" fill="{BL}"/>'
    b += mapl(pal, (cx0, cy0, cx0 + cw, cy0 + chh), 3300, 145.075, -37.855, 'cm', chip=False)
    # 场线：78×36 英尺；cw 对应 78+边
    sx = cw / 84; sy = chh / 42; ox, oy = cx0 + 3 * sx, cy0 + 3 * sy   # 外边留 3 英尺
    L = lambda x1, y1, x2, y2: f'<line x1="{ox+x1*sx:.1f}" y1="{oy+y1*sy:.1f}" x2="{ox+x2*sx:.1f}" y2="{oy+y2*sy:.1f}"/>'
    lines = (f'<rect x="{ox:.1f}" y="{oy:.1f}" width="{78*sx:.1f}" height="{36*sy:.1f}" fill="none"/>' + L(0, 4.5, 78, 4.5) + L(0, 31.5, 78, 31.5) + L(21, 4.5, 21, 31.5) + L(57, 4.5, 57, 31.5) + L(21, 18, 57, 18) + L(0, 18, 1.2, 18) + L(76.8, 18, 78, 18))
    b += f'<g stroke="#fff" stroke-width="5" stroke-opacity=".95" fill="none" stroke-linecap="square">{lines}</g>'
    nx = ox + 39 * sx
    b += f'<rect x="{nx-5:.0f}" y="{cy0-34}" width="10" height="{chh+68}" fill="#0E2A4D"/><rect x="{nx-5:.0f}" y="{cy0-34}" width="10" height="{chh+68}" fill="none" stroke="#fff" stroke-width="1.5"/>'
    b += f'<text x="540" y="262" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="150" letter-spacing="2" fill="#F2F8FF">附近有局</text><text x="540" y="1244" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="150" letter-spacing="2" fill="{LIME}">随时开打</text>'
    b += footer.top_lockup(color='#F2F8FF', y=84)
    b += f'<g transform="translate(0 0)"><circle cx="1000" cy="104" r="0" fill="none"/></g>'
    return b, BL, False

def RISO():     # 孔版套印
    paper = '#F2EBD8'; TEAL = '#0E6B58'; LM = '#C6EA3D'
    P = lambda lng, lat: (540 + (lng - 145.075) * 3300, 800 + (-37.865 - lat) * 3300 / COS)
    poly = lambda rs: ' '.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), r)) + 'Z' for r in rs)
    pth = lambda k: ''.join(poly(p) for p in OSM.get(k, []))
    lin = lambda k: ''.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), l)) for l in OSM.get(k, []))
    b = f'<rect width="{W}" height="{H}" fill="{paper}"/>'
    b += f'<defs><pattern id="ht" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="5" cy="5" r="2.6" fill="{TEAL}"/></pattern><clipPath id="mp"><rect x="0" y="440" width="{W}" height="910"/></clipPath></defs>'
    b += '<g clip-path="url(#mp)" style="mix-blend-mode:multiply">'
    # 版一：荧光黄绿（公园、球场圈、大字）
    b += f'<g transform="translate(5 -4)" fill="{LM}">' + ''.join(f'<path d="{pth(k)}" fill-rule="evenodd" opacity=".9"/>' for k in ('park', 'grass', 'wood')) + '</g>'
    random.seed(7)
    for nm, sb, lng, lat, gm, sp in DEMO:
        x, y = P(lng, lat)
        if 40 < x < W - 40 and 470 < y < 1320: b += f'<circle cx="{x+5:.0f}" cy="{y-4:.0f}" r="{22+sp*6}" fill="{LM}"/>'
    # 版二：深青（海 = 网点；道路；河）
    b += f'<g fill="url(#ht)"><path d="{pth("ocean")}" fill-rule="evenodd"/><path d="{pth("water")}" fill-rule="evenodd"/></g>'
    for k, w, o in [('n', .6, .35), ('r', .8, .4), ('s', 1.2, .6), ('p', 1.8, .8), ('t', 2.3, .9), ('m', 3.0, 1)]:
        b += f'<path d="{lin(k)}" fill="none" stroke="{TEAL}" stroke-opacity="{o}" stroke-width="{w}" stroke-linecap="round"/>'
    for nm, sb, lng, lat, gm, sp in DEMO:
        x, y = P(lng, lat)
        if 40 < x < W - 40 and 470 < y < 1320: b += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{22+sp*6}" fill="none" stroke="{TEAL}" stroke-width="2.5"/><circle cx="{x:.0f}" cy="{y:.0f}" r="5" fill="{TEAL}"/>'
    b += '</g>'
    b += f'<g style="mix-blend-mode:multiply"><text x="74" y="262" font-family="{SERIF}" font-weight="900" font-size="170" letter-spacing="0" fill="{LM}" transform="translate(7 -5)">附近有局</text><text x="74" y="262" font-family="{SERIF}" font-weight="900" font-size="170" fill="{TEAL}">附近有局</text>'
    b += f'<text x="74" y="430" font-family="{SERIF}" font-weight="900" font-size="170" fill="{LM}" transform="translate(7 -5)">随时开打</text><text x="74" y="430" font-family="{SERIF}" font-weight="900" font-size="170" fill="{TEAL}">随时开打</text></g>'
    b += f'<rect x="0" y="1180" width="{W}" height="170" fill="{paper}"/>'
    b += footer.top_lockup(color=TEAL, y=84) + footer_row(TEAL, TEAL, paper)
    return b, paper, True

if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    from PIL import Image
    out = sys.argv[1]; names = sys.argv[2:] or ['GLYPH', 'COURT', 'RISO']
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for n in names:
            body, bg, light = globals()[n]()
            open(f'{out}/B_{n}.html', 'w', encoding='utf-8').write(page(body + grain(.16 if n == 'RISO' else .1, light=light), bg=bg)); pg.goto(f'file://{out}/B_{n}.html'); pg.screenshot(path=f'{out}/B_{n}.png')
        br.close()
    ims = [Image.open(f'{out}/B_{n}.png').convert('RGB').resize((520, 650)) for n in names]
    sh = Image.new('RGB', (520 * len(ims), 650)); [sh.paste(im, (520 * i, 0)) for i, im in enumerate(ims)]; sh.save(f'{out}/sheet4.jpg', quality=82)
