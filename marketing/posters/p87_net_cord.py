from lib import *

META = dict(
    id=87, slug='net-cord', title='擦网了，先举手', lines=['擦网了，', '先举手。'],
    style=['写实光影', '幽默', '地域梗'], tone='深色', demo=False,
    concept='夜场灯下，球擦着网带翻了过去；球场另一头，一只球拍已经举起来致歉。网球人的默契：赢了这分，先说对不起',
    use='礼貌小常识的会心一笑；新手友好 / 球场默契',
)


def svg():
    random.seed(87)
    mesh = ''.join(f'<path d="M{x} 790 L{x+60} 1180" stroke="#E6F0E9" stroke-width="2" opacity=".18"/><path d="M{x+300} 790 L{x+240} 1180" stroke="#E6F0E9" stroke-width="2" opacity=".18"/>' for x in range(-300, 1100, 60))
    racket = f'''<g transform="translate(850 1030) rotate(18)" stroke="{C['cream']}" stroke-width="7" stroke-linecap="round" fill="none">
<ellipse cx="0" cy="-60" rx="34" ry="46"/><path d="M0 -14 V50"/><path d="M-22 -80 H22 M-26 -60 H26 M-20 -40 H20" stroke-width="2.5" opacity=".7"/>
<path d="M0 50 V90" stroke-width="12"/></g>'''
    body = f'''
<defs><radialGradient id="bg87" cx="50%" cy="0%" r="95%"><stop offset="0" stop-color="#2C7B5A"/><stop offset=".6" stop-color="#0E4331"/><stop offset="1" stop-color="#04150E"/></radialGradient>
<linearGradient id="fd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E4331" stop-opacity="0"/><stop offset=".8" stop-color="#04150E" stop-opacity=".9"/></linearGradient><clipPath id="nc"><rect x="0" y="790" width="1080" height="400"/></clipPath></defs>
<rect width="{W}" height="{H}" fill="url(#bg87)"/>
<g clip-path="url(#nc)">{mesh}<g opacity=".15">{''.join(f'<path d="M0 {y} H1080" stroke="#E6F0E9" stroke-width="2"/>' for y in range(830, 1190, 40))}</g></g>
<rect x="0" y="790" width="1080" height="400" fill="url(#fd)"/><rect x="0" y="742" width="1080" height="56" fill="#F4F7F2"/><rect x="0" y="796" width="1080" height="10" fill="#000" opacity=".3"/>
<path d="M0 742 H1080" stroke="#fff" stroke-width="3"/>
<path d="M120 560 Q300 440 470 600" fill="none" stroke="{C['lime']}" stroke-width="5" stroke-dasharray="3 14" stroke-linecap="round" opacity=".8"/>
<path d="M610 680 Q700 700 760 790" fill="none" stroke="{C['lime']}" stroke-width="5" stroke-dasharray="3 14" stroke-linecap="round" opacity=".8"/>
<ellipse cx="545" cy="758" rx="95" ry="14" fill="#000" opacity=".4" filter="url(#bl14)"/>
{ball('n', 540, 668, 78, rot=-40)}
{racket}
<text x="850" y="1170" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="24" letter-spacing="2" fill="{C['cream']}" opacity=".85">对不起，下一分认真打。</text>
{tag('NET CORD')}
{headline(META['lines'], y=290, size=66, colors=(C['cream'], C['lime']), ls=3, lh=82)}
{wordmark(1268, '#F7EBD6', sub=False, op=.95)}
{grain(.18)}'''
    return page(body)
