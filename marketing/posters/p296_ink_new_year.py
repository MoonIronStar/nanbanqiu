import re
from pathlib import Path
import math
from lib import *

META = dict(id=296, slug='ink-new-year', title='新年新气象', lines=['新年新气象', '第一场，球场见。'],
            style=['水墨', '节令'], tone='浅色', demo=False,
            concept='水墨里的墨尔本清晨：一条路通向天际线，两边是一片片球场和大树，升起的红日是一颗网球；两个背拍的小人正走在路上。',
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


def tree(x, y, r, op):
    """墨色大树：几团晕染叠出树冠，近处浓。(x,y) 树根。"""
    s = seg((x, y), (x + r * .05, y - r * 1.1), max(1, r * .1), INK, op * .8, 'filter="url(#edge)"')
    for _ in range(7):
        s += wash(x + random.uniform(-.7, .7) * r, y - r * 1.3 + random.uniform(-.55, .45) * r,
                  r * random.uniform(.38, .7), r * random.uniform(.32, .55), op * random.uniform(.3, .55))
    for _ in range(110):                       # 点叶
        ang, d = random.uniform(0, 6.283), random.random() ** .5
        lx, ly = x + math.cos(ang) * d * r * 1.05, y - r * 1.3 + math.sin(ang) * d * r * .75
        s += (f'<ellipse cx="{lx:.1f}" cy="{ly:.1f}" rx="{r * random.uniform(.05, .11):.1f}" ry="{r * random.uniform(.025, .05):.1f}" '
              f'transform="rotate({random.uniform(-40, 40):.0f} {lx:.1f} {ly:.1f})" fill="{INK}" opacity="{op * random.uniform(.35, .75):.2f}"/>')
    for dx in (-.45, .4):
        s += seg((x + r * .03, y - r * .6), (x + dx * r, y - r * 1.25), max(.6, r * .045), INK, op * .7, 'filter="url(#edge)"')
    return s


def court(cx, z0, detail):
    """一片场：中心横向 cx 米、近底线 z0 米。"""
    g = lambda x, z: pt(cx + x, 0, z)
    n, far = z0, z0 + 23.8
    mid = (n + far) / 2
    near = min(1, max(.15, 34 / mid))
    s = poly([g(-7, n - 2.5), g(7, n - 2.5), g(7, far + 2.5), g(-7, far + 2.5)], '#56646d', .10 + .24 * near, 'filter="url(#edge)"')
    s += poly([g(-5.5, n), g(5.5, n), g(5.5, far), g(-5.5, far)], '#3f5058', .08 + .22 * near, 'filter="url(#edge)"')
    lines = [(x, n, x, far) for x in (-5.5, -4.1, 4.1, 5.5)] + [(-5.5, n, 5.5, n), (-5.5, far, 5.5, far),
             (-4.1, mid - 6.4, 4.1, mid - 6.4), (-4.1, mid + 6.4, 4.1, mid + 6.4), (0, mid - 6.4, 0, mid + 6.4)]
    for x1, z1, x2, z2 in lines:
        s += seg(g(x1, z1), g(x2, z2), max(.7, 80 / mid), '#fbfaf6', .5 + .45 * near, 'filter="url(#fine)"')
    a, b = pt(cx - 6.2, 1.1, mid), pt(cx + 6.2, 1.1, mid)
    s += poly([a, b, g(6.2, mid), g(-6.2, mid)], 'url(#mesh)', .3 + .5 * near)
    s += seg(a, b, max(1, 90 / mid), '#fbfaf6') + seg(a, b, max(.5, 30 / mid), INK, .6)
    if detail:
        for side, col in ((-1, '#37505c'), (1, '#b9503a')):
            x, z = cx + random.uniform(-3, 3), mid + side * random.uniform(7, 10)
            s += person(x, z, col, -side)
    return s


def world():
    s = ''
    for z0 in (150, 115, 84, 55, 27):          # 由远到近：左右各两列球场，场间种树
        for k in (1, 0):
            for side in (-1, 1):
                s += court(side * (11 + k * 17), z0, k == 0 and z0 < 90)
        for i in range(22):
            side = random.choice((-1, 1))
            x, z = side * random.choice((19.5, 36.5, 40, 45)) + random.uniform(-2, 2), z0 + random.uniform(-4, 25)
            px, py = pt(x, 0, z)
            if -60 < px < W + 60:
                s += tree(px, py, F * 2.4 / z, min(.9, 30 / z + .12))
    z = 18
    while z < 260:                             # 中间的路
        s += seg(pt(-1.9, 0, z), pt(1.9, 0, z), max(.8, 55 / z), '#77746f', max(.08, .34 - z / 700), 'filter="url(#edge)"')
        z *= 1.06
    for x in (-2.7, 2.7):
        s += seg(pt(x, 0, 18), pt(x, 0, 300), 2, '#6b6e72', .22, 'filter="url(#edge)"')
    return s


def skyline(base):
    """远处的墨尔本：高楼、艺术中心尖塔、弗林德斯街站穹顶。"""
    s = '<g fill="url(#mt)" opacity=".5" filter="url(#edge)">'
    for x, w, h in ((150, 26, 46), (182, 20, 78), (208, 34, 58), (252, 18, 100), (276, 30, 68), (318, 24, 44),
                    (728, 30, 52), (766, 16, 118), (790, 34, 74), (832, 22, 92), (862, 40, 50)):
        s += f'<rect x="{x}" y="{base - h}" width="{w}" height="{h + 8}"/>'
    s += f'<path d="M352,{base}L372,{base - 40}L379,{base - 124}L386,{base - 40}L406,{base}Z"/>'
    s += f'<path d="M660,{base}v-34h10q22,-40 44,0h10v34Z"/><rect x="690" y="{base - 72}" width="4" height="20"/>'
    return s + '</g>'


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
    # 红日是一颗球
    s += '<path d="M505,406C548,428 548,476 505,498M575,406C532,428 532,476 575,498" fill="none" stroke="#f6e9da" stroke-width="4.5" stroke-linecap="round" opacity=".85" filter="url(#fine)"/>'
    s += mountains(590, 105, .34, 21) + skyline(592)
    random.seed(296)
    s += wash(540, 624, 660, 22, .92, PAPER) + world()
    for x, y, rx, ry, op in ((110, 650, 250, 24, .75), (960, 668, 260, 22, .75), (40, 1225, 220, 90, .9), (1040, 1225, 220, 90, .9), (540, 1280, 660, 90, 1)):
        s += wash(x, y, rx, ry, op, PAPER)
    s += tree(36, 1150, 112, .9) + tree(1052, 1105, 100, .85)
    s += person(-.9, 23.4, '#37505c') + person(1.0, 24.2, '#b9503a', -1)
    for x, y, k in ((760, 420, 1), (800, 396, .7), (726, 392, .55)):
        s += f'<path d="M{x - 16 * k},{y - 4 * k}Q{x - 6 * k},{y - 9 * k} {x},{y}Q{x + 6 * k},{y - 9 * k} {x + 16 * k},{y - 6 * k}" fill="none" stroke="{INK}" stroke-width="{2.6 * k:.1f}" stroke-linecap="round" opacity=".7"/>'
    s += (f'<g text-anchor="middle" fill="#1d242d" font-family="{SERIF}">'
          f'<text x="540" y="212" font-weight="700" font-size="112" letter-spacing="18" dx="9">新年新气象</text>'
          f'<text x="540" y="286" font-weight="500" font-size="34" letter-spacing="10" fill="#4a5058" dx="5">二〇二七 · 第一场，球场见</text></g>')
    logo = (Path(__file__).parents[1] / 'logos' / '03_点式签名-居中.svg').read_text(encoding='utf-8')
    logo = logo.replace('#FFFFFF', '#0B3B2A').replace('#C6EA3D', '#0B3B2A')
    s += re.sub('<svg ', '<svg x="458" y="1206" width="164" height="70" ', logo, count=1)
    return page(s + grain(.14))
