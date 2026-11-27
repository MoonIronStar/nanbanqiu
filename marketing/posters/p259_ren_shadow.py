from lib import *
import footer

META = dict(
    id=259, slug='ren-shadow', title='人', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '静物', '午后', '杂志'], tone='亮色', demo=False,
    concept='傍晚逆光、浅景深的微距镜头：两支球拍头靠头立在底线前，合起来是一个「人」字；逆光让拍框边缘镀上一圈金边，拍线像发光的细丝；远处的球网、挡风屏和树线虚化成奶油般的光斑，长长的影子倒向镜头左前方。',
    use='朋友圈、小红书；上线引导 · 找球搭子',
)

# ---------------------------------------------------------------------------
# 球拍：外形严格按用户的参考图（高椭圆拍头、水滴拍喉、直柄，原图 375×980），
# 细节按真实球拍补足：拍框厚度 + 逆光金边、拍线孔套环、拍线、缠带手柄、端帽。
# ---------------------------------------------------------------------------
OX, OY = 187, 978
OUT_L = [(79, 450), (93.5, 480), (109, 510), (123.5, 540), (136, 570), (147, 600), (154, 630), (159, 660), (161, 690)]
IN_L = [(118, 482), (128, 510), (142, 540), (154.5, 570), (164.5, 600), (171.5, 630), (177, 652)]
MID_L = [(105.5, 482), (118.5, 510), (133, 540), (145.3, 570), (155.8, 600), (163, 630), (168, 652), (170, 670)]
mir = lambda pts: [(374 - x, y) for x, y in pts]
CX, CY, RXO, RYO, RXI, RYI = 187, 250, 187, 250, 168, 231


def smooth(pts):
    d = f'M{pts[0][0]} {pts[0][1]}'
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]} {p2[1]}'
    return d


RING = (f'M{CX} {CY - RYO} A{RXO} {RYO} 0 1 1 {CX - .1} {CY - RYO} Z '
        f'M{CX} {CY - RYI} A{RXI} {RYI} 0 1 0 {CX + .1} {CY - RYI} Z')
MID, MIDR = smooth(MID_L), smooth(mir(MID_L))
STR_X = [60.5 + 25.4 * i for i in range(11)]
STR_Y = [9 + 25.4 * k for k in range(19)]


def grommets():
    out = []
    for x in STR_X:
        t = (x - CX) / RXI
        if abs(t) >= 1:
            continue
        dy = RYI * math.sqrt(1 - t * t)
        for yy, sg in ((CY - dy, -1), (CY + dy, 1)):
            if sg == 1 and yy > 468:
                continue
            ang = math.degrees(math.atan2(sg * (RXI ** 2) * 0 + (yy - CY) / RYI ** 2, (x - CX) / RXI ** 2))
            out.append((x, yy, ang))
    for y in STR_Y:
        t = (y - CY) / RYI
        if abs(t) >= 1 or y > 466:
            continue
        dx = RXI * math.sqrt(1 - t * t)
        for xx in (CX - dx, CX + dx):
            ang = math.degrees(math.atan2((y - CY) / RYI ** 2, (xx - CX) / RXI ** 2))
            out.append((xx, y, ang))
    return out


GROM = grommets()


def racket(x, y, ang, s, tone, sid, shadow=False):
    """tone: dict(base, shade, rim, hi, cap, tape)。逆光：正面偏暗，右侧一圈暖金边。"""
    T = f'<g transform="translate({x} {y}) rotate({ang}) scale({s}) translate({-OX} {-OY})">'
    if shadow:
        return (T + '<ellipse cx="187" cy="250" rx="186" ry="249" fill="#000" fill-opacity=".55" stroke="#000" stroke-width="14"/>'
                f'<path d="{MID}" stroke="#000" stroke-width="30" fill="none" stroke-linecap="round"/><path d="{MIDR}" stroke="#000" stroke-width="30" fill="none" stroke-linecap="round"/>'
                '<rect x="159" y="660" width="54" height="318" rx="8" fill="#000"/></g>')
    b, sh, rim, hi, cap, tape = (tone[k] for k in ('base', 'shade', 'rim', 'hi', 'cap', 'tape'))
    grid_v = ''.join(f'<path d="M{x_:.1f} 0 V500"/>' for x_ in STR_X)
    grid_h = ''.join(f'<path d="M0 {y_:.1f} H374"/>' for y_ in STR_Y)
    frame = lambda fill: (f'<path fill-rule="evenodd" fill="{fill}" d="{RING}"/>'
                          f'<path d="{MID}" stroke="{fill}" stroke-width="27" fill="none" stroke-linecap="round"/><path d="{MIDR}" stroke="{fill}" stroke-width="27" fill="none" stroke-linecap="round"/>'
                          f'<rect x="159" y="660" width="54" height="290" rx="6" fill="{fill}"/>')
    gro = ''.join(f'<rect x="{gx - 3.6:.1f}" y="{gy - 2:.1f}" width="7.2" height="4" rx="1.6" transform="rotate({ga:.1f} {gx:.1f} {gy:.1f})"/>' for gx, gy, ga in GROM)
    # 缠带：斜向重叠的带子，每条带有亮边和暗边
    wraps = ''
    for j in range(17):
        y0 = 690 + j * 16.2
        wraps += (f'<path d="M159 {y0 + 10:.1f} L213 {y0 - 4:.1f}" stroke="#2A2418" stroke-width="2.2" opacity=".22"/>'
                  f'<path d="M159 {y0 + 13:.1f} L213 {y0 - 1:.1f}" stroke="#fff" stroke-width="1.6" opacity=".30"/>')
    dots = ''.join(f'<circle cx="{171 + c * 14}" cy="{700 + r * 16.2 - c * 3.7:.1f}" r="1.5"/>' for r in range(16) for c in range(3))
    brand = ('<g transform="translate(187 600)"><circle cx="-6" cy="-3" r="5" fill="#C6EA3D"/><circle cx="5" cy="4" r="3.4" fill="#C6EA3D" stroke="#04241A" stroke-width="1.2"/></g>')
    return (T + f'<defs>'
            f'<linearGradient id="f{sid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="374" y2="0"><stop offset="0" stop-color="{sh}"/><stop offset=".5" stop-color="{b}"/><stop offset="1" stop-color="{hi}"/></linearGradient>'
            f'<linearGradient id="h{sid}" gradientUnits="userSpaceOnUse" x1="159" y1="0" x2="213" y2="0"><stop offset="0" stop-color="{sh}"/><stop offset=".55" stop-color="{b}"/><stop offset="1" stop-color="{hi}"/></linearGradient>'
            f'<clipPath id="k{sid}"><ellipse cx="187" cy="250" rx="169" ry="232"/></clipPath><clipPath id="hk{sid}"><rect x="159" y="660" width="54" height="290" rx="6"/></clipPath>'
            f'<filter id="gl{sid}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.6"/></filter></defs>'
            # 拍线：逆光里是发亮的细丝，先铺一层柔光再画线
            f'<g clip-path="url(#k{sid})" fill="none"><g stroke="#FFE9B0" stroke-width="6" opacity=".35" filter="url(#gl{sid})">{grid_v}{grid_h}</g>'
            f'<g stroke="#04241A" stroke-width="2.6" opacity=".28" transform="translate(1.6 2.2)">{grid_v}{grid_h}</g>'
            f'<g stroke="#FFF6DC" stroke-width="2.7" opacity=".9">{grid_v}{grid_h}</g></g>'
            # 金边：整支拍先用亮色画一遍，再把本体向左错开几个像素，右侧留下一圈亮边
            f'{frame(rim)}'
            f'<g transform="translate(-7 2)">{frame(f"url(#f{sid})")}'
            f'<path d="{RING}" fill="none" stroke="#04241A" stroke-width="2.2" opacity=".35" fill-rule="evenodd"/>'
            f'<ellipse cx="187" cy="250" rx="168" ry="231" fill="none" stroke="#04241A" stroke-width="5" opacity=".28"/>'
            f'<g fill="#2A2418" opacity=".78">{gro}</g>'
            f'<path d="M68 160 A178 240 0 0 1 120 56" fill="none" stroke="#fff" stroke-width="5" opacity=".42" stroke-linecap="round"/>'
            f'<path d="{smooth(IN_L)}" stroke="#04241A" stroke-width="2.4" fill="none" opacity=".4"/><path d="{smooth(mir(IN_L))}" stroke="#04241A" stroke-width="2.4" fill="none" opacity=".4"/>'
            f'<path d="M177 652 H197" stroke="#04241A" stroke-width="3" opacity=".45"/>'
            f'<g clip-path="url(#hk{sid})"><rect x="159" y="660" width="54" height="290" fill="url(#h{sid})"/>{wraps}<g fill="#04241A" opacity=".22">{dots}</g>'
            f'<rect x="159" y="660" width="54" height="26" fill="{tape}"/><rect x="159" y="684" width="54" height="3.4" fill="#04241A" opacity=".45"/><rect x="159" y="660" width="54" height="26" fill="url(#h{sid})" opacity=".35"/></g>'
            f'<path d="M159 940 L213 940 L218 978 L154 978 Z" fill="{cap}"/><path d="M159 940 H213" stroke="#fff" stroke-width="2" opacity=".35"/>'
            f'<path d="M154 976 H218" stroke="#04241A" stroke-width="3" opacity=".4"/></g></g>')


def svg():
    random.seed(259)
    cream, lime, deep = C['cream'], C['lime'], C['deep']
    HY, F, CH = 620, 1000, 0.55          # 地平线、焦距、镜头离地（米）
    sy = lambda z: HY + F * CH / z
    sx = lambda X, z: 540 + F * X / z
    NEAR, NET, FAR = 5.0, 5.0 + 11.885, 5.0 + 23.77          # 底线 / 球网 / 对面底线（米，离镜头）
    GY, s, ang = 1062, 0.6, 14.6
    kx, ky = 0.6, 0.3
    bl, br = 320, 760
    sh_m = f'matrix(1 0 {kx} {-ky} {-kx * GY:.1f} {(1 + ky) * GY:.1f})'
    P = lambda z, X: (sx(X, z), sy(z))
    ln = lambda a, b, w, op=.92: f'<path d="M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}" stroke="#F4EFE0" stroke-width="{w}" opacity="{op}" fill="none"/>'
    lines = (ln(P(NEAR, -9), P(NEAR, 9), 4.5)
             + ''.join(ln(P(NEAR, X), P(FAR, X), 2.6) for X in (-5.485, -4.115, 4.115, 5.485))
             + ln(P(NET - 6.4, -4.115), P(NET - 6.4, 4.115), 2.4) + ln(P(NET - 6.4, 0), P(NET, 0), 2.4)
             + ln(P(FAR, -5.485), P(FAR, 5.485), 2) + ln(P(NEAR, 0), P(NEAR - .35, 0), 2.6))
    # 双打球网：网柱在双打边线外 0.914 米，网高 1.07（柱）/ 0.914（中）
    px0, px1 = sx(-6.4, NET), sx(6.4, NET)
    ntop_p, ntop_c, nb = sy(NET) - F * (1.07 - CH) / NET + 0 * 1, 0, sy(NET)
    ntop_p = HY + F * (CH - 1.07) / NET
    ntop_c = HY + F * (CH - 0.914) / NET
    sag = f'M{px0:.0f} {ntop_p:.1f} Q540 {ntop_c + 2:.1f} {px1:.0f} {ntop_p:.1f}'
    trees = ''.join(f'<ellipse cx="{x}" cy="{random.randint(512, 552)}" rx="{random.randint(48, 92)}" ry="{random.randint(34, 64)}" fill="{random.choice(["#2E7D5B", "#3A8D68", "#2A7352", "#43986F"])}"/>' for x in range(-30, 1120, 52))
    bokeh = ''.join(f'<circle cx="{random.randint(20, 1060)}" cy="{random.randint(430, 640)}" r="{random.choice([14, 18, 24, 30, 38])}" fill="#FFE7A8" opacity="{random.uniform(.10, .26):.2f}" stroke="#FFF3CE" stroke-opacity=".28" stroke-width="1.4"/>' for _ in range(22))
    motes = ''.join(f'<circle cx="{random.randint(40, 1040)}" cy="{random.randint(660, 1100)}" r="{random.choice([1.3, 1.8, 2.4])}" fill="#FFF3C9" opacity="{random.uniform(.25, .6):.2f}"/>' for _ in range(36))
    cr = dict(base='#E6DABD', shade='#A99978', rim='#FFF0C4', hi='#FFF8E4', cap='#0E5139', tape='#F7F1E2')
    lm = dict(base='#B2D636', shade='#6F9A22', rim='#F4FF9C', hi='#DFFA6A', cap='#F7F1E2', tape='#F7F1E2')
    rk1, rk2 = racket(bl, GY, ang, s, cr, 'l'), racket(br, GY, -ang, s, lm, 'r')
    shd = racket(bl, GY, ang, s, None, 'x', True) + racket(br, GY, -ang, s, None, 'y', True)
    body = f'''
<defs>
<linearGradient id="sky259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3D3A2"/><stop offset=".55" stop-color="#F8C592"/><stop offset="1" stop-color="#FCE3BE"/></linearGradient>
<radialGradient id="sun259" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF8E0"/><stop offset=".14" stop-color="#FFE29A" stop-opacity=".95"/><stop offset=".5" stop-color="#FFC77A" stop-opacity=".30"/><stop offset="1" stop-color="#FFC77A" stop-opacity="0"/></radialGradient>
<linearGradient id="run259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3C9B73"/><stop offset=".5" stop-color="#2A8461"/><stop offset="1" stop-color="#196449"/></linearGradient>
<linearGradient id="in259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5DB88C"/><stop offset="1" stop-color="#3A9570"/></linearGradient>
<linearGradient id="fn259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A7B5A"/><stop offset="1" stop-color="#1B5F44"/></linearGradient>
<linearGradient id="ray259" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9B0" stop-opacity=".18"/><stop offset="1" stop-color="#FFE9B0" stop-opacity="0"/></linearGradient>
<linearGradient id="fm259" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>
<mask id="fmask259"><rect y="760" width="{W}" height="140" fill="url(#fm259)"/><rect y="900" width="{W}" height="450" fill="#fff"/></mask>
<linearGradient id="shf259" x1="540" y1="{GY}" x2="40" y2="1250" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient>
<mask id="shm259" maskUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1350"><rect width="1080" height="1350" fill="url(#shf259)"/></mask>
<pattern id="net259" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 0 L7 7 M7 0 L0 7" stroke="#F4EFE0" stroke-width=".8" opacity=".6"/></pattern>
<filter id="bg259" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="4.2"/></filter>
<filter id="bk259" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.6"/></filter>
<filter id="fg259" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="blk259" x="-30%" y="-30%" width="160%" height="160%"><feColorMatrix values="0 0 0 0 .01  0 0 0 0 .1  0 0 0 0 .07  0 0 0 1 0"/><feGaussianBlur stdDeviation="3.5"/></filter>
<filter id="blk2259" x="-30%" y="-30%" width="160%" height="160%"><feColorMatrix values="0 0 0 0 .01  0 0 0 0 .1  0 0 0 0 .07  0 0 0 1 0"/><feGaussianBlur stdDeviation="12"/></filter>
<filter id="sand259" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="5"/><feColorMatrix type="saturate" values="0"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#sky259)"/>
<circle cx="880" cy="600" r="440" fill="url(#sun259)"/>
<circle cx="880" cy="596" r="40" fill="#FFF8E2"/>
<!-- 背景：整体虚化（浅景深），地面越靠近镜头越清晰 -->
<g filter="url(#bg259)">
 <g opacity=".95">{trees}</g>
 <rect y="{sy(36) - 100:.0f}" width="{W}" height="100" fill="url(#fn259)"/>
 <g stroke="#0F4A34" stroke-width="2" opacity=".35">{''.join(f'<path d="M{x} {sy(36) - 100:.0f} V{sy(36):.0f}"/>' for x in range(0, 1080, 34))}</g>
 <rect y="{sy(36) - 100:.0f}" width="{W}" height="6" fill="#145B41"/>
 <rect y="{sy(36):.0f}" width="{W}" height="{H - sy(36):.0f}" fill="url(#run259)"/>
 <path d="M{sx(-5.485, FAR):.0f} {sy(FAR):.0f} L{sx(5.485, FAR):.0f} {sy(FAR):.0f} L{sx(5.485, NEAR):.0f} {sy(NEAR):.0f} L{sx(-5.485, NEAR):.0f} {sy(NEAR):.0f}Z" fill="url(#in259)"/>
 {lines}
 <rect x="{px0:.0f}" y="{ntop_c:.0f}" width="{px1 - px0:.0f}" height="{nb - ntop_c:.0f}" fill="#0F3B2B" opacity=".3"/>
 <rect x="{px0:.0f}" y="{ntop_c:.0f}" width="{px1 - px0:.0f}" height="{nb - ntop_c:.0f}" fill="url(#net259)"/>
 <path d="{sag}" stroke="#fff" stroke-width="3" fill="none"/>
 <rect x="537" y="{ntop_c:.0f}" width="6" height="{nb - ntop_c:.0f}" fill="#fff" opacity=".85"/>
 <rect x="{px0 - 2:.0f}" y="{ntop_p - 2:.0f}" width="4" height="{nb - ntop_p + 2:.0f}" fill="#1B3A2E"/><rect x="{px1 - 2:.0f}" y="{ntop_p - 2:.0f}" width="4" height="{nb - ntop_p + 2:.0f}" fill="#1B3A2E"/>
</g>
<g filter="url(#bk259)">{bokeh}</g>
<!-- 近处的地面保持清晰 -->
<g mask="url(#fmask259)"><rect y="740" width="{W}" height="{H - 740}" fill="url(#run259)"/><rect y="740" width="{W}" height="{H - 740}" filter="url(#sand259)" opacity=".2" style="mix-blend-mode:overlay"/></g>
<g filter="url(#bg259)"><ellipse cx="760" cy="720" rx="560" ry="70" fill="#FFE2A0" opacity=".22"/></g>
<g filter="url(#fg259)"><path d="M900 600 L-300 1350 L300 1350Z" fill="url(#ray259)"/></g>
<!-- 影子：近处锐利、远处发虚发淡，倒向左前方 -->
<g mask="url(#shm259)"><g opacity=".6" filter="url(#blk2259)"><g transform="{sh_m}">{shd}</g></g><g opacity=".78" filter="url(#blk259)"><g transform="{sh_m}">{shd}</g></g></g>
<ellipse cx="540" cy="{GY + 12}" rx="200" ry="11" fill="#031A11" opacity=".3" filter="url(#bk259)"/>
<ellipse cx="{bl + 2}" cy="{GY + 3}" rx="30" ry="6" fill="#031A11" opacity=".55"/><ellipse cx="{br - 2}" cy="{GY + 3}" rx="30" ry="6" fill="#031A11" opacity=".55"/>
{rk1}{rk2}
<ellipse cx="548" cy="{GY - 4}" rx="30" ry="7" fill="#031A11" opacity=".45" filter="url(#bk259)"/>
{ball('c259', 540, GY - 26, 25, -30)}
<g opacity=".8">{motes}</g>
<g filter="url(#fg259)" opacity=".5"><circle cx="40" cy="1150" r="70" fill="#FFE7A8" opacity=".35"/><circle cx="1040" cy="1010" r="52" fill="#FFE7A8" opacity=".3"/><circle cx="990" cy="1240" r="86" fill="#FFF1C8" opacity=".25"/></g>
<!-- 版面 -->
<g stroke="{deep}" stroke-width="2" opacity=".2" fill="none"><rect x="48" y="48" width="984" height="1254"/></g>
<g fill="{deep}" font-family="{SANS}" font-weight="600" font-size="16" letter-spacing="9" opacity=".75">
 <text x="84" y="104">NANBANQIU  /  VOL.02</text><text x="996" y="104" text-anchor="end">GOLDEN HOUR</text>
</g>
<text x="80" y="262" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{deep}">一个人练，</text>
<text x="80" y="372" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{deep}">不如两个人打。</text>
<text x="86" y="428" font-family="{SANS}" font-size="22" letter-spacing="6" fill="{deep}" opacity=".78">「人」字，本来就是两笔互相靠着。</text>
<text x="86" y="1226" font-family="{SANS}" font-size="21" letter-spacing="5" fill="#fff" opacity=".92">在墨尔本，找一个水平差不多的球搭子。</text>
{footer.mark(1282, '#fff', 0.85)}
<rect width="{W}" height="{H}" fill="url(#vg259)" opacity="0"/>
{grain(.2, True)}'''
    return page(body)
