"""俯拍公园（扁平插画）：硬边的长影子、两色树冠、奶油色小路、一片公共球场、路上一个遛狗的人。
day()：下午的太阳；night()：同一个公园，只有球场四盏灯和路灯。坐标按 1080×1350 写，Z 倍放大。"""
import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw
import common as C

Z = C.Z; W, H = C.W, C.H
PPM = 11.0
SUN = np.array([.55, .835]); SUN /= np.linalg.norm(SUN)     # 影子往右下
COURT_C = (735., 915.); COURT_ANG = np.radians(-16)
L2, WD, WS = 23.77 / 2, 10.97 / 2, 8.23 / 2
OU, OV = WD + 3.66, L2 + 6.4
PATH = [(1140, 300), (900, 360), (640, 470), (470, 620), (440, 800), (470, 960), (420, 1130), (330, 1290), (290, 1400)]
GATE_V = -6.0                     # 门在球场左长边、靠上
# 树：(x, y, 半径 m, 团数)。右上一片树林；右边树林包住球场，一棵压住右下角；左下沿路一排行道树
TREES = [(1000, 110, 10, 5), (850, 70, 8, 4), (1075, 250, 7, 3), (720, 150, 6.5, 3), (960, 260, 6, 3),
         (1050, 640, 9, 5), (1060, 820, 7.5, 4), (960, 600, 6, 3), (1040, 1000, 8.5, 4), (905, 1095, 7.5, 4), (1060, 1180, 7, 3),
         (985, 1290, 8, 4), (760, 1300, 6.5, 3),
         ]
AVENUE = dict(start=.50, end=.98, n=5, off=4.6, r=4.4)   # 沿小路下半段两边各一排行道树（等距、同大小）
WALKER = (560, 520)


def court_local(xx, yy):
    dx = (xx / Z - COURT_C[0]) / PPM; dy = (yy / Z - COURT_C[1]) / PPM
    c, s = np.cos(COURT_ANG), np.sin(COURT_ANG)
    return dx * c + dy * s, -dx * s + dy * c


def court_world(u, v):
    c, s = np.cos(COURT_ANG), np.sin(COURT_ANG)
    return COURT_C[0] + (u * c - v * s) * PPM, COURT_C[1] + (u * s + v * c) * PPM


def spline(pts, k=40):
    p = np.array(pts, float); out = []
    for i in range(len(p) - 1):
        p0, p1, p2, p3 = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for u in np.linspace(0, 1, k, endpoint=False):
            out.append(.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3))
    return np.array(out)


def aa(m, s=.55):
    return ndi.gaussian_filter(m.astype(np.float32), s * Z)


def shift(m, d):
    return ndi.shift(m, (SUN[1] * d, SUN[0] * d), order=1, mode='constant')


def mask_draw(fn):
    im = Image.new('L', (W, H), 0); fn(ImageDraw.Draw(im)); return np.asarray(im, np.float32) / 255


def build(seed=4):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    o = dict(xx=xx, yy=yy)
    # 小路 + 去球场门的一小段
    pp = spline(PATH) * Z
    gx, gy = court_world(-OU, GATE_V)
    near = pp[np.argmin(((pp - np.array([gx * Z, gy * Z])) ** 2).sum(1))]
    def dpath(d):
        d.line([tuple(p) for p in pp], fill=255, width=int(2.4 * PPM * Z), joint='curve')
        d.line([tuple(near), (gx * Z, gy * Z)], fill=255, width=int(1.5 * PPM * Z))
    o['path'] = aa(mask_draw(dpath))
    o['pp'] = pp / Z
    # 球场
    u, v = court_local(xx, yy); o['u'], o['v'] = u, v
    pix = 1 / (PPM * Z)
    def line(a, c, w, m): return np.clip((w / 2 + pix * .6 - np.abs(a - c)) / (pix * 1.2), 0, 1) * m
    o['sur'] = aa((np.abs(u) <= OU) & (np.abs(v) <= OV), .5)
    o['inn'] = aa((np.abs(u) <= WD) & (np.abs(v) <= L2), .4)
    ln = np.zeros((H, W), np.float32)
    inV = np.abs(v) <= L2 + .05; inU = np.abs(u) <= WD + .05
    for c in (-L2, L2): ln = np.maximum(ln, line(v, c, .12, inU))
    for c in (-WD, WD, -WS, WS): ln = np.maximum(ln, line(u, c, .08, inV))
    for c in (-6.4, 6.4): ln = np.maximum(ln, line(v, c, .08, np.abs(u) <= WS))
    ln = np.maximum(ln, line(u, 0, .08, np.abs(v) <= 6.4))
    for c in (-L2, L2): ln = np.maximum(ln, line(u, 0, .08, np.abs(v - c) < .15))
    o['ln'] = ln
    o['net'] = line(v, 0, .14, np.abs(u) <= WD + .9)
    fence = np.maximum(line(np.abs(u), OU, .12, np.abs(v) <= OV), line(np.abs(v), OV, .12, np.abs(u) <= OU))
    gate_open = (u < 0) & (np.abs(v - GATE_V) < .7)
    fence = np.where(gate_open, 0, fence)
    # 门扇往外开 60°
    hx, hy = court_world(-OU, GATE_V - .7)
    ang = COURT_ANG + np.radians(90 + 62)
    ex, ey = hx + np.cos(ang) * 1.4 * PPM, hy + np.sin(ang) * 1.4 * PPM
    leaf = mask_draw(lambda d: d.line([(hx * Z, hy * Z), (ex * Z, ey * Z)], fill=255, width=max(1, int(.14 * PPM * Z))))
    o['fence'] = np.maximum(fence, aa(leaf, .4))
    # 树
    trees = list(TREES)
    pz = spline(PATH); seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pz, axis=0), axis=1))]; seg /= seg[-1]
    for t in np.linspace(AVENUE['start'], AVENUE['end'], AVENUE['n']):
        i = int(np.searchsorted(seg, t)); i = min(i, len(pz) - 2)
        tng = pz[i + 1] - pz[i]; tng /= np.linalg.norm(tng); nr = np.array([-tng[1], tng[0]])
        for sd in (-1, 1):
            q = pz[i] + sd * nr * AVENUE['off'] * PPM
            trees.append((q[0], q[1], AVENUE['r'], 2))
    tm = np.zeros((H, W), np.float32); tlight = np.zeros((H, W), np.float32); tdark = np.zeros((H, W), np.float32)
    tcast = np.zeros((H, W), np.float32)
    for (tx, ty, rm, k) in trees:
        r = rm * PPM
        circ = []
        for j in range(k):
            if j == 0: cx, cy, rr = tx, ty, r * .78
            else:
                a = rng.uniform(0, 2 * np.pi); dd = rng.uniform(.35, .55) * r
                cx, cy, rr = tx + dd * np.cos(a), ty + dd * np.sin(a), r * rng.uniform(.5, .66)
            circ.append((cx, cy, rr))
        m = mask_draw(lambda d: [d.ellipse([(cx - rr) * Z, (cy - rr) * Z, (cx + rr) * Z, (cy + rr) * Z], fill=255) for cx, cy, rr in circ])
        # 亮面：每个团往太阳方向偏一点的小一号圆
        lm = mask_draw(lambda d: [d.ellipse([(cx - rr * .8 - SUN[0] * rr * .22) * Z, (cy - rr * .8 - SUN[1] * rr * .22) * Z,
                                             (cx + rr * .8 - SUN[0] * rr * .22) * Z, (cy + rr * .8 - SUN[1] * rr * .22) * Z], fill=255) for cx, cy, rr in circ])
        tcast = np.maximum(tcast, shift(m, rm * 1.25 * PPM * Z))
        # 后画的树盖住先画的：这里简单取并
        tlight = np.where(m > 0, lm * m, tlight)
        tm = np.maximum(tm, m)
    o['tree'] = aa(tm); o['tlight'] = aa(tlight)
    # 叶子颗粒
    o['leaf'] = ndi.gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), 1.1 * Z)
    o['tcast'] = aa(tcast, .8)
    # 人和狗（俯视），灯杆
    def ell(cx, cy, rx, ry, ang=0.):
        ca, sa = np.cos(ang), np.sin(ang); dx, dy = xx - cx * Z, yy - cy * Z
        q = ((dx * ca + dy * sa) / (rx * Z)) ** 2 + ((-dx * sa + dy * ca) / (ry * Z)) ** 2
        return np.clip((1 - q) * 6, 0, 1)
    wx, wy = WALKER
    PPMf = PPM * 2.3
    body = ell(wx, wy, .3 * PPMf, .2 * PPMf, .5)
    head = ell(wx + .04 * PPMf, wy + .02 * PPMf, .12 * PPMf, .12 * PPMf)
    dog = np.maximum(ell(wx - 1.6 * PPMf, wy + 1.0 * PPMf, .4 * PPMf, .15 * PPMf, .5), ell(wx - 2.0 * PPMf, wy + 1.25 * PPMf, .12 * PPMf, .1 * PPMf))
    leash = mask_draw(lambda d: d.line([(wx * Z, wy * Z), ((wx - 1.9 * PPMf) * Z, (wy + 1.2 * PPMf) * Z)], fill=255, width=max(1, Z)))
    o['body'], o['head'], o['dog'], o['leash'] = body, head, dog, aa(leash, .3) * .8
    fig_cast = np.zeros((H, W), np.float32)
    for kk in range(1, 15):
        fig_cast = np.maximum(fig_cast, shift(np.maximum(body, head), kk * .13 * PPMf * Z))
    for kk in range(1, 5):
        fig_cast = np.maximum(fig_cast, shift(dog, kk * .1 * PPMf * Z))
    poles = [court_world(su * (OU - .3), sv * (OV - 5)) for su in (-1, 1) for sv in (-1, 1)]
    o['poles'] = poles
    pm = sum(ell(px, py, .17 * PPM, .17 * PPM) for px, py in poles)
    pcast = np.zeros((H, W), np.float32)
    for kk in range(1, 90): pcast = np.maximum(pcast, shift(pm, kk * .1 * PPM * Z))
    o['pole'] = pm
    # 围网的影（3.6 m 高的网面 = 一条淡影带）
    fcast = np.zeros((H, W), np.float32)
    fl = (np.maximum(line(np.abs(u), OU, .12, np.abs(v) <= OV), line(np.abs(v), OV, .12, np.abs(u) <= OU)))
    for kk in range(1, 40): fcast = np.maximum(fcast, shift(fl, kk * .1 * PPM * Z))
    fcast = aa(fcast, 1.2)
    o['fcast'] = fcast * .5
    o['ncast'] = shift(o['net'], .7 * PPM * Z)
    o['cast'] = np.maximum.reduce([o['tcast'], fig_cast, aa(pcast, .5) * .45])
    o['figs'] = fig_cast
    o['fine'] = ndi.gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), .6 * Z)
    o['big'] = ndi.gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), 90 * Z)
    o['big'] /= o['big'].std(); o['fine'] /= o['fine'].std(); o['leaf'] /= o['leaf'].std()
    return o


def paint(o, P):
    """按调色板 P 叠图层，返回 float 图。"""
    lay = lambda img, m, col: img * (1 - m[..., None]) + col * m[..., None]
    img = np.ones((H, W, 3), np.float32) * P['lawn']
    img *= (1 + .03 * o['big'] + .025 * o['fine'])[..., None]
    img = lay(img, o['path'], P['path'] * (1 + .03 * o['fine'])[..., None])
    img = lay(img, o['sur'], P['sur']); img = lay(img, o['inn'], P['court'])
    img = lay(img, o['ln'], P['line'])
    # 影子：乘一个冷色
    sh = np.clip(np.maximum.reduce([o['cast'], o['fcast'] * (1 - o['tree']), o['ncast'] * .55]), 0, 1) * P['shadow_k']
    img = img * (1 - sh[..., None] * (1 - P['shadow']))
    img = lay(img, o['net'], P['line'])
    img = lay(img, o['fence'], P['fence'])
    tcol = P['tree'] * (1 + .07 * o['leaf'])[..., None]
    tcol = lay(tcol, o['tlight'], P['tree_l'] * (1 + .07 * o['leaf'])[..., None])
    img = lay(img, o['tree'], tcol)
    img = lay(img, o['pole'], P['pole'])
    img = lay(img, o['leash'], P['fig_d'])
    img = lay(img, o['dog'], P['dog'])
    img = lay(img, o['body'], P['fig'])
    img = lay(img, o['head'], P['fig_d'])
    return img


DAY = dict(lawn=C.hexrgb('#BEC596'), path=C.hexrgb('#F2EAD6'), sur=C.hexrgb('#1F6A4A'), court=C.hexrgb('#2E8A5E'),
           line=C.hexrgb('#F5F4EE'), shadow=np.array([.48, .54, .58]), shadow_k=1.0, fence=C.hexrgb('#24382E'),
           tree=C.hexrgb('#2C5A3E'), tree_l=C.hexrgb('#4B7B4F'), pole=C.hexrgb('#2A2F2C'),
           fig=C.hexrgb('#F4F1EA'), fig_d=C.hexrgb('#2B2622'), dog=C.hexrgb('#B87A3E'))


def day(o):
    return paint(o, DAY)


def night(o, lamps_n=6):
    P = dict(DAY); P['shadow_k'] = 0.0
    o = dict(o); z0 = np.zeros_like(o['body'])
    for k in ('body', 'head', 'dog', 'leash'): o[k] = z0
    base = paint(o, P)
    xx, yy = o['xx'], o['yy']
    E = np.zeros((H, W), np.float32)
    for px, py in o['poles']:
        d2 = ((xx / Z - px) / PPM) ** 2 + ((yy / Z - py) / PPM) ** 2 + 8 ** 2
        E += 8 ** 3 / d2 ** 1.5
    E = E / 1.25
    pp = o['pp']
    lamps = []
    for i in np.linspace(40, len(pp) - 60, lamps_n).astype(int):
        tng = pp[min(i + 1, len(pp) - 1)] - pp[i]; nrm = np.array([-tng[1], tng[0]]); nrm /= np.linalg.norm(nrm) + 1e-6
        q = pp[i] + nrm * 1.9 * PPM; lamps.append(q)
        d2 = ((xx / Z - q[0]) / PPM) ** 2 + ((yy / Z - q[1]) / PPM) ** 2 + 3.2 ** 2
        E += 3.2 ** 2 / d2 * .45
    E = E * (1 - .55 * o['tree'])
    amb = np.array([.11, .15, .19])
    warm = np.array([1.0, .95, .82])
    img = base * (amb + np.clip(E, 0, 1.15)[..., None] * warm)
    glow = np.zeros((H, W), np.float32)
    def dot(q, s1, a1, s2, a2):
        g = np.zeros((H, W), np.float32); g[int(q[1] * Z), int(q[0] * Z)] = 1
        return ndi.gaussian_filter(g, s1 * Z) * (s1 * Z) ** 2 * 6.28 * a1 + ndi.gaussian_filter(g, s2 * Z) * (s2 * Z) ** 2 * 6.28 * a2
    for q in o['poles']: glow += dot(q, 2.2, 1.5, 18, .22)
    for q in lamps: glow += dot(q, 1.4, 1.0, 10, .10)
    img = img + C.hexrgb('#FFF4DA') * np.clip(glow, 0, 1.3)[..., None]
    return img, lamps
