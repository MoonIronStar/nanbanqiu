from lib import *
import footer

META = dict(
    id=268, slug='ao-watch-together', title='一起看澳网 · 第一观众集散地',
    lines=['一起看澳网'], style=['澳网季', '极简'], tone='深色', demo=False,
    concept='硬地蓝场 + 球场边线 + 22 天日程刻度，一颗网球落在句号上',
    use='一起看澳网 入口海报：最及时的非官方日程与社区',
)

def svg():
    random.seed(268)
    L = '#F4F1E8'
    # 球场线：竖向简化球场（双打边线、单打边线、发球线、中线），放在下半部，淡白线
    cx, top, bot = 540, 810, 1010
    hw_d, hw_s = 330, 247
    sv = 190  # 发球线距网
    net = (top + bot) / 2
    court = f'''<g fill="none" stroke="{L}" stroke-width="2.5" opacity=".38">
<rect x="{cx-hw_d}" y="{top}" width="{2*hw_d}" height="{bot-top}"/>
<line x1="{cx-hw_s}" y1="{top}" x2="{cx-hw_s}" y2="{bot}"/><line x1="{cx+hw_s}" y1="{top}" x2="{cx+hw_s}" y2="{bot}"/>
<line x1="{cx-hw_s}" y1="{net-sv*0.5}" x2="{cx+hw_s}" y2="{net-sv*0.5}"/><line x1="{cx-hw_s}" y1="{net+sv*0.5}" x2="{cx+hw_s}" y2="{net+sv*0.5}"/>
<line x1="{cx}" y1="{net-sv*0.5}" x2="{cx}" y2="{net+sv*0.5}"/>
<line x1="{cx-hw_d-30}" y1="{net}" x2="{cx+hw_d+30}" y2="{net}" stroke-width="3.5" opacity="1"/>
</g>'''
    # 22 天刻度：1.10 – 1.31，决赛周更高
    n = 22; x0, x1 = 130, 950; y = 1130
    ticks = ''
    for i in range(n):
        x = x0 + (x1-x0)*i/(n-1)
        h = 26 if i not in (0, n-1) else 54
        if i >= n-3: h = 44
        col = '#C6EA3D' if i in (0, n-1) else L
        op = 1 if i in (0, n-1) else .55
        ticks += f'<line x1="{x:.1f}" y1="{y}" x2="{x:.1f}" y2="{y-h}" stroke="{col}" stroke-width="4" stroke-linecap="round" opacity="{op}"/>'
    labs = f'''<g font-family="{SANS}" font-size="24" fill="{L}" letter-spacing="4" font-weight="500">
<text x="{x0-4}" y="{y+52}" fill="#C6EA3D">01.10</text>
<text x="{x1+4}" y="{y+52}" text-anchor="end" fill="#C6EA3D">01.31</text>
<text x="{cx}" y="{y+52}" text-anchor="middle" opacity=".6">MELBOURNE PARK · 2027</text></g>'''
    body = f'''
<defs>
<linearGradient id="bg268" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E3A8C"/><stop offset=".55" stop-color="#0A2A6B"/><stop offset="1" stop-color="#061A45"/></linearGradient>
<radialGradient id="gl268" cx="50%" cy="38%" r="55%"><stop offset="0" stop-color="#3C74D6" stop-opacity=".45"/><stop offset="1" stop-color="#3C74D6" stop-opacity="0"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg268)"/><rect width="{W}" height="{H}" fill="url(#gl268)"/>
{court}
<text x="540" y="168" text-anchor="middle" font-family="{SANS}" font-size="26" letter-spacing="14" fill="{L}" opacity=".75">非 官 方 · 日 程 与 社 区</text>
<line x1="500" y1="196" x2="580" y2="196" stroke="#C6EA3D" stroke-width="3"/>
<text x="546" y="470" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="190" letter-spacing="14" fill="#fff">一起看</text>
<text x="498" y="670" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="190" letter-spacing="14" fill="#fff">澳网</text>
{ball('ao268', 752, 644, 38, -20)}
<text x="540" y="748" text-anchor="middle" font-family="{SERIF}" font-weight="600" font-size="36" letter-spacing="5" fill="{L}" opacity=".92">最及时的日程，第一观众的集散地</text>
{ticks}{labs}
{footer.mark(1262, "#fff")}
{grain(.14)}'''
    return page(body)
