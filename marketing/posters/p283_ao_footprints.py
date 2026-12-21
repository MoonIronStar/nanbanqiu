from lib import *
import footer
META = dict(id=283, slug='ao-footprints', title='一起看澳网 · 脚印', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='沙滩上两行脚印从两端走来，到球场底线前并成并排，一颗球等在线上', use='一起看澳网 概念海报：路上遇见')
def bez(p, t):
    u = 1-t
    x = u**3*p[0][0]+3*u*u*t*p[1][0]+3*u*t*t*p[2][0]+t**3*p[3][0]
    y = u**3*p[0][1]+3*u*u*t*p[1][1]+3*u*t*t*p[2][1]+t**3*p[3][1]
    return x, y
def prints(p, n, fade):
    s = ''
    for i in range(n):
        t = i/(n-1); x, y = bez(p, t); x2, y2 = bez(p, min(1, t+.01)); x1, y1 = bez(p, max(0, t-.01))
        ang = math.degrees(math.atan2(y2-y1, x2-x1))+90
        side = 1 if i % 2 else -1
        op = .55*(1-fade*(1-t)**2.2)
        s += f'<g transform="translate({x:.1f} {y:.1f}) rotate({ang:.1f}) translate({side*15} 0)" opacity="{op:.2f}"><ellipse cx="0" cy="-9" rx="15" ry="26" fill="#9C7B4A"/><ellipse cx="0" cy="30" rx="11" ry="12" fill="#9C7B4A"/></g>'
    return s
def svg():
    NAVY='#12307F'
    L = prints([(190,1215),(220,1000),(420,900),(498,640)], 13, .9)
    R = prints([(890,1215),(860,1000),(660,900),(582,640)], 13, .9)
    body = f'''<defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B9BCB"/><stop offset="1" stop-color="#8FD6E8"/></linearGradient>
<linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6E9CF"/><stop offset="1" stop-color="#EBD7AE"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#sand)"/>
<path d="M0 0H{W}V300 C 800 360 700 270 500 320 C 300 370 160 290 0 330 Z" fill="url(#sea)"/>
<path d="M0 330 C 160 290 300 370 500 320 C 700 270 800 360 {W} 300" fill="none" stroke="#fff" stroke-width="10" opacity=".85" stroke-linecap="round"/>
<path d="M0 352 C 160 312 300 392 500 342 C 700 292 800 382 {W} 322" fill="none" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/>
<g fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".95"><line x1="190" y1="560" x2="890" y2="560"/><line x1="190" y1="560" x2="190" y2="1040"/><line x1="890" y1="560" x2="890" y2="1040"/><line x1="540" y1="560" x2="540" y2="500" stroke-width="7"/></g>
{L}{R}
<ellipse cx="546" cy="590" rx="30" ry="9" fill="#7A5C2E" opacity=".2" filter="url(#bl6)"/>
{ball('fp', 540, 560, 30, -20)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="#fff">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="#fff" opacity=".9">一月，球场见</text>
{footer.mark(1290, NAVY, ring='#EBD7AE')}{grain(.08)}'''
    return page(body)
