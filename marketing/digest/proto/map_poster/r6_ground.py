import sys
from r3_colorways import *
CLAY, CREAM, DEEP, LIME, SAND = '#C95F36', '#F4E7D0', '#0B3B2A', '#C6EA3D', '#FFE9D0'
def mk(S=1.5, b=.0009, K=3000, lng_near=145.27, lat_c=-37.862, yb=1480, cx=585, lat_shift=0):
    def proj(lng, lat):
        dist = (lng_near - lng) * K; a = (lat - lat_c) * K / COS
        if dist < 0: dist = 0
        f = 1 / (1 + b * dist)
        return cx + S * a * f, yb - S * dist * f, f        # x, y, 缩放
    return proj
def land_scene(pal, proj, nping=7):
    def pts(r, close=False): return 'M' + 'L'.join(f'{proj(*c)[0]:.1f} {proj(*c)[1]:.1f}' for c in r) + ('Z' if close else '')
    poly = lambda rs: ' '.join(pts(r, True) for r in rs)
    polys = lambda k: ' '.join(poly(p) for p in OSM.get(k, []))
    lin = lambda k: ''.join(pts(l) for l in OSM.get(k, []))
    b = f'<rect width="{W}" height="{H}" fill="{pal["sea"]}"/>'
    # 陆地 = 保留范围的大矩形 − 海洋（evenodd）
    far = [(144.82, -38.08), (145.32, -38.08), (145.32, -37.62), (144.82, -37.62)]
    b += f'<path d="{pts(far, True)} {polys("ocean")}" fill="{pal["land"]}" fill-rule="evenodd"/>'
    b += f'<path d="{polys("water")}" fill="{pal["sea"]}" fill-rule="evenodd"/>'
    b += ''.join(f'<path d="{polys(k)}" fill="{pal["green"]}" fill-rule="evenodd"/>' for k in ('park', 'grass', 'wood'))
    b += f'<path d="{lin("river")}" stroke="{pal["sea"]}" stroke-width="3" fill="none" stroke-linecap="round"/>'
    for k, w, o in [('s', .9, .35), ('p', 1.5, .6), ('t', 2.0, .8), ('m', 2.6, .9)]:
        b += f'<path d="{lin(k)}" fill="none" stroke="{pal["road"]}" stroke-opacity="{o}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    # 球场：立在地面上
    random.seed(7); cand = []
    for nm, sb, lng, lat, gm, sp in DEMO:
        x, y, f = proj(lng, lat)
        if 30 < x < W - 30 and 600 < y < 1120: cand.append((x, y, f, sp))
    keep = []
    for p in sorted(cand, key=lambda p: -p[3]):
        if all(math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.8) > 110 for q in keep): keep.append(p)
    pins = sorted(keep[:nping], key=lambda p: p[1]); out = ''; balls = ''
    for i, (x, y, f, sp) in enumerate(pins):
        R = (26 + sp * 5) / 1.0                                   # 地面半径（世界像素）
        t = random.random()
        for j in range(2):
            u = (t + j / 2) % 1; rr = R * (1.0 + u * 3.2) * f * 1.25
            out += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{rr:.0f}" ry="{rr*.36:.0f}" fill="none" stroke="{pal["ping"]}" stroke-opacity="{.95*(1-u):.2f}" stroke-width="{3.2-u*1.4:.1f}"/>'
        br = (14 + sp * 3) * (0.55 + f * .9)
        out += f'<ellipse cx="{x+br*.25:.0f}" cy="{y+2:.0f}" rx="{br*.95:.0f}" ry="{br*.3:.0f}" fill="{pal["shadow"]}" opacity=".35"/>'
        balls += ball(f'v{i}', round(x), round(y - br * .85), br, -22)
    b += out + balls
    return b, pins
def POSTER(pal, proj):
    b, pins = land_scene(pal, proj)
    hx, hy, hf, hs = max(pins, key=lambda p: p[3]); cw, ch = 268, 52
    cx0 = min(max(hx + 56, 60), W - 60 - cw); cy0 = hy - 150
    b += f'<path d="M{hx+22:.0f} {hy-70:.0f} L{cx0+26:.0f} {cy0+ch:.0f}" stroke="{pal["chip"]}" stroke-width="1.8" fill="none"/><rect x="{cx0:.0f}" y="{cy0:.0f}" width="{cw}" height="{ch}" rx="26" fill="{pal["chip"]}"/><circle cx="{cx0+26:.0f}" cy="{cy0+26:.0f}" r="7" fill="{LIME}"/><text x="{cx0+44:.0f}" y="{cy0+33:.0f}" font-family="{SANS}" font-weight="700" font-size="21" letter-spacing="1" fill="{pal["chiptx"]}">周六 08:00 · 缺 2 位</text>'
    fs = 116
    b += footer.top_lockup(color=pal['t1'], y=84)
    b += f'<text x="80" y="262" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="2" fill="{pal["t1"]}">附近有局<tspan>，</tspan></text><text x="80" y="392" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="2" fill="{pal["t2"]}">随时开打</text>' + ball('hd', 80 + 4 * (fs + 2) + 32, 392 - 18, 21, -22)
    b += f'<g transform="translate(-380 -2)">{footer.mark(1250, pal["f"], ring=pal["land"], dots=LIME)}</g>' + qr(884, 1170, 100, pal['f']).replace('fill="#C6EA3D"', f'fill="{LIME}"')
    return b
PAL = {
 'clay': dict(sea='#F4E7D0', land='#C95F36', green='#BE5530', road='#FFE9D0', ping='#F4E7D0', shadow='#5A2410', chip='#0B3B2A', chiptx='#F4E7D0', t1='#0B3B2A', t2='#C95F36', f='#F4E7D0', light=True),
 'blue': dict(sea='#E4EEF8', land='#2C68AE', green='#265F9F', road='#F2F8FF', ping='#F2F8FF', shadow='#0A2447', chip='#0E2A4D', chiptx='#F2F8FF', t1='#0E2A4D', t2='#2C68AE', f='#F2F8FF', light=False),
 'jade': dict(sea='#F1ECDA', land='#176B4D', green='#12604A', road='#E9F7E0', ping='#F1ECDA', shadow='#05261B', chip='#0B3B2A', chiptx='#F1ECDA', t1='#0B3B2A', t2='#176B4D', f='#F1ECDA', light=False),
}
if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    from PIL import Image
    out = sys.argv[1]; names = sys.argv[2:] or list(PAL); proj = mk()
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for n in names:
            open(f'{out}/V_{n}.html', 'w', encoding='utf-8').write(page(POSTER(PAL[n], proj) + grain(.08, light=PAL[n]['light']), bg=PAL[n]['sea'])); pg.goto(f'file://{out}/V_{n}.html'); pg.screenshot(path=f'{out}/V_{n}.png')
        br.close()
    ims = [Image.open(f'{out}/V_{n}.png').convert('RGB').resize((520, 650)) for n in names]
    sh = Image.new('RGB', (520 * len(ims), 650)); [sh.paste(im, (520 * i, 0)) for i, im in enumerate(ims)]; sh.save(f'{out}/sheet6.jpg', quality=82)
