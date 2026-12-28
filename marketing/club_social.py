"""Club Social 实屏推广图的公共版式（3:4）：标签 + 两行标题（句尾一颗小网球）+ 正放手机实屏 + 深绿弧形落款。
截图用 marketing/digest/club_social/capture.js 重拍；俱乐部名和数据是虚构示例。"""
import base64, os
from lib import *
import footer

W2, H2 = 1080, 1440
INK, GREEN = '#0B3B2A', '#176B4D'
DIR = os.path.join(os.path.dirname(__file__), 'digest', 'club_social')


def poster(shot, lines, sub, end_x):  # v2
    """shot：截图名；lines：两行标题；sub：一行说明；end_x：第二行末尾的 x（放小球）。"""
    img = base64.b64encode(open(os.path.join(DIR, shot + '.webp'), 'rb').read()).decode()
    pw, px, top, pad = 544, 268, 478, 12
    sw = pw - pad * 2
    k = sw / 390                       # 1 截图 pt = k 画布像素
    bar, sh = 46 * k, 844 * k
    title = ''.join(f'<text x="543" y="{250 + i * 96}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="68" letter-spacing="6" fill="{INK}">{t}</text>' for i, t in enumerate(lines))
    sx, sy = px + pad, top + pad
    battery = (f'<g fill="#1B241F"><text x="{sx + 52}" y="{sy + 40}" font-family="{SANS}" font-weight="700" font-size="21">9:41</text>'
               f'<rect x="{sx + sw - 88}" y="{sy + 25}" width="34" height="16" rx="4"/><rect x="{sx + sw - 52}" y="{sy + 30}" width="3" height="6" rx="1"/>'
               + ''.join(f'<rect x="{sx + sw - 128 + i * 7}" y="{sy + 37 - i * 4}" width="5" height="{5 + i * 4}" rx="1"/>' for i in range(4)) + '</g>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W2}" height="{H2}" viewBox="0 0 {W2} {H2}">
<defs><radialGradient id="csl" cx="50%" cy="34%" r="70%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".75"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
<clipPath id="csp"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh + bar}" rx="72"/></clipPath>
<filter id="css" x="-30%" y="-20%" width="160%" height="150%"><feGaussianBlur stdDeviation="24"/></filter></defs>
<rect width="{W2}" height="{H2}" fill="#F5F2EA"/><rect width="{W2}" height="{H2}" fill="url(#csl)"/>
<rect x="426" y="84" width="228" height="46" rx="23" fill="none" stroke="{GREEN}" stroke-width="1.5"/>
<circle cx="456" cy="107" r="7" fill="#B7DA2E"/><text x="558" y="114" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="20" letter-spacing="4" fill="{GREEN}">Club Social</text>
{title}{ball('csb', end_x, 250 + 96 - 12, 15)}
<text x="540" y="420" text-anchor="middle" font-family="{SANS}" font-size="27" letter-spacing="2" fill="#5E6B63">{sub}</text>
<rect x="{px}" y="{top + 30}" width="{pw}" height="1000" rx="84" fill="{INK}" opacity=".22" filter="url(#css)"/>
<rect x="{px - 3}" y="{top - 3}" width="{pw + 6}" height="1100" rx="87" fill="#B9B7AE"/><rect x="{px}" y="{top}" width="{pw}" height="1100" rx="84" fill="#151A18"/>
<g clip-path="url(#csp)"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh + bar}" fill="#F1F5F2"/>
<image x="{sx}" y="{sy + bar}" width="{sw}" height="{sh}" preserveAspectRatio="none" href="data:image/webp;base64,{img}"/></g>
<rect x="{540 - 72}" y="{sy + 13}" width="144" height="38" rx="19" fill="#0A0D0C"/>{battery}
<path d="M0 {H2 - 176 + 78}Q540 {H2 - 176 + 4} {W2} {H2 - 176 + 78}V{H2}H0Z" fill="{INK}"/>
{footer.mark(1352, '#F7F2E6', size=.8)}
<text x="540" y="1400" text-anchor="middle" font-family="{SANS}" font-size="18" letter-spacing="3" fill="#F7F2E6" opacity=".8">www.NanBanQiu.app</text>
<text x="1040" y="1250" text-anchor="end" font-family="{SANS}" font-size="17" fill="#6F7B73">示例页面</text>
<text x="1040" y="1274" text-anchor="end" font-family="{SANS}" font-size="17" fill="#6F7B73">俱乐部与数据为虚构</text>
</svg>'''
