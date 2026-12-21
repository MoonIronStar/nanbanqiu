from lib import *
import footer
META = dict(id=284, slug='ao-route', title='一起看澳网 · 同一站', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='电车线路图：资格赛 01.11 → 正赛 01.17 → 01.31，两个小点并排坐在同一条线上驶向开赛站', use='一起看澳网 概念海报：日程摆好了，有人同行')
def svg():
    NAVY='#12307F'; SKY='#7CC4E6'
    pts = [(-20,900),(250,900),(390,740),(1100,740)]
    path = 'M' + ' L'.join(f'{x} {y}' for x, y in pts)
    done = 'M-20 900 L250 900 L390 740 L700 740'
    stop = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="{NAVY}" stroke-width="{r*.4:.1f}"/>'
    lab = lambda x, y, t, t2: f'<text x="{x}" y="{y}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="42" fill="{NAVY}">{t}</text><text x="{x}" y="{y+40}" text-anchor="middle" font-family="{SANS}" font-size="26" letter-spacing="4" fill="{NAVY}" opacity=".65">{t2}</text>'
    body = f'''<defs><linearGradient id="bg284" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FAFEFF"/><stop offset="1" stop-color="#C6E8F5"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg284)"/>
<g fill="none" stroke="{SKY}" stroke-opacity=".3" stroke-width="12" stroke-linecap="round"><path d="M-20 1110 L500 1110 L640 970 L1100 970"/><path d="M300 1400 L300 1220 L460 1060"/><path d="M900 -20 L900 380 L1100 580"/></g>
<path d="{path}" fill="none" stroke="{NAVY}" stroke-opacity=".08" stroke-width="40" stroke-linejoin="round" transform="translate(0 16)" filter="url(#bl6)"/>
<path d="{path}" fill="none" stroke="{SKY}" stroke-width="30" stroke-linejoin="round" stroke-linecap="round"/>
<path d="{done}" fill="none" stroke="{NAVY}" stroke-width="30" stroke-linejoin="round" stroke-linecap="round"/>
{stop(130,900,24)}{stop(960,740,24)}
<circle cx="700" cy="740" r="46" fill="#fff" stroke="{NAVY}" stroke-width="12"/>{ball('rt', 700, 740, 28, -20)}
<circle cx="480" cy="740" r="21" fill="#FF5A36" stroke="#fff" stroke-width="5"/><circle cx="552" cy="740" r="21" fill="#4FB3DE" stroke="#fff" stroke-width="5"/>
{lab(130,990,'01.11','资格赛')}{lab(700,640,'01.17','正赛')}{lab(960,640,'01.31','')}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">这一站，一起下</text>
{footer.mark(1274, NAVY, ring='#C6E8F5')}{grain(.08)}'''
    return page(body)
