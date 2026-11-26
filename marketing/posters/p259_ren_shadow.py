from lib import *
import footer
from moment import racket

META = dict(
    id=259, slug='ren-shadow', title='人', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '静物', '午后', '杂志'], tone='亮色', demo=False,
    concept='傍晚低光，两支拍头靠头立在场地上，合起来是一个「人」字；影子被拉得很长，横过白线，在场地上写出一个大大的人。一撇一捺本来就是互相靠着。主角只有两支拍和它们的影子，人不出场。',
    use='朋友圈、小红书；上线引导 · 找球搭子',
)


def classic(x, y, ang, s, fill, sid, grip='#F7EBD6'):
    """经典木拍造型（宽椭圆拍头、三角拍喉、缠带手柄），带一圈深色描边。(x,y)=柄底，ang=偏离竖直角。"""
    ink = '#0B3B2A'
    hs = ''.join(f'<path d="M{-80 + i * 16} -500 V-240"/>' for i in range(11)) + ''.join(f'<path d="M-100 {-490 + i * 16} H100"/>' for i in range(17))
    parts = lambda col, w: (
        f'<ellipse cx="0" cy="-370" rx="100" ry="128" fill="none" stroke="{col}" stroke-width="{w}"/>'
        f'<path d="M-13 -170 L-52 -252 M13 -170 L52 -252" stroke="{col}" stroke-width="{w - 1}" stroke-linecap="round"/>'
        f'<path d="M-56 -248 H56 L0 -204Z" fill="{col}" stroke="{col}" stroke-width="{w - 3}" stroke-linejoin="round"/>')
    wraps = ''.join(f'<path d="M-14 {-i * 16} l28 -10" stroke="{ink}" stroke-width="3" opacity=".75"/>' for i in range(1, 10))
    return (f'<g transform="translate({x} {y}) rotate({ang}) scale({s})">'
            f'<clipPath id="cs{sid}"><ellipse cx="0" cy="-370" rx="94" ry="122"/></clipPath>'
            f'<g clip-path="url(#cs{sid})" stroke="{ink}" stroke-width="2" opacity=".55"><g transform="rotate(38 0 -370)">{hs}</g></g>'
            + parts(ink, 24) + parts(fill, 12) +
            f'<path d="M-9 -196 L-9 -150 M9 -196 L9 -150" stroke="{ink}" stroke-width="20" stroke-linecap="round"/>'
            f'<path d="M-9 -196 L-9 -150 M9 -196 L9 -150" stroke="{fill}" stroke-width="8" stroke-linecap="round"/>'
            f'<rect x="-15" y="-160" width="30" height="160" rx="10" fill="{grip}" stroke="{ink}" stroke-width="4"/>' + wraps +
            f'<rect x="-19" y="-12" width="38" height="16" rx="7" fill="{ink}"/></g>')


def svg():
    random.seed(259)
    cream, lime, deep = C['cream'], C['lime'], C['deep']
    GY = 1010                                  # 拍柄着地线
    kx, ky = 0.72, 0.4                       # 影子倒向左前方（太阳在右后方）
    r1 = classic(350, GY, 13, 1.05, '#F7EBD6', 'l259')
    r2 = classic(730, GY, -13, 1.05, lime, 'r259')
    def P(base, ang, lx, ly, sc=1.05):
        a = math.radians(ang); x, y = lx * sc, ly * sc
        wx = base + x * math.cos(a) - y * math.sin(a); wy = GY + x * math.sin(a) + y * math.cos(a)
        return wx + kx * (wy - GY), GY + ky * (GY - wy)
    def shadow_of(base, ang):
        pts = [P(base, ang, 106 * math.cos(t), -370 + 134 * math.sin(t)) for t in [i * math.pi / 20 for i in range(40)]]
        poly = ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
        a1, a2, a3, a4 = P(base, ang, 0, 0), P(base, ang, 0, -180), P(base, ang, -52, -252), P(base, ang, 52, -252)
        return (f'<polygon points="{poly}" fill="#031A11" opacity=".9"/>'
                f'<path d="M{a1[0]:.1f} {a1[1]:.1f} L{a2[0]:.1f} {a2[1]:.1f}" stroke="#031A11" stroke-width="26" stroke-linecap="round"/>'
                f'<path d="M{a2[0]:.1f} {a2[1]:.1f} L{a3[0]:.1f} {a3[1]:.1f} M{a2[0]:.1f} {a2[1]:.1f} L{a4[0]:.1f} {a4[1]:.1f}" stroke="#031A11" stroke-width="12" stroke-linecap="round"/>')
    m = ''
    lines = ''.join(f'<path d="M540 640 L{x} 1350" stroke="{cream}" stroke-width="5" opacity=".45"/>' for x in (-340, 1420))
    lines += f'<path d="M0 790 H1080 M0 770 H1080" stroke="{cream}" stroke-width="5" opacity="0"/><path d="M0 800 H1080" stroke="{cream}" stroke-width="6" opacity=".55"/><path d="M0 1130 H1080" stroke="{cream}" stroke-width="9" opacity=".5"/>'
    motes = ''.join(f'<circle cx="{random.randint(40, 1040)}" cy="{random.randint(120, 900)}" r="{random.choice([1.5, 2, 2.5, 3])}" fill="#FFF3C9" opacity="{random.uniform(.25, .7):.2f}"/>' for _ in range(46))
    body = f'''
<defs>
<linearGradient id="sky259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7DDB2"/><stop offset=".55" stop-color="#F9C99A"/><stop offset="1" stop-color="#FCE8C6"/></linearGradient>
<linearGradient id="gr259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3FA474"/><stop offset=".5" stop-color="#1F7A58"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<radialGradient id="sun259" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF6D6"/><stop offset=".18" stop-color="#FFE29A" stop-opacity=".95"/><stop offset=".5" stop-color="#FFC77A" stop-opacity=".35"/><stop offset="1" stop-color="#FFC77A" stop-opacity="0"/></radialGradient>
<radialGradient id="gl259" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".6"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></radialGradient>
<filter id="blk259" x="-20%" y="-20%" width="140%" height="140%"><feColorMatrix values="0 0 0 0 .015  0 0 0 0 .1  0 0 0 0 .06  0 0 0 1 0"/><feGaussianBlur stdDeviation="3"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#sky259)"/>
<circle cx="900" cy="640" r="460" fill="url(#sun259)"/>
<circle cx="900" cy="640" r="46" fill="#FFF8E2"/>
<!-- 远处树线 -->
<path d="M0 612 Q90 540 190 590 Q300 520 420 596 Q540 548 640 600 Q760 536 880 596 Q990 556 1080 598 V660 H0Z" fill="#2E8B63" opacity=".85"/>
<rect y="640" width="{W}" height="{H - 640}" fill="url(#gr259)"/>
<ellipse cx="900" cy="690" rx="520" ry="70" fill="url(#gl259)"/>
{lines}
<!-- 影子：两支拍合起来的「人」，被拉得很长 -->
<g opacity=".38" filter="url(#bl6)">{shadow_of(350, 13)}{shadow_of(730, -13)}</g>
<ellipse cx="540" cy="{GY + 16}" rx="150" ry="14" fill="#031A11" opacity=".28" filter="url(#bl6)"/>
{r1}{r2}
{ball('c259', 540, GY - 24, 24, -30)}
<g opacity=".8">{motes}</g>
<!-- 版面 -->
<g stroke="{deep}" stroke-width="2" opacity=".2" fill="none"><rect x="48" y="48" width="984" height="1254"/></g>
<g fill="{deep}" font-family="{SANS}" font-weight="600" font-size="16" letter-spacing="9" opacity=".75">
 <text x="84" y="104">NANBANQIU  /  VOL.02</text><text x="996" y="104" text-anchor="end">GOLDEN HOUR</text>
</g>
<text x="80" y="262" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{deep}">一个人练，</text>
<text x="80" y="372" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{deep}">不如两个人打。</text>
<text x="86" y="428" font-family="{SANS}" font-size="22" letter-spacing="6" fill="{deep}" opacity=".78">「人」字，本来就是两笔互相靠着。</text>
<text x="86" y="1226" font-family="{SANS}" font-size="21" letter-spacing="5" fill="#fff" opacity=".88">在墨尔本，找一个水平差不多的球搭子。</text>
{footer.mark(1280, '#fff', 0.85)}
{grain(.2, True)}'''
    return page(body)
