from lib import *
import footer

META = dict(
    id=259, slug='ren-shadow', title='人', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '静物', '午后', '杂志'], tone='亮色', demo=False,
    concept='傍晚低光，球场地面高度的镜头：两支经典拍形的球拍头靠头立在底线前，合起来是一个「人」字，影子被拉得很长横过场地；远处是球网、挡风屏和树线，太阳落在树后。一撇一捺本来就是互相靠着。',
    use='朋友圈、小红书；上线引导 · 找球搭子',
)

# ---- 球拍（用户给的参考形状，原图 375×980，柄底中心 187,978）----
OX, OY = 187, 978
OUT_L = [(79, 450), (93.5, 480), (109, 510), (123.5, 540), (136, 570), (147, 600), (154, 630), (159, 660), (161, 690)]
IN_L = [(118, 482), (128, 510), (142, 540), (154.5, 570), (164.5, 600), (171.5, 630), (177, 652)]
MID_L = [(105.5, 482), (118.5, 510), (133, 540), (145.3, 570), (155.8, 600), (163, 630), (168, 652), (170, 668)]
mir = lambda pts: [(374 - x, y) for x, y in pts]


def smooth(pts):
    d = f'M{pts[0][0]} {pts[0][1]}'
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]} {p2[1]}'
    return d


def racket(x, y, ang, s, col, dark, sid, grip, shadow=False):
    """有质感的参考拍：双线拍框做成有厚度的框体（渐变 + 高光 + 双线刻痕），直角网线，实心水滴拍喉，直柄。shadow=True 只出投影用的实心剪影。"""
    T = f'<g transform="translate({x} {y}) rotate({ang}) scale({s}) translate({-OX} {-OY})">'
    mid, midr = smooth(MID_L), smooth(mir(MID_L))
    if shadow:
        return (T + '<ellipse cx="187" cy="250" rx="186" ry="249" fill="#000" fill-opacity=".5" stroke="#000" stroke-width="14"/>'
                f'<path d="{mid}" stroke="#000" stroke-width="30" fill="none" stroke-linecap="round"/><path d="{midr}" stroke="#000" stroke-width="30" fill="none" stroke-linecap="round"/>'
                '<rect x="159" y="660" width="54" height="316" rx="8" fill="#000"/></g>')
    grid = ''.join(f'<path d="M{60.5 + 25.4 * i:.1f} 0 V500"/>' for i in range(11)) + ''.join(f'<path d="M0 {9 + 25.4 * k:.1f} H374"/>' for k in range(20))
    return (T + f'<defs><linearGradient id="g{sid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="374" y2="0"><stop offset="0" stop-color="{col}"/><stop offset=".55" stop-color="{col}"/><stop offset="1" stop-color="{dark}"/></linearGradient>'
            f'<linearGradient id="h{sid}" gradientUnits="userSpaceOnUse" x1="160" y1="0" x2="214" y2="0"><stop offset="0" stop-color="{grip[0]}"/><stop offset=".45" stop-color="{grip[1]}"/><stop offset="1" stop-color="{grip[2]}"/></linearGradient>'
            f'<clipPath id="k{sid}"><ellipse cx="187" cy="250" rx="168" ry="229"/></clipPath></defs>'
            # 拍线：浅色线 + 一道淡影，像真有线
            f'<g clip-path="url(#k{sid})" fill="none"><g stroke="#031A11" stroke-width="3" opacity=".25" transform="translate(2 2)">{grid}</g>'
            f'<g stroke="#FFF8E6" stroke-width="3.2" opacity=".72">{grid}</g></g>'
            # 拍框体（外圈到内圈之间整条填满）
            f'<path fill-rule="evenodd" fill="url(#g{sid})" d="M187 0 A187 250 0 1 1 186.9 0 Z M187 17 A170 233 0 1 0 187.1 17 Z"/>'
            f'<path d="{mid}" stroke="url(#g{sid})" stroke-width="27" fill="none" stroke-linecap="round"/><path d="{midr}" stroke="url(#g{sid})" stroke-width="27" fill="none" stroke-linecap="round"/>'
            # 双线刻痕 + 高光
            f'<g fill="none" stroke="#04241A" stroke-width="2.4" opacity=".4"><ellipse cx="187" cy="250" rx="183.5" ry="247"/><ellipse cx="187" cy="250" rx="172" ry="233"/>'
            f'<path d="{smooth(OUT_L)}"/><path d="{smooth(mir(OUT_L))}"/><path d="{smooth(IN_L)}"/><path d="{smooth(mir(IN_L))}"/></g>'
            f'<path d="M92 120 A178 240 0 0 1 150 38" fill="none" stroke="#fff" stroke-width="5" opacity=".5" stroke-linecap="round"/>'
            '<path d="M177 652 H197" stroke="#04241A" stroke-width="3" opacity=".4"/>'
            f'<rect x="159" y="660" width="54" height="290" rx="6" fill="url(#h{sid})"/>'
            + ''.join(f'<path d="M159 {672 + i * 18} l54 -9" stroke="#04241A" stroke-width="2" opacity=".16"/>' for i in range(15)) +
            f'<rect x="156" y="946" width="60" height="32" rx="6" fill="{col}"/><rect x="156" y="946" width="60" height="6" rx="3" fill="#04241A" opacity=".22"/>'
            '</g>')


def svg():
    random.seed(259)
    cream, lime, deep = C['cream'], C['lime'], C['deep']
    HY, F, CH = 620, 1000, 0.5            # 地平线、焦距、镜头离地高度（米）
    sy = lambda z: HY + F * CH / z
    sx = lambda X, z: 540 + F * X / z
    NEAR, NET, FAR = 3.5, 3.5 + 11.885, 3.5 + 23.77
    GY, s = 1055, 0.6
    kx, ky = 0.6, 0.3
    ang = 14.6
    bl, br = 320, 760
    sh_m = f'matrix(1 0 {kx} {-ky} {-kx * GY:.1f} {(1 + ky) * GY:.1f})'
    L = lambda z, X: (sx(X, z), sy(z))
    ln = lambda a, b, w, op=.9: f'<path d="M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}" stroke="#F4EFE0" stroke-width="{w}" opacity="{op}" fill="none"/>'
    lines = (ln(L(NEAR, -9), L(NEAR, 9), 5)
             + ln(L(NEAR, -4.115), L(FAR, -4.115), 3.2) + ln(L(NEAR, 4.115), L(FAR, 4.115), 3.2)
             + ln(L(NEAR, -5.485), L(FAR, -5.485), 3.2) + ln(L(NEAR, 5.485), L(FAR, 5.485), 3.2)
             + ln(L(NET - 6.4, -4.115), L(NET - 6.4, 4.115), 3) + ln(L(NET - 6.4, 0), L(NET, 0), 3)
             + ln(L(FAR, -5.485), L(FAR, 5.485), 2.4) + ln(L(NEAR, 0), L(NEAR - .45, 0), 3))
    nx0, nx1, ntop, nbot = sx(-5.029, NET), sx(5.029, NET), sy(NET) - 59, sy(NET)
    trees = ''.join(f'<ellipse cx="{x}" cy="{random.randint(520, 556)}" rx="{random.randint(46, 90)}" ry="{random.randint(34, 62)}" fill="{random.choice(["#2E7D5B", "#3A8D68", "#2A7352"])}"/>' for x in range(-20, 1120, 56))
    motes = ''.join(f'<circle cx="{random.randint(40, 1040)}" cy="{random.randint(430, 1000)}" r="{random.choice([1.4, 2, 2.6])}" fill="#FFF3C9" opacity="{random.uniform(.2, .6):.2f}"/>' for _ in range(40))
    rk1 = racket(bl, GY, ang, s, '#F6EBD3', '#CDBF9E', 'l', ('#F8EFD9', '#E9DDBF', '#B9AA85'))
    rk2 = racket(br, GY, -ang, s, '#C6EA3D', '#8DB52B', 'r', ('#F8EFD9', '#E9DDBF', '#B9AA85'))
    shd = racket(bl, GY, ang, s, '', '', 'x', None, True) + racket(br, GY, -ang, s, '', '', 'y', None, True)
    body = f'''
<defs>
<linearGradient id="sky259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6D9AA"/><stop offset=".6" stop-color="#F9C99A"/><stop offset="1" stop-color="#FCE3BE"/></linearGradient>
<radialGradient id="sun259" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF6D6"/><stop offset=".15" stop-color="#FFE29A" stop-opacity=".95"/><stop offset=".5" stop-color="#FFC77A" stop-opacity=".32"/><stop offset="1" stop-color="#FFC77A" stop-opacity="0"/></radialGradient>
<linearGradient id="run259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A9A72"/><stop offset=".5" stop-color="#2B8561"/><stop offset="1" stop-color="#1B6B4B"/></linearGradient>
<linearGradient id="in259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#58B488"/><stop offset="1" stop-color="#34906A"/></linearGradient>
<linearGradient id="fn259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A7B5A"/><stop offset="1" stop-color="#1B5F44"/></linearGradient>
<linearGradient id="ray259" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9B0" stop-opacity=".16"/><stop offset="1" stop-color="#FFE9B0" stop-opacity="0"/></linearGradient>
<pattern id="net259" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 0 L9 9 M9 0 L0 9" stroke="#F4EFE0" stroke-width=".9" opacity=".55"/></pattern>
<filter id="blk259" x="-30%" y="-30%" width="160%" height="160%"><feColorMatrix values="0 0 0 0 .01  0 0 0 0 .08  0 0 0 0 .05  0 0 0 1 0"/><feGaussianBlur stdDeviation="5"/></filter>
<filter id="sand259" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="5"/><feColorMatrix type="saturate" values="0"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#sky259)"/>
<circle cx="880" cy="600" r="420" fill="url(#sun259)"/>
<circle cx="880" cy="596" r="40" fill="#FFF8E2"/>
<g opacity=".95">{trees}</g>
<rect y="{sy(32) - 94:.0f}" width="{W}" height="94" fill="url(#fn259)"/>
<g stroke="#0F4A34" stroke-width="2" opacity=".35">{''.join(f'<path d="M{x} {sy(32) - 94:.0f} V{sy(32):.0f}"/>' for x in range(0, 1080, 36))}</g>
<rect y="{sy(32) - 94:.0f}" width="{W}" height="6" fill="#145B41"/>
<!-- 场地：场外深绿，内场浅绿，白线按透视收向地平线 -->
<rect y="{sy(32):.0f}" width="{W}" height="{H - sy(32):.0f}" fill="url(#run259)"/>
<path d="M{sx(-5.485, FAR):.0f} {sy(FAR):.0f} L{sx(5.485, FAR):.0f} {sy(FAR):.0f} L2107 {sy(NEAR):.0f} L-1027 {sy(NEAR):.0f}Z" fill="url(#in259)"/>
<rect y="{sy(32):.0f}" width="{W}" height="{H - sy(32):.0f}" filter="url(#sand259)" opacity=".16" style="mix-blend-mode:overlay"/>
{lines}
<!-- 球网 -->
<rect x="{nx0:.0f}" y="{ntop:.0f}" width="{nx1 - nx0:.0f}" height="{nbot - ntop:.0f}" fill="#0F3B2B" opacity=".35"/>
<rect x="{nx0:.0f}" y="{ntop:.0f}" width="{nx1 - nx0:.0f}" height="{nbot - ntop:.0f}" fill="url(#net259)"/>
<rect x="{nx0:.0f}" y="{ntop - 1:.0f}" width="{nx1 - nx0:.0f}" height="5" fill="#fff"/>
<rect x="{540 - 3}" y="{ntop:.0f}" width="6" height="{nbot - ntop:.0f}" fill="#fff" opacity=".8"/>
<rect x="{nx0 - 3:.0f}" y="{ntop - 3:.0f}" width="7" height="{nbot - ntop + 3:.0f}" fill="#E9E2CD"/><rect x="{nx1 - 3:.0f}" y="{ntop - 3:.0f}" width="7" height="{nbot - ntop + 3:.0f}" fill="#E9E2CD"/>
<!-- 太阳的光束和地面暖光 -->
<g filter="url(#bl28)"><path d="M900 600 L-300 1350 L300 1350Z" fill="url(#ray259)"/></g>
<ellipse cx="760" cy="700" rx="520" ry="60" fill="#FFE2A0" opacity=".2" filter="url(#bl28)"/>
<!-- 影子：两支拍被拉得很长，倒向左前方 -->
<g opacity=".6" filter="url(#blk259)"><g transform="{sh_m}">{shd}</g></g>
<ellipse cx="540" cy="{GY + 14}" rx="190" ry="12" fill="#031A11" opacity=".3" filter="url(#bl6)"/>
{rk1}{rk2}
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
<text x="86" y="1226" font-family="{SANS}" font-size="21" letter-spacing="5" fill="#fff" opacity=".9">在墨尔本，找一个水平差不多的球搭子。</text>
{footer.mark(1282, '#fff', 0.85)}
{grain(.2, True)}'''
    return page(body)
