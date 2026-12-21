from lib import *
import footer
META = dict(id=270, slug='ao-bounce', title='一起看澳网 · 一路弹到 31', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='一颗球沿 22 天刻度一路弹跳，越弹越低，落在 31 号', use='一起看澳网 入口海报 B')
def svg():
    NAVY, LIME, PAPER = '#0F2D84', '#D8F73F', '#F4EFE2'
    gy = 1030; xa, xb = 90, 990
    # 5 段弹跳，落点在刻度上
    pts = [xa, 330, 560, 745, 880, xb]; hs = [560, 380, 240, 140, 70]
    path = ''; ghosts = ''; shadows = ''
    for k in range(5):
        a, b, h = pts[k], pts[k+1], hs[k]
        path += f'<path d="M{a} {gy} Q{(a+b)/2} {gy-2*h} {b} {gy}" fill="none" stroke="{NAVY}" stroke-width="3" stroke-dasharray="2 13" stroke-linecap="round" opacity=".55"/>'
        shadows += f'<ellipse cx="{b}" cy="{gy+8}" rx="{26+h/14}" ry="6" fill="{NAVY}" opacity=".25"/>'
    # 第二段弹跳顶点放大球 + 之前的残影
    ax, ay = (pts[1]+pts[2])/2, gy-hs[1]
    for t, r, o in ((0.0,16,.18),(0.25,22,.28),(0.5,30,.4)):
        pass
    ghosts += ball('g1', 200, gy-hs[0]*0.9, 20, 10).replace('<g', '<g opacity=".35"', 1)
    ghosts += ball('g2', 700-0, gy-hs[2]*1.0+0, 0.1, 0) if False else ''
    ticks = ''.join(f'<line x1="{xa+(xb-xa)*i/21:.1f}" y1="{gy}" x2="{xa+(xb-xa)*i/21:.1f}" y2="{gy+(30 if i in (0,21) else 16)}" stroke="{NAVY}" stroke-width="3" stroke-linecap="round"/>' for i in range(22))
    body = f'''<rect width="{W}" height="{H}" fill="{PAPER}"/>
<line x1="{xa-30}" y1="{gy}" x2="{xb+30}" y2="{gy}" stroke="{NAVY}" stroke-width="4"/>
{path}{shadows}{ticks}
{ball('top', ax, ay, 74, -30)}{ball('end', xb, gy-24, 24, 20)}
<circle cx="{xb}" cy="{gy-24}" r="44" fill="none" stroke="{NAVY}" stroke-width="3"/>
<text x="{xa}" y="{gy+78}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="34" fill="{NAVY}">10</text>
<text x="{xb}" y="{gy+78}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="34" fill="{NAVY}">31</text>
<text x="{(xa+xb)/2}" y="{gy+78}" text-anchor="middle" font-family="{SANS}" font-size="20" letter-spacing="8" fill="{NAVY}" opacity=".55">JANUARY 2027</text>
<text x="84" y="170" font-family="{SERIF}" font-weight="900" font-size="68" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="226" font-family="{SANS}" font-size="25" letter-spacing="6" fill="{NAVY}" opacity=".7">非官方日程 · 看球社区</text>
{footer.mark(1262, NAVY, ring=PAPER)}{grain(.1)}'''
    return page(body)
