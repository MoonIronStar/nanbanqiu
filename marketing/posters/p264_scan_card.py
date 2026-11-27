from lib import *
import footer
from footer_qr import qr_svg

META = dict(
    id=264, slug='scan-card', title='扫码加入球局', lines=['扫码加入球局'],
    style=['二维码', '极简', '排版'], tone='深色', demo=False,
    concept='球员卡背面：深绿底，无底牌，莹白的码点自己发着柔光，下面只有一行字。',
    use='小红书第二张图，引导扫码进 www.nanbanqiu.app',
)

def svg():
    random.seed(264)
    Q = 600; qx, qy = 540 - Q / 2, 250
    cx, cy = 540, qy + Q / 2
    cream = '#F7EBD6'
    ticks = ''.join(
        f'<path d="M{x} {y + dy * 26} L{x} {y} L{x + dx * 26} {y}" fill="none" stroke="{cream}" stroke-opacity=".34" stroke-width="2"/>'
        for x, y, dx, dy in [(64, 64, 1, 1), (W - 64, 64, -1, 1), (64, H - 64, 1, -1), (W - 64, H - 64, -1, -1)])
    qr = qr_svg(qx, qy, Q, ink='url(#pearl264)', sq=True, hole=None)
    # 标题宽度 = 码宽：6 个字等距，首字左缘对齐左定位点，末字右缘对齐右定位点
    fs, ch = 82, '扫码加入球局'
    gap = (Q - len(ch) * fs) / (len(ch) - 1)
    ty = qy + Q + 150
    heading = ''.join(f'<text x="{qx + i * (fs + gap) + fs / 2:.1f}" y="{ty}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="{fs}" fill="#F4FAF0">{c}</text>' for i, c in enumerate(ch))
    rule = f'<path d="M{qx} {ty - 92} H{qx + Q}" stroke="#fff" stroke-opacity=".22" stroke-width="1.5"/>'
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
{heading}
{footer.mark(1262, '#fff')}
{grain(.14)}'''
    return page(body)
