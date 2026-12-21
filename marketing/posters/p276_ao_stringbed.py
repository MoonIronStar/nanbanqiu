from lib import *
import footer
META = dict(id=276, slug='ao-stringbed', title='一起看澳网 · 网线即日程', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='球拍网线当日程格子，每个交叉点落一颗球', use='一起看澳网 概念海报：每一格都有球')
def svg():
    random.seed(276); NAVY='#12307F'; cx, cy, rx, ry = 540, 640, 290, 360
    vs = ''.join(f'<line x1="{cx-rx+ (2*rx)*i/10:.1f}" y1="{cy-ry}" x2="{cx-rx+(2*rx)*i/10:.1f}" y2="{cy+ry}"/>' for i in range(11))
    hs = ''.join(f'<line x1="{cx-rx}" y1="{cy-ry+(2*ry)*j/12:.1f}" x2="{cx+rx}" y2="{cy-ry+(2*ry)*j/12:.1f}"/>' for j in range(13))
    balls = ''
    cells = [(i, j) for i in range(1, 10) for j in range(1, 12) if ((i-5)/4.4)**2 + ((j-6)/5.5)**2 < 1]
    random.shuffle(cells)
    for k, (i, j) in enumerate(cells[:13]):
        x = cx-rx+2*rx*i/10; y = cy-ry+2*ry*j/12
        balls += ball(f's{k}', x, y, 17 if k else 30, random.randint(0, 360)) if k else ''
    big = cells[0]; bx = cx-rx+2*rx*big[0]/10; by = cy-ry+2*ry*big[1]/12
    balls += ball('sb', bx, by, 32, -20) + f'<circle cx="{bx}" cy="{by}" r="52" fill="none" stroke="{NAVY}" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>'
    body = f'''<defs><clipPath id="rk"><ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}"/></clipPath><linearGradient id="bg276" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6FCFE"/><stop offset="1" stop-color="#CFEAF4"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg276)"/>
<rect x="{cx-22}" y="{cy+ry+10}" width="44" height="190" rx="14" fill="{NAVY}"/><path d="M{cx-120} {cy+ry-30} L{cx-22} {cy+ry+80} M{cx+120} {cy+ry-30} L{cx+22} {cy+ry+80}" stroke="{NAVY}" stroke-width="18" fill="none" stroke-linecap="round"/>
<g clip-path="url(#rk)" stroke="{NAVY}" stroke-width="2.2" opacity=".5">{vs}{hs}</g>
<ellipse cx="{cx}" cy="{cy}" rx="{rx+10}" ry="{ry+10}" fill="none" stroke="{NAVY}" stroke-width="26"/>
{balls}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">每一格，都是一场球</text>
{footer.mark(1274, NAVY, ring='#CFEAF4')}{grain(.08)}'''
    return page(body)
