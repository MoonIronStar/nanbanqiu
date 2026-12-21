from lib import *
import footer
META = dict(id=282, slug='ao-sundial', title='一起看澳网 · 日晷', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='日晷：两颗球并排，影子平行指向 01.17 开赛；弧上 15 格 = 正赛 17–31', use='一起看澳网 概念海报：时间有人替你看着')
def svg():
    NAVY='#12307F'; cx, cy, R = 540, 790, 400
    ticks = ''
    for i in range(15):
        a = math.radians(205 + i*130/14); big = i in (0, 14)
        r0, r1 = R-70, R-(18 if big else 38)
        ticks += f'<line x1="{cx+r0*math.cos(a):.1f}" y1="{cy+r0*math.sin(a):.1f}" x2="{cx+r1*math.cos(a):.1f}" y2="{cy+r1*math.sin(a):.1f}" stroke="{NAVY}" stroke-width="{6 if big else 3.5}" stroke-linecap="round" opacity="{1 if big else .55}"/>'
    a0, a1 = math.radians(205), math.radians(335)
    lab = lambda a, t, anc: f'<text x="{cx+(R+22)*math.cos(a):.0f}" y="{cy+(R+22)*math.sin(a)+(8 if anc=="end" else 8):.0f}" text-anchor="{anc}" font-family="{SANS}" font-size="24" letter-spacing="3" fill="{NAVY}" opacity=".8">{t}</text>'
    d = math.radians(205); ux, uy = math.cos(d), math.sin(d); px, py = -uy, ux
    sh = ''
    for k, (off, L, br) in enumerate([(-62, 340, 36), (62, 300, 28)]):
        bx, by = cx+px*off, cy+py*off
        ex, ey = bx+ux*L, by+uy*L
        sh += f'<path d="M{bx+px*br*.9:.1f} {by+py*br*.9:.1f} L{ex+px*5:.1f} {ey+py*5:.1f} L{ex-px*5:.1f} {ey-py*5:.1f} L{bx-px*br*.9:.1f} {by-py*br*.9:.1f} Z" fill="url(#sg{k})" filter="url(#bl3)"/>'
    body = f'''<defs><linearGradient id="bg282" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8FDFE"/><stop offset="1" stop-color="#9FD6EE"/></linearGradient>
<radialGradient id="pl" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#E4F4FA"/></radialGradient>
<linearGradient id="sg0" gradientUnits="userSpaceOnUse" x1="{cx}" y1="{cy}" x2="{cx+ux*340}" y2="{cy+uy*340}"><stop offset="0" stop-color="{NAVY}" stop-opacity=".55"/><stop offset="1" stop-color="{NAVY}" stop-opacity="0"/></linearGradient>
<linearGradient id="sg1" gradientUnits="userSpaceOnUse" x1="{cx}" y1="{cy}" x2="{cx+ux*300}" y2="{cy+uy*300}"><stop offset="0" stop-color="{NAVY}" stop-opacity=".55"/><stop offset="1" stop-color="{NAVY}" stop-opacity="0"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg282)"/>
<circle cx="{cx}" cy="{cy+14}" r="{R+10}" fill="{NAVY}" opacity=".07" filter="url(#bl14)"/>
<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#pl)"/><circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{NAVY}" stroke-width="4"/>
<circle cx="{cx}" cy="{cy}" r="{R-90}" fill="none" stroke="{NAVY}" stroke-width="1.5" stroke-dasharray="2 9" stroke-linecap="round" opacity=".4"/>
{ticks}{lab(a0,'01.17','end')}{lab(a1,'01.31','start')}
{sh}
<ellipse cx="{cx+px*-62+8}" cy="{cy+py*-62+14}" rx="40" ry="14" fill="{NAVY}" opacity=".18" filter="url(#bl6)"/>
{ball('s1', cx+px*-62, cy+py*-62, 38, -20)}{ball('s2', cx+px*62, cy+py*62, 30, 25)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">时间，有人替你看着</text>
{footer.mark(1274, NAVY, ring='#9FD6EE')}{grain(.08)}'''
    return page(body)
