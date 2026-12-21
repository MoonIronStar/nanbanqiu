from lib import *
import footer
META = dict(id=274, slug='ao-bounce-v2', title='一起看澳网 · 一周一弹', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='270 精修：一颗球每个周日落一次地（10/17/24/31），地线下分出资格赛与正赛两段，清凉浅蓝底', use='一起看澳网 入口海报 B2（日程 + 清凉）')
def svg():
    NAVY, AQUA = '#12307F', '#4FB3DE'
    gy = 1000; xa, xb = 100, 980; st = (xb-xa)/21
    X = lambda d: xa + st*(d-10)
    sun = [10, 17, 24, 31]; hs = [600, 330, 150]
    arcs = ''; sh = ''
    for k in range(3):
        a, b, h = X(sun[k]), X(sun[k+1]), hs[k]
        arcs += f'<path d="M{a:.1f} {gy} Q{(a+b)/2:.1f} {gy-2*h} {b:.1f} {gy}" fill="none" stroke="{NAVY}" stroke-width="3" stroke-dasharray="1 14" stroke-linecap="round" opacity=".6"/>'
        sh += f'<ellipse cx="{b:.1f}" cy="{gy+10}" rx="{30+h/12}" ry="6" fill="{NAVY}" opacity=".16"/>'
    ticks = ''
    for d in range(10, 32):
        big = d in sun
        ticks += f'<line x1="{X(d):.1f}" y1="{gy}" x2="{X(d):.1f}" y2="{gy+(34 if big else 15)}" stroke="{NAVY}" stroke-width="{4 if big else 2.5}" stroke-linecap="round" opacity="{1 if big else .55}"/>'
    nums = ''.join(f'<text x="{X(d):.1f}" y="{gy+82}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="38" fill="{NAVY}">{d}</text>' for d in sun)
    wk = ''.join(f'<text x="{X(d):.1f}" y="{gy+112}" text-anchor="middle" font-family="{SANS}" font-size="17" letter-spacing="4" fill="{NAVY}" opacity=".5">周日</text>' for d in sun)
    q0, q1, m0, m1 = X(11), X(16), X(17), X(31)
    br = f'''<path d="M{q0-8:.0f} {gy+158} h{q1-q0+16:.0f}" stroke="{AQUA}" stroke-width="8" stroke-linecap="round"/>
<path d="M{m0-8:.0f} {gy+158} H{m1+8:.0f}" stroke="{NAVY}" stroke-width="8" stroke-linecap="round"/>
<text x="{(q0+q1)/2:.0f}" y="{gy+198}" text-anchor="middle" font-family="{SANS}" font-size="22" letter-spacing="5" fill="{NAVY}" opacity=".75">资格赛 11–16</text>
<text x="{(m0+m1)/2:.0f}" y="{gy+198}" text-anchor="middle" font-family="{SANS}" font-size="22" letter-spacing="5" fill="{NAVY}" opacity=".75">正赛 17–31</text>'''
    ax, ay = (X(10)+X(17))/2, gy-hs[0]
    body = f'''<defs><linearGradient id="bgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6FCFE"/><stop offset=".6" stop-color="#D5EEF7"/><stop offset="1" stop-color="#A9DCEF"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bgB)"/>
<circle cx="{ax:.0f}" cy="{ay:.0f}" r="190" fill="#fff" opacity=".7" filter="url(#bl14)"/>
<line x1="{xa-40}" y1="{gy}" x2="{xb+40}" y2="{gy}" stroke="{NAVY}" stroke-width="4"/>
{arcs}{sh}{ticks}{nums}{wk}{br}
{ball('top', ax, ay, 72, -30)}
<ellipse cx="{xb:.0f}" cy="{gy+8}" rx="28" ry="6" fill="{NAVY}" opacity=".2"/>{ball('end', xb, gy-26, 26, 20)}
<text x="84" y="168" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="222" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">日程与选手，都替你记着</text>
{footer.mark(1268, NAVY, ring='#A9DCEF')}{grain(.08)}'''
    return page(body)
