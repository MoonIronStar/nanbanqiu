from lib import *
import footer
from handtext import hand, width

META = dict(
    id=268, slug='summer-ao-buddies', title='这个夏天，找个搭子，一起看澳网',
    lines=['这个夏天', '找个搭子', '一起看澳网'],
    style=['澳网', '插画', '极简'], tone='亮色', demo=False,
    concept='蓝天白云 + 白色手写大字；墨尔本天际线（尤里卡大厦）和澳网球馆在远处，五只小动物沿球场白线走向球馆，小兔子站在长颈鹿头顶举旗',
    use='一起看澳网：小红书 / 朋友圈招搭子主图',
)
INK = '#2B3566'
LIME = '#C6EA3D'
_n = [0]


def uid(p='g'):
    _n[0] += 1
    return f'{p}{_n[0]}'


def paint(shapes, bbox, base, light, dark, line, sw=4.5):
    """上色：彩色描边 + 上亮下暗的渐变 + 左上柔光 + 右下暗部，像水粉。bbox=(x,y,w,h) 覆盖整个形状。"""
    x, y, w, h = bbox; g = uid('lg'); c = uid('cp'); hl = uid('hl'); sh = uid('sh')
    return (f'<defs><linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{light}"/><stop offset=".55" stop-color="{base}"/><stop offset="1" stop-color="{dark}"/></linearGradient>'
            f'<radialGradient id="{hl}" cx=".3" cy=".22" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
            f'<radialGradient id="{sh}" cx=".78" cy=".9" r=".6"><stop offset="0" stop-color="{dark}" stop-opacity=".55"/><stop offset="1" stop-color="{dark}" stop-opacity="0"/></radialGradient>'
            f'<clipPath id="{c}">{shapes}</clipPath></defs>'
            f'<g fill="{line}" stroke="{line}" stroke-width="{sw * 2}" stroke-linejoin="round">{shapes}</g>'
            f'<g clip-path="url(#{c})"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{g})"/><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{sh})"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{hl})"/></g>')


def limb(x1, y1, x2, y2, col, line, w=14):
    return (f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{line}" stroke-width="{w + 7}" stroke-linecap="round" fill="none"/>'
            f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{col}" stroke-width="{w}" stroke-linecap="round" fill="none"/>')


def shoe(x, y, line='#7F92C0'):
    return (f'<path d="M{x - 20} {y - 3} Q{x - 20} {y - 22} {x - 3} {y - 22} Q{x + 10} {y - 21} {x + 21} {y - 8} Q{x + 25} {y} {x + 15} {y} L{x - 16} {y} Q{x - 21} {y} {x - 20} {y - 3} Z" fill="#fff" stroke="{line}" stroke-width="4" stroke-linejoin="round"/>'
            f'<path d="M{x - 18} {y - 5} L{x + 22} {y - 5}" stroke="{LIME}" stroke-width="5" stroke-linecap="round"/><path d="M{x - 2} {y - 20} l8 8 M{x + 5} {y - 19} l7 7" stroke="{line}" stroke-width="2.4" stroke-linecap="round"/>')


def eye(x, y, r=7):
    return (f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 1.28:.1f}" fill="{INK}"/><ellipse cx="{x}" cy="{y + r * .55:.1f}" rx="{r * .72:.1f}" ry="{r * .5:.1f}" fill="#6B78C8" opacity=".55"/>'
            f'<circle cx="{x + r * .34:.1f}" cy="{y - r * .52:.1f}" r="{r * .4:.1f}" fill="#fff"/><circle cx="{x - r * .32:.1f}" cy="{y + r * .45:.1f}" r="{r * .17:.1f}" fill="#fff"/>')


def happy(x, y, w=18):
    return f'<path d="M{x - w/2} {y + 3} Q{x} {y - 11} {x + w/2} {y + 3}" fill="none" stroke="{INK}" stroke-width="4.6" stroke-linecap="round"/>'


def smile(x, y, w=16, h=9, open_=False):
    if open_:
        return (f'<path d="M{x - w/2} {y} Q{x} {y + h * 2.2} {x + w/2} {y} Z" fill="#8A2F45" stroke="{INK}" stroke-width="3.6" stroke-linejoin="round"/>'
                f'<path d="M{x - w * .26} {y + h * .95} Q{x} {y + h * .5} {x + w * .26} {y + h * .95} Q{x} {y + h * 1.6} {x - w * .26} {y + h * .95} Z" fill="#F4808F"/>')
    return f'<path d="M{x - w/2} {y} Q{x} {y + h} {x + w/2} {y}" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round"/>'


def cheek(x, y, r=11):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r * 1.2:.1f}" ry="{r * .82:.1f}" fill="url(#blush)"/>'


def tball(cx, cy, r, rot=0):
    return (f'<g transform="translate({cx} {cy}) rotate({rot})"><circle r="{r}" fill="{LIME}" stroke="#7FA31E" stroke-width="3.6"/>'
            f'<circle r="{r}" fill="url(#ballhl)"/>'
            f'<path d="M{-r*.82:.1f} {-r*.45:.1f} Q0 {r*.1:.1f} {r*.82:.1f} {-r*.45:.1f}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" transform="rotate(30)"/>'
            f'<path d="M{-r*.82:.1f} {r*.45:.1f} Q0 {-r*.1:.1f} {r*.82:.1f} {r*.45:.1f}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" transform="rotate(30)"/></g>')


def paw(x, y, col, line, r=8):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{col}" stroke="{line}" stroke-width="4"/>'


def shadow(x, w):
    return f'<ellipse cx="{x}" cy="5" rx="{w}" ry="12" fill="#10357A" opacity=".28" filter="url(#sblur)"/>'


def ticket(x, y, rot=0, s=1):
    return (f'<g transform="translate({x} {y}) rotate({rot}) scale({s})"><rect x="-26" y="-16" width="52" height="32" rx="5" fill="#fff" stroke="#2F6FD0" stroke-width="3.5"/>'
            f'<path d="M8 -16 V16" stroke="#2F6FD0" stroke-width="2.4" stroke-dasharray="3 3"/><rect x="-26" y="-16" width="34" height="9" fill="#2F6FD0"/>'
            f'<circle cx="-12" cy="4" r="6" fill="{LIME}" stroke="#7FA31E" stroke-width="2"/></g>')


# ------------------------------------------------------------------ 角色（脚底原点，朝右）
def giraffe():
    L = '#B8641F'; Y = '#F8BE4E'; CR = '#FFEBC0'
    legs = limb(-28, -60, -36, -16, Y, L, 19) + shoe(-34, 0) + limb(32, -60, 42, -14, Y, L, 19) + shoe(52, 0)
    tail = f'<path d="M-64 -96 Q-100 -96 -96 -64" fill="none" stroke="{L}" stroke-width="12" stroke-linecap="round"/><path d="M-64 -96 Q-100 -96 -96 -64" fill="none" stroke="{Y}" stroke-width="6" stroke-linecap="round"/><ellipse cx="-96" cy="-56" rx="9" ry="13" fill="#8A5A2B" stroke="{L}" stroke-width="3.5"/>'
    mane = ''.join(f'<ellipse cx="{-32 + i * 1.5}" cy="{-190 - i * 25}" rx="10" ry="7.5" fill="#C98240" stroke="{L}" stroke-width="3.5"/>' for i in range(7))
    torso = ('<path d="M-62 -64 C-84 -106 -72 -154 -40 -174 C-32 -234 -30 -300 -24 -372 L38 -372 C44 -300 56 -238 64 -180 C92 -156 90 -100 68 -64 C44 -38 -38 -38 -62 -64 Z"/>')
    body = paint(torso, (-100, -380, 200, 350), Y, '#FFDA85', '#E8922C', L)
    belly = f'<ellipse cx="8" cy="-90" rx="40" ry="30" fill="{CR}" opacity=".92"/>'
    def patch(x, y, r, rot):
        return f'<path transform="translate({x} {y}) rotate({rot}) scale({r / 14})" d="M-12 -4 Q-14 -13 -3 -14 Q10 -16 13 -5 Q16 7 4 13 Q-8 15 -12 5 Z" fill="#E4902F" opacity=".95"/>'
    spots = ''.join(patch(*a) for a in [(-38, -128, 15, 10), (28, -148, 12, -20), (-4, -216, 11, 30), (16, -274, 10, -10), (2, -334, 8, 5), (-40, -88, 9, 60)])
    head = paint('<ellipse cx="14" cy="-404" rx="55" ry="43" transform="rotate(-6 14 -404)"/>', (-50, -460, 130, 100), Y, '#FFDA85', '#E8922C', L)
    muzzle = f'<ellipse cx="62" cy="-391" rx="32" ry="26" fill="{CR}" stroke="{L}" stroke-width="4.5"/><ellipse cx="83" cy="-399" rx="3.8" ry="5" fill="{L}"/>'
    horns = ''.join(f'<path d="M{x} -436 L{x + dx} -466" stroke="{L}" stroke-width="10" stroke-linecap="round"/><path d="M{x} -436 L{x + dx} -466" stroke="{Y}" stroke-width="4.5" stroke-linecap="round"/><circle cx="{x + dx}" cy="-469" r="9.5" fill="#8A5A2B" stroke="{L}" stroke-width="3.5"/>' for x, dx in [(-6, -10), (20, 8)])
    ear = f'<ellipse cx="-38" cy="-422" rx="19" ry="10" fill="{Y}" stroke="{L}" stroke-width="4.5" transform="rotate(-24 -38 -422)"/><ellipse cx="-37" cy="-422" rx="9.5" ry="4.8" fill="#F4A0A6" transform="rotate(-24 -37 -422)"/>'
    face = eye(32, -416, 7.5) + cheek(20, -392, 11) + smile(62, -377, 24, 9, True)
    arm = limb(62, -152, 112, -184, Y, L, 15) + paw(117, -187, Y, L, 9.5)
    return shadow(0, 104) + tail + legs + mane + body + belly + spots + head + muzzle + horns + ear + face + arm


def pig():
    L = '#CF6470'; P = '#F9B6BA'
    legs = limb(-17, -58, -26, -14, P, L, 15) + shoe(-24, 0) + limb(19, -58, 32, -12, P, L, 15) + shoe(44, 0)
    tail = f'<path d="M-52 -92 q-20 -6 -10 -22 q14 8 -2 18" fill="none" stroke="{L}" stroke-width="5" stroke-linecap="round"/>'
    arm2 = limb(-30, -90, -52, -60, P, L, 12)
    body = paint('<ellipse cx="0" cy="-90" rx="55" ry="50"/>', (-70, -150, 140, 120), P, '#FFD2D2', '#EE8E98', L)
    belly = '<ellipse cx="10" cy="-80" rx="32" ry="30" fill="#FFE0DC" opacity=".85"/>'
    head = paint('<ellipse cx="12" cy="-152" rx="58" ry="50"/><path d="M-34 -176 Q-52 -214 -8 -200 Z"/><path d="M42 -196 Q72 -226 72 -178 Z"/>', (-70, -230, 160, 130), P, '#FFD2D2', '#EE8E98', L)
    earin = '<path d="M-33 -183 Q-44 -204 -16 -196 Z" fill="#F08D98"/><path d="M50 -198 Q66 -212 66 -184 Z" fill="#F08D98"/>'
    snout = f'<ellipse cx="50" cy="-139" rx="25" ry="19" fill="#F59CA6" stroke="{L}" stroke-width="4.5"/><ellipse cx="42" cy="-139" rx="3.6" ry="5" fill="#B94A58"/><ellipse cx="57" cy="-139" rx="3.6" ry="5" fill="#B94A58"/>'
    face = happy(4, -158, 20) + happy(38, -164, 20) + cheek(-8, -138, 12) + smile(30, -118, 18, 6)
    hat = (f'<path d="M-26 -196 Q14 -222 54 -196 L60 -178 L-34 -178 Z" fill="#3F7BE0" stroke="#2A58B0" stroke-width="4.5" stroke-linejoin="round"/>'
           f'<path d="M-30 -190 Q14 -176 58 -190" fill="none" stroke="#fff" stroke-width="5.5"/><path d="M-40 -178 Q14 -162 68 -178" fill="none" stroke="#2A58B0" stroke-width="4.5" stroke-linecap="round"/>')
    cone = (f'<path d="M66 -100 L94 -100 L80 -48 Z" fill="#F2C47E" stroke="#C48A38" stroke-width="4" stroke-linejoin="round"/><path d="M70 -92 L86 -76 M77 -100 L90 -84" stroke="#D9A04E" stroke-width="2"/>'
            f'<circle cx="80" cy="-114" r="21" fill="#fff" stroke="#9FB0D6" stroke-width="4"/><circle cx="80" cy="-136" r="14" fill="#F8A6C6" stroke="#D4709C" stroke-width="4"/><circle cx="76" cy="-142" r="4" fill="#fff" opacity=".7"/>')
    arm = limb(30, -90, 70, -82, P, L, 13) + paw(72, -82, P, L, 8.5)
    return shadow(0, 66) + tail + legs + arm2 + body + belly + head + earin + snout + hat + face + cone + arm


def sheep():
    L = '#8E9BBE'; W_ = '#FFFDF6'; SK = '#F8CDBA'; SL = '#C98B78'; BR = '#7A4B34'
    legs = limb(-14, -52, -22, -14, BR, '#4E2E1E', 10) + shoe(-20, 0) + limb(20, -52, 36, -12, BR, '#4E2E1E', 10) + shoe(46, 0)
    wool = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x, y, r in [(0, -92, 54), (-42, -104, 34), (-46, -66, 30), (-18, -140, 34), (30, -128, 32), (8, -56, 32), (38, -84, 30), (-30, -36, 14)])
    body = paint(wool, (-90, -180, 180, 150), W_, '#FFFFFF', '#D5DCF0', L)
    arm_up = limb(18, -112, 52, -170, BR, '#4E2E1E', 10) + paw(54, -174, SK, SL, 9)
    ear = f'<ellipse cx="-4" cy="-130" rx="22" ry="11" fill="{SK}" stroke="{SL}" stroke-width="4.5" transform="rotate(30 -4 -130)"/>'
    head = paint('<ellipse cx="44" cy="-130" rx="40" ry="37"/>', (0, -180, 90, 90), SK, '#FFE4D6', '#EFA894', SL)
    wooltop = paint('<circle cx="18" cy="-164" r="19"/><circle cx="42" cy="-174" r="21"/><circle cx="66" cy="-166" r="18"/>', (-10, -200, 100, 60), W_, '#FFFFFF', '#D5DCF0', L, 4)
    shades = ''.join(f'<ellipse cx="{x}" cy="{y}" rx="7" ry="9" fill="#F4797E" stroke="#C94A55" stroke-width="2.5" transform="rotate({r} {x} {y})"/>' for x, y, r in [(70, -190, 70), (62, -202, 20), (74, -178, 110), (82, -196, 150), (66, -184, 0)]) + '<circle cx="72" cy="-190" r="5" fill="#FFD25A"/>'
    face = eye(32, -132, 7) + eye(62, -132, 7) + cheek(22, -114, 9) + cheek(74, -114, 9) + smile(48, -113, 20, 10, True)
    ball = tball(60, -202, 0.01)
    return shadow(0, 66) + legs + body + arm_up + ear + head + face + wooltop + shades


def cat():
    L = '#8E9BBE'; W_ = '#FFFFFF'
    legs = limb(-14, -50, -22, -14, W_, L, 13) + shoe(-20, 0) + limb(20, -50, 34, -12, W_, L, 13) + shoe(44, 0)
    tail = f'<path d="M-40 -62 Q-88 -66 -76 -118" fill="none" stroke="{L}" stroke-width="18" stroke-linecap="round"/><path d="M-40 -62 Q-88 -66 -76 -118" fill="none" stroke="{W_}" stroke-width="11" stroke-linecap="round"/>'
    body = paint('<ellipse cx="0" cy="-84" rx="43" ry="41"/>', (-60, -130, 120, 100), W_, '#FFFFFF', '#CFDAF0', L)
    head = paint('<ellipse cx="6" cy="-150" rx="56" ry="45"/><path d="M-44 -166 L-52 -212 L-8 -186 Z"/><path d="M26 -186 L66 -212 L60 -160 Z"/>', (-70, -230, 150, 130), W_, '#FFFFFF', '#CFDAF0', L)
    earin = '<path d="M-42 -176 L-45 -200 L-22 -184 Z" fill="#F8B8C2"/><path d="M34 -184 L56 -200 L54 -174 Z" fill="#F8B8C2"/>'
    cap = (f'<path d="M-30 -186 Q8 -224 50 -190 L54 -176 L-34 -174 Z" fill="#3F7BE0" stroke="#2A58B0" stroke-width="4.5" stroke-linejoin="round"/><path d="M40 -182 Q72 -184 76 -172 Q56 -166 44 -174 Z" fill="#2F66C8" stroke="#2A58B0" stroke-width="4" stroke-linejoin="round"/>'
           f'<circle cx="10" cy="-196" r="9" fill="{LIME}" stroke="#7FA31E" stroke-width="2.5"/>')
    face = eye(-6, -150, 7.2) + eye(34, -150, 7.2) + '<path d="M15 -140 l5 4.5 l5 -4.5 z" fill="#F08D98"/>' + smile(20, -132, 26, 9, True) + cheek(-26, -130, 11) + cheek(48, -130, 11)
    wh = ''.join(f'<path d="M{x} {-134 + dy} l{dx} {dy2}" stroke="{L}" stroke-width="2.6" stroke-linecap="round"/>' for x, dx, dy, dy2 in [(-44, -18, 0, -3), (-44, -18, 8, 4), (62, 18, 0, -3), (62, 18, 8, 4)])
    arm = limb(24, -96, 58, -150, W_, L, 12) + paw(60, -154, W_, L, 8.5) + ticket(66, -190, 14, .95)
    arm2 = limb(-24, -92, -44, -64, W_, L, 11)
    return shadow(0, 58) + tail + legs + arm2 + body + head + earin + cap + wh + face + arm


def rabbit(flag=True):
    L = '#8E9BBE'; W_ = '#FFFFFF'; PK = '#F8B8C2'
    legs = limb(-14, -52, -22, -14, W_, L, 13) + shoe(-20, 0) + limb(20, -52, 34, -12, W_, L, 13) + shoe(44, 0)
    tail = f'<circle cx="-46" cy="-72" r="15" fill="#fff" stroke="{L}" stroke-width="4.5"/>'
    body = paint('<ellipse cx="0" cy="-84" rx="43" ry="42"/>', (-60, -130, 120, 100), W_, '#FFFFFF', '#CFDAF0', L)
    head = paint('<ellipse cx="6" cy="-150" rx="51" ry="44"/><ellipse cx="-16" cy="-218" rx="16" ry="46" transform="rotate(-8 -16 -218)"/><ellipse cx="32" cy="-218" rx="16" ry="46" transform="rotate(14 32 -218)"/>', (-60, -270, 130, 170), W_, '#FFFFFF', '#CFDAF0', L)
    inner = f'<ellipse cx="-16" cy="-216" rx="8" ry="32" fill="{PK}" transform="rotate(-8 -16 -216)"/><ellipse cx="32" cy="-216" rx="8" ry="32" fill="{PK}" transform="rotate(14 32 -216)"/>'
    face = eye(-8, -152, 6.8) + eye(30, -152, 6.8) + '<path d="M12 -142 l4.5 4 l4.5 -4 z" fill="#F08D98"/>' + f'<path d="M16.5 -137 Q9 -122 2 -131 M16.5 -137 Q24 -122 31 -131" fill="none" stroke="{INK}" stroke-width="3.8" stroke-linecap="round"/>' + cheek(-23, -136, 11) + cheek(43, -136, 11)
    arm = limb(24, -94, 60, -128, W_, L, 11) + paw(62, -131, W_, L, 8)
    pole = (f'<path d="M64 -78 V-214" stroke="#9A6A3A" stroke-width="6" stroke-linecap="round"/>'
            f'<path d="M66 -212 Q100 -226 138 -212 L126 -190 L138 -168 Q100 -182 66 -168 Z" fill="{LIME}" stroke="#7FA31E" stroke-width="4" stroke-linejoin="round"/>' + tball(100, -190, 11))
    return shadow(0, 56) + tail + legs + body + head + inner + face + pole + arm


# ------------------------------------------------------------------ 场景
def cloud(x, y, s=1, op=1):
    return (f'<g transform="translate({x} {y}) scale({s})" opacity="{op}"><g fill="#B7D2F2"><ellipse cx="0" cy="6" rx="94" ry="30"/><circle cx="-34" cy="-14" r="34"/><circle cx="22" cy="-26" r="44"/><circle cx="64" cy="-6" r="28"/></g>'
            f'<g fill="#fff"><ellipse cx="0" cy="0" rx="90" ry="28"/><circle cx="-34" cy="-20" r="34"/><circle cx="22" cy="-32" r="44"/><circle cx="64" cy="-10" r="28"/></g></g>')


def skyline(hz):
    far = '#BCD5F0'; near = '#9DC0EA'
    def tower(x, w, h, c, extra=''):
        return f'<rect x="{x}" y="{hz - h}" width="{w}" height="{h}" rx="2" fill="{c}"/>' + extra
    wins = lambda x, w, h, c: ''.join(f'<rect x="{x + 5}" y="{hz - h + 10 + i * 14}" width="{w - 10}" height="3" fill="#fff" opacity=".35"/>' for i in range(int((h - 16) / 14)))
    b = ''
    for x, w, h in [(70, 46, 90), (122, 38, 140), (166, 52, 100), (230, 40, 160), (276, 56, 110), (340, 44, 190), (392, 40, 130)]:
        b += tower(x, w, h, far) + wins(x, w, h, far)
    # 尤里卡大厦：细高、台阶式、金色顶
    ex, eh = 500, 360
    eureka = (f'<path d="M{ex - 18} {hz} V{hz - eh + 40} L{ex - 12} {hz - eh + 24} H{ex + 12} L{ex + 18} {hz - eh + 40} V{hz} Z" fill="{near}"/>'
              f'<path d="M{ex - 12} {hz - eh + 24} H{ex + 12} V{hz - eh + 6} H{ex - 12} Z" fill="#E9BE55"/><path d="M{ex} {hz - eh + 6} V{hz - eh - 26}" stroke="#E9BE55" stroke-width="3"/>'
              + ''.join(f'<rect x="{ex - 18}" y="{hz - eh + 56 + i * 16}" width="36" height="3" fill="#fff" opacity=".4"/>' for i in range(int((eh - 70) / 16))))
    b += eureka
    for x, w, h in [(540, 50, 150), (596, 36, 100), (640, 48, 125)]:
        b += tower(x, w, h, near) + wins(x, w, h, near)
    # 弗林德斯街火车站式的小圆顶
    b += f'<g fill="{near}"><rect x="20" y="{hz - 54}" width="64" height="54"/><path d="M36 {hz - 54} a16 16 0 0 1 32 0 Z"/><rect x="49" y="{hz - 84}" width="4" height="14"/></g>'
    return b


def arena(hz):
    ln = '#86AEE2'; cx = 900
    ribs = ''.join(f'<path d="M{x} {hz - 52} Q{(x + cx) / 2 + 20} {hz - 250 + abs(x - cx) * .1:.0f} {cx} {hz - 262}" fill="none" stroke="#fff" stroke-width="3" opacity=".75"/>' for x in range(660, 1160, 42))
    arches = ''.join(f'<path d="M{x} {hz} V{hz - 30} a12 12 0 0 1 24 0 V{hz} Z" fill="#fff" opacity=".9"/>' for x in range(672, 1130, 46))
    pole = lambda x, top, col: (f'<path d="M{x} {hz} V{top}" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><path d="M{x} {top} h32 l-9 9 l9 9 h-32 Z" fill="{col}" stroke="{ln}" stroke-width="2"/>')
    banner = (f'<path d="M1010 {hz} V{hz - 232}" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="1010" cy="{hz - 236}" r="6" fill="#fff"/>'
              f'<path d="M1010 {hz - 224} H1066 V{hz - 128} L1038 {hz - 146} L1010 {hz - 128} Z" fill="#2F6FD0" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>'
              f'<text x="1038" y="{hz - 178}" text-anchor="middle" font-family="{SANS}" font-weight="900" font-size="30" fill="#fff">AO</text>')
    return (f'<defs><linearGradient id="dome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2F8FF"/><stop offset="1" stop-color="#C9DEF7"/></linearGradient></defs>'
            f'<g stroke="{ln}" stroke-width="3" stroke-linejoin="round"><path d="M640 {hz} V{hz - 56} Q{cx} {hz - 320} 1160 {hz - 56} V{hz} Z" fill="url(#dome)"/>'
            f'<rect x="640" y="{hz - 58}" width="520" height="58" fill="#3F7FD6"/></g>' + ribs +
            f'<path d="M640 {hz - 56} Q{cx} {hz - 320} 1160 {hz - 56}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>' + arches + pole(656, hz - 150, LIME) + banner)


def svg():
    random.seed(268)
    HZ = 1040
    defs = ('<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2D6BCF"/><stop offset=".5" stop-color="#5E9CE9"/><stop offset=".86" stop-color="#B9DAF8"/><stop offset="1" stop-color="#F4EBDB"/></linearGradient>'
            '<radialGradient id="blush"><stop offset="0" stop-color="#F26B63" stop-opacity=".75"/><stop offset="1" stop-color="#F26B63" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="ballhl" cx=".32" cy=".28" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="sun" cx=".85" cy=".15" r=".6"><stop offset="0" stop-color="#FFF3D0" stop-opacity=".7"/><stop offset="1" stop-color="#FFF3D0" stop-opacity="0"/></radialGradient>'
            '<linearGradient id="court" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A7DDB"/><stop offset="1" stop-color="#1E4FA8"/></linearGradient>'
            '<filter id="sblur" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="5"/></filter>'
            '<filter id="wob" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter></defs>')
    sky = f'<rect width="{W}" height="{H}" fill="url(#sk)"/>'
    clouds = cloud(930, 300, 1.0, .95) + cloud(110, 800, .8, .8) + cloud(560, 940, .6, .7) + cloud(1040, 800, .55, .7)
    # 球场地面：透视白线汇向球馆入口
    vx, vy = 880, HZ
    court = (f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#court)"/>'
             f'<path d="M-260 {H} L{vx} {vy}" stroke="#fff" stroke-width="7" opacity=".9"/><path d="M420 {H} L{vx} {vy}" stroke="#fff" stroke-width="6" opacity=".85"/>'
             f'<path d="M1500 {H} L{vx} {vy}" stroke="#fff" stroke-width="6" opacity=".7"/><rect y="{HZ}" width="{W}" height="5" fill="#fff" opacity=".9"/>'
             f'<rect y="1148" width="{W}" height="6" fill="#fff" opacity=".55"/>')
    t = (hand('这个夏天', 140, 258, 136, 'mang', seed=11, jitter=.012, rot=-2) +
         hand('找个搭子', 196, 404, 136, 'mang', seed=12, jitter=.012, rot=-2) +
         hand('一起看澳网', 140, 550, 136, 'mang', seed=13, jitter=.012, rot=-2))
    end = 140 + width('一起看澳网', 136, 'mang') + 30
    ballmark = tball(round(end), 538, 22, 15)
    subt = (f'<g fill="#fff" font-family="{SANS}" opacity=".94"><text x="146" y="610" font-size="25" letter-spacing="5" font-weight="500">&lt; 一起看球，一起快乐 &gt;</text>'
            f'<text x="146" y="644" font-size="18" letter-spacing="2.6" opacity=".85">Find a buddy. Watch the Open together.</text></g>')
    cast = [(giraffe, 828, 1132, .98), (cat, 580, 1176, 1.12), (sheep, 392, 1222, 1.2), (pig, 178, 1262, 1.32)]
    chars = ''
    for fn, x, y, sc in cast:
        extra = f'<g transform="translate(14 -440) scale(.52)">{rabbit()}</g>' if fn is giraffe else ''
        chars += f'<g transform="translate({x} {y}) scale({sc})">{fn()}{extra}</g>'
    chars = f'<g filter="url(#wob)">{chars}</g>'
    body = (defs + sky + clouds + skyline(HZ) + arena(HZ) + court + t + ballmark + subt + chars +
            footer.mark(1290, '#fff', ring='#1E4FA8') + grain(.10, light=True))
    return page(body)
