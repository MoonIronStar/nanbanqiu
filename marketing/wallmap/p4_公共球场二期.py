"""「墨尔本公共网球场 · 第二期上线」三个方向（质感 = 倒角街区 + 奶油色路 + 细颗粒）。地图 © OpenStreetMap contributors。
  net   街网立起来变成球网   court  CBD（霍德尔网格）本身就是一片球场   roll  一卷球场铺进城里
跑：python3 p4_公共球场二期.py net|court|roll 输出.png"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
HERE = os.path.dirname(os.path.abspath(__file__)); MK = os.path.dirname(HERE)
os.makedirs('/tmp/twm', exist_ok=True)
sys.path[:0] = [HERE, MK]
import compose as C
from lib import ball, COMMON

KIND, OUT = sys.argv[1], sys.argv[2]
WO, HO = 2160, 2700
LON0, LAT0, PPK = 144.9625, -37.8140, 2400 / 2.72
hexa = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], np.float32)
CREAM, PAPER, WATER = hexa('EFE6D2'), hexa('F8EBD1'), hexa('2A628C')
GREENS = np.array([hexa(c) for c in ('176B4D', '1C7555', '146247', '227D5B', '197050', '125C43')])
BLUES = np.array([hexa(c) for c in ('2F78AE', '2B70A4', '3480B6', '2D74A9')])
rng = np.random.default_rng(7)
noise = lambda h, w, s: ndi.gaussian_filter(rng.normal(0, 1, (h, w)).astype(np.float32), s)


def emboss(road, water, colour, bev=8.):
    """road / water: 0–1 遮罩；colour: 每像素街区底色。左上来光的倒角 + 漆面斑驳 + 路面投影。"""
    h, w = road.shape
    solid = (road < .5) & (water < .5)
    ht = np.clip(ndi.distance_transform_edt(solid) / bev, 0, 1)
    ht = ndi.gaussian_filter(1 - (1 - ht) ** 2, 1.3).astype(np.float32)
    gy, gx = np.gradient(ht)
    shade = np.clip(1 + (-gx * .9 - gy * 1.1) * 4.2, .55, 1.45)
    blot = np.array(Image.fromarray(noise(h // 8 + 1, w // 8 + 1, 3)).resize((w, h), Image.BICUBIC)) * .25
    top = colour * (shade * (1 + noise(h, w, .8) * .07 + blot))[..., None]
    sh = ndi.gaussian_filter(ndi.shift(solid.astype(np.float32), (5, 4), order=1), 3)
    mor = CREAM * ((1 - .35 * sh) * (1 + noise(h, w, .7) * .06))[..., None]
    wat = WATER * ((1 + noise(h, w, (.6, 6)) * .1) * (1 - .25 * sh))[..., None]
    a = np.where(water > .5, 0, np.clip(road, 0, 1))[..., None]
    img = top * (1 - a) + mor * a
    aw = np.clip(water * (1 - np.clip(road, 0, 1)), 0, 1)[..., None]
    return img * (1 - aw) + wat * aw


def city(W, H, rot, at, ppk=PPK, court=None, n_min=230, k=1.):
    """at = LON0/LAT0 落在纹理的哪个像素；court = (x0,y0,x1,y1) 时把这块换成一片竖向球场。"""
    d = json.load(open(os.path.join(MK, 'digest', 'osm_melb.json')))
    kx, ky = 111.32 * math.cos(math.radians(LAT0)), 110.57
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))

    def P(line):
        a = np.asarray(line, np.float64); dx = (a[:, 0] - LON0) * kx; dy = -(a[:, 1] - LAT0) * ky
        return np.stack([(at[0] + (dx * c - dy * s) * ppk) * 2, (at[1] + (dx * s + dy * c) * ppk) * 2], 1)
    vis = lambda q: q[:, 0].max() > 0 and q[:, 1].max() > 0 and q[:, 0].min() < W * 2 and q[:, 1].min() < H * 2
    im_r, im_w = Image.new('L', (W * 2, H * 2)), Image.new('L', (W * 2, H * 2))
    dr, dw = ImageDraw.Draw(im_r), ImageDraw.Draw(im_w)
    for key in ('ocean', 'water'):
        for poly in d[key]:
            for i, ring in enumerate(poly):
                q = P(ring)
                if len(q) > 2 and vis(q): dw.polygon([tuple(v) for v in q], fill=0 if i else 255)
    for key, wd in dict(n=6, r=10, s=14, p=17, t=22, m=28, rail=6).items():
        for line in d[key]:
            if len(line) < 2: continue
            q = P(line)
            if not vis(q) or (key == 'n' and np.hypot(*np.diff(q, axis=0).T).sum() / 2 < n_min): continue
            dr.line([tuple(v) for v in q], fill=255, width=int(wd * 2 * k), joint='curve')
    if court:
        x0, y0, x1, y1 = [v * 2 for v in court]; cw, cl = x1 - x0, y1 - y0
        dw.rectangle((x0, y0, x1, y1), fill=0); dr.rectangle((x0, y0, x1, y1), fill=0)
        court_lines(dr, x0, y0, cw, cl, 30, 255)
    f = lambda im: np.asarray(im.resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
    road, water = f(im_r), f(im_w)
    lab, n = ndi.label((road < .5) & (water < .5))
    pal = GREENS[rng.integers(0, 6, n + 1)] * rng.uniform(.94, 1.06, (n + 1, 1))
    colour = pal[lab]
    if court:
        x0, y0, x1, y1 = court
        colour[y0:y1, x0:x1] = (BLUES[rng.integers(0, 4, n + 1)])[lab[y0:y1, x0:x1]]
    return emboss(road, water, colour).astype(np.float32)


def court_lines(dr, x0, y0, cw, cl, w, fill):
    """标准双打场的线（竖向，含单打边线、发球线、中线）。"""
    ally, sv = cw * 1.372 / 10.97, cl * 6.4 / 23.77
    x1, y1, ym = x0 + cw, y0 + cl, y0 + cl / 2
    L = lambda a, b, c, d: dr.line((a, b, c, d), fill=fill, width=int(w))
    for x in (x0, x1): L(x, y0 - w / 2, x, y1 + w / 2)
    for y in (y0, y1): L(x0, y, x1, y)
    for x in (x0 + ally, x1 - ally): L(x, y0, x, y1)
    for y in (ym - sv, ym + sv): L(x0 + ally, y, x1 - ally, y)
    L(x0 + cw / 2, ym - sv, x0 + cw / 2, ym + sv)


class Cam:
    def __init__(s, pos, pitch, f, cy, yaw=0):
        s.p, s.f, s.cy = np.array(pos, np.float32), f, cy
        t, y = math.radians(pitch), math.radians(yaw)
        s.R = np.array([math.cos(y), -math.sin(y), 0])
        fh = np.array([math.sin(y), math.cos(y), 0])
        s.F = fh * math.cos(t) - np.array([0, 0, math.sin(t)]); s.U = fh * math.sin(t) + np.array([0, 0, math.cos(t)])
        py, px = np.mgrid[0:HO, 0:WO].astype(np.float32)
        a, b = (px - WO / 2) / f, -(py - cy) / f
        s.d = [(s.F[i] + a * s.R[i] + b * s.U[i]).astype(np.float32) for i in range(3)]

    def proj(s, x, y, z):   # → 1080 坐标
        v = np.array([x, y, z]) - s.p; zc = v @ s.F
        return (WO / 2 + s.f * (v @ s.R) / zc) / 2, (s.cy - s.f * (v @ s.U) / zc) / 2

    def ground(s):
        with np.errstate(all='ignore'): t = np.where(s.d[2] < -1e-4, -s.p[2] / s.d[2], 1e7)
        return t, s.p[0] + t * s.d[0], s.p[1] + t * s.d[1]


def sample(tex, X, Y, scale=None):
    """带粗略 mip 的取样：scale = 每屏幕像素跨多少纹理像素。"""
    X, Y = np.nan_to_num(X, posinf=0, neginf=0), np.nan_to_num(Y, posinf=0, neginf=0)
    get = lambda t: np.stack([ndi.map_coordinates(t[..., c], [Y, X], order=1, mode='nearest') for c in range(t.shape[2])], -1)
    out = get(tex)
    if scale is not None:
        a = np.clip((scale - .9) / 1.4, 0, 1)[..., None]
        out = out * (1 - a) + get(ndi.gaussian_filter(tex, (1.5, 1.1, 0))) * a
    return out


def lay(img, mask, col, a=1.):
    m = (ndi.gaussian_filter(mask.astype(np.float32), .8) * a)[..., None]
    return img * (1 - m) + col * m


def net_tex(w, h, xs, rows, tape):
    """球网纹理：竖线位置 xs（粗的 = 真实街道），横线等分；返回倒角后的纹理。"""
    r = np.zeros((h, w), np.float32)
    for x, wd in xs: r[:, max(0, int(x - wd / 2)):int(x + wd / 2)] = 1
    for i in range(rows + 1):
        y = tape + (h - tape) * i / rows; r[max(0, int(y - 4)):int(y + 5)] = 1
    lab, n = ndi.label(r < .5)
    t = emboss(r, r * 0, (GREENS[rng.integers(0, 6, n + 1)] * rng.uniform(.92, 1.06, (n + 1, 1)))[lab], 6)
    return t


def finish(img, svg, eyebrow, title, sub, note=''):
    yy = np.arange(HO, dtype=np.float32)[:, None, None]
    b = np.clip((yy - 2330) / 330, 0, 1); b = b * b * (3 - 2 * b)
    img = img * (1 - b * .92) + hexa('0B3B2A') * b * .92
    bg = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    t = ''.join(f'<text x="78" y="{252 + 124 * i}" font-size="104" letter-spacing="2">{s}</text>' for i, s in enumerate(title))
    body = f'''{svg}
<g font-family={C.SANS!r}><path d="M84 119.500 h36 M{eyebrow[1]} 119.500 h36" stroke="{C.GREEN}" stroke-width="2"/>
<text x="138" y="128" font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">{eyebrow[0]}</text></g>
<g font-family={C.SERIF!r} font-weight="700" fill="{C.DEEP}">{t}</g>
<g font-family={C.SANS!r} fill="{C.DEEP}"><text x="84" y="446" font-size="29" font-weight="500">{sub}</text></g>
{C.logo(540, 1262, 170)}
<text x="1040" y="1336" text-anchor="end" font-family={C.SANS!r} font-size="11" fill="#F3ECDD" opacity=".5">地图 © OpenStreetMap contributors</text>'''
    C.compose(bg, body, OUT, defs=COMMON)


EB = ('第二期上线 · 墨尔本公共网球场', 552)
SUB = '南伴球地图已收录 55 处、86 片。'   # 12-29 正式站 /api/map/court 实查；出高清前再核一次
dash = lambda p: f'<path d="{p}" fill="none" stroke="{{}}" stroke-width="2.600" stroke-dasharray="1.500 8" stroke-linecap="round"/>'

if KIND == 'net':
    W, H, FOLD, DW = 2700, 4300, 2590, 3000
    tex = city(W, H, 20, (W / 2, 2200 + 160))
    cam = Cam((0, 0, 1500), 14, 2900, 1040)
    t, X, Y = cam.ground()
    img = np.broadcast_to(PAPER, (HO, WO, 3)).copy()
    g = (t < 1e6) & (Y < DW)
    base = sample(tex, W / 2 + X, FOLD + (DW - Y), t / 2900)
    base *= (1 - .45 * np.exp(-np.clip(DW - Y, 0, 1e5) / 60))[..., None]
    img = lay(img, g, np.where(g[..., None], base, 0) + np.where(g[..., None], 0, PAPER))
    # 网：竖线对齐真实街道（每 206 一条街），中间加细绳；中间低、两边高
    st, half, NH = 206.2, 1031, 470
    x0 = (418 + 28 - W / 2) % st - st     # 街道相位
    nw = 2 * half
    xs = [(half + x0 + st * i / 3, 17 if i % 3 == 0 else 8) for i in range(-24, 60)]
    nt = net_tex(nw, NH, [v for v in xs if 0 < v[0] < nw], 7, 0)
    tw = DW / cam.d[1]; Xw, Zw = tw * cam.d[0], 1500 + tw * cam.d[2]
    top = NH - 48 * (1 - (np.abs(Xw) / half) ** 1.6)
    on = (~g) & (np.abs(Xw) < half) & (Zw > 0) & (Zw < top)
    img = lay(img, on, sample(nt, Xw + half, NH - Zw * NH / top))
    lit = lambda q: (1.04 - .3 * np.clip(q, 0, 1) ** 2)[..., None]
    white = hexa('FFFDF6')
    q = (top - Zw) / 52     # 白色网带
    m = (np.abs(Xw) < half) & (q > 0) & (q < 1)
    img = lay(img, m, white * lit(q) * (1 + noise(HO, WO, 1)[..., None] * .05))
    img = lay(img, (np.abs(Xw) < half) & (q > 1) & (q < 1.25) & on, hexa('0B3B2A'), .4)
    m = (~g) & (np.abs(Xw) < 19) & (Zw > 0) & (q > 1)      # 中心带
    img = lay(img, m, white * lit((Xw + 19) / 38))
    for sx in (-1, 1):   # 网柱
        u = (Xw - sx * (half + 16)) / 21
        m = (np.abs(u) < 1) & (Zw > 0) & (Zw < NH + 34)
        img = lay(img, m & ~g, hexa('0F4A35') * (1.35 - .55 * np.abs(u + .35))[..., None])
    bx, by = 742, 520
    svg = dash(f'M{bx + 22} {by + 3} Q960 540 1080 640').format('#0B3B2A') + ball('N', bx, by, 23, rot=-30)
    finish(img, svg, EB, ['网架好了，', '就等你。'], SUB)

if KIND == 'court':
    # 让霍德尔网格的长边朝远处：从 Spencer St 往 Spring St 看
    W, H = 3000, 4600
    cx, cyy = 1500, 2550
    L = 1650; CW = int(L * 10.97 / 23.77)
    tex = city(W, H, 20 - 90, (cx - 18, cyy - 0), court=(cx - CW // 2, cyy - L // 2, cx + CW // 2, cyy + L // 2))
    if '--tex' in sys.argv: Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).resize((750, 1150)).save('/tmp/twm/court_tex.jpg')
    cam = Cam((0, -2130, 1700), 27, 2780, 1330)
    t, X, Y = cam.ground()
    far = 1430
    g = (t < 1e6) & (Y < far)
    sh = np.zeros((H, W), np.float32)      # 网落在地上的影子
    sh[cyy + 4:cyy + 62, cx - CW // 2 - 30:cx + CW // 2 + 50] = .42
    tex = tex * (1 - ndi.gaussian_filter(sh, 9))[..., None]
    base = sample(tex, cx + X, cyy - Y, t / 2780)
    img = lay(np.broadcast_to(PAPER, (HO, WO, 3)).copy(), g, np.where(g[..., None], base, PAPER))
    half, NH = CW / 2 + 44, 84
    tw = 2130 / cam.d[1]; Xw, Zw = tw * cam.d[0], 1700 + tw * cam.d[2]
    top = NH - 9 * (1 - (np.abs(Xw) / half) ** 1.6)
    on = (np.abs(Xw) < half) & (Zw > 0) & (Zw < top)
    img = lay(img, on, hexa('0B3B2A'), .38)
    mesh = on & (((Xw % 15) < 2.6) | ((Zw % 15) < 2.6))
    img = lay(img, mesh, hexa('F3ECDD'), .75)
    img = lay(img, on & (top - Zw < 15), hexa('FFFDF6'))
    img = lay(img, on & (np.abs(Xw) < 6), hexa('FFFDF6'))
    for sx in (-1, 1):
        img = lay(img, (np.abs(Xw - sx * half) < 8) & (Zw > 0) & (Zw < NH + 8), hexa('0B3B2A'))
    bx, by = cam.proj(150, -330, 95); gx, gy = cam.proj(150, -330, 0); px, py = cam.proj(-120, 560, 0)
    mx, my = cam.proj(0, 60, 330)
    svg = (dash(f'M{px:.0f} {py:.0f} Q{mx:.0f} {my:.0f} {bx - 8:.0f} {by - 18:.0f}').format('#FFFDF6')
           + f'<ellipse cx="{gx + 8:.0f}" cy="{gy:.0f}" rx="16" ry="6" fill="#06291b" opacity=".4"/>' + ball('K', bx, by, 17, rot=-30))
    finish(img, svg, EB, ['拐个弯，', '就是球场。'], SUB)

if KIND == 'roll':
    W, H, tx, ty = 4400, 5200, 2200, 3300
    tex = city(W, H, 50, (tx + 200, ty - 900))
    # 一卷球场（赭红，和前几张的红砖同色），从近处铺向城里
    CW, L = 760, 760 * 23.77 / 10.97; run = 130; SW = CW + 2 * run
    y_near, y_roll, R = -L / 2 - 170, 330, 128
    sh_, sw_ = int(L + 2 * run), int(SW)
    lm = Image.new('L', (sw_ * 2, sh_ * 2)); court_lines(ImageDraw.Draw(lm), run * 2, run * 2, CW * 2, L * 2, 30, 255)
    lines = np.asarray(lm.resize((sw_, sh_), Image.LANCZOS)).astype(np.float32) / 255
    inside = np.zeros((sh_, sw_, 1), np.float32); inside[run:-run, run:-run] = 1
    red = emboss(lines, lines * 0, (hexa('C4513A') * inside + hexa('A9432F') * (1 - inside)), 7)
    PX, PY, YAW = 1240, -2120, -27
    cam = Cam((PX, PY, 1640), 25, 2700, 1330, yaw=YAW)
    t, X, Y = cam.ground()
    fh = (X - PX) * math.sin(math.radians(YAW)) + (Y - PY) * math.cos(math.radians(YAW))
    g = (t < 1e6) & (fh < 3900)
    base = sample(tex, tx + X, ty - Y, t / 2700)
    # 地毯的影子
    ds = lambda x, y, x0, x1, y0, y1: np.hypot(np.maximum(np.maximum(x0 - x, x - x1), 0), np.maximum(np.maximum(y0 - y, y - y1), 0))
    s1 = np.exp(-ds(X, Y, -SW / 2 + 10, SW / 2 + 14, -9e3, y_roll) / 22) * .5
    s2 = np.exp(-ds(X, Y, -SW / 2 + 30, SW / 2 + 120, y_roll - 40, y_roll + R * 1.1) / 45) * .62
    base = base * np.nan_to_num(1 - np.maximum(s1, s2))[..., None]
    img = lay(np.broadcast_to(PAPER, (HO, WO, 3)).copy(), g, np.where(g[..., None], base, PAPER))
    v = Y - y_near                           # 沿地毯：0 = 近端
    on = (t < 1e6) & (np.abs(X) < SW / 2) & (Y < y_roll) & (Y > -9e3)
    carpet = sample(red, X + SW / 2, sh_ - v, t / 2700)
    carpet = carpet * (1 - .5 * np.exp(-np.clip(y_roll - Y, 0, 9e3) / 60))[..., None]
    img = lay(img, on, np.where(on[..., None], carpet, 0))
    edge = on & (np.abs(np.abs(X) - SW / 2) < 7)
    img = lay(img, edge, hexa('E08A72'), .8)
    # 卷筒：轴沿 x，圆心 (y_roll, R)
    px, py, pz = cam.p; dx, dy, dz = cam.d
    oy, oz = py - y_roll, pz - R
    a, b, c = dy ** 2 + dz ** 2, oy * dy + oz * dz, oy ** 2 + oz ** 2 - R * R
    disc = b * b - a * c
    tc = (-b - np.sqrt(np.clip(disc, 0, None))) / a
    Xc, ny, nz = px + tc * dx, (oy + tc * dy) / R, (oz + tc * dz) / R
    m = (disc > 0) & (np.abs(Xc) < SW / 2)
    lum = .62 + .5 * np.clip(-.35 * ny + .9 * nz, -.3, 1)
    canvas = 1 + noise(HO, WO, 1) * .07
    img = lay(img, m, hexa('EADDC2') * (lum * canvas)[..., None])
    te = (SW / 2 - px) / dx                 # 右端面：一圈圈卷起来的球场
    ry, rz = oy + te * dy, oz + te * dz; r = np.hypot(ry, rz)
    m2 = (te > 0) & (r < R) & (px > SW / 2)
    ph = (r - np.arctan2(rz, ry) / (2 * math.pi) * 21) % 21
    cap = np.where((ph < 8)[..., None], hexa('EADDC2') * .92, hexa('C4513A') * .92) * (.72 + .28 * r / R)[..., None]
    cap = np.where((r < 20)[..., None], hexa('4A1D14'), cap)
    img = lay(img, m2, cap)
    bx, by = cam.proj(-170, -560, 60); gx, gy = cam.proj(-170, -560, 0)
    svg = f'<ellipse cx="{gx + 9:.0f}" cy="{gy + 4:.0f}" rx="22" ry="8" fill="#2a0d06" opacity=".45"/>' + ball('R', bx, by, 24, rot=-30)
    finish(img, svg, EB, ['球场，', '又铺开一片。'], SUB)
print(OUT)
