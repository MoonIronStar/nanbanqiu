from lib import *
import footer
META = dict(id=277, slug='ao-daynight', title='一起看澳网 · 日场夜场', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='一个圆一分为二：左半日场清亮，右半夜场深蓝缀星，一颗球卡在分界线上', use='一起看澳网 概念海报：日场夜场都不错过')
def svg():
    random.seed(277); NAVY='#12307F'; cx, cy, R = 540, 740, 350
    stars = ''.join(f'<circle cx="{cx+random.uniform(8,R-10):.0f}" cy="{cy+random.uniform(-R+20,R-20):.0f}" r="{random.choice([1.5,2,3]):.1f}" fill="#fff" opacity="{random.uniform(.4,.95):.2f}"/>' for _ in range(70))
    body = f'''<defs><clipPath id="L"><rect x="{cx-R}" y="{cy-R}" width="{R}" height="{2*R}"/></clipPath><clipPath id="Rr"><rect x="{cx}" y="{cy-R}" width="{R}" height="{2*R}"/></clipPath><clipPath id="C"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath>
<linearGradient id="bg277" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6FCFE"/><stop offset="1" stop-color="#BFE4F2"/></linearGradient>
<linearGradient id="dy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#8FD0EC"/></linearGradient>
<linearGradient id="nt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A1B52"/><stop offset="1" stop-color="#1F46B8"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg277)"/>
<g clip-path="url(#C)"><rect x="{cx-R}" y="{cy-R}" width="{R}" height="{2*R}" fill="url(#dy)"/><rect x="{cx}" y="{cy-R}" width="{R}" height="{2*R}" fill="url(#nt)"/><g clip-path="url(#Rr)">{stars}</g></g>
<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{NAVY}" stroke-width="3" opacity=".25"/>
{ball('dn', cx, cy, 78, -25)}
<text x="{cx-R/2}" y="{cy+R+70}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="36" fill="{NAVY}">日场</text>
<text x="{cx+R/2}" y="{cy+R+70}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="36" fill="{NAVY}">夜场</text>
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="{NAVY}" opacity=".75">从日出看到星空</text>
{footer.mark(1274, NAVY, ring='#BFE4F2')}{grain(.08)}'''
    return page(body)
