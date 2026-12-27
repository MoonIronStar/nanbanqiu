import re
from pathlib import Path
from lib import *

META = dict(id=296, slug='ink-new-year', title='新年新气象', lines=['新年新气象', '第一场，球场见。'],
            style=['水墨', '节令'], tone='浅色', demo=False,
            concept='水墨瓦房一路排向远山，当中的长街是一片网球场，红日从尽头升起；两个背拍的小人正往场里走。',
            use='元旦 / 新年祝福，朋友圈与小红书')

INK, PAPER = '#232a33', '#f1eee8'
HZ, F, CAM = 575, 900, 14


def pt(x, y, z):
    """世界坐标（米：横向 x、高度 y、纵深 z）→ 画面。"""
    return 540 + F * x / z, HZ + F * (CAM - y) / z


def seg(a, b, w, col, op=1, extra=''):
    return (f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{col}" '
            f'stroke-width="{w:.1f}" opacity="{op:.2f}" stroke-linecap="round" {extra}/>')


def poly(pts, fill, op=1, extra=''):
    return f'<path d="M{" L".join(f"{x:.1f},{y:.1f}" for x, y in pts)}Z" fill="{fill}" opacity="{op:.2f}" {extra}/>'


def wash(cx, cy, rx, ry, op, col=INK, f='wash'):
    return f'<ellipse cx="{cx:.0f}" cy="{cy:.0f}" rx="{rx:.0f}" ry="{ry:.0f}" fill="{col}" opacity="{op:.2f}" filter="url(#{f})"/>'


def house(x, y, w, side):
    """(x,y) 屋脊中点，w 屋面宽；side=-1 在街左。朝街一端露出山墙和侧坡；越远越淡。"""
    near = min(1, max(0, (y - 600) / 420))
    op = .2 + .8 * near
    h = w * random.uniform(.27, .34)
    d = -side                                   # 朝街方向
    P = lambda u, v: f'{x + d * u * w:.1f},{y + v * h:.1f}'
    s = ''
    for _ in range(4):   # 墙脚淡墨与树影
        s += wash(x + random.uniform(-.5, .5) * w, y + h * random.uniform(1.4, 2.1),
                  w * random.uniform(.14, .34), h * random.uniform(.4, .9), op * random.uniform(.2, .42))
    s += f'<g filter="url(#edge)" opacity="{op:.2f}">'
    # 白墙与山墙
    s += f'<path d="M{P(-.42, .85)} L{P(.3, .9)} L{P(.3, 1.85)} L{P(-.42, 1.75)}Z" fill="#c9c6c0" opacity=".55"/>'
    s += f'<path d="M{P(.3, .9)} L{P(.4, .3)} L{P(.53, 1.02)} L{P(.53, 1.7)} L{P(.3, 1.85)}Z" fill="#e6e1d8" stroke="{INK}" stroke-width="1.2"/>'
    if w > 100:
        for u in (-.24, .02):
            wx, wy = x + d * u * w, y + h * 1.14
            s += f'<g stroke="{INK}" stroke-width="1.6" fill="#6a6e74" fill-opacity=".35" opacity=".8"><rect x="{wx - w * .035:.1f}" y="{wy:.1f}" width="{w * .07:.1f}" height="{h * .34:.1f}"/><path d="M{wx:.1f},{wy:.1f}v{h * .34:.1f}"/></g>'
    # 正面瓦坡 + 朝街侧坡
    front = f'M{P(-.34, 0)} Q{P(.03, .2)} {P(.4, 0)} Q{P(.42, .66)} {P(.52, 1.0)} Q{P(-.02, 1.12)} {P(-.6, .9)} Q{P(-.4, .62)} {P(-.34, 0)}Z'
    s += f'<path d="{front}" fill="{INK}" opacity=".9"/>'
    s += f'<path d="M{P(.4, 0)} Q{P(.5, .55)} {P(.68, .8)} L{P(.52, 1.0)} Q{P(.42, .66)} {P(.4, 0)}Z" fill="#4b5058" opacity=".9"/>'
    for i in range(1, 19):   # 瓦垄
        t = i / 19
        s += seg((x + d * w * (-.34 + .74 * t), y + h * (.15 + random.uniform(0, .12))),
                 (x + d * w * (-.6 + 1.12 * t), y + h * (.96 + random.uniform(-.03, .09))), max(.6, w * .006), '#d9d8d4', random.uniform(.12, .4))
    for v in (.45, .72):     # 瓦片横纹
        s += f'<path d="M{P(-.45, v)} Q{P(.02, v + .18)} {P(.45, v)}" fill="none" stroke="#0d1117" stroke-width="{max(.6, w * .007):.1f}" opacity=".5" stroke-dasharray="{w * .03:.1f} {w * .012:.1f}"/>'
    # 屋脊与翘角
    s += (f'<path d="M{P(-.4, -.24)} Q{P(-.35, .04)} {P(-.27, .05)} Q{P(.03, .2)} {P(.33, .05)} Q{P(.41, .04)} {P(.46, -.24)}" '
          f'fill="none" stroke="#10151c" stroke-width="{max(1, w * .03):.1f}" stroke-linecap="round"/>')
    for a, b in (((-.34, 0), (-.63, .84)), ((.4, 0), (.55, 1.0))):
        s += f'<path d="M{P(*a)} Q{P(a[0] * 1.15, .66)} {P(*b)}" fill="none" stroke="#10151c" stroke-width="{max(.8, w * .018):.1f}" stroke-linecap="round"/>'
    s += f'<path d="M{P(-.6, .93)} Q{P(-.02, 1.15)} {P(.52, 1.03)} L{P(.69, .81)}" fill="none" stroke="#10151c" stroke-width="{max(.8, w * .014):.1f}" opacity=".8" stroke-dasharray="{max(2, w * .022):.1f} {max(1, w * .01):.1f}"/>'
    return s + '</g>'


def town():
    rows = []
    for z in (190, 140, 108, 86, 70, 58, 49, 41, 34.5, 29, 24.5, 20.5):
        for side in (-1, 1):
            for k in range(4):
                xm = side * (10.8 + k * 8.6 + random.uniform(-1.6, 1.6))
                zz = z * random.uniform(.93, 1.07)
                px, py = pt(xm, 4.4 + random.uniform(-.6, .8), zz)
                w = F * 6.8 / zz * random.uniform(.82, 1.14)
                if -w * .4 < px < W + w * .4 and py < 1090:
                    rows.append((py, px, w, side))
    return ''.join(house(px, py, w, side) for py, px, w, side in sorted(rows))


def court():
    n, far = 19.6, 43.4                       # 近、远底线
    mid = (n + far) / 2
    g = lambda x, z: pt(x, 0, z)
    s = poly([g(-6.6, 17.6), g(6.6, 17.6), g(6.6, 47), g(-6.6, 47)], '#9fb1ae', .34, 'filter="url(#edge)"')
    s += poly([g(-5.49, n), g(5.49, n), g(5.49, far), g(-5.49, far)], '#6f8f8a', .30, 'filter="url(#edge)"')
    lines = [(x, n, x, far) for x in (-5.49, -4.11, 4.11, 5.49)]
    lines += [(-5.49, n, 5.49, n), (-5.49, far, 5.49, far), (-4.11, mid - 6.4, 4.11, mid - 6.4),
              (-4.11, mid + 6.4, 4.11, mid + 6.4), (0, mid - 6.4, 0, mid + 6.4)]
    for x1, z1, x2, z2 in lines:
        s += seg(g(x1, z1), g(x2, z2), 7.6, '#4a5560', .38, 'filter="url(#edge)"')
        s += seg(g(x1, z1), g(x2, z2), 3.6, '#fbfaf6', .96)
    z = far + 6
    while z < 190:                             # 球场外的石板路，通向日出
        s += seg(g(-3.4, z), g(3.4, z), max(.8, 60 / z), '#8b8a88', max(.08, .38 - z / 600), 'filter="url(#edge)"')
        z *= 1.055
    a, b = pt(-6.2, 1.1, mid), pt(6.2, 1.1, mid)
    c, d = pt(6.2, 0, mid), pt(-6.2, 0, mid)
    s += poly([a, b, c, d], 'url(#mesh)', .8)
    s += seg(a, b, 4.6, '#fbfaf6') + seg((a[0], a[1] - 2), (b[0], b[1] - 2), 1.4, INK, .7)
    s += seg(a, d, 4.5, INK, .9) + seg(b, c, 4.5, INK, .9) + seg(d, c, 1.6, INK, .5)
    return s


def person(x, z, coat, flip=1):
    """背着球拍往场里走的小人（背影）。"""
    fx, fy = pt(x, 0, z)
    k = F / z / 36 * 1.2
    return f'''<ellipse cx="{fx:.0f}" cy="{fy + 2:.0f}" rx="{24 * k:.0f}" ry="{5 * k:.0f}" fill="{INK}" opacity=".22" filter="url(#soft)"/>
<g transform="translate({fx:.1f} {fy:.1f}) scale({k * flip:.3f} {k:.3f})" filter="url(#fine)">
 <path d="M-5,-30L-9,0M5,-30L8,-3" stroke="{INK}" stroke-width="6" stroke-linecap="round"/>
 <path d="M-13,-28Q-15,-60 0,-62Q15,-60 13,-28Z" fill="{coat}"/>
 <circle cy="-71" r="9.5" fill="{INK}"/>
 <g transform="translate(5 -42) rotate(32)"><ellipse cy="-24" rx="11" ry="15" fill="{PAPER}" fill-opacity=".55" stroke="{INK}" stroke-width="3.2"/>
  <path d="M-6,-24h12M0,-36v24" stroke="{INK}" stroke-width=".9"/><path d="M0,-9V16" stroke="{INK}" stroke-width="5" stroke-linecap="round"/></g>
</g>'''


def mountains(base, amp, op, seed):
    random.seed(seed)
    pts = [(-40, base)]
    x = -40
    while x < W + 40:
        d = abs(x - 540) / 540
        pts.append((x, base - amp * (.15 + d) * random.uniform(.35, 1)))
        x += random.uniform(45, 90)
    pts += [(W + 40, base - amp * .6), (W + 40, base + 40), (-40, base + 40)]
    return poly(pts, f'url(#mt)', op, 'filter="url(#wash)"')


def svg():
    defs = f'''<defs>
<filter id="wash" x="-60%" y="-60%" width="220%" height="220%"><feTurbulence type="fractalNoise" baseFrequency=".028" numOctaves="4" seed="7"/><feDisplacementMap in="SourceGraphic" scale="46" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="2.4"/></filter>
<filter id="edge" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="6" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="fine"><feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="2" seed="9"/><feDisplacementMap in="SourceGraphic" scale="2.2"/></filter>
<filter id="soft" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3"/></filter>
<radialGradient id="dawn"><stop offset="0" stop-color="#f6c48f" stop-opacity=".75"/><stop offset=".45" stop-color="#f7d9b4" stop-opacity=".4"/><stop offset="1" stop-color="#f7e4c9" stop-opacity="0"/></radialGradient>
<radialGradient id="sun" cx=".42" cy=".4"><stop offset="0" stop-color="#e2744f"/><stop offset="1" stop-color="#c4452f"/></radialGradient>
<linearGradient id="mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d6a78"/><stop offset="1" stop-color="#8d98a3" stop-opacity="0"/></linearGradient>
<pattern id="mesh" width="7" height="6" patternUnits="userSpaceOnUse"><path d="M0,0H7M0,0V6" stroke="{INK}" stroke-width="1" fill="none"/></pattern>
</defs>'''
    s = f'{defs}<rect width="{W}" height="{H}" fill="{PAPER}"/>'
    s += '<ellipse cx="540" cy="470" rx="520" ry="270" fill="url(#dawn)"/>'
    s += '<circle cx="540" cy="452" r="58" fill="url(#sun)" filter="url(#fine)"/>'
    s += mountains(588, 150, .42, 21) + mountains(618, 95, .5, 5)
    random.seed(296)
    s += wash(540, 630, 640, 26, .9, PAPER) + court() + town()
    for x, y, rx, ry, op in ((110, 660, 230, 30, .8), (960, 690, 250, 30, .75), (300, 620, 190, 20, .7), (800, 612, 190, 18, .7),
                             (70, 1205, 250, 70, .9), (1010, 1205, 260, 70, .9), (540, 1270, 640, 80, 1)):
        s += wash(x, y, rx, ry, op, PAPER)
    s += person(-1.9, 24.6, '#37505c') + person(.5, 25.6, '#b9503a', -1)
    # 半空里的一颗球和它的弧线
    s += ('<path d="M392,872Q486,700 640,792" fill="none" stroke="#4a5560" stroke-width="2.4" stroke-dasharray="2 11" stroke-linecap="round" opacity=".6"/>'
          + ball('nyb', 652, 800, 17))
    for x, y, k in ((760, 420, 1), (800, 396, .7), (726, 392, .55)):
        s += f'<path d="M{x - 16 * k},{y - 4 * k}Q{x - 6 * k},{y - 9 * k} {x},{y}Q{x + 6 * k},{y - 9 * k} {x + 16 * k},{y - 6 * k}" fill="none" stroke="{INK}" stroke-width="{2.6 * k:.1f}" stroke-linecap="round" opacity=".7"/>'
    s += (f'<g text-anchor="middle" fill="#1d242d" font-family="{SERIF}">'
          f'<text x="540" y="212" font-weight="700" font-size="112" letter-spacing="18" dx="9">新年新气象</text>'
          f'<text x="540" y="286" font-weight="500" font-size="34" letter-spacing="10" fill="#4a5058" dx="5">二〇二七 · 第一场，球场见</text></g>')
    logo = (Path(__file__).parents[1] / 'logos' / '03_点式签名-居中.svg').read_text(encoding='utf-8')
    logo = logo.replace('#FFFFFF', '#0B3B2A').replace('#C6EA3D', '#0B3B2A')
    s += re.sub('<svg ', '<svg x="458" y="1206" width="164" height="70" ', logo, count=1)
    return page(s + grain(.14))
