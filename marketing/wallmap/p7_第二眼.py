"""【12-29 被所有者否：「都很奇怪」——把球场硬变成光斑 / 门 / 太阳，是拼接意象，别再走】
「墨尔本公共网球场地图 · 第二期上线」——第一眼好看，第二眼有发现。地图 © OpenStreetMap contributors（画面必须留）。
  pass 你路过它很多次了（光斑 = 球场）  door 门没锁（球场 = 半开的门）  dusk 天还没黑（夕阳 = 网球）
跑：python3 p7_第二眼.py pass 输出.png [宽] [采样]（宽和采样只对 door 有用）"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
A = sys.argv[:]; KIND, OUT = A[1], A[2]
sys.argv = ['p4', 'lib', OUT]
import p4_公共球场二期 as M
C, hx = M.C, M.hexa
SER, SAN = f'font-family={C.SERIF!r}', f'font-family={C.SANS!r}'
CR = '#F6EBD3'
rg = np.random.default_rng(3)
ss = lambda v, a, b: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1))
YY, XX = np.mgrid[0:2700, 0:2160].astype(np.float32)


def out(img, title, ink, logo_on='dark', grain=.022, y=214, size=92):
    img = img * (1 + rg.normal(0, 1, img.shape[:2]).astype(np.float32) * grain)[..., None]
    t = ''.join(f'<text x="76" y="{y + i * size * 1.22:.0f}">{s}</text>' for i, s in enumerate(title))
    C.compose(Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)), f'''<g fill="{ink}"><text x="82" y="96" {SAN} font-size="22" letter-spacing="4" font-weight="500" opacity=".86">墨尔本公共网球场地图 · 第二期上线</text>
<g {SER} font-weight="700" font-size="{size}" letter-spacing="3">{t}</g>
<text x="1040" y="1332" text-anchor="end" {SAN} font-size="10.500" opacity=".5">地图 © OpenStreetMap contributors</text></g>{C.logo(540, 1280, 140, on=logo_on)}''', OUT)


if KIND == 'pass':
    tex = M.city(2160, 2700, 20, (1010, 1330), ppk=700, n_min=150, k=.8)
    lum = tex.mean(2); rel = lum / ndi.gaussian_filter(lum, 60)
    # 窗光：标准球场的格子当窗格，每格一片淡彩玻璃
    PW, PH = 1097, 2377; ln = 46; al, sv, ym = 137, 640, PH // 2
    g = np.zeros((PH, PW, 3), np.float32)
    HON, JAD, LAK, ROS, SUN = hx('F7C566'), hx('A5DDAE'), hx('8FCBD0'), hx('F2A277'), hx('FBDD93')
    def cell(x0, x1, y0, y1, c): g[y0:y1, x0:x1] = c
    cell(0, PW, 0, PH, SUN)
    for x0, x1, cs in ((0, al, (JAD, HON)), (PW - al, PW, (HON, LAK))):
        cell(x0, x1, 0, ym, cs[0]); cell(x0, x1, ym, PH, cs[1])
    cx = PW // 2
    cell(al, PW - al, 0, ym - sv, LAK); cell(al, cx, ym - sv, ym, HON); cell(cx, PW - al, ym - sv, ym, JAD)
    cell(al, cx, ym, ym + sv, ROS); cell(cx, PW - al, ym, ym + sv, SUN); cell(al, PW - al, ym + sv, PH, JAD)
    im = Image.fromarray(np.zeros((PH, PW), np.uint8)); M.court_lines(ImageDraw.Draw(im), ln / 2, ln / 2, PW - ln, PH - ln, ln, 255)
    L = (np.asarray(im) / 255.).astype(np.float32)
    # 屏幕 → 球场坐标（单应）
    dst = np.array([(960, 960), (1590, 850), (1830, 2130), (1060, 2310)], np.float64); src = np.array([(0, 0), (PW, 0), (PW, PH), (0, PH)], np.float64)
    B, b = [], []
    for (x, y), (u, v) in zip(dst, src):
        B += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    h = np.append(np.linalg.solve(np.array(B), np.array(b)), 1); D = h[6] * XX + h[7] * YY + 1
    U, V = (h[0] * XX + h[1] * YY + h[2]) / D, (h[3] * XX + h[4] * YY + h[5]) / D
    s1 = lambda a: ndi.map_coordinates(a, [V, U], order=1, mode='constant')
    inside, col, line = s1(np.ones((PH, PW), np.float32)), np.stack([s1(g[..., i]) for i in range(3)], -1), s1(L)
    far = ss(YY, 850, 2300)[..., None]                    # 离窗越远，边越虚
    soft = lambda a: (lambda n, f: n * (1 - (far if a.ndim == 3 else far[..., 0])) + f * (far if a.ndim == 3 else far[..., 0]))(ndi.gaussian_filter(a, (3, 3, 0)[:a.ndim]), ndi.gaussian_filter(a, (9, 9, 0)[:a.ndim]))
    inside, line, col = soft(inside), soft(line), soft(col * inside[..., None]) / np.clip(soft(inside), .02, 1)[..., None]
    # 桉树叶影
    lf = Image.new('L', (2160, 2700)); dl = ImageDraw.Draw(lf); r2 = np.random.default_rng(12)
    for _ in range(15):
        x, y, a = r2.uniform(1250, 2300), r2.uniform(620, 1500), r2.uniform(1.7, 2.5)
        for k in range(12):
            px, py = x + math.cos(a) * k * 34, y + math.sin(a) * k * 34; b2 = a + (.75 if k % 2 else -.75) + r2.normal(0, .2); n = r2.uniform(110, 170)
            q = [(px + math.cos(b2) * n * t - math.sin(b2) * w * 13 * math.sin(math.pi * t) + 16 * t * t * n / 100, py + math.sin(b2) * n * t + math.cos(b2) * w * 13 * math.sin(math.pi * t)) for w, ts in ((1, np.linspace(0, 1, 9)), (-1, np.linspace(1, 0, 9))) for t in ts]
            dl.polygon(q, fill=255)
    leaf = ndi.gaussian_filter(np.asarray(lf).astype(np.float32) / 255, 11)
    m = inside * (1 - .5 * leaf)
    base = tex * hx('FFFFFF') / 255 * np.array([.42, .60, .58], np.float32)
    amb = ndi.gaussian_filter(inside, 170)[..., None]
    base = base * (.8 + .55 * amb) * (1 - .22 * ss(np.hypot(XX - 1200, YY - 1500), 900, 2000))[..., None]
    lit = (col * (1 - line[..., None]) + hx('FFF8E4') * line[..., None]) * (.93 + .11 * (np.clip(rel, .6, 1.7) - 1) * (1 - line))[..., None]
    img = base * (1 - m[..., None]) + lit * m[..., None]
    out(img, ['你路过它', '很多次了。'], CR)

if KIND == 'dusk':
    W, H = 3600, 6400
    tex = M.city(W, H, 97, (W / 2 - 60, H - 1750), ppk=330, n_min=110, k=.55)
    HZ = 1545; cam = M.Cam((0, 0, 330), 0, 2700, HZ); t, X, Y = cam.ground()
    g = (YY > HZ + .5); base = M.sample(tex, W / 2 + X, H - Y, t / 2700)
    road = np.clip((base[..., 0] - 95) / 110, 0, 1); wat = ss(base[..., 2] - base[..., 1], 0, 28)
    stops = [(0, '173F4E'), (.34, '3F6F78'), (.6, 'A79C86'), (.8, 'EDB07A'), (1, 'F7CB8C')]
    v = np.clip(YY / HZ, 0, 1); sky = np.stack([np.interp(v, [s[0] for s in stops], [hx(s[1])[i] for s in stops]) for i in range(3)], -1).astype(np.float32)
    SX, SY, R = 1300, 1420, 330; r = np.hypot(XX - SX, YY - SY)
    sky += hx('FFC98A') * (np.exp(-np.clip(r - R, 0, None) / 300) * .34)[..., None]
    d = np.clip(1 - r / R, 0, 1); disc = hx('FFF3B8') * (1 - ss(YY, SY - R, HZ))[..., None] + hx('F2D35E') * ss(YY, SY - R, HZ)[..., None]
    # 球缝：两条弧，贴着圆边，若隐若现
    a = math.radians(-28); u, w = (XX - SX) * math.cos(a) + (YY - SY) * math.sin(a), -(XX - SX) * math.sin(a) + (YY - SY) * math.cos(a)
    seam = sum(np.exp(-((np.hypot(u - s * R * 1.42, w) - R * 1.02) / 8.5) ** 2) for s in (-1, 1)); disc = disc + (hx('FFFFFF') - disc) * np.clip(seam * .85, 0, 1)[..., None]
    k = ss(R - r, -1.5, 1.5)[..., None]; img = sky * (1 - k) + disc * k
    glow = np.exp(-((XX - SX) / (330 + (YY - HZ) * .6)) ** 2) * np.exp(-np.clip(YY - HZ, 0, None) / 900)
    lum = base.mean(2, keepdims=True) / 100
    gr = hx('1B4842') * np.clip(lum, .3, 1.15) * .9
    gr = gr + hx('F0B777') * (road * (.34 + .95 * glow))[..., None] + hx('FFD58A') * (wat * (.10 + 1.05 * glow))[..., None] + hx('E9A062') * (glow * .2)[..., None]
    hz = 1.0 * np.exp(-np.clip(YY - HZ, 0, None) / 125)[..., None] ** 1.0; gr = gr * (1 - hz) + hx('E9AE7C') * hz
    b = ss(YY, 2250, 2700)[..., None] * .55; gr = gr * (1 - b) + hx('0C2E2C') * b
    img = np.where(g[..., None], gr, img)
    out(img, ['天还没黑，', '再打一盘。'], CR)

if KIND == 'door':
    f = '/tmp/twm/floor.png'
    t = M.city(3000, 3000, 20, (1500, 1500), ppk=620, n_min=150, k=.8).mean(2); t = np.clip(t / ndi.gaussian_filter(t, 90), .6, 1.5)
    road = ss(t, 1.12, 1.4)[..., None]; Image.fromarray(np.clip(hx('EADCBE') * np.clip(t, .8, 1.06)[..., None] * (1 - road) + hx('F8EDD6') * road, 0, 255).astype(np.uint8)).save(f)
    sys.argv = ['p5', 'lib'] + A[2:]
    import p5_玻璃球场 as G
    from p5_玻璃球场 import *
    G.KIND = 'door'; bpy, sc = G.bpy, G.sc
    w = bpy.data.worlds.new('w'); sc.world = w; nt, N, K = nodes(w); o, mx, a1, b1, lp = [N(n) for n in ('ShaderNodeOutputWorld', 'ShaderNodeMixShader', 'ShaderNodeBackground', 'ShaderNodeBackground', 'ShaderNodeLightPath')]
    a1.inputs[0].default_value = lin('FFF0DA'); a1.inputs[1].default_value = 1.0; b1.inputs[0].default_value = lin('FFE7B4'); b1.inputs[1].default_value = 1.15
    K(lp.outputs['Is Camera Ray'], mx.inputs[0]); K(a1.outputs[0], mx.inputs[1]); K(b1.outputs[0], mx.inputs[2]); K(mx.outputs[0], o.inputs[0])
    wall = solid('F1E4C9', .95); L_, m_ = 6.2, .34; bw, bl = L_ * 10.97 / 23.77 + 2 * m_, L_ + 2 * m_; ox = 1.25
    x0, x1 = ox - bw / 2 - .06, ox + bw / 2 + .06
    for sz, lo in (((60, .5, bl + .13), (x0 - 30, 0, (bl + .13) / 2)), ((60, .5, bl + .13), (x1 + 30, 0, (bl + .13) / 2)), ((130, .5, 30), (ox, 0, bl + .12 + 15))): box(sz, lo, wall)
    me = bpy.data.meshes.new('fl'); q = 26; me.from_pydata([(-q, -q, 0), (q, -q, 0), (q, q, 0), (-q, q, 0)], [], [(0, 1, 2, 3)]); uv = me.uv_layers.new()
    for i, c in enumerate(((-.55, -.55), (1.55, -.55), (1.55, 1.55), (-.55, 1.55))): uv.data[i].uv = c
    mt = bpy.data.materials.new('f'); nt, N, K = nodes(mt); o, p, im = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled'), N('ShaderNodeTexImage'); im.image = bpy.data.images.load(f)
    p.inputs['Roughness'].default_value = .8; K(im.outputs[0], p.inputs['Base Color']); K(p.outputs[0], o.inputs[0]); me.materials.append(mt); sc.collection.objects.link(bpy.data.objects.new('fl', me))
    # 门 = 玻璃球场，铰链在右边，向里开
    op = math.radians(38); hx_, hy_ = x1 - .06, -.3
    pane(L_, .2, '5FBF90', (hx_ - math.cos(op) * bw / 2, hy_ - math.sin(op) * bw / 2, bl / 2 + .05), (R90 if 'R90' in globals() else math.pi / 2, 0, op), margin=m_, shadow='38AE7E', lw=.0115)
    light('SUN', (3.2, 8, 7.2), (0, 0, 0), 4.6, .012, 'FFE6B8')
    tennis(.27, (-3.1, -5.6, .27))
    camera((-.2, -25, 9.4), (-.2, -1.3, 3.15), 57)
    raw = np.asarray(shoot(False)).astype(np.float32)
    out(raw, ['门没锁。'], C.DEEP, 'light', 0, y=226, size=112)
print(OUT)
