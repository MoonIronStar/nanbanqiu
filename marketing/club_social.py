"""Club Social 实屏推广图的公共版式（3:4）：标签 + 两行标题（句尾一颗小网球）+ 正放手机实屏 + 深绿弧形落款。
289–291 截图用 digest/club_social/capture.js 重拍，俱乐部名和数据是虚构示例；
330 起用 capture_live.js 重拍，是真实俱乐部的真实场次（live=查官网的日期）。"""
import base64, os
from lib import *
import footer
from assets.newball import new_ball

W2, H2 = 1080, 1440
INK, GREEN = '#0B3B2A', '#176B4D'
DIR = os.path.join(os.path.dirname(__file__), 'digest', 'club_social')


def poster(shot, lines, sub, end_x, live=None, night=False, top=478, size=68, pw=544):  # v3
    """shot：截图名；lines：两行标题；sub：一行说明；end_x：第二行末尾的 x（放小球）。
    live：真实数据查官网的日期（右下角写日期，不写「虚构」）；night：深绿底；top / size：手机顶、标题字号。"""
    bg, ink, soft, line = ('#0F4A36', '#F6F2E6', '#C9D6CC', '#DDE8D6') if night else ('#F5F2EA', INK, '#5E6B63', GREEN)
    foot, fink = ('#F5F2EA', INK) if night else (INK, '#F7F2E6')
    lead = round(size * 1.41); y1 = 250 + round((size - 68) * 1.1); y2 = y1 + lead
    note = ('据俱乐部官网', f'{live} 查阅', '出发前请再确认') if live else ('示例页面', '俱乐部与数据为虚构')
    img = base64.b64encode(open(os.path.join(DIR, shot + '.webp'), 'rb').read()).decode()
    url = (f'<text x="541" y="1402" text-anchor="middle" font-family="{SANS}" font-size="16" letter-spacing="3" xml:space="preserve" style="white-space:pre" fill="{fink}" opacity=".5">W   W   W   .   NANBANQIU   .   A   P   P</text>' if live else
           f'<text x="540" y="1400" text-anchor="middle" font-family="{SANS}" font-size="18" letter-spacing="3" fill="{fink}" opacity=".8">www.NanBanQiu.app</text>')
    # 句尾小球：B-01 崭新网球。ball() 在这版式里缺 #fuzz 滤镜，会整颗压黑（01-01 所有者：「太暗了太丑了」）
    dot = new_ball(end_x + 5, y2 - 12, round(size * .22), shadow=False) if live else ball('csb', end_x, y2 - 12, 15)
    notes = ''.join(f'<text x="1040" y="{1274 - 24 * (len(note) - 1 - i)}" text-anchor="end" font-family="{SANS}" font-size="17" fill="{soft if live else "#6F7B73"}">{t}</text>' for i, t in enumerate(note))
    px, pad = (W2 - pw) // 2, 12
    sw = pw - pad * 2
    k = sw / 390                       # 1 截图 pt = k 画布像素
    bar, sh = 46 * k, 844 * k
    title = ''.join(f'<text x="543" y="{y1 + i * lead}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="{size}" letter-spacing="6" fill="{ink}">{t}</text>' for i, t in enumerate(lines))
    sx, sy = px + pad, top + pad
    battery = (f'<g fill="#1B241F"><text x="{sx + 52}" y="{sy + 40}" font-family="{SANS}" font-weight="700" font-size="21">9:41</text>'
               f'<rect x="{sx + sw - 88}" y="{sy + 25}" width="34" height="16" rx="4"/><rect x="{sx + sw - 52}" y="{sy + 30}" width="3" height="6" rx="1"/>'
               + ''.join(f'<rect x="{sx + sw - 128 + i * 7}" y="{sy + 37 - i * 4}" width="5" height="{5 + i * 4}" rx="1"/>' for i in range(4)) + '</g>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W2}" height="{H2}" viewBox="0 0 {W2} {H2}">{"<style>body{margin:0}</style>" if live else ""}
<defs><radialGradient id="csl" cx="50%" cy="34%" r="70%"><stop offset="0" stop-color="#FFFFFF" stop-opacity="{.12 if night else .75}"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
<clipPath id="csp"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh + bar}" rx="72"/></clipPath>
<filter id="css" x="-30%" y="-20%" width="160%" height="150%"><feGaussianBlur stdDeviation="24"/></filter></defs>
<rect width="{W2}" height="{H2}" fill="{bg}"/><rect width="{W2}" height="{H2}" fill="url(#csl)"/>
<rect x="426" y="84" width="228" height="46" rx="23" fill="none" stroke="{line}" stroke-width="1.5"/>
<circle cx="456" cy="107" r="7" fill="#B7DA2E"/><text x="558" y="114" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="20" letter-spacing="4" fill="{line}">Club Social</text>
{title}{dot}
<text x="540" y="{y2 + 74}" text-anchor="middle" font-family="{SANS}" font-size="27" letter-spacing="2" fill="{soft}">{sub}</text>
<rect x="{px}" y="{top + 30}" width="{pw}" height="1000" rx="84" fill="{INK}" opacity=".22" filter="url(#css)"/>
<rect x="{px - 3}" y="{top - 3}" width="{pw + 6}" height="1100" rx="87" fill="#B9B7AE"/><rect x="{px}" y="{top}" width="{pw}" height="1100" rx="84" fill="#151A18"/>
<g clip-path="url(#csp)"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh + bar}" fill="#F1F5F2"/>
<image x="{sx}" y="{sy + bar}" width="{sw}" height="{sh}" preserveAspectRatio="none" href="data:image/webp;base64,{img}"/></g>
<rect x="{540 - 72}" y="{sy + 13}" width="144" height="38" rx="19" fill="#0A0D0C"/>{battery}
<path d="M0 {H2 - 176 + 78}Q540 {H2 - 176 + 4} {W2} {H2 - 176 + 78}V{H2}H0Z" fill="{foot}"/>
{footer.mark(1352, fink, size=.8)}
{url}
{notes}
</svg>'''
