from lib import *
import footer
META = dict(id=271, slug='ao-stands', title='一起看澳网 · 看台', lines=['一起看澳网'], style=['澳网季','极简'], tone='深色', demo=False,
    concept='俯视球场，一圈圈看台座位是小圆点，其中一点是你', use='一起看澳网 入口海报 C')
def svg():
    random.seed(271); LIME='#D8F73F'; cx, cy = 540, 760
    dots = ''
    for k in range(6):
        rx, ry = 190+34*k, 290+34*k
        per = math.pi*(3*(rx+ry)-math.sqrt((3*rx+ry)*(rx+3*ry)))
        n = int(per/27)
        for j in range(n):
            a = 2*math.pi*j/n; x = cx+rx*math.cos(a); y = cy+ry*math.sin(a)
            c, o, r = '#fff', .22+.1*random.random(), 6.5
            if random.random() < .07: c, o = LIME, .9
            dots += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{c}" opacity="{o:.2f}"/>'
    you = (cx+(190+34*3)*math.cos(-0.9), cy+(290+34*3)*math.sin(-0.9))
    court = f'''<rect x="{cx-125}" y="{cy-205}" width="250" height="410" rx="4" fill="#1B50C8"/>
<g fill="none" stroke="#fff" stroke-width="2.5" opacity=".9"><rect x="{cx-125}" y="{cy-205}" width="250" height="410"/><line x1="{cx-94}" y1="{cy-205}" x2="{cx-94}" y2="{cy+205}"/><line x1="{cx+94}" y1="{cy-205}" x2="{cx+94}" y2="{cy+205}"/>
<line x1="{cx-94}" y1="{cy-100}" x2="{cx+94}" y2="{cy-100}"/><line x1="{cx-94}" y1="{cy+100}" x2="{cx+94}" y2="{cy+100}"/><line x1="{cx}" y1="{cy-100}" x2="{cx}" y2="{cy+100}"/>
<line x1="{cx-145}" y1="{cy}" x2="{cx+145}" y2="{cy}" stroke-width="4"/></g>'''
    body = f'''<defs><radialGradient id="bgC" cx="50%" cy="58%" r="70%"><stop offset="0" stop-color="#14349A"/><stop offset="1" stop-color="#050F36"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bgC)"/>{dots}{court}
<circle cx="{you[0]:.0f}" cy="{you[1]:.0f}" r="30" fill="#FF5A36" opacity=".35" filter="url(#bl6)"/><circle cx="{you[0]:.0f}" cy="{you[1]:.0f}" r="11" fill="#FF5A36"/>
{ball('c1', cx, cy-60, 20, 0)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="68" letter-spacing="4" fill="#fff">一起看澳网</text>
<text x="86" y="206" font-family="{SANS}" font-size="25" letter-spacing="6" fill="{LIME}">非官方日程 · 看球社区</text>
{footer.mark(1262, "#fff")}{grain(.12)}'''
    return page(body)
