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
INK = '#2A2A40'
LIME = '#C6EA3D'


def blob(shapes, fill, sw=11):
    """多个形状合成一个带描边的轮廓：先画粗描边，再用填充色盖住内部描边。"""
    return f'<g stroke="{INK}" stroke-width="{sw}" stroke-linejoin="round" fill="{INK}">{shapes}</g><g fill="{fill}">{shapes}</g>'


def limb(x1, y1, x2, y2, col, w=14):
    return (f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{INK}" stroke-width="{w + 6}" stroke-linecap="round" fill="none"/>'
            f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{col}" stroke-width="{w}" stroke-linecap="round" fill="none"/>')


def shoe(x, y, col='#F7F3EA'):
    return f'<ellipse cx="{x}" cy="{y - 5}" rx="17" ry="10" fill="{col}" stroke="{INK}" stroke-width="4.5"/>'


def eye(x, y, r=5):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{INK}"/>'


def smile(x, y, w=16, h=9):
    return f'<path d="M{x - w/2} {y} Q{x} {y + h} {x + w/2} {y}" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round"/>'


def cheek(x, y, r=11, col='#F26B63'):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{col}" opacity=".75"/>'


def tball(cx, cy, r, rot=0):
    return (f'<g transform="translate({cx} {cy}) rotate({rot})"><circle r="{r}" fill="{LIME}" stroke="{INK}" stroke-width="4"/>'
            f'<path d="M{-r*.82:.1f} {-r*.45:.1f} Q0 {r*.1:.1f} {r*.82:.1f} {-r*.45:.1f}" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" transform="rotate(30)"/>'
            f'<path d="M{-r*.82:.1f} {r*.45:.1f} Q0 {-r*.1:.1f} {r*.82:.1f} {r*.45:.1f}" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" transform="rotate(30)"/></g>')


def shadow(x, w):
    return f'<ellipse cx="{x}" cy="6" rx="{w}" ry="11" fill="#2A4F86" opacity=".16"/>'


def giraffe():
    Y = '#F6B93F'; SP = '#D9852B'
    legs = limb(-20, -70, -36, -12, Y, 15) + shoe(-32, 0, '#8A5A2B') + limb(26, -70, 40, -10, Y, 15) + shoe(46, 0, '#8A5A2B')
    tail = f'<path d="M-58 -105 Q-84 -100 -86 -78" fill="none" stroke="{INK}" stroke-width="9" stroke-linecap="round"/><circle cx="-86" cy="-74" r="8" fill="#8A5A2B" stroke="{INK}" stroke-width="3"/>'
    body = blob('<ellipse cx="0" cy="-112" rx="64" ry="54"/><path d="M-26 -130 L-10 -368 L30 -368 L44 -130 Z"/><g transform="translate(0 -50)"><ellipse cx="14" cy="-336" rx="52" ry="38" transform="rotate(-6 14 -336)"/><ellipse cx="58" cy="-326" rx="30" ry="24"/></g>', Y)
    spots = ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r*.85}" fill="{SP}"/>' for x, y, r in [(-24, -118, 15), (18, -100, 12), (-4, -150, 9), (6, -205, 10), (12, -262, 9), (-38, -80, 8), (30, -150, 8), (8, -330, 9)])
    horns = '<g transform="translate(0 -50)">' + ''.join(f'<path d="M{x} -368 L{x + dx} -396" stroke="{INK}" stroke-width="8" stroke-linecap="round"/><circle cx="{x + dx}" cy="-398" r="8" fill="#8A5A2B" stroke="{INK}" stroke-width="3.5"/>' for x, dx in [(2, -8), (26, 6)]) + '</g>'
    ear = f'<ellipse cx="-34" cy="-390" rx="14" ry="8" fill="{Y}" stroke="{INK}" stroke-width="4" transform="rotate(-20 -34 -390)"/>'
    face = eye(36, -394) + smile(66, -368, 18, 9) + cheek(30, -372, 10) + f'<circle cx="74" cy="-380" r="3" fill="{INK}"/>'
    arm = limb(30, -140, 78, -150, Y, 12) + f'<circle cx="82" cy="-150" r="9" fill="{Y}" stroke="{INK}" stroke-width="4"/>'
    strings = ''.join(f'<path d="M82 -152 Q{82 + dx / 2} {-260} {82 + dx} {y + 22}" fill="none" stroke="{INK}" stroke-width="2.6"/>' for dx, y in [(70, -430), (120, -500), (170, -440)])
    balls = tball(152, -430, 28, 20) + tball(202, -500, 28, -10) + tball(252, -440, 28, 40)
    return shadow(0, 92) + tail + legs + body + spots + horns + ear + face + strings + balls + arm


def sheep():
    legs = limb(-14, -52, -26, -8, '#8A5A3C', 9) + shoe(-24, 0, '#FFFFFF') + limb(16, -52, 28, -6, '#8A5A3C', 9) + shoe(34, 0, '#FFFFFF')
    wool = '<circle cx="0" cy="-92" r="56"/><circle cx="-42" cy="-104" r="34"/><circle cx="36" cy="-122" r="36"/><circle cx="-22" cy="-142" r="34"/><circle cx="10" cy="-60" r="34"/><circle cx="-46" cy="-66" r="28"/>'
    body = blob(wool, '#FFFBF1')
    head = blob('<ellipse cx="40" cy="-132" rx="34" ry="32"/>', '#F8B9AE')
    ear = '<ellipse cx="8" cy="-126" rx="16" ry="9" fill="#F8B9AE" stroke="%s" stroke-width="4" transform="rotate(25 8 -126)"/>' % INK
    tuft = blob('<circle cx="30" cy="-163" r="17"/><circle cx="50" cy="-160" r="15"/>', '#FFFBF1', 9)
    cap = f'<path d="M12 -158 Q38 -196 66 -160 Z" fill="#E8433A" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/><circle cx="39" cy="-184" r="5" fill="#fff" stroke="{INK}" stroke-width="2.5"/>'
    glasses = f'<rect x="38" y="-146" width="22" height="15" rx="6" fill="{INK}"/><rect x="58" y="-146" width="20" height="15" rx="6" fill="{INK}"/><path d="M58 -140 L60 -140" stroke="{INK}" stroke-width="3"/>'
    face = smile(62, -112, 16, 8) + cheek(48, -116, 8, '#EE6A62') + f'<ellipse cx="73" cy="-128" rx="3.5" ry="2.6" fill="{INK}"/>'
    bag = f'<path d="M-40 -64 L-34 -22 L8 -22 L14 -64 Z" fill="#F7BE3A" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M-30 -64 Q-12 -92 6 -64" fill="none" stroke="{INK}" stroke-width="4.5"/>' + tball(-8, -68, 12)
    arm = limb(-10, -92, 4, -52, '#8A5A3C', 8)
    return shadow(0, 62) + legs + body + arm + bag + ear + head + tuft + cap + glasses + face


def pig():
    P = '#F9B6B0'
    legs = limb(-16, -58, -28, -8, P, 13) + shoe(-26, 0, '#fff') + limb(18, -58, 32, -6, P, 13) + shoe(38, 0, '#fff')
    body = blob('<ellipse cx="0" cy="-92" rx="54" ry="50"/>', P)
    head = blob('<ellipse cx="14" cy="-150" rx="52" ry="44"/><path d="M-26 -176 L-34 -204 L-6 -190 Z"/><path d="M40 -186 L58 -210 L62 -178 Z"/>', P)
    earin = f'<path d="M-26 -182 L-28 -196 L-14 -190 Z" fill="#F08D88"/><path d="M46 -184 L54 -198 L56 -182 Z" fill="#F08D88"/>'
    snout = f'<ellipse cx="42" cy="-140" rx="21" ry="16" fill="#F59D98" stroke="{INK}" stroke-width="4.5"/><circle cx="36" cy="-140" r="3.6" fill="{INK}"/><circle cx="49" cy="-140" r="3.6" fill="{INK}"/>'
    face = eye(14, -158) + eye(46, -162) + cheek(2, -138, 11, '#EE5F5C') + smile(32, -122, 16, 6)
    hat = f'<path d="M-16 -190 Q14 -208 44 -190 L50 -176 L-24 -176 Z" fill="#3E73D9" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M-28 -176 Q14 -164 56 -176" fill="none" stroke="{INK}" stroke-width="4.5" stroke-linecap="round"/>'
    cone = f'<path d="M62 -96 L84 -96 L73 -52 Z" fill="#F0C27A" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/><circle cx="73" cy="-110" r="17" fill="#fff" stroke="{INK}" stroke-width="4"/><circle cx="73" cy="-128" r="11" fill="#F7A7C6" stroke="{INK}" stroke-width="4"/>'
    arm = limb(30, -92, 66, -80, P, 11) + f'<circle cx="68" cy="-79" r="8" fill="{P}" stroke="{INK}" stroke-width="4"/>'
    arm2 = limb(-30, -90, -50, -62, P, 11)
    tail = f'<path d="M-52 -92 q-16 -6 -8 -18 q10 10 -4 14" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>'
    return shadow(0, 62) + tail + legs + arm2 + body + head + earin + snout + hat + face + arm + cone


def cat():
    W_ = '#FFFFFF'
    legs = limb(-14, -50, -24, -8, W_, 11) + shoe(-22, 0, '#7DB5F0') + limb(16, -50, 30, -6, W_, 11) + shoe(40, 0, '#7DB5F0')
    body = blob('<ellipse cx="0" cy="-84" rx="42" ry="40"/>', W_)
    head = blob('<ellipse cx="6" cy="-148" rx="52" ry="42"/><path d="M-40 -164 L-44 -204 L-8 -180 Z"/><path d="M26 -180 L58 -204 L56 -158 Z"/>', W_)
    earin = '<path d="M-38 -172 L-39 -192 L-20 -178 Z" fill="#F7B8C0"/><path d="M34 -178 L50 -192 L50 -170 Z" fill="#F7B8C0"/>'
    band = f'<path d="M-44 -168 Q6 -190 56 -166" fill="none" stroke="{INK}" stroke-width="12" stroke-linecap="round"/><path d="M-44 -168 Q6 -190 56 -166" fill="none" stroke="#E8433A" stroke-width="7" stroke-linecap="round"/>'
    eyes = ''.join(f'<path d="M{x - 8} {y} Q{x} {y - 9} {x + 8} {y}" fill="none" stroke="{INK}" stroke-width="4.5" stroke-linecap="round"/>' for x, y in [(-8, -148), (28, -148)])
    face = eyes + f'<path d="M14 -140 l4 4 l4 -4 z" fill="#F08D88"/>' + smile(10, -128, 22, 8) + cheek(-24, -130, 9, '#F4A0A6') + cheek(44, -130, 9, '#F4A0A6')
    wh = ''.join(f'<path d="M{x} {-134 + dy} l{dx} {dy2}" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>' for x, dx, dy, dy2 in [(-34, -16, 0, -3), (-34, -16, 8, 4), (56, 16, 0, -3), (56, 16, 8, 4)])
    tail = f'<path d="M-40 -64 Q-80 -66 -70 -108" fill="none" stroke="{INK}" stroke-width="15" stroke-linecap="round"/><path d="M-40 -64 Q-80 -66 -70 -108" fill="none" stroke="{W_}" stroke-width="9" stroke-linecap="round"/>'
    racket = (f'<g transform="rotate(40 40 -86)"><path d="M40 -86 L40 -20" stroke="{INK}" stroke-width="12" stroke-linecap="round"/><path d="M40 -86 L40 -22" stroke="#F4D35E" stroke-width="6" stroke-linecap="round"/>'
              f'<ellipse cx="40" cy="-150" rx="30" ry="40" fill="#EAF6FF" fill-opacity=".55" stroke="{INK}" stroke-width="5"/><path d="M26 -178 V-122 M40 -190 V-110 M54 -178 V-122 M14 -164 H66 M12 -148 H68 M14 -132 H66" stroke="{INK}" stroke-width="1.6" opacity=".5"/></g>')
    arm = limb(24, -92, 44, -72, W_, 10) + f'<circle cx="46" cy="-72" r="7" fill="{W_}" stroke="{INK}" stroke-width="4"/>'
    return shadow(0, 56) + tail + legs + racket + body + head + earin + band + wh + face + arm


def rabbit():
    legs = limb(-14, -52, -24, -8, '#FFFFFF', 12) + shoe(-22, 0, '#F7BE3A') + limb(16, -52, 28, -6, '#FFFFFF', 12) + shoe(38, 0, '#F7BE3A')
    body = blob('<ellipse cx="0" cy="-84" rx="42" ry="42"/>', '#FFFFFF')
    head = blob('<ellipse cx="6" cy="-148" rx="48" ry="42"/><ellipse cx="-14" cy="-210" rx="15" ry="42" transform="rotate(-8 -14 -210)"/><ellipse cx="30" cy="-210" rx="15" ry="42" transform="rotate(14 30 -210)"/>', '#FFFFFF')
    inner = '<ellipse cx="-14" cy="-210" rx="7" ry="30" fill="#F7B8C0" transform="rotate(-8 -14 -210)"/><ellipse cx="30" cy="-210" rx="7" ry="30" fill="#F7B8C0" transform="rotate(14 30 -210)"/>'
    face = eye(-6, -150) + eye(30, -150) + f'<path d="M12 -140 l4 4 l4 -4 z" fill="#F08D88"/>' + f'<path d="M16 -135 Q8 -122 2 -130 M16 -135 Q24 -122 30 -130" fill="none" stroke="{INK}" stroke-width="3.8" stroke-linecap="round"/>' + cheek(-20, -134, 10, '#F4A0A6') + cheek(42, -134, 10, '#F4A0A6')
    melon = f'<path d="M50 -98 L92 -98 A21 21 0 0 1 50 -98 Z" transform="rotate(-16 70 -94)" fill="#F26A5C" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M52 -97 L90 -97" transform="rotate(-16 70 -94)" stroke="#7BC96B" stroke-width="5"/>' + ''.join(f'<circle cx="{x}" cy="{y}" r="2.6" fill="{INK}"/>' for x, y in [(62, -112), (72, -108), (80, -116)])
    arm = limb(24, -92, 56, -90, '#FFFFFF', 10) + f'<circle cx="58" cy="-90" r="7" fill="#fff" stroke="{INK}" stroke-width="4"/>'
    tail = f'<circle cx="-44" cy="-72" r="13" fill="#fff" stroke="{INK}" stroke-width="4.5"/>'
    return shadow(0, 54) + tail + legs + body + head + inner + face + melon + arm


def cloud(x, y, s=1, op=1):
    return f'<g transform="translate({x} {y}) scale({s})" fill="#fff" opacity="{op}"><ellipse cx="0" cy="0" rx="90" ry="30"/><circle cx="-34" cy="-20" r="34"/><circle cx="22" cy="-32" r="44"/><circle cx="64" cy="-10" r="28"/></g>'


def skyline():
    c = '#B6D4F5'; d = '#A3C8F1'
    b = f'<g fill="{c}">' + ''.join(f'<rect x="{x}" y="{1130 - h}" width="{w}" height="{h}" rx="3"/>' for x, w, h in [(620, 44, 90), (672, 36, 140), (716, 50, 100), (900, 40, 120), (946, 54, 80), (1010, 36, 90)]) + '</g>'
    tower = f'<path d="M810 1130 L816 960 L822 1130 Z" fill="{d}"/><rect x="800" y="1000" width="32" height="46" rx="4" fill="{d}"/><circle cx="816" cy="954" r="7" fill="{d}"/>'
    arena = f'<path d="M730 1130 L730 1088 Q830 1034 930 1088 L930 1130 Z" fill="{d}" opacity="0"/>'
    return b + tower


def svg():
    random.seed(268)
    sky = ('<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3C7BD4"/><stop offset=".55" stop-color="#5F9BE6"/><stop offset="1" stop-color="#A9CFF6"/></linearGradient></defs>'
           f'<rect width="{W}" height="{H}" fill="url(#sk)"/>')
    clouds = cloud(900, 330, 1.0, .92) + cloud(120, 1000, .7, .75) + cloud(560, 1040, .55, .6)
    ground = f'<rect y="1132" width="{W}" height="{H - 1132}" fill="#F7F1E3"/><rect y="1132" width="{W}" height="6" fill="#fff" opacity=".9"/>'
    # 标题：三行手写，错落排布，最后一行末尾的句点换成一颗网球
    t = (hand('这个夏天', 150, 270, 150, 'mang', seed=11, jitter=.012, rot=-2) +
         hand('找个搭子', 214, 438, 150, 'mang', seed=12, jitter=.012, rot=-2) +
         hand('一起看澳网', 150, 606, 150, 'mang', seed=13, jitter=.012, rot=-2))
    end = 150 + width('一起看澳网', 150, 'mang') + 34
    ballmark = tball(round(end), 590, 24, 15)
    swoosh = ''
    subt = (f'<g fill="#fff" font-family="{SANS}" font-size="24" opacity=".92"><text x="650" y="716" text-anchor="middle" letter-spacing="5" font-weight="500">&lt; 一起看球，一起快乐 &gt;</text>'
            f'<text x="650" y="752" text-anchor="middle" font-size="19" letter-spacing="2.5" opacity=".85">Find a buddy. Watch the Open together.</text></g>')
    cast = [(giraffe, 160, 1.0), (sheep, 372, 1.12), (pig, 560, 1.1), (cat, 742, 1.08), (rabbit, 928, 1.12)]
    chars = ''.join(f'<g transform="translate({x} 1138) scale({s})">{fn()}</g>' for fn, x, s in cast)
    body = sky + clouds + skyline() + ground + t + ballmark + swoosh + subt + chars + footer.mark(1262, '#0B3B2A', ring='#F7F1E3')
    return page(body)
