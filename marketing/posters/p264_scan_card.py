from lib import *
import footer
from footer_qr import qr_svg

META = dict(
    id=264, slug='scan-card', title='扫码加入球局', lines=['扫码加入球局'],
    style=['二维码', '极简', '排版'], tone='深色', demo=False,
    concept='球员卡背面：深绿底，一块奶白码牌，码是唯一的主角，下面只有一行字。',
    use='线下张贴 / 球场入口，扫码进 www.nanbanqiu.app',
)

def svg():
    random.seed(264)
    P, PX, PY = 720, 180, 250           # 码牌边长与左上角
    Q = 552; qx, qy = 540 - Q / 2, PY + 74
    cx, cy = 540, qy + Q / 2
    cream, ink = '#F7EBD6', '#0B3B2A'
    ticks = ''.join(
        f'<path d="M{x} {y + dy * 26} L{x} {y} L{x + dx * 26} {y}" fill="none" stroke="{cream}" stroke-opacity=".38" stroke-width="2"/>'
        for x, y, dx, dy in [(64, 64, 1, 1), (W - 64, 64, -1, 1), (64, H - 64, 1, -1), (W - 64, H - 64, -1, -1)])
    body = f'''
<defs><radialGradient id="bg264" cx="50%" cy="38%" r="80%"><stop offset="0" stop-color="#0F4A36"/><stop offset="1" stop-color="#082B1E"/></radialGradient>
<filter id="sh264" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="26"/></filter></defs>
<rect width="{W}" height="{H}" fill="url(#bg264)"/>
{ticks}
<rect x="{PX}" y="{PY + 26}" width="{P}" height="{P}" rx="36" fill="#031A11" opacity=".55" filter="url(#sh264)"/>
<rect x="{PX}" y="{PY}" width="{P}" height="{P}" rx="36" fill="{cream}"/>
<rect x="{PX + 14}" y="{PY + 14}" width="{P - 28}" height="{P - 28}" rx="20" fill="none" stroke="{ink}" stroke-opacity=".22" stroke-width="1.5"/>
{qr_svg(qx, qy, Q, ink=ink, sq=True, hole=cream)}
<circle cx="{cx}" cy="{cy}" r="40" fill="{cream}"/>
{ball('q', cx, cy, 30, rot=-22)}
<text x="540" y="{PY + P - 36}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="19" letter-spacing="8" fill="{ink}" opacity=".6">WWW.NANBANQIU.APP</text>
<text x="546" y="{PY + P + 112}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="46" letter-spacing="12" fill="{cream}">扫码加入球局</text>
{footer.mark(1262, '#fff')}
{grain(.14)}'''
    return page(body)
