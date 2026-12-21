from lib import *
import footer
from handtext import hand, width

META = dict(
    id=268, slug='summer-ao-buddies', title='这个夏天，找个搭子，一起看澳网',
    lines=['这个夏天', '找个搭子', '一起看澳网'],
    style=['澳网', '插画', '水彩', '极简'], tone='亮色', demo=False,
    concept='夏日傍晚暖色逆光的大积雨云与草坡；五只小动物以背影并排坐在坡顶，望向远处雾里的澳网球馆和墨尔本天际线，小兔子举着一面小旗',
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



INK2 = '#44527F'


def blob(d, bb, base, shade, warm, sw=2.4, extra=''):
    """细线 + 左冷右暖的柔和填色（逆光从右边来）。"""
    g = uid('fg'); x, y, w, h = bb
    return (f'<defs><linearGradient id="{g}" x1="0" y1="0" x2="1" y2=".2"><stop offset="0" stop-color="{shade}"/><stop offset=".55" stop-color="{base}"/><stop offset="1" stop-color="{warm}"/></linearGradient></defs>'
            f'<path d="{d}" fill="url(#{g})" stroke="{INK2}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"{extra}/>')


def ell(cx, cy, rx, ry, rot=0):
    return f'M{cx - rx} {cy} a{rx} {ry} 0 1 0 {rx * 2} 0 a{rx} {ry} 0 1 0 {-rx * 2} 0 Z'


def sit_rabbit():
    ears = (blob('M-17 -64 C-30 -112 -22 -150 -10 -152 C2 -150 4 -108 -4 -64 Z', (-34, -152, 30, 90), '#FBF6EF', '#D6DCEE', '#FFEBD2', 2.2) +
            blob('M6 -66 C6 -112 22 -148 33 -146 C42 -142 32 -104 14 -62 Z', (0, -148, 40, 90), '#FBF6EF', '#D6DCEE', '#FFEBD2', 2.2) +
            '<path d="M-14 -78 C-22 -108 -18 -130 -11 -136 M12 -76 C16 -108 24 -126 30 -130" fill="none" stroke="#F3B9C0" stroke-width="3.2" stroke-linecap="round" opacity=".85"/>')
    body = blob('M-32 0 C-40 -34 -30 -66 0 -68 C30 -66 40 -34 32 0 Z', (-40, -68, 80, 68), '#FBF6EF', '#D3DAEE', '#FFE9CE')
    head = blob(ell(1, -80, 25, 22), (-26, -102, 52, 44), '#FFFBF4', '#D9DFF0', '#FFEBD3')
    tail = f'<circle cx="26" cy="-6" r="9" fill="#fff" stroke="{INK2}" stroke-width="2"/>'
    flag = (f'<path d="M24 -44 Q44 -70 52 -96" fill="none" stroke="{INK2}" stroke-width="2.6" stroke-linecap="round"/>'
            f'<path d="M52 -96 V-148" stroke="#8D6A45" stroke-width="2.6" stroke-linecap="round"/>'
            f'<path d="M53 -146 Q76 -138 96 -146 Q86 -132 96 -118 Q76 -126 53 -118 Z" fill="{LIME}" stroke="#7FA31E" stroke-width="2.2" stroke-linejoin="round"/>')
    return ears + body + head + tail + flag


def sit_cat():
    tail = f'<path d="M30 -6 C70 -10 74 -50 56 -64" fill="none" stroke="{INK2}" stroke-width="12" stroke-linecap="round"/><path d="M30 -6 C70 -10 74 -50 56 -64" fill="none" stroke="#EFF2FA" stroke-width="8" stroke-linecap="round"/>'
    body = blob('M-34 0 C-42 -30 -32 -60 0 -62 C32 -60 42 -30 34 0 Z', (-42, -62, 84, 62), '#F6F7FB', '#CBD4EC', '#FFEBD3')
    head = blob('M-27 -74 L-31 -108 L-8 -92 Q2 -95 12 -92 L33 -108 L28 -74 C28 -56 -27 -56 -27 -74 Z', (-32, -108, 66, 52), '#FAFBFD', '#CBD4EC', '#FFEBD3')
    cap = blob('M-26 -86 Q1 -108 28 -86 L30 -80 L-28 -80 Z', (-28, -108, 58, 28), '#5B86D6', '#3F63B0', '#7FA3E8', 2.2)
    return tail + body + head + cap


def sit_sheep():
    wool = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x, y, r in [(0, -50, 44), (-34, -42, 28), (34, -42, 28), (-20, -86, 26), (22, -84, 26), (0, -104, 22), (-40, -16, 12), (40, -16, 12)])
    g = uid('fg')
    b = (f'<defs><linearGradient id="{g}" x1="0" y1="0" x2="1" y2=".2"><stop offset="0" stop-color="#D3DAEE"/><stop offset=".5" stop-color="#FFFDF8"/><stop offset="1" stop-color="#FFEBD0"/></linearGradient><clipPath id="c{g}">{wool}</clipPath></defs>'
         f'<g fill="{INK2}" stroke="{INK2}" stroke-width="5" stroke-linejoin="round">{wool}</g><g clip-path="url(#c{g})"><rect x="-80" y="-140" width="160" height="150" fill="url(#{g})"/></g>')
    ears = blob('M-30 -96 q-24 4 -26 16 q12 8 28 -2 Z', (-60, -100, 34, 26), '#F6CDBC', '#E3AE9B', '#F9D7C7', 2) + blob('M30 -96 q24 4 26 16 q-12 8 -28 -2 Z', (26, -100, 34, 26), '#F6CDBC', '#E3AE9B', '#F9D7C7', 2)
    flower = f'<circle cx="-14" cy="-114" r="6" fill="#F4797E"/><circle cx="-14" cy="-114" r="2.4" fill="#FFD25A"/><circle cx="-23" cy="-110" r="5" fill="#F4797E"/><circle cx="-6" cy="-122" r="5" fill="#F4797E"/>'
    return b + ears + flower


def sit_pig():
    tail = f'<path d="M-30 -22 q-26 -4 -16 -22 q14 6 -2 16" fill="none" stroke="{INK2}" stroke-width="2.6" stroke-linecap="round"/>'
    body = blob(ell(0, -44, 52, 46), (-52, -90, 104, 92), '#FAC2C5', '#E8A0A9', '#FFDCCB')
    ears = blob('M-30 -96 Q-48 -128 -14 -118 Z', (-50, -130, 40, 40), '#F9B6BA', '#E49AA4', '#FFD3C6', 2.2) + blob('M30 -96 Q48 -128 14 -118 Z', (10, -130, 40, 40), '#F9B6BA', '#E49AA4', '#FFD3C6', 2.2)
    head = blob(ell(0, -92, 38, 33), (-40, -126, 80, 66), '#FAC2C5', '#E8A0A9', '#FFDCCB')
    hat = blob('M-27 -112 Q0 -138 27 -112 L30 -106 L-30 -106 Z', (-34, -138, 68, 36), '#5B86D6', '#3F63B0', '#7FA3E8', 2.2) + '<path d="M-29 -109 H29" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>'
    return tail + body + ears + head + hat


def sit_giraffe():
    Y = '#F6C260'; SH = '#DCA14A'; WM = '#FFE0A0'
    tail = f'<path d="M-40 -6 C-76 -6 -72 -44 -62 -56" fill="none" stroke="{INK2}" stroke-width="5" stroke-linecap="round"/><ellipse cx="-62" cy="-60" rx="6" ry="10" fill="#8A5A2B" stroke="{INK2}" stroke-width="2"/>'
    body = blob('M-48 0 C-60 -40 -44 -84 -14 -96 L-12 -270 L16 -270 L18 -96 C48 -84 62 -40 48 0 Z', (-62, -270, 126, 270), Y, SH, WM)
    spots = ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#D98A33" opacity=".75" transform="rotate({r} {x} {y})"/>' for x, y, rx, ry, r in [(-26, -40, 10, 8, 20), (26, -52, 9, 7, -20), (2, -150, 6, 7, 10), (4, -220, 5, 6, -10), (-24, -70, 7, 6, 0)])
    mane = ''.join(f'<ellipse cx="{3}" cy="{-262 + i * 22}" rx="4" ry="6" fill="#B66E2E" opacity=".8"/>' for i in range(10))
    head = blob(ell(2, -292, 28, 24), (-30, -318, 60, 48), Y, SH, WM)
    ears = blob('M-22 -300 q-22 -4 -26 8 q16 8 28 -2 Z', (-50, -308, 30, 20), Y, SH, WM, 2) + blob('M26 -300 q22 -4 26 8 q-16 8 -28 -2 Z', (24, -308, 30, 20), Y, SH, WM, 2)
    horns = ''.join(f'<path d="M{x} -312 L{x + d} -334" stroke="{INK2}" stroke-width="2.4" stroke-linecap="round"/><circle cx="{x + d}" cy="-336" r="4.6" fill="#8A5A2B" stroke="{INK2}" stroke-width="2"/>' for x, d in [(-8, -6), (12, 6)])
    return tail + body + spots + mane + ears + head + horns


def cumulus(x, y, s, parts, op=1, warm=0.0):
    sh = ''.join(f'<circle cx="{cx}" cy="{cy + 14}" r="{r}"/>' for cx, cy, r in parts)
    bd = ''.join(f'<circle cx="{cx}" cy="{cy}" r="{r}"/>' for cx, cy, r in parts)
    lt = ''.join(f'<circle cx="{cx + r * .12:.0f}" cy="{cy - r * .18:.0f}" r="{r * .82:.0f}"/>' for cx, cy, r in parts)
    return (f'<g transform="translate({x} {y}) scale({s})" opacity="{op}" filter="url(#cloudsoft)"><g fill="#8FA9D3">{sh}</g><g fill="url(#cloudbody)">{bd}</g><g fill="#FFFFFF" opacity=".92">{lt}</g><g fill="#FFE9C2" opacity="{warm}" style="mix-blend-mode:normal">{lt}</g></g>')


def grass(seed, y0, y1, n, cols, wlo=8, whi=22):
    r = random.Random(seed); o = []
    for _ in range(n):
        x = r.uniform(-20, W + 20); y = r.uniform(y0, y1); h = r.uniform(wlo, whi); b = r.uniform(-6, 6)
        o.append(f'<path d="M{x:.0f} {y:.0f} q{b * .4:.1f} {-h * .6:.0f} {b:.1f} {-h:.0f}" stroke="{r.choice(cols)}" stroke-width="{r.uniform(1.4, 2.6):.1f}" fill="none" stroke-linecap="round" opacity="{r.uniform(.45, .9):.2f}"/>')
    return ''.join(o)


def flowers(seed, y0, y1, n):
    r = random.Random(seed); o = []
    for _ in range(n):
        x = r.uniform(30, W - 30); y = r.uniform(y0, y1); c = r.choice(['#FFFFFF', '#FFF2B8', '#FFD7DC'])
        o.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r.uniform(2, 3.6):.1f}" fill="{c}" opacity=".95"/>')
    return ''.join(o)


def skyline(hz):
    c = '#B9C9E0'
    b = ''
    for x, w, h in [(40, 34, 46), (82, 28, 74), (116, 40, 56), (170, 30, 92), (206, 44, 64), (258, 30, 118), (300, 36, 78)]:
        b += f'<rect x="{x}" y="{hz - h}" width="{w}" height="{h + 4}" rx="1.5" fill="{c}"/>'
    ex = 372
    b += (f'<path d="M{ex - 9} {hz + 4} V{hz - 150} L{ex - 5} {hz - 160} H{ex + 5} L{ex + 9} {hz - 150} V{hz + 4} Z" fill="{c}"/>'
          f'<rect x="{ex - 5}" y="{hz - 168}" width="10" height="8" fill="#F1D79A"/><path d="M{ex} {hz - 168} V{hz - 190}" stroke="#F1D79A" stroke-width="2"/>')
    for x, w, h in [(396, 34, 70), (436, 26, 48)]:
        b += f'<rect x="{x}" y="{hz - h}" width="{w}" height="{h + 4}" rx="1.5" fill="{c}"/>'
    return f'<g opacity=".8">{b}</g>'


def arena(hz):
    cx = 800; c = '#C5D3E8'
    return (f'<g opacity=".92"><path d="M650 {hz + 4} V{hz - 28} Q{cx} {hz - 150} 950 {hz - 28} V{hz + 4} Z" fill="{c}" stroke="#E9EFF8" stroke-width="2"/>'
            + ''.join(f'<path d="M{x} {hz - 24} Q{(x + cx) / 2 + 10} {hz - 100} {cx} {hz - 118}" fill="none" stroke="#fff" stroke-width="1.6" opacity=".7"/>' for x in range(670, 940, 30)) +
            f'<path d="M650 {hz - 28} Q{cx} {hz - 150} 950 {hz - 28}" fill="none" stroke="#fff" stroke-width="3.4"/></g>')


def svg():
    random.seed(268)
    defs = ('<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3C74C4"/><stop offset=".38" stop-color="#6FA2DE"/><stop offset=".68" stop-color="#B7D3EF"/><stop offset=".86" stop-color="#F7E6C8"/><stop offset="1" stop-color="#FBD9A6"/></linearGradient>'
            '<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF1C8" stop-opacity=".95"/><stop offset=".5" stop-color="#FFE2A8" stop-opacity=".4"/><stop offset="1" stop-color="#FFE2A8" stop-opacity="0"/></radialGradient>'
            '<linearGradient id="cloudbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E6EDF8"/></linearGradient>'
            '<linearGradient id="h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B5D2AE"/><stop offset="1" stop-color="#9CC3A0"/></linearGradient>'
            '<linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#86B97F"/><stop offset="1" stop-color="#6AA270"/></linearGradient>'
            '<linearGradient id="h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E9A5E"/><stop offset="1" stop-color="#3D7248"/></linearGradient>'
            '<filter id="cloudsoft" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="16" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="1.6"/></filter>'
            '<filter id="haze"><feGaussianBlur stdDeviation="1.4"/></filter>'
            '<filter id="pencil" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="9" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G"/></filter></defs>')
    HZ = 930
    sky = f'<rect width="{W}" height="{H}" fill="url(#sk)"/><ellipse cx="800" cy="{HZ - 30}" rx="560" ry="360" fill="url(#glow)"/>'
    clouds = (cumulus(250, 760, 1.5, [(-120, 30, 52), (-50, 0, 70), (30, -14, 86), (120, 6, 64), (190, 34, 44), (0, 40, 60)], .95, .18) +
              cumulus(930, 470, 1.0, [(-90, 16, 44), (-30, -6, 60), (40, -14, 66), (100, 10, 46)], .92, .0) +
              cumulus(990, 800, 1.3, [(-110, 24, 50), (-40, 0, 66), (40, -18, 80), (120, 8, 56)], .9, .2) +
              cumulus(110, 330, .75, [(-70, 12, 34), (-20, -6, 46), (40, 0, 40), (80, 14, 28)], .55, .0))
    far = (skyline(HZ) + arena(HZ))
    hills = (f'<g filter="url(#haze)"><path d="M0 {HZ} Q260 {HZ - 40} 560 {HZ - 6} T1080 {HZ - 24} V1350 H0 Z" fill="url(#h1)"/></g>'
             f'<path d="M0 1010 Q300 954 640 1000 T1080 978 V1350 H0 Z" fill="url(#h2)"/>' + grass(2, 990, 1100, 160, ['#9CCB8C', '#5E9A62', '#B3D69A']) +
             f'<path d="M0 1150 Q350 1090 700 1128 T1080 1100 V1350 H0 Z" fill="url(#h3)"/>')
    cast = [(sit_pig, 228, 1146, 1.0), (sit_sheep, 350, 1140, .98), (sit_cat, 458, 1136, 1.0), (sit_rabbit, 548, 1136, 1.0), (sit_giraffe, 664, 1132, 1.0)]
    chars = ''.join(f'<g transform="translate({x} {y}) scale({s * 1.08})"><ellipse cx="4" cy="2" rx="{rx}" ry="7" fill="#1F4A30" opacity=".28" filter="url(#haze)"/>{fn()}</g>' for fn, x, y, s in cast for rx in [{sit_pig: 60, sit_sheep: 56, sit_cat: 44, sit_rabbit: 40, sit_giraffe: 58}[fn]])
    chars = f'<g filter="url(#pencil)">{chars}</g>'
    front = grass(5, 1130, 1330, 380, ['#2F6440', '#4F8F58', '#7DB574', '#A5D08E'], 10, 28) + flowers(8, 1160, 1320, 38)
    ballmk = tball(612, 548, 17, 15)
    t = (hand('这个夏天', 120, 240, 124, 'mang', seed=11, jitter=.012, rot=-2) +
         hand('找个搭子', 170, 372, 124, 'mang', seed=12, jitter=.012, rot=-2) +
         hand('一起看澳网', 120, 504, 124, 'mang', seed=13, jitter=.012, rot=-2))
    end = 120 + width('一起看澳网', 124, 'mang') + 26
    ballmk = tball(round(end), 494, 18, 15)
    subt = f'<g fill="#fff" font-family="{SANS}" opacity=".92"><text x="128" y="566" font-size="22" letter-spacing="6" font-weight="400">一起看球，一起快乐</text></g>'
    body = (defs + sky + clouds + far + hills + chars + front + t + ballmk + subt +
            footer.mark(1270, '#fff', ring='#2F6440') + grain(.08, light=True))
    return page(body)
