"""C 第六版「这些球友，从不爽约。」——低角度看墨尔本地图，地图向远方铺开；
几面立体红砖墙立在地图上，近大远小，最近的一面前有人刚打回一球。地图 © OpenStreetMap contributors。"""
import os as _os
_HERE = _os.path.dirname(_os.path.abspath(__file__))
_MK = _os.path.dirname(_HERE)
_os.makedirs('/tmp/twm', exist_ok=True)

import sys, json, math
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, _HERE)
import persp, compose as C

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/twm/C2.png'
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
d = json.load(open(_os.path.join(_MK, 'digest', 'osm_melb.json')))
TW, TH = 3600, 4200
lon0, lat0, ppk = 145.00, -37.84, 130.0      # 纹理中心、每公里像素
kx, ky = 111.32 * math.cos(math.radians(lat0)), 110.57


def T(x, y, s=1):
    return ((TW / 2 + (x - lon0) * kx * ppk) * s, (TH / 2 - (y - lat0) * ky * ppk) * s)


LAND, SEA, PARK, ROAD, ROAD2 = (242, 236, 222), (196, 212, 206), (229, 229, 210), (252, 249, 241), (233, 225, 207)
SS = 1
tex = Image.new('RGB', (TW * SS, TH * SS), LAND)
dr = ImageDraw.Draw(tex)
for k, col in (('ocean', SEA), ('park', PARK), ('grass', PARK), ('wood', PARK), ('water', SEA)):
    for poly in d[k]:
        for i, ring in enumerate(poly):
            pts = [T(x, y, SS) for x, y in ring]
            if len(pts) > 2: dr.polygon(pts, fill=col if i == 0 else LAND)
for line in d['river']:
    pts = [T(x, y, SS) for x, y in line]
    if len(pts) > 1: dr.line(pts, fill=SEA, width=6)
for k, w, col in (('s', 2, ROAD2), ('p', 4, ROAD), ('t', 5, ROAD), ('m', 7, ROAD)):
    for line in d[k]:
        pts = [T(x, y, SS) for x, y in line]
        if len(pts) > 1: dr.line(pts, fill=col, width=w, joint='curve')
tex = np.array(tex).astype(np.float32)

# 相机：在南边（Brighton 一带上空），朝北看向市中心
CAMX, CAMY = T(145.004, -37.93)
CH, PITCH, F = 480, 15, 1900
Dw, ty_fold = 0, CAMY                 # 纹理行 = CAMY - y
s = SCALE
Wo, Ho = int(2160 * s), int(2700 * s)
CY = 1180
img, info = persp.render(tex, Wo, Ho, cam_h=CH, Dw=Dw, pitch_deg=PITCH, f=F * s, ty_fold=ty_fold, tx0=CAMX, cy=CY * s, wall=False, floor_dark=1.0)
# 远处雾化成纸色、天空纸色
paper = np.array(LAND, np.float32)
dist = np.where(info['hit_floor'], info['yf'], 1e9)[..., None]
fog = np.clip((dist - 1500) / 3300, 0, 1) ** 1.1
img = img * (1 - fog) + paper * fog
img = np.where(info['hit_floor'][..., None], img, paper)
yy = np.arange(Ho, dtype=np.float32)[:, None, None] / s
bg = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((2160, 2700), Image.LANCZOS)
# 纸面颗粒
a = np.array(bg).astype(np.float32)
a *= (1 + np.random.default_rng(3).normal(0, .016, (2700, 2160, 1))).astype(np.float32)
bg = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

FRONT, TOP, SIDE, MORT = '#C4513A', '#E08A72', '#9E3B28', '#E6D8C2'


def P(x, y, z):
    sx, sy, zc = persp.project(x, y, z, 2160, 2700, CH, PITCH, F, cy=CY)
    return sx / 2, sy / 2


def pol(pts, fill, extra=''):
    return f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="{fill}" {extra}/>'


def shade(h, k):
    r, g, b = int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)
    return '#%02x%02x%02x' % tuple(max(0, min(255, int(v * k))) for v in (r, g, b))


STYLES = {
    # 正面底色、砖长（占墙长比例）、砖的皮数、缝色、明暗抖动、旧化程度、球网高度白线
    'brick_new':   dict(face='#C4513A', bl=1 / 9, rows=8, mort='#E6D8C2', jit=(.92, 1.06), age=.15, line=True),
    'brick_old':   dict(face='#9A4B37', bl=1 / 9, rows=8, mort='#C9B9A0', jit=(.78, 1.12), age=.8, line=True),
    'green_paint': dict(face='#2F7A58', bl=None, rows=0, mort=None, jit=(1, 1), age=.75, line=True),
    'concrete':    dict(face='#AAA79C', bl=1 / 5, rows=4, mort='#8F8C82', jit=(.93, 1.05), age=.55, line=True),
    'white_paint': dict(face='#E8E0CE', bl=1 / 9, rows=8, mort='#D3C9B5', jit=(.97, 1.02), age=.65, line=False),
    'clinker':     dict(face='#7D3B2D', bl=1 / 9, rows=8, mort='#B7A88F', jit=(.84, 1.12), age=.35, line=True),
    'blue_paint':  dict(face='#5F8DA6', bl=None, rows=0, mort=None, jit=(1, 1), age=.6, line=True),
    'sandstone':   dict(face='#C7A578', bl=1 / 6, rows=6, mort='#E2D3B6', jit=(.9, 1.07), age=.4, line=True),
}
CLIP = [0]


def wall(x, y, L=72, Hh=22, T_=3, ang=0.0, seed=0, fade=1.0, style='brick_new'):
    """一面矮墙：底边中点 (x, y)，沿 ang 方向长 L。不同墙不同材质和旧化。"""
    import random
    rnd = random.Random(seed * 7 + 3)
    st = STYLES[style]
    FR = st['face']
    if fade < 1:
        mix = (1 - fade) * .55
        c1 = [int(FR[i:i + 2], 16) for i in (1, 3, 5)]; c2 = (242, 236, 222)
        FR = '#%02x%02x%02x' % tuple(int(a * (1 - mix) + b * mix) for a, b in zip(c1, c2))
    TP = shade(FR, 1.2); SD = shade(FR, .72)
    ca, sa = math.cos(ang), math.sin(ang)
    W_ = lambda u, v, z: P(x + u * ca - v * sa, y + u * sa + v * ca, z)
    vis = lambda cx, cy, nx, ny: (0 - cx) * nx + (0 - cy) * ny > 0
    a0, a1 = W_(0, 0, 0), W_(0, 0, Hh)
    px = math.hypot(a1[0] - a0[0], a1[1] - a0[1])          # 墙高在屏幕上的像素
    k = px / 30.0
    out = []
    base = [(-L / 2, 0), (L / 2, 0), (L / 2, T_), (-L / 2, T_)]
    sh = [P(x + u * ca - v * sa + 12, y + u * sa + v * ca - 16, 0) for u, v in base]
    out.append(pol([W_(-L / 2, 0, 0), W_(L / 2, 0, 0)] + sh[1:3] + [sh[0]], '#4a4532', f'opacity="{.22 * fade:.2f}" filter="url(#blr1)"'))
    g = f'<g opacity="{min(1, fade + .15):.2f}">'
    for su in (1, -1):
        cxw, cyw = x + su * L / 2 * ca, y + su * L / 2 * sa
        if vis(cxw, cyw, su * ca, su * sa):
            g += pol([W_(su * L / 2, 0, 0), W_(su * L / 2, T_, 0), W_(su * L / 2, T_, Hh), W_(su * L / 2, 0, Hh)], SD)
    g += pol([W_(-L / 2, 0, Hh), W_(L / 2, 0, Hh), W_(L / 2, T_, Hh), W_(-L / 2, T_, Hh)], TP)
    front = vis(x, y, sa, -ca)
    vv = 0 if front else T_
    face = [W_(-L / 2, vv, 0), W_(L / 2, vv, 0), W_(L / 2, vv, Hh), W_(-L / 2, vv, Hh)]
    CLIP[0] += 1; cid = f'wc{CLIP[0]}'
    g += f'<clipPath id="{cid}">{pol(face, "#000")}</clipPath>'
    g += pol(face, st['mort'] or FR)
    g += f'<g clip-path="url(#{cid})">'
    if st['rows']:
        rows = st['rows']; bl = L * st['bl']; gg = Hh / rows * .14; bh = Hh / rows
        for r in range(rows):
            z0, z1 = r * bh + gg / 2, (r + 1) * bh - gg / 2
            u = -L / 2 - (bl / 2 if r % 2 else 0)
            while u < L / 2:
                u0, u1 = max(u + gg / 2, -L / 2), min(u + bl - gg / 2, L / 2)
                if u1 - u0 > .3:
                    g += pol([W_(u0, vv, z0), W_(u1, vv, z0), W_(u1, vv, z1), W_(u0, vv, z1)], shade(FR, rnd.uniform(*st['jit'])))
                u += bl
    age = st['age']
    if style in ('green_paint', 'concrete', 'blue_paint'):   # 板缝 / 伸缩缝
        n = 3 if style == 'concrete' else 4
        for j in range(1, n):
            uu = -L / 2 + L * j / n
            p0, p1 = W_(uu, vv, 0), W_(uu, vv, Hh)
            g += f'<line x1="{p0[0]:.1f}" y1="{p0[1]:.1f}" x2="{p1[0]:.1f}" y2="{p1[1]:.1f}" stroke="{shade(FR, .7)}" stroke-width="{max(.7, k * .9):.1f}" opacity=".8"/>'
        for _ in range(int(40 * k)):   # 漆面 / 水泥的颗粒
            u = rnd.uniform(-L / 2, L / 2); z = rnd.uniform(0, Hh)
            cx_, cy_ = W_(u, vv, z)
            g += f'<circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="{k * rnd.uniform(.3, .7):.2f}" fill="{shade(FR, rnd.choice([.82, 1.15]))}" opacity=".5"/>'
    # 雨水流下的竖向水渍
    for _ in range(int(2 + age * 7)):
        u = rnd.uniform(-L / 2 * .9, L / 2 * .9); z0 = rnd.uniform(Hh * .4, Hh)
        p0, p1 = W_(u, vv, z0), W_(u + rnd.uniform(-.4, .4), vv, z0 - rnd.uniform(Hh * .25, Hh * .6))
        g += f'<line x1="{p0[0]:.1f}" y1="{p0[1]:.1f}" x2="{p1[0]:.1f}" y2="{p1[1]:.1f}" stroke="#2e261d" stroke-width="{max(.6, k * rnd.uniform(.8, 2.2)):.1f}" stroke-linecap="round" opacity="{.12 + .3 * age:.2f}" filter="url(#blr1)"/>'
    # 污渍
    for _ in range(int(2 + age * 6)):
        u = rnd.uniform(-L / 2, L / 2); z = rnd.uniform(0, Hh)
        cx_, cy_ = W_(u, vv, z); r_ = k * rnd.uniform(1.5, 4.5)
        g += f'<ellipse cx="{cx_:.1f}" cy="{cy_:.1f}" rx="{r_ * 1.5:.1f}" ry="{r_:.1f}" fill="#3b2c22" opacity="{.12 + .24 * age:.2f}" filter="url(#blr1)"/>'
    # 掉漆：漆面墙露出底下的砖或水泥
    if style in ('green_paint', 'white_paint', 'blue_paint'):
        under = '#b25a42' if style == 'white_paint' else '#a39784'
        for _ in range(int(3 + age * 6)):
            u = rnd.uniform(-L / 2, L / 2); z = rnd.uniform(Hh * .08, Hh * .95)
            cx_, cy_ = W_(u, vv, z)
            g += f'<ellipse cx="{cx_:.1f}" cy="{cy_:.1f}" rx="{k * rnd.uniform(.8, 2.4):.1f}" ry="{k * rnd.uniform(.5, 1.4):.1f}" fill="{under}" opacity=".6"/>'
    # 墙根青苔和泥
    g += pol([W_(-L / 2, vv - .05, 0), W_(L / 2, vv - .05, 0), W_(L / 2, vv - .05, Hh * .2), W_(-L / 2, vv - .05, Hh * .2)], '#5a6a3a', f'opacity="{.12 + .35 * age:.2f}" filter="url(#blr1)"')
    # 球印：集中在白线上方一块
    for _ in range(int(4 + age * 10)):
        u = rnd.gauss(0, L / 7); z = rnd.uniform(Hh * .38, Hh * .78)
        cx_, cy_ = W_(u, vv, z)
        g += f'<circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="{k * rnd.uniform(1.0, 1.7):.1f}" fill="#55642c" opacity=".38"/>'
    g += '</g>'
    if st['line']:
        zl = Hh * .3; lw = Hh * .03
        g += pol([W_(-L / 2, vv - .05, zl - lw), W_(L / 2, vv - .05, zl - lw), W_(L / 2, vv - .05, zl + lw), W_(-L / 2, vv - .05, zl + lw)], '#F4EFE4', 'opacity=".85"')
    g += '</g>'
    out.append(g)
    return ''.join(out), W_


# 墙像两排树一样站在两边，远近错落，中间留空
A = .9   # 所有墙同一个朝向
# 一条 S 形引导线：从远处海岸边弯过来，收到右下的主角墙；远密近疏
PATH = [(-700, 3700), (-560, 3050), (-330, 2500), (-60, 2050), (180, 1650), (330, 1280), (360, 960), (250, 640)]
STY = ['concrete', 'sandstone', 'white_paint', 'brick_old', 'green_paint', 'blue_paint', 'clinker', 'brick_new']
A = -0.42
walls = []
for i, (xw, yw) in enumerate(PATH):
    hero = i == len(PATH) - 1
    L = 168 if hero else 122 * (1 + .07 * math.sin(i * 2.1))
    Hh = 52 if hero else 38 * (1 + .06 * math.cos(i * 1.7))
    fd = 1 if hero else max(.5, min(.95, 1.08 - yw / 4200))
    walls.append((xw, yw, A, fd, L, Hh, 4 if hero else 3.5, STY[i]))
walls.sort(key=lambda w: -w[1])
svg = ''
near = min(walls, key=lambda w: w[1])
for i, (wx, wy, ang, fd, L, Hh, T_, sty) in enumerate(walls):
    gsvg, Wf = wall(wx, wy, L=L, Hh=Hh, T_=T_, ang=ang, seed=i, fade=fd, style=sty)
    svg += gsvg
    if (wx, wy) == near[:2]: W_ = Wf; NL = L; NH = Hh
# 右前那面墙刚弹回一球，落向画面中间
hx, hy = W_(-NL / 2 + 14, 0, NH * .5)
bx, by = hx - 78, hy - 4
gx, gy = bx + 3, hy + 52
svg += (f'<ellipse cx="{gx:.1f}" cy="{gy:.1f}" rx="7" ry="2.2" fill="#3a3a2a" opacity=".3" filter="url(#blr)"/>'
        f'<path d="M{hx:.1f} {hy:.1f} Q{(hx + bx) / 2 - 10:.1f} {min(hy, by) - 40:.1f} {bx + 8:.1f} {by - 12:.1f}" fill="none" stroke="#0B3B2A" stroke-width="2.4" stroke-dasharray="1.6 8" stroke-linecap="round" opacity=".55"/>')
sys.path.insert(0, _MK)
from lib import ball, COMMON
svg += ball('C3', bx, by, 10, rot=-30)
body = f'''
{svg}
<rect x="209" y="100" width="112" height="36" rx="18" fill="{C.DEEP}"/>
<text x="265" y="125" text-anchor="middle" font-family={C.SANS!r} font-size="20" font-weight="700" letter-spacing="4" fill="{C.LIME}">新上线</text>
<rect x="539" y="116" width="196" height="30" rx="4" fill="{C.LIME}" opacity=".7"/>
<text x="343" y="142" font-family={C.SERIF!r} font-size="60" font-weight="700" letter-spacing="6" fill="{C.DEEP}">墨尔本网球墙地图</text>
<text x="540" y="204" text-anchor="middle" font-family={C.SERIF!r} font-size="24" font-weight="500" letter-spacing="5" fill="{C.GREEN}">约不到人的那天，<tspan fill="#B8432D" font-weight="700">它们都在</tspan>。</text>
<path d="M0 1292 Q540 1228 1080 1292 L1080 1350 L0 1350 Z" fill="{C.DEEP}"/>
<path d="M0 1292 Q540 1228 1080 1292" fill="none" stroke="#F3ECDD" stroke-opacity=".28" stroke-width="1"/>
{C.logo(540, 1290, 104)}
<text x="540" y="1334" text-anchor="middle" font-family="'Inter Display','Inter'" font-size="11" font-weight="200" letter-spacing="1" fill="#F3ECDD" opacity=".78" xml:space="preserve">W W W  .  N A N B A N Q I U  .  A P P</text>
'''
C.compose(bg, body, OUT, defs=COMMON + '<filter id="blr" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter><linearGradient id="footfade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3ECDD" stop-opacity="0"/><stop offset=".55" stop-color="#F3ECDD" stop-opacity=".82"/><stop offset="1" stop-color="#F3ECDD" stop-opacity=".95"/></linearGradient><filter id="blr1" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1.2"/></filter>')
print(OUT)
