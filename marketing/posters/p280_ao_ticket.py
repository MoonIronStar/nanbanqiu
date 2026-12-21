from lib import *
import footer
META = dict(id=280, slug='ao-ticket', title='一起看澳网 · 留给你的票根', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='斜放的票根，日期 01.10–01.31，票根一角写着「你」', use='一起看澳网 概念海报：参与感（非官方示意票，不是真票）')
def svg():
    NAVY='#12307F'; LIME='#D8F73F'; bg1, bg2 = '#F6FCFE', '#B5E0F1'
    w, h, r = 800, 420, 36; sx = 570   # 票根分隔线 x（局部坐标）
    notch = lambda x, y: f'<circle cx="{x}" cy="{y}" r="22" fill="url(#bg280)"/>'
    body = f'''<defs><linearGradient id="bg280" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="{H}"><stop offset="0" stop-color="{bg1}"/><stop offset="1" stop-color="{bg2}"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg280)"/>
<g transform="translate(540 740) rotate(-7) scale(1.12)"><g transform="translate(-{w/2} -{h/2})">
<rect x="10" y="24" width="{w}" height="{h}" rx="{r}" fill="{NAVY}" opacity=".18" filter="url(#bl14)"/>
<rect width="{w}" height="{h}" rx="{r}" fill="{NAVY}"/>
<line x1="{sx}" y1="30" x2="{sx}" y2="{h-30}" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round"/>
<text x="56" y="92" font-family="{SANS}" font-size="22" letter-spacing="8" fill="{LIME}" font-weight="600">AUSTRALIAN OPEN · 非官方</text>
<text x="52" y="236" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="#fff">01.10</text>
<line x1="56" y1="278" x2="280" y2="278" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>
<text x="52" y="352" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="#fff">01.31</text>
<circle cx="430" cy="298" r="0"/>
<circle cx="{(sx+w)/2}" cy="{h/2-10}" r="70" fill="{LIME}"/>
<text x="{(sx+w)/2}" y="{h/2+22}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="88" fill="#0B2A12">你</text>
<text x="{(sx+w)/2}" y="{h-56}" text-anchor="middle" font-family="{SANS}" font-size="20" letter-spacing="6" fill="#fff" opacity=".8">已留座</text>
{notch(sx, 0)}{notch(sx, h)}</g></g>
{ball("tk", 900, 480, 40, -20)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">位子给你留好了</text>
{footer.mark(1274, NAVY, ring=bg2)}{grain(.08)}'''
    return page(body)
