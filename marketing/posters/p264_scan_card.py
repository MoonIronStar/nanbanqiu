from lib import *
import footer
from footer_qr import _matrix

META = dict(
    id=264, slug='scan-card', title='扫码加入球局', lines=['扫码加入球局'],
    style=['二维码', '极简', '排版'], tone='深色', demo=True,
    concept='球员卡背面：一格一天。码的每个方格是球场上的一天，亮度深浅像打球频率，中间那颗球是今天。',
    use='小红书第二张图，引导扫码进 www.nanbanqiu.app',
)

LV = ['#BCDDC6', '#D3EAD7', '#E9F5E8', '#FFFFFF']   # 亮度四档：少 → 多


def days(x, y, size):
    """一格一天：每个深色模块 = 一天，亮度四档（装饰，不代表真实数据）；定位点是实心边框。"""
    M = _matrix(); n = len(M); c = size / n; out = []
    fin = lambda r, k: (r < 7 and k < 7) or (r < 7 and k >= n - 7) or (r >= n - 7 and k < 7)
    mid = n // 2
    for r in range(n):
        for k in range(n):
            if not M[r][k] or fin(r, k) or abs(r - mid) < 2 and abs(k - mid) < 2:
                continue
            lv = random.choices(range(4), weights=[1, 2, 3, 3])[0]
            out.append(f'<rect x="{x + k * c + c * .07:.2f}" y="{y + r * c + c * .07:.2f}" width="{c * .86:.2f}" height="{c * .86:.2f}" rx="{c * .24:.2f}" fill="{LV[lv]}"/>')
    for (r0, k0) in [(0, 0), (0, n - 7), (n - 7, 0)]:
        fx, fy = x + k0 * c, y + r0 * c
        out.append(f'<rect x="{fx + .5 * c:.2f}" y="{fy + .5 * c:.2f}" width="{6 * c:.2f}" height="{6 * c:.2f}" rx="{1.4 * c:.2f}" fill="none" stroke="#FFFFFF" stroke-width="{c:.2f}"/>'
                   f'<rect x="{fx + 2 * c:.2f}" y="{fy + 2 * c:.2f}" width="{3 * c:.2f}" height="{3 * c:.2f}" rx="{.9 * c:.2f}" fill="#FFFFFF"/>')
    return ''.join(out)


def svg():
    random.seed(264)
    Q = 600; qx, qy = 540 - Q / 2, 250
    cx, cy = 540, qy + Q / 2
    cream = '#F7EBD6'
    ticks = ''.join(
        f'<path d="M{x} {y + dy * 26} L{x} {y} L{x + dx * 26} {y}" fill="none" stroke="{cream}" stroke-opacity=".34" stroke-width="2"/>'
        for x, y, dx, dy in [(64, 64, 1, 1), (W - 64, 64, -1, 1), (64, H - 64, 1, -1), (W - 64, H - 64, -1, -1)])
    qr = days(qx, qy, Q)
    # 标题宽度 = 码宽：6 个字等距，首字左缘对齐左定位点，末字右缘对齐右定位点
    fs, ch = 82, '扫码加入球局'
    gap = (Q - len(ch) * fs) / (len(ch) - 1)
    ty = qy + Q + 190
    heading = ''.join(f'<text x="{qx + i * (fs + gap) + fs / 2:.1f}" y="{ty}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="{fs}" fill="#F4FAF0">{c}</text>' for i, c in enumerate(ch))
    rule = f'<path d="M{qx} {ty - 92} H{qx + Q}" stroke="#fff" stroke-opacity=".22" stroke-width="1.5"/>'
    ly = qy + Q + 50
    x0 = 840 - 34 - 96            # 色块起点
    lg = ''.join(f'<rect x="{x0 + i * 24}" y="{ly - 15}" width="18" height="18" rx="5" fill="{LV[i]}"/>' for i in range(4))
    small = f'font-family="{SANS}" font-size="17" letter-spacing="2" fill="#fff" opacity=".5"'
    legend = (f'<text x="{qx}" y="{ly}" font-family="{SANS}" font-weight="500" font-size="19" letter-spacing="3" fill="#fff" opacity=".65">一格一天</text>'
              f'<text x="{x0 - 10}" y="{ly}" text-anchor="end" {small}>少</text>{lg}<text x="840" y="{ly}" text-anchor="end" {small}>多</text>')
    body = f'''
<defs>
<radialGradient id="bg264" cx="50%" cy="38%" r="80%"><stop offset="0" stop-color="#10503A"/><stop offset="1" stop-color="#082B1E"/></radialGradient>
<radialGradient id="halo264" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#E9F6E4" stop-opacity=".30"/><stop offset=".55" stop-color="#CFE9CF" stop-opacity=".10"/><stop offset="1" stop-color="#CFE9CF" stop-opacity="0"/></radialGradient>
<linearGradient id="pearl264" gradientUnits="userSpaceOnUse" x1="{qx}" y1="{qy}" x2="{qx + Q}" y2="{qy + Q}"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#F2F8EE"/><stop offset="1" stop-color="#DCEBD9"/></linearGradient>
<filter id="gl264" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg264)"/>
<ellipse cx="540" cy="{cy}" rx="560" ry="520" fill="url(#halo264)"/>
{ticks}
<g filter="url(#gl264)" opacity=".55">{qr}</g>
{qr}
<circle cx="{cx}" cy="{cy}" r="46" fill="#0C4430"/>
<circle cx="{cx}" cy="{cy}" r="46" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
{ball('q', cx, cy, 33, rot=-22)}
<text x="540" y="{ty + 86}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="19" letter-spacing="7" fill="#fff" opacity=".5">WWW.NANBANQIU.APP</text>
{legend}
{heading}
{footer.mark(1262, '#fff')}
{grain(.14)}'''
    return page(body)
