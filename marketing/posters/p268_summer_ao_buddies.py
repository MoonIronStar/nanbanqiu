from lib import *
import footer
from handtext import hand, width

META = dict(
    id=268, slug='summer-ao-buddies', title='这个夏天，找个搭子，一起看澳网',
    lines=['这个夏天', '找个搭子', '一起看澳网'],
    style=['澳网', '插画', '极简'], tone='亮色', demo=False,
    concept='蓝天白云 + 白色手写大字；小猪、小羊、小猫、小兔子、长颈鹿排成一队走向远处的球场，长颈鹿手里牵着一串网球气球',
    use='一起看澳网：小红书 / 朋友圈招搭子主图',
)
INK = '#24305E'
LIME = '#C6EA3D'


_clip = [0]


def blob(shapes, fill, sw=10, shade=None):
    """多个形状合成一个带描边的轮廓：先画粗描边，再用填充色盖住内部描边；shade 给右下一道柔和暗边。"""
    out = f'<g stroke="{INK}" stroke-width="{sw}" stroke-linejoin="round" fill="{INK}">{shapes}</g><g fill="{fill}">{shapes}</g>'
    if shade:
        _clip[0] += 1; i = f'cp{_clip[0]}'
        out += (f'<clipPath id="{i}">{shapes}</clipPath><g clip-path="url(#{i})"><g fill="{shade}" opacity=".9">{shapes}</g>'
                f'<g fill="{fill}" transform="translate(-7 -8)">{shapes}</g></g>')
    return out


def limb(x1, y1, x2, y2, col, w=14):
    return (f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{INK}" stroke-width="{w + 6}" stroke-linecap="round" fill="none"/>'
            f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{col}" stroke-width="{w}" stroke-linecap="round" fill="none"/>')


def shoe(x, y, col='#FFFFFF', sole='#E8433A'):
    return (f'<path d="M{x - 19} {y - 4} Q{x - 18} {y - 20} {x - 2} {y - 20} Q{x + 10} {y - 19} {x + 20} {y - 8} Q{x + 23} {y} {x + 14} {y} L{x - 15} {y} Q{x - 20} {y} {x - 19} {y - 4} Z" fill="{col}" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/>'
            f'<path d="M{x - 17} {y - 5} L{x + 20} {y - 5}" stroke="{sole}" stroke-width="4.5" stroke-linecap="round"/>')


def eye(x, y, r=6.5):
    return (f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 1.25:.1f}" fill="{INK}"/><circle cx="{x + r * .32:.1f}" cy="{y - r * .5:.1f}" r="{r * .38:.1f}" fill="#fff"/>'
            f'<circle cx="{x - r * .3:.1f}" cy="{y + r * .5:.1f}" r="{r * .17:.1f}" fill="#fff"/>')


def smile(x, y, w=16, h=9):
    return f'<path d="M{x - w/2} {y} Q{x} {y + h} {x + w/2} {y}" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round"/>'


def cheek(x, y, r=11, col='#F26B63'):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r * 1.15:.1f}" ry="{r * .8:.1f}" fill="{col}" opacity=".6"/>'


def tball(cx, cy, r, rot=0):
    return (f'<g transform="translate({cx} {cy}) rotate({rot})"><circle r="{r}" fill="{LIME}" stroke="{INK}" stroke-width="4"/>'
            f'<path d="M{-r*.82:.1f} {-r*.45:.1f} Q0 {r*.1:.1f} {r*.82:.1f} {-r*.45:.1f}" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" transform="rotate(30)"/>'
            f'<path d="M{-r*.82:.1f} {r*.45:.1f} Q0 {-r*.1:.1f} {r*.82:.1f} {r*.45:.1f}" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" transform="rotate(30)"/></g>')


def shadow(x, w):
    return f'<ellipse cx="{x}" cy="6" rx="{w}" ry="11" fill="#2A4F86" opacity=".16"/>'


def paw(x, y, col, r=8):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{col}" stroke="{INK}" stroke-width="4"/>'


def giraffe():
    Y = '#F9C04A'; YS = '#EDA52F'; SP = '#E08A2C'; CR = '#FFEBBE'
    legs = limb(-26, -60, -36, -14, Y, 18) + shoe(-32, 0, '#fff', '#3E73D9') + limb(30, -60, 42, -12, Y, 18) + shoe(50, 0, '#fff', '#3E73D9')
    tail = f'<path d="M-62 -96 Q-96 -96 -94 -66" fill="none" stroke="{INK}" stroke-width="11" stroke-linecap="round"/><path d="M-62 -96 Q-96 -96 -94 -66" fill="none" stroke="{Y}" stroke-width="5" stroke-linecap="round"/><ellipse cx="-94" cy="-58" rx="9" ry="12" fill="#8A5A2B" stroke="{INK}" stroke-width="3.5"/>'
    mane = ''.join(f'<ellipse cx="{-30 + i * 1.5}" cy="{-190 - i * 24}" rx="9" ry="7" fill="#B8742F" stroke="{INK}" stroke-width="3.5"/>' for i in range(7))
    torso = ('<path d="M-60 -64 C-80 -104 -70 -152 -40 -172 C-32 -232 -30 -300 -24 -372 L36 -372 C42 -300 54 -236 62 -178 '
             'C88 -154 86 -100 66 -64 C44 -40 -36 -40 -60 -64 Z"/>')
    body = blob(torso, Y, shade=YS)
    belly = f'<ellipse cx="8" cy="-92" rx="38" ry="30" fill="{CR}" opacity=".9"/>'
    def patch(x, y, r, rot):
        return f'<path transform="translate({x} {y}) rotate({rot}) scale({r / 14})" d="M-12 -4 Q-14 -13 -3 -14 Q10 -16 13 -5 Q16 7 4 13 Q-8 15 -12 5 Z" fill="{SP}"/>'
    spots = ''.join(patch(*a) for a in [(-36, -128, 15, 10), (26, -146, 12, -20), (-4, -214, 11, 30), (16, -272, 10, -10), (4, -332, 8, 5), (-38, -90, 9, 60)])
    head = blob('<ellipse cx="14" cy="-402" rx="54" ry="42" transform="rotate(-6 14 -402)"/>', Y, shade=YS)
    muzzle = f'<ellipse cx="62" cy="-390" rx="31" ry="25" fill="{CR}" stroke="{INK}" stroke-width="4.5"/><ellipse cx="82" cy="-397" rx="3.6" ry="4.8" fill="{INK}"/>'
    horns = ''.join(f'<path d="M{x} -434 L{x + dx} -464" stroke="{INK}" stroke-width="9" stroke-linecap="round"/><path d="M{x} -434 L{x + dx} -464" stroke="{Y}" stroke-width="4" stroke-linecap="round"/><circle cx="{x + dx}" cy="-467" r="9" fill="#8A5A2B" stroke="{INK}" stroke-width="3.5"/>' for x, dx in [(-6, -10), (20, 8)])
    ear = f'<ellipse cx="-36" cy="-420" rx="18" ry="9.5" fill="{Y}" stroke="{INK}" stroke-width="4.5" transform="rotate(-24 -36 -420)"/><ellipse cx="-35" cy="-420" rx="9" ry="4.5" fill="#F4A0A6" transform="rotate(-24 -35 -420)"/>'
    face = eye(32, -414, 7) + cheek(22, -392, 10, '#F26B63') + smile(64, -376, 22, 9)
    arm = limb(60, -150, 110, -178, Y, 14) + paw(114, -180, Y, 9)
    return shadow(0, 100) + tail + legs + mane + body + belly + spots + head + muzzle + horns + ear + face + arm


def sheep():
    W_ = '#FFFCF4'; WS = '#EDE3D1'; SK = '#F9C3B5'; BR = '#7A4B34'
    legs = limb(-14, -52, -24, -12, BR, 10) + shoe(-22, 0, '#fff', '#3E73D9') + limb(18, -52, 30, -10, BR, 10) + shoe(40, 0, '#fff', '#3E73D9')
    wool = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x, y, r in [(0, -92, 52), (-40, -104, 32), (-44, -66, 28), (-16, -138, 32), (28, -128, 30), (8, -58, 30), (36, -86, 28), (-28, -40, 12)])
    body = blob(wool, W_, shade=WS)
    arm_b = limb(-12, -96, -4, -62, BR, 9)
    bag = (f'<path d="M-52 -66 L-46 -26 L-4 -26 L2 -66 Z" fill="#F7BE3A" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/>'
           f'<path d="M-42 -66 Q-24 -94 -8 -66" fill="none" stroke="{INK}" stroke-width="4.5" stroke-linecap="round"/>' + tball(-26, -70, 13))
    ears = ''.join(f'<ellipse cx="{x}" cy="-132" rx="20" ry="10" fill="{SK}" stroke="{INK}" stroke-width="4.5" transform="rotate({r} {x} -132)"/>' for x, r in [(4, 28)])
    head = blob('<ellipse cx="44" cy="-130" rx="38" ry="36"/>', SK, shade='#F0A998')
    fluff = blob('<circle cx="24" cy="-166" r="17"/><circle cx="46" cy="-172" r="18"/><circle cx="66" cy="-164" r="15"/>', W_, 8, shade=WS)
    beret = f'<path d="M14 -176 Q44 -206 78 -178 Q66 -164 44 -166 Q24 -164 14 -176 Z" fill="#E8433A" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/><circle cx="46" cy="-204" r="4.5" fill="#E8433A" stroke="{INK}" stroke-width="3"/>'
    face = eye(34, -134, 6) + eye(64, -134, 6) + cheek(26, -116, 8, '#EE6A62') + cheek(74, -116, 8, '#EE6A62') + smile(50, -114, 16, 8)
    return shadow(0, 62) + legs + body + arm_b + bag + ears + head + face + fluff + beret


def pig():
    P = '#F9B8B2'; PS = '#EE9C97'
    legs = limb(-16, -58, -26, -12, P, 14) + shoe(-24, 0, '#fff', '#3E73D9') + limb(18, -58, 32, -10, P, 14) + shoe(42, 0, '#fff', '#3E73D9')
    tail = f'<path d="M-52 -96 q-18 -6 -8 -20 q12 8 -2 16" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>'
    arm2 = limb(-30, -90, -50, -62, P, 11)
    body = blob('<ellipse cx="0" cy="-92" rx="54" ry="50"/>', P, shade=PS)
    belly = '<ellipse cx="10" cy="-84" rx="30" ry="28" fill="#FDD6D0" opacity=".8"/>'
    head = blob('<ellipse cx="14" cy="-152" rx="54" ry="46"/><path d="M-30 -172 L-40 -210 L-4 -192 Z"/><path d="M42 -190 L66 -214 L68 -176 Z"/>', P, shade=PS)
    earin = '<path d="M-30 -182 L-33 -200 L-16 -191 Z" fill="#F08D88"/><path d="M50 -187 L60 -202 L62 -184 Z" fill="#F08D88"/>'
    snout = f'<ellipse cx="46" cy="-140" rx="22" ry="17" fill="#F59D98" stroke="{INK}" stroke-width="4.5"/><ellipse cx="39" cy="-140" rx="3.4" ry="4.4" fill="{INK}"/><ellipse cx="53" cy="-140" rx="3.4" ry="4.4" fill="{INK}"/>'
    face = eye(14, -158, 6.5) + eye(46, -164, 6.5) + cheek(0, -138, 11, '#EE5F5C') + smile(34, -121, 18, 7)
    hat = (f'<path d="M-20 -196 Q16 -214 50 -196 L56 -180 L-28 -180 Z" fill="#3E73D9" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/>'
           f'<path d="M-24 -190 Q16 -178 54 -190" fill="none" stroke="#fff" stroke-width="5"/><path d="M-34 -180 Q16 -166 64 -180" fill="none" stroke="{INK}" stroke-width="4.5" stroke-linecap="round"/>')
    cone = (f'<path d="M62 -98 L88 -98 L75 -52 Z" fill="#F0C27A" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/><path d="M66 -90 L80 -78 M72 -98 L84 -86" stroke="#C8923F" stroke-width="2"/>'
            f'<circle cx="75" cy="-112" r="19" fill="#fff" stroke="{INK}" stroke-width="4"/><circle cx="75" cy="-132" r="12.5" fill="#F7A7C6" stroke="{INK}" stroke-width="4"/>')
    arm = limb(30, -92, 66, -82, P, 12) + paw(68, -82, P, 8)
    return shadow(0, 64) + tail + legs + arm2 + body + belly + head + earin + snout + hat + face + cone + arm


def cat():
    W_ = '#FFFFFF'; WS = '#E6EEF6'
    legs = limb(-14, -50, -24, -12, W_, 12) + shoe(-22, 0, '#fff', '#E8433A') + limb(18, -50, 30, -10, W_, 12) + shoe(40, 0, '#fff', '#E8433A')
    tail = f'<path d="M-40 -62 Q-84 -64 -74 -112" fill="none" stroke="{INK}" stroke-width="16" stroke-linecap="round"/><path d="M-40 -62 Q-84 -64 -74 -112" fill="none" stroke="{W_}" stroke-width="10" stroke-linecap="round"/>'
    body = blob('<ellipse cx="0" cy="-84" rx="42" ry="40"/>', W_, shade=WS)
    head = blob('<ellipse cx="6" cy="-150" rx="54" ry="44"/><path d="M-42 -166 L-48 -208 L-8 -184 Z"/><path d="M26 -184 L62 -208 L58 -160 Z"/>', W_, shade=WS)
    earin = '<path d="M-40 -174 L-42 -196 L-22 -181 Z" fill="#F7B8C0"/><path d="M34 -182 L52 -196 L52 -172 Z" fill="#F7B8C0"/>'
    band = f'<path d="M-46 -170 Q6 -194 58 -168" fill="none" stroke="{INK}" stroke-width="13" stroke-linecap="round"/><path d="M-46 -170 Q6 -194 58 -168" fill="none" stroke="#E8433A" stroke-width="8" stroke-linecap="round"/>'
    eyes = ''.join(f'<path d="M{x - 8} {y} Q{x} {y - 10} {x + 8} {y}" fill="none" stroke="{INK}" stroke-width="4.6" stroke-linecap="round"/>' for x, y in [(-10, -148), (30, -148)])
    face = eyes + '<path d="M14 -140 l4 4 l4 -4 z" fill="#F08D88"/>' + f'<path d="M18 -135 Q12 -124 6 -131 M18 -135 Q24 -124 30 -131" fill="none" stroke="{INK}" stroke-width="3.8" stroke-linecap="round"/>' + cheek(-26, -132, 10, '#F4A0A6') + cheek(46, -132, 10, '#F4A0A6')
    wh = ''.join(f'<path d="M{x} {-134 + dy} l{dx} {dy2}" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>' for x, dx, dy, dy2 in [(-40, -16, 0, -3), (-40, -16, 8, 4), (60, 16, 0, -3), (60, 16, 8, 4)])
    arm = limb(24, -92, 58, -112, W_, 11) + tball(76, -122, 15, 25) + paw(62, -112, W_, 8)
    toss = ''
    return shadow(0, 56) + tail + legs + body + head + earin + band + wh + face + arm + toss


def rabbit(flag=False):
    W_ = '#FFFFFF'; WS = '#E6EEF6'; PK = '#F7B8C0'
    legs = limb(-14, -52, -24, -12, W_, 13) + shoe(-22, 0, '#fff', '#F7BE3A') + limb(18, -52, 30, -10, W_, 13) + shoe(40, 0, '#fff', '#F7BE3A')
    tail = f'<circle cx="-44" cy="-72" r="14" fill="#fff" stroke="{INK}" stroke-width="4.5"/>'
    body = blob('<ellipse cx="0" cy="-84" rx="42" ry="42"/>', W_, shade=WS)
    head = blob('<ellipse cx="6" cy="-150" rx="50" ry="43"/><ellipse cx="-16" cy="-216" rx="15" ry="44" transform="rotate(-8 -16 -216)"/><ellipse cx="32" cy="-216" rx="15" ry="44" transform="rotate(14 32 -216)"/>', W_, shade=WS)
    inner = f'<ellipse cx="-16" cy="-214" rx="7.5" ry="31" fill="{PK}" transform="rotate(-8 -16 -214)"/><ellipse cx="32" cy="-214" rx="7.5" ry="31" fill="{PK}" transform="rotate(14 32 -214)"/>'
    face = eye(-8, -152, 6.2) + eye(30, -152, 6.2) + '<path d="M12 -142 l4.5 4 l4.5 -4 z" fill="#F08D88"/>' + f'<path d="M16.5 -137 Q9 -124 3 -132 M16.5 -137 Q24 -124 30 -132" fill="none" stroke="{INK}" stroke-width="3.8" stroke-linecap="round"/>' + cheek(-22, -136, 10, '#F4A0A6') + cheek(42, -136, 10, '#F4A0A6')
    melon = (f'<g transform="rotate(-18 72 -96)"><path d="M48 -100 L98 -100 A25 25 0 0 1 48 -100 Z" fill="#F26A5C" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/>'
             f'<path d="M51 -98 L95 -98" stroke="#fff" stroke-width="3.5"/><path d="M53 -96 A22 22 0 0 0 93 -96" fill="none" stroke="#7BC96B" stroke-width="5"/>'
             + ''.join(f'<ellipse cx="{x}" cy="{y}" rx="2.2" ry="3.2" fill="{INK}"/>' for x, y in [(62, -112), (73, -108), (84, -112)]) + '</g>')
    arm = limb(24, -92, 56, -88, W_, 11) + paw(58, -88, W_, 8)
    if flag:
        pole = (f'<path d="M62 -86 V-200" stroke="{INK}" stroke-width="7" stroke-linecap="round"/><path d="M62 -200 V-176" stroke="{INK}" stroke-width="0"/>'
                f'<path d="M64 -198 Q96 -210 130 -198 L120 -178 L130 -158 Q96 -170 64 -158 Z" fill="#C6EA3D" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/>' + tball(96, -178, 11))
        return shadow(0, 54) + tail + legs + body + head + inner + face + pole + arm
    return shadow(0, 54) + tail + legs + body + head + inner + face + melon + arm


def cloud(x, y, s=1, op=1):
    return f'<g transform="translate({x} {y}) scale({s})" fill="#fff" opacity="{op}"><ellipse cx="0" cy="0" rx="90" ry="30"/><circle cx="-34" cy="-20" r="34"/><circle cx="22" cy="-32" r="44"/><circle cx="64" cy="-10" r="28"/></g>'


def arena():
    """远处的澳网场馆（泛指的穹顶球馆 + 旗杆），右下角露出一部分，颜色很淡，不抢小动物。"""
    ln = '#8DB4E6'
    ribs = ''.join(f'<path d="M{x} 1088 Q{(x + 850) / 2} {900 + abs(x - 850) * .05:.0f} 850 902" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>' for x in range(640, 1100, 46))
    arches = ''.join(f'<path d="M{x} 1132 V1112 a11 11 0 0 1 22 0 V1132 Z" fill="#fff" opacity=".85"/>' for x in range(650, 1090, 44))
    flags = ''.join(f'<path d="M{x} 1132 V{y}" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M{x} {y} l34 10 l-34 10 Z" fill="{c}" stroke="{ln}" stroke-width="2"/>' for x, y, c in [(628, 1000, '#C6EA3D')])
    banner = (f'<path d="M996 1132 V870" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="996" cy="866" r="6" fill="#fff"/>'
              f'<path d="M996 878 H1054 V978 L1025 960 L996 978 Z" fill="#2F6FD0" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>'
              f'<text x="1025" y="934" text-anchor="middle" font-family="{SANS}" font-weight="900" font-size="32" letter-spacing="2" fill="#fff">AO</text>')
    return (f'<g stroke="{ln}" stroke-width="3" stroke-linejoin="round">'
            '<path d="M610 1132 V1076 Q850 860 1110 1076 V1132 Z" fill="#D9E9FB"/>'
            '<path d="M610 1132 V1100 Q850 904 1110 1100 V1132 Z" fill="#C5DDF7" stroke="none"/>'
            '<rect x="610" y="1086" width="500" height="46" fill="#3F7FD6"/></g>' + ribs +
            f'<path d="M610 1076 Q850 860 1110 1076" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>' + arches +
            f'<text x="850" y="1124" text-anchor="middle" font-family="{SANS}" font-weight="900" font-size="30" letter-spacing="10" fill="#fff" opacity="0"></text>'
            f'' + flags + banner)


def skyline():
    c = '#B6D4F5'; d = '#A3C8F1'
    b = f'<g fill="{c}">' + ''.join(f'<rect x="{x}" y="{1130 - h}" width="{w}" height="{h}" rx="3"/>' for x, w, h in [(470, 40, 80), (516, 34, 120), (560, 46, 90)]) + '</g>'
    tower = ''
    arena = f'<path d="M730 1130 L730 1088 Q830 1034 930 1088 L930 1130 Z" fill="{d}" opacity="0"/>'
    return b + tower


def svg():
    random.seed(268)
    sky = ('<defs><filter id="wob" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3C7BD4"/><stop offset=".55" stop-color="#5F9BE6"/><stop offset="1" stop-color="#A9CFF6"/></linearGradient></defs>'
           f'<rect width="{W}" height="{H}" fill="url(#sk)"/>')
    clouds = cloud(900, 330, 1.0, .92) + cloud(120, 1000, .7, .75) + cloud(560, 1040, .55, .6)
    ground = (f'<rect y="1120" width="{W}" height="{H - 1120}" fill="#2B67C6"/><rect y="1120" width="{W}" height="9" fill="#fff" opacity=".95"/>'
              f'<rect y="1129" width="{W}" height="90" fill="#3A7BDA"/><rect y="1196" width="{W}" height="7" fill="#fff" opacity=".9"/>')
    # 标题：三行手写，错落排布，最后一行末尾的句点换成一颗网球
    t = (hand('这个夏天', 150, 270, 150, 'mang', seed=11, jitter=.012, rot=-2) +
         hand('找个搭子', 214, 438, 150, 'mang', seed=12, jitter=.012, rot=-2) +
         hand('一起看澳网', 150, 606, 150, 'mang', seed=13, jitter=.012, rot=-2))
    end = 150 + width('一起看澳网', 150, 'mang') + 34
    ballmark = tball(round(end), 590, 24, 15)
    swoosh = ''
    subt = (f'<g fill="#fff" font-family="{SANS}" font-size="24" opacity=".92"><text x="150" y="690" text-anchor="start" letter-spacing="5" font-weight="500">&lt; 一起看球，一起快乐 &gt;</text>'
            f'<text x="150" y="726" text-anchor="start" font-size="19" letter-spacing="2.5" opacity=".85">Find a buddy. Watch the Open together.</text></g>')
    giraffe_g = (f'<g transform="translate(700 1158) scale(.94)">{giraffe()}'
                 f'<g transform="translate(14 -440) scale(.52)">{rabbit(True)}</g></g>')
    cast = [(pig, 205, 1.32), (cat, 440, 1.3)]
    chars = ''.join(f'<g transform="translate({x} 1160) scale({sc})">{fn()}</g>' for fn, x, sc in cast) + giraffe_g
    chars = f'<g filter="url(#wob)">{chars}</g>'
    body = sky + clouds + skyline() + arena() + ground + t + ballmark + swoosh + subt + chars + footer.mark(1274, '#fff', ring='#2B67C6')
    return page(body)
