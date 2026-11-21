from lib import *

META = dict(
    id=85, slug='cheers-cans', title='输的请', lines=['打完球，', '输的请。'],
    style=['写实光影', '幽默', '暖色'], tone='深色', demo=False,
    concept='两只球罐在暮色里碰杯，碰出一点火花；底下一行小字：其实谁请都行',
    use='打完球的朋友圈 / 小红书配图；约球之后的那点温暖',
)


def can(i, bx, by, ang):
    h, w = 430, 112
    return f'''<g transform="translate({bx} {by}) rotate({ang})">
<defs><linearGradient id="cg{i}" x1="0" x2="1"><stop offset="0" stop-color="#8FB82A"/><stop offset=".3" stop-color="#D7F25A"/><stop offset=".7" stop-color="#B7DB3A"/><stop offset="1" stop-color="#6E9A1E"/></linearGradient>
<linearGradient id="lg{i}" x1="0" x2="1"><stop offset="0" stop-color="#C9BFA6"/><stop offset=".4" stop-color="#F7EBD6"/><stop offset="1" stop-color="#B8AC90"/></linearGradient></defs>
<path d="M{-w} {-h} V0 Q0 28 {w} 0 V{-h}" fill="url(#cg{i})"/>
<path d="M{-w} -300 H{w} V-130 H{-w} Z" fill="url(#lg{i})"/>
<path d="M{-w} -130 Q0 -102 {w} -130" fill="none" stroke="#0B3B2A" stroke-width="3" opacity=".25"/>
<text x="0" y="-232" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="34" fill="#0B3B2A">TENNIS</text>
<text x="0" y="-196" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="22" letter-spacing="6" fill="#0B3B2A" opacity=".75">×3 BALLS</text>
<circle cx="0" cy="-165" r="9" fill="{C['lime']}" stroke="#0B3B2A" stroke-width="2"/>
<ellipse cx="0" cy="{-h}" rx="{w}" ry="24" fill="#DDE3DC"/><ellipse cx="0" cy="{-h}" rx="{w-12}" ry="17" fill="#9AA79F"/>
<path d="M-60 {-h-2} a60 22 0 1 1 120 0" fill="none" stroke="#F4F7F2" stroke-width="7" stroke-linecap="round" transform="translate(0 6)"/>
</g>'''


def svg():
    random.seed(85)
    sp = ''.join(f'<path d="M540 640 L{540+d*math.cos(a):.0f} {640+d*math.sin(a):.0f}" stroke="#FFF3C8" stroke-width="5" stroke-linecap="round"/>'
                 for a, d in [(-1.9, 90), (-1.45, 120), (-1.0, 90), (-2.3, 60), (-.7, 60)])
    body = f'''
<defs><linearGradient id="bg85" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14503B"/><stop offset=".55" stop-color="#2B6F4E"/><stop offset="1" stop-color="#0A2A1E"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg85)"/>
<circle cx="540" cy="700" r="330" fill="#FFD98A" opacity=".28" filter="url(#bl60)"/>
<ellipse cx="540" cy="1062" rx="400" ry="34" fill="#000" opacity=".45" filter="url(#bl28)"/>
{can(1, 310, 1050, 15)}{can(2, 770, 1050, -15)}
<g opacity=".95">{sp}</g>
{tag('AFTER THE MATCH')}
{headline(META['lines'], y=290, size=66, colors=(C['cream'], C['lime']), ls=3, lh=82)}
<text x="540" y="1178" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="26" letter-spacing="3" fill="{C['cream']}" opacity=".8">（其实谁请都行。）</text>
{wordmark(1268, '#F7EBD6', sub=False, op=.95)}
{grain(.18)}'''
    return page(body)
