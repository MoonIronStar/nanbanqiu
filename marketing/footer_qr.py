"""海报落款 · 二维码款：深绿弧形底栏，左 logo + 文案，右奶白圆角码牌（深绿圆点码）。
预览：python3 footer_qr.py 02 05 09 10  →  /tmp/footer_qr_sheet.jpg
用法（后续并入 footer.with_footer）：html 里把 footer_qr.bar() 放在 </svg> 前，会盖住原落款。"""
import qrcode
from lib import W, H, SANS
URL = 'https://www.banbanqiu.app'
Y0, RISE = 1070, 30          # 底栏弧顶 / 弧度
LAYOUT = 'group'            # group 并排居中 / corner 码牌右下角
NOPLATE = False             # True：无底牌，奶白码点直接落在深绿栏上
TILE = 204                   # 码牌边长（px，1080 宽画布）
LIME, DEEP, CREAM = '#C6EA3D', '#0E5139', '#FBFDF3'


def _matrix():
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0)
    q.add_data(URL); q.make(fit=True); return q.get_matrix()


def qr_svg(x, y, size, ink=DEEP, sq=False, hole=CREAM):
    """圆点码 + 圆角方环定位点，纯矢量（放大不糊）。"""
    M = _matrix(); n = len(M); c = size / n; out = []
    def fin(r, k):
        return (r < 7 and k < 7) or (r < 7 and k >= n - 7) or (r >= n - 7 and k < 7)
    for r in range(n):
        for k in range(n):
            if M[r][k] and not fin(r, k):
                out.append(f'<rect x="{x + k * c + c * .06:.2f}" y="{y + r * c + c * .06:.2f}" width="{c * .88:.2f}" height="{c * .88:.2f}" rx="{c * .22:.2f}"/>' if sq else
                           f'<circle cx="{x + (k + .5) * c:.2f}" cy="{y + (r + .5) * c:.2f}" r="{c * .46:.2f}"/>')
    for (r0, k0) in [(0, 0), (0, n - 7), (n - 7, 0)]:
        fx, fy = x + k0 * c, y + r0 * c
        if hole is None:
            out.append(f'<rect x="{fx + .5 * c:.2f}" y="{fy + .5 * c:.2f}" width="{6 * c:.2f}" height="{6 * c:.2f}" rx="{1.3 * c:.2f}" fill="none" stroke="{ink}" stroke-width="{c:.2f}"/>'
                       f'<rect x="{fx + 2 * c:.2f}" y="{fy + 2 * c:.2f}" width="{3 * c:.2f}" height="{3 * c:.2f}" rx="{.9 * c:.2f}" fill="{ink}"/>')
            continue
        out.append(f'<rect x="{fx:.2f}" y="{fy:.2f}" width="{7 * c:.2f}" height="{7 * c:.2f}" rx="{1.8 * c:.2f}" fill="{ink}"/>'
                   f'<rect x="{fx + c:.2f}" y="{fy + c:.2f}" width="{5 * c:.2f}" height="{5 * c:.2f}" rx="{.9 * c:.2f}" fill="{hole}"/>'
                   f'<circle cx="{fx + 3.5 * c:.2f}" cy="{fy + 3.5 * c:.2f}" r="{1.5 * c:.2f}" fill="{ink}"/>')
    return f'<g fill="{ink}">{"".join(out)}</g>'


def _ball(cx, cy, r, rot, ring):
    k = r / 26
    return (f'<g transform="translate({cx} {cy})"><circle r="{r + 3.5}" fill="{ring}"/><circle r="{r}" fill="{LIME}"/>'
            f'<clipPath id="bc{int(cx)}"><circle r="{r}"/></clipPath><g clip-path="url(#bc{int(cx)})" transform="rotate({rot})">'
            f'<path d="M{-17.4 * k:.1f} {-19.32 * k:.1f} C{-7.8 * k:.1f} {-8.84 * k:.1f} {-7.8 * k:.1f} {8.84 * k:.1f} {-17.4 * k:.1f} {19.32 * k:.1f}" fill="none" stroke="{CREAM}" stroke-width="{3.1 * k:.1f}" stroke-linecap="round"/>'
            f'<path d="M{17.4 * k:.1f} {-19.32 * k:.1f} C{7.8 * k:.1f} {-8.84 * k:.1f} {7.8 * k:.1f} {8.84 * k:.1f} {17.4 * k:.1f} {19.32 * k:.1f}" fill="none" stroke="{CREAM}" stroke-width="{3.1 * k:.1f}" stroke-linecap="round"/>'
            f'</g></g>')


def top_qr(ink, size=128, mx=58, my=58, text='一起打网球'):
    """右上角：贴合海报底色的透明底二维码 + 下方一行小字。ink 随底色深浅取奶白 / 深绿。"""
    x, y = W - mx - size, my
    cx = x + size / 2; ty = y + size + 36
    fs = 21; tw = fs * len(text) + 5 * (len(text) - 1); bw = 11 * 2 + 9
    x0 = cx - (bw + tw) / 2
    ball = f'<circle cx="{x0 + 11:.1f}" cy="{ty - 7}" r="9" fill="{LIME}" stroke="{ink}" stroke-opacity=".55" stroke-width="1.4"/>'
    t = f'<text x="{x0 + bw:.1f}" y="{ty}" font-family="{SANS}" font-weight="600" font-size="{fs}" letter-spacing="5" fill="{ink}" opacity=".92">{text}</text>'
    return f'<g id="nbqqr-top">{qr_svg(x, y, size, ink=ink, hole=None)}{ball}{t}</g>'


def _defs():
    return f'''<defs><linearGradient id="qrbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#127A55"/><stop offset=".55" stop-color="{DEEP}"/><stop offset="1" stop-color="#0A3B2A"/></linearGradient>
<filter id="qrsh" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="9"/></filter></defs>'''


def _wordmark(cx, cy, size=1.0, track=8):
    """双球 + 南伴球，整体以 cx 居中。"""
    fs = 46 * size; tw = fs * 3 + track * size * 2          # 三个字 + 字距
    iw = 62 * size; gap = 22 * size
    x0 = cx - (iw + gap + tw) / 2
    ic = (_ball(x0 + 20 * size, cy - 12 * size, 19 * size, -22, DEEP) + _ball(x0 + 46 * size, cy + 10 * size, 12 * size, 28, DEEP))
    return ic + f'<text x="{x0 + iw + gap:.0f}" y="{cy + 16 * size:.0f}" font-family="{SANS}" font-weight="700" font-size="{fs:.0f}" letter-spacing="{track * size:.0f}" fill="#fff">南伴球</text>'


def _tile(tx, ty, t):
    return (f'<rect x="{tx}" y="{ty + 8}" width="{t}" height="{t}" rx="28" fill="#04180F" opacity=".4" filter="url(#qrsh)"/>'
            f'<rect x="{tx}" y="{ty}" width="{t}" height="{t}" rx="28" fill="{CREAM}"/>' + qr_svg(tx + 14, ty + 14, t - 28))


def bar(variant='badge'):
    """badge：码牌居中、骑在弧线上，logo 在下方居中（最对称）；side：logo 居中，码牌靠右。"""
    if variant == 'arc':
        import footer
        y0, rise, t, cy = 1100, 36, (162 if NOPLATE else 150), 1236
        path = f'M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise} L{W} {H} L0 {H} Z'
        edge = f'M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise}'
        gap, lw = 46, 150                 # logo 与码牌间距、logo 文字宽
        if LAYOUT == 'corner':            # logo 居中，码牌在右下角
            t = 150; lx = 540; tx, ty = W - 58 - t, H - 38 - t
        else:                             # logo + 码牌并排，整组居中
            gx = (W - (lw + gap + t)) / 2; lx = gx + lw / 2
            tx, ty = round(gx + lw + gap), cy + 8 - t // 2
        body = (f'<path d="{path}" fill="#0E5139"/><path d="{edge}" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>'
                + f'<g transform="translate({lx - 540:.0f} 0)">' + footer.mark(cy, '#fff', 1.0, False, '#0E5139', '#C6EA3D', shadow=False) + '</g>'
                + (f'<rect x="{tx}" y="{ty}" width="{t}" height="{t}" rx="14" fill="{CREAM}"/>' + qr_svg(tx + 12, ty + 12, t - 24)
                   if not NOPLATE else qr_svg(tx, ty, t, ink=CREAM, hole='#0E5139')))
        return f'<g id="nbqqr">{body}</g>'
    if variant == 'lux':
        y0, t = 1080, 156
        edge = f'M0 {y0} L{W} {y0}'
        body = (f'<rect x="0" y="{y0}" width="{W}" height="{H - y0}" fill="url(#luxbg)"/>'
                f'<path d="{edge}" stroke="{LIME}" stroke-opacity=".7" stroke-width="1.5"/>'
                f'<rect x="{(W - t) // 2}" y="{y0 + 30}" width="{t}" height="{t}" rx="8" fill="{CREAM}"/>'
                + qr_svg((W - t) // 2 + 13, y0 + 43, t - 26, sq=True) + _wordmark(540, 1314, 0.66, track=22))
        return (f'<g id="nbqqr"><defs><linearGradient id="luxbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E4630"/><stop offset="1" stop-color="#092E20"/></linearGradient></defs>{body}</g>')
    if variant == 'badge':
        y0, rise, t = 1128, 26, 178
        path = f'M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise} L{W} {H} L0 {H} Z'
        body = _tile((W - t) // 2, 1078, t) + _wordmark(540, 1312, 0.92)
    else:
        y0, rise, t = 1130, 26, 168
        path = f'M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise} L{W} {H} L0 {H} Z'
        body = _wordmark(500, 1248, 1.15) + _tile(W - 70 - t, 1248 - t // 2, t)
    edge = f'M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise}'
    return (f'<g id="nbqqr">{_defs()}<path d="{edge}" fill="none" stroke="#04180F" stroke-opacity=".35" stroke-width="14" filter="url(#qrsh)"/>'
            f'<path d="{path}" fill="url(#qrbg)"/><path d="{edge}" fill="none" stroke="{LIME}" stroke-opacity=".55" stroke-width="2"/>{body}</g>')


if __name__ == '__main__' and '--top' in __import__('sys').argv:
    import sys, os, importlib
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/posters')
    from playwright.sync_api import sync_playwright
    from PIL import Image
    ids = [x for x in sys.argv[1:] if x[0] != '-']
    here = os.path.dirname(os.path.abspath(__file__)); pre = '/opt/pw-browsers/chromium'; outs = []
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=pre, args=['--no-sandbox']) if os.path.exists(pre) else p.chromium.launch()
        pg = br.new_page(viewport={'width': W, 'height': H})
        for i in ids:
            f = next(x for x in os.listdir(here + '/posters') if x.startswith('p' + i + '_'))
            html = importlib.import_module(f[:-3]).svg()
            open('/tmp/_fq.html', 'w').write(html); pg.goto('file:///tmp/_fq.html'); pg.wait_for_timeout(300)
            pg.screenshot(path='/tmp/_plain.png')
            reg = Image.open('/tmp/_plain.png').convert('L').crop((820, 30, 1050, 270))
            lum = sum(reg.getdata()) / (reg.width * reg.height)
            ink = CREAM if lum < 150 else DEEP
            open('/tmp/_fq.html', 'w').write(html.replace('</svg>', top_qr(ink) + '</svg>'))
            pg.goto('file:///tmp/_fq.html'); pg.wait_for_timeout(300)
            o = f'/tmp/footer_qr_top_{i}.png'; pg.screenshot(path=o); outs.append(o); print(i, round(lum), 'ink', ink)
        br.close()
elif __name__ == '__main__':
    import sys, os, io, importlib
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/posters')
    from playwright.sync_api import sync_playwright
    from PIL import Image
    ids = [x for x in sys.argv[1:] if x[0] != '-'] or ['02', '05', '09', '10']
    NOPLATE = '--noplate' in sys.argv
    LAYOUT = 'corner' if '--corner' in sys.argv else 'group'
    VAR = 'side' if '--side' in sys.argv else ('badge' if '--badge' in sys.argv else ('lux' if '--lux' in sys.argv else 'arc'))
    here = os.path.dirname(os.path.abspath(__file__))
    pre = '/opt/pw-browsers/chromium'
    shots = []
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=pre, args=['--no-sandbox']) if os.path.exists(pre) else p.chromium.launch()
        pg = br.new_page(viewport={'width': W, 'height': H})
        for i in ids:
            f = next(x for x in os.listdir(here + '/posters') if x.startswith('p' + i + '_'))
            mod = importlib.import_module(f[:-3])
            html = mod.svg().replace('</svg>', bar(VAR) + '</svg>')
            open('/tmp/_fq.html', 'w').write(html)
            pg.goto('file:///tmp/_fq.html'); pg.wait_for_timeout(300)
            out = f'/tmp/footer_qr_{VAR}{"_np" if NOPLATE else ""}{"_corner" if LAYOUT == "corner" else ""}_{i}.png'; pg.screenshot(path=out); shots.append(out)
        br.close()
    ims = [Image.open(s).convert('RGB') for s in shots]
    sheet = Image.new('RGB', (len(ims) * 360 + (len(ims) - 1) * 10, 450), '#222')
    for k, im in enumerate(ims):
        sheet.paste(im.resize((360, 450), Image.LANCZOS), (k * 370, 0))
    sheet.save(f'/tmp/footer_qr_{VAR}{"_np" if NOPLATE else ""}{"_corner" if LAYOUT == "corner" else ""}_sheet.jpg', quality=85); print(shots)
