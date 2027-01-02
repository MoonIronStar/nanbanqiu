"""球场物件：球拍、冰水瓶、带影子的网球、球网（圣诞系列里定的样子，元素库 E-01 ~ E-04）。定稿后要改就另起 _v2。"""
import random
from lib import W, ball as _ball
from . import layer, A


@layer
def racket(rid, x, y, ang=0, s=1.0, frame='#FBF1DC', grip='#C8402F', string='#FFF4DC'):
    """立着的球拍。(x, y) = 握把底端中点，s=1 时高约 648；ang 正数向右倒。rid 在一张图里不能重复。"""
    bed = ''.join(f'<path d="M{i} -660 V-260"/>' for i in range(-132, 140, 24)) + ''.join(f'<path d="M-150 {j} H150"/>' for j in range(-620, -300, 26))
    wrap = ''.join(f'<path d="M-26 {j} L26 {j - 22}"/>' for j in range(-150, 10, 32))
    return A(f'''<g transform="translate({x} {y}) rotate({ang}) scale({s})">
<clipPath id="rk{rid}"><ellipse cx="0" cy="-460" rx="128" ry="164"/></clipPath>
<g clip-path="url(#rk{rid})" stroke="{string}" stroke-width="2.6" opacity=".8" fill="none">{bed}</g>
<ellipse cx="0" cy="-460" rx="138" ry="176" fill="none" stroke="{frame}" stroke-width="24"/>
<path d="M-86 -322 C-50 -270 -14 -250 -12 -190 M86 -322 C50 -270 14 -250 12 -190" fill="none" stroke="{frame}" stroke-width="22" stroke-linecap="round"/>
<path d="M-74 -316 Q0 -280 74 -316" fill="none" stroke="{frame}" stroke-width="14"/>
<rect x="-26" y="-200" width="52" height="200" rx="16" fill="{grip}"/><g stroke="#000" stroke-width="4" opacity=".16">{wrap}</g></g>''')


@layer
def water_bottle(bid, x, y, s=1.0, ribbon=False, cap='#176B4D'):
    """带水珠的冰水瓶（「杯子」）。(x, y) = 瓶底中点，s=1 时宽 172、高 410；ribbon=True 系红绳结。"""
    rnd = random.Random(bid)
    drops = ''.join(f'<ellipse cx="{rnd.uniform(-70, 70):.0f}" cy="{rnd.uniform(-280, -30):.0f}" rx="{rnd.uniform(3, 7):.1f}" ry="{rnd.uniform(4, 10):.1f}" fill="#fff" opacity="{rnd.uniform(.45, .85):.2f}"/>' for _ in range(46))
    bow = '''<g transform="translate(0 -352)"><path d="M0 0 C-30 -44 -88 -36 -74 -2 C-64 24 -26 16 0 0Z M0 0 C30 -44 88 -36 74 -2 C64 24 26 16 0 0Z" fill="#C8402F"/>
<path d="M-6 4 C-20 40 -34 58 -52 78 M6 4 C16 44 34 62 46 88" stroke="#C8402F" stroke-width="12" fill="none" stroke-linecap="round"/><circle r="13" fill="#9E2C20"/></g>''' if ribbon else ''
    return A(f'''<g transform="translate({x} {y}) scale({s})">
<linearGradient id="wb{bid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8F6F4"/><stop offset="1" stop-color="#9FD3D6"/></linearGradient>
<path d="M-86 -24 L-86 -270 C-86 -320 -36 -326 -34 -368 L34 -368 C36 -326 86 -320 86 -270 L86 -24 Q86 0 62 0 L-62 0 Q-86 0 -86 -24Z" fill="url(#wb{bid})" stroke="#fff" stroke-width="5" stroke-opacity=".85"/>
<rect x="-40" y="-410" width="80" height="46" rx="10" fill="{cap}"/><rect x="-62" y="-300" width="18" height="260" rx="9" fill="#fff" opacity=".6"/>{drops}{bow}</g>''')


@layer
def court_ball(bid, cx, cy, r, rot=12, shade='#0B3B2A'):
    """落在地上的网球：球 + 贴地影子。"""
    return A(f'<ellipse cx="{cx + r * .7:.0f}" cy="{cy + r * .95:.0f}" rx="{r * 1.7:.0f}" ry="{r * .3:.0f}" fill="{shade}" opacity=".4" filter="url(#bl6)"/>{_ball(bid, cx, cy, r, rot=rot)}')


@layer
def tennis_net(top=900, h=190, sag=8, mesh='#2C4A42', tape='#FFFDF4', x0=0, x1=W):
    """正面球网：top 网带两端的 y，h 网高，sag 中间下垂量。"""
    v = ''.join(f'<path d="M{x} {top + 5} V{top + h}"/>' for x in range(x0 + 6, x1, 34))
    g = ''.join(f'<path d="M{x0} {y} H{x1}"/>' for y in range(top + 30, top + h, 32))
    return A(f'<g stroke="{mesh}" stroke-width="2" opacity=".55">{v}{g}</g><path d="M{x0} {top} Q{(x0 + x1) // 2} {top + sag * 2} {x1} {top}" stroke="{tape}" stroke-width="20" fill="none"/>', band=top)
