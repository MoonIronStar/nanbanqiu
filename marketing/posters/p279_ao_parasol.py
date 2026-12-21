from lib import *
import footer
META = dict(id=279, slug='ao-parasol', title='一起看澳网 · 同一把伞', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='夏日一把大阳伞下并排两张躺椅，一起等开球', use='一起看澳网 概念海报：夏日陪伴')
def chair(x, y, col):
    return f'<g stroke="{col}" stroke-linecap="round" fill="none"><line x1="{x}" y1="{y}" x2="{x-52}" y2="{y-130}" stroke-width="24"/><line x1="{x}" y1="{y}" x2="{x+118}" y2="{y}" stroke-width="20"/><line x1="{x+118}" y1="{y}" x2="{x+132}" y2="{y+78}" stroke-width="12"/><line x1="{x+4}" y1="{y+6}" x2="{x-8}" y2="{y+78}" stroke-width="12"/></g>'
def svg():
    NAVY='#12307F'; cx, cy, R = 540, 600, 340; gy = 1090
    wedges = ''
    n = 8
    for i in range(n):
        a0 = math.pi + math.pi*i/n; a1 = math.pi + math.pi*(i+1)/n
        p0 = (cx+R*math.cos(a0), cy+R*math.sin(a0)); p1 = (cx+R*math.cos(a1), cy+R*math.sin(a1))
        wedges += f'<path d="M{cx} {cy} L{p0[0]:.1f} {p0[1]:.1f} A{R} {R} 0 0 1 {p1[0]:.1f} {p1[1]:.1f} Z" fill="{"#12307F" if i%2==0 else "#F6FCFE"}"/>'
    body = f'''<defs><linearGradient id="bg279" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6FCFE"/><stop offset="1" stop-color="#B5E0F1"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg279)"/>
<ellipse cx="{cx}" cy="{gy+16}" rx="440" ry="22" fill="{NAVY}" opacity=".12"/>
<line x1="{cx}" y1="{cy}" x2="{cx}" y2="{gy+10}" stroke="{NAVY}" stroke-width="10" stroke-linecap="round"/>
{wedges}<line x1="{cx-R}" y1="{cy}" x2="{cx+R}" y2="{cy}" stroke="{NAVY}" stroke-width="6" stroke-linecap="round"/>
{chair(290, gy-80, NAVY)}{chair(640, gy-80, '#4FB3DE')}
{ball('pb', 540, gy-24, 22, 10)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">这个夏天，有人陪你看球</text>
{footer.mark(1274, NAVY, ring='#B5E0F1')}{grain(.08)}'''
    return page(body)
