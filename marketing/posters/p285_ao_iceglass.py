from lib import *
import footer
META = dict(id=285, slug='ao-iceglass', title='一起看澳网 · 冰镇', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='一杯冰水：两块冰贴着浮在水面，旁边一颗球，气泡往上冒；夏日清凉', use='一起看澳网 概念海报：夏天并肩')
def cube(x, y, s, rot, k):
    return f'<g transform="translate({x} {y}) rotate({rot})"><rect x="{-s/2}" y="{-s/2}" width="{s}" height="{s}" rx="{s*.16:.0f}" fill="#fff" fill-opacity=".38" stroke="#fff" stroke-width="4" stroke-opacity=".9"/><rect x="{-s/2+10}" y="{-s/2+10}" width="{s*.35:.0f}" height="{s*.2:.0f}" rx="6" fill="#fff" fill-opacity=".6"/></g>'
def svg():
    NAVY='#12307F'; random.seed(285)
    tl, tr, bl, br_, top, bot = 330, 750, 380, 700, 430, 1130
    glass = f'M{tl} {top} L{tr} {top} L{br_} {bot} Q{br_} {bot+34} {br_-34} {bot+34} L{bl+34} {bot+34} Q{bl} {bot+34} {bl} {bot} Z'
    wl = 520
    water = f'M{tl+14} {wl} L{tr-14} {wl} L{br_-8} {bot-6} Q{br_-8} {bot+22} {br_-38} {bot+22} L{bl+38} {bot+22} Q{bl+8} {bot+22} {bl+8} {bot-6} Z'
    bub = ''.join(f'<circle cx="{random.uniform(430,650):.0f}" cy="{random.uniform(580,1090):.0f}" r="{random.choice([4,5,6,8,10]) }" fill="none" stroke="#fff" stroke-width="2.5" opacity="{random.uniform(.5,.9):.2f}"/>' for _ in range(22))
    body = f'''<defs><linearGradient id="bg285" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBFEFE"/><stop offset="1" stop-color="#BFE5F3"/></linearGradient>
<linearGradient id="wt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A8E1F2" stop-opacity=".85"/><stop offset="1" stop-color="#3FA7D6" stop-opacity=".85"/></linearGradient>
<clipPath id="gc"><path d="{water}"/></clipPath></defs>
<rect width="{W}" height="{H}" fill="url(#bg285)"/>
<ellipse cx="560" cy="{bot+46}" rx="300" ry="26" fill="{NAVY}" opacity=".14" filter="url(#bl6)"/>
<path d="{water}" fill="url(#wt)"/>
<g clip-path="url(#gc)">{bub}<ellipse cx="540" cy="{wl}" rx="210" ry="14" fill="#fff" opacity=".5"/></g>
<path d="{glass}" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>
<path d="M{tl+36} {top+40} L{bl+44} {bot-70}" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".7"/>
{cube(470, wl-26, 112, -10, 1)}{cube(600, wl-12, 96, 14, 2)}
{ball('ig', 548, wl+110, 46, -20)}
<line x1="640" y1="{top-70}" x2="700" y2="{wl+180}" stroke="{NAVY}" stroke-width="10" stroke-linecap="round" opacity=".85"/>
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">一月，清清凉凉地见</text>
{footer.mark(1290, NAVY, ring='#BFE5F3')}{grain(.08)}'''
    return page(body)
