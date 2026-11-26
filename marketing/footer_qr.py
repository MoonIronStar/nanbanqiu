"""海报落款 · 二维码款：深绿弧形底栏，左 logo + 文案，右奶白圆角码牌（深绿圆点码）。
预览：python3 footer_qr.py 02 05 09 10  →  /tmp/footer_qr_sheet.jpg
用法（后续并入 footer.with_footer）：html 里把 footer_qr.bar() 放在 </svg> 前，会盖住原落款。"""
import qrcode
from lib import W, H, SANS
URL = 'https://www.banbanqiu.app'
Y0, RISE = 1070, 30          # 底栏弧顶 / 弧度
TILE = 204                   # 码牌边长（px，1080 宽画布）
LIME, DEEP, CREAM = '#C6EA3D', '#0E5139', '#FBFDF3'


def _matrix():
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0)
    q.add_data(URL); q.make(fit=True); return q.get_matrix()


def qr_svg(x, y, size, ink=DEEP):
    """圆点码 + 圆角方环定位点，纯矢量（放大不糊）。"""
    M = _matrix(); n = len(M); c = size / n; out = []
    def fin(r, k):
        return (r < 7 and k < 7) or (r < 7 and k >= n - 7) or (r >= n - 7 and k < 7)
    for r in range(n):
        for k in range(n):
            if M[r][k] and not fin(r, k):
                out.append(f'<circle cx="{x + (k + .5) * c:.2f}" cy="{y + (r + .5) * c:.2f}" r="{c * .46:.2f}"/>')
    for (r0, k0) in [(0, 0), (0, n - 7), (n - 7, 0)]:
        fx, fy = x + k0 * c, y + r0 * c
        out.append(f'<rect x="{fx:.2f}" y="{fy:.2f}" width="{7 * c:.2f}" height="{7 * c:.2f}" rx="{1.8 * c:.2f}" fill="{ink}"/>'
                   f'<rect x="{fx + c:.2f}" y="{fy + c:.2f}" width="{5 * c:.2f}" height="{5 * c:.2f}" rx="{.9 * c:.2f}" fill="{CREAM}"/>'
                   f'<circle cx="{fx + 3.5 * c:.2f}" cy="{fy + 3.5 * c:.2f}" r="{1.5 * c:.2f}" fill="{ink}"/>')
    return f'<g fill="{ink}">{"".join(out)}</g>'


def _ball(cx, cy, r, rot, ring):
    k = r / 26
    return (f'<g transform="translate({cx} {cy})"><circle r="{r + 3.5}" fill="{ring}"/><circle r="{r}" fill="{LIME}"/>'
            f'<clipPath id="bc{int(cx)}"><circle r="{r}"/></clipPath><g clip-path="url(#bc{int(cx)})" transform="rotate({rot})">'
            f'<path d="M{-17.4 * k:.1f} {-19.32 * k:.1f} C{-7.8 * k:.1f} {-8.84 * k:.1f} {-7.8 * k:.1f} {8.84 * k:.1f} {-17.4 * k:.1f} {19.32 * k:.1f}" fill="none" stroke="{CREAM}" stroke-width="{3.1 * k:.1f}" stroke-linecap="round"/>'
            f'<path d="M{17.4 * k:.1f} {-19.32 * k:.1f} C{7.8 * k:.1f} {-8.84 * k:.1f} {7.8 * k:.1f} {8.84 * k:.1f} {17.4 * k:.1f} {19.32 * k:.1f}" fill="none" stroke="{CREAM}" stroke-width="{3.1 * k:.1f}" stroke-linecap="round"/>'
            f'</g></g>')


def bar(y0=Y0, rise=RISE):
    path = f'M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise} L{W} {H} L0 {H} Z'
    cy = 1212                                   # 栏内内容垂直中心
    tx, ty = W - 72 - TILE, cy - TILE // 2      # 码牌左上
    g = f'''<g id="nbqqr">
<defs><linearGradient id="qrbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#127A55"/><stop offset=".55" stop-color="{DEEP}"/><stop offset="1" stop-color="#0A3B2A"/></linearGradient>
<filter id="qrsh" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="9"/></filter>
<radialGradient id="qrglow" cx="85%" cy="40%" r="60%"><stop offset="0" stop-color="{LIME}" stop-opacity=".16"/><stop offset="1" stop-color="{LIME}" stop-opacity="0"/></radialGradient></defs>
<path d="M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise}" fill="none" stroke="#04180F" stroke-opacity=".35" stroke-width="14" filter="url(#qrsh)"/>
<path d="{path}" fill="url(#qrbg)"/><path d="{path}" fill="url(#qrglow)"/>
<path d="M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise}" fill="none" stroke="{LIME}" stroke-opacity=".55" stroke-width="2"/>
{_ball(112, cy - 40, 30, -22, DEEP)}{_ball(150, cy - 6, 19, 28, DEEP)}
<text x="196" y="{cy - 12}" font-family="{SANS}" font-weight="700" font-size="64" letter-spacing="10" fill="#fff">南伴球</text>
<text x="76" y="{cy + 50}" font-family="{SANS}" font-weight="600" font-size="27" letter-spacing="3" fill="{LIME}">扫码约球 · 墨尔本华人网球</text>
<text x="76" y="{cy + 90}" font-family="{SANS}" font-weight="500" font-size="24" letter-spacing="2" fill="#fff" opacity=".72">www.banbanqiu.app</text>
<rect x="{tx}" y="{ty + 8}" width="{TILE}" height="{TILE}" rx="30" fill="#04180F" opacity=".38" filter="url(#qrsh)"/>
<rect x="{tx}" y="{ty}" width="{TILE}" height="{TILE}" rx="30" fill="{CREAM}"/>
{qr_svg(tx + 15, ty + 15, TILE - 30)}
</g>'''
    return g


if __name__ == '__main__':
    import sys, os, io, importlib
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/posters')
    from playwright.sync_api import sync_playwright
    from PIL import Image
    ids = sys.argv[1:] or ['02', '05', '09', '10']
    here = os.path.dirname(os.path.abspath(__file__))
    pre = '/opt/pw-browsers/chromium'
    shots = []
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=pre, args=['--no-sandbox']) if os.path.exists(pre) else p.chromium.launch()
        pg = br.new_page(viewport={'width': W, 'height': H})
        for i in ids:
            f = next(x for x in os.listdir(here + '/posters') if x.startswith('p' + i + '_'))
            mod = importlib.import_module(f[:-3])
            html = mod.svg().replace('</svg>', bar() + '</svg>')
            open('/tmp/_fq.html', 'w').write(html)
            pg.goto('file:///tmp/_fq.html'); pg.wait_for_timeout(300)
            out = f'/tmp/footer_qr_{i}.png'; pg.screenshot(path=out); shots.append(out)
        br.close()
    ims = [Image.open(s).convert('RGB') for s in shots]
    sheet = Image.new('RGB', (len(ims) * 360 + (len(ims) - 1) * 10, 450), '#222')
    for k, im in enumerate(ims):
        sheet.paste(im.resize((360, 450), Image.LANCZOS), (k * 370, 0))
    sheet.save('/tmp/footer_qr_sheet.jpg', quality=85); print(shots)
