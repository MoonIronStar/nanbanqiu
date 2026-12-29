"""墨尔本最高几栋地标的细模，给 p8_雅拉江山.py 的 city() 用。
每栋先有自己的轮廓和顶部，再加楼层线、竖肋、标志细节；位置真实，宽度和高度夸张（示意）。
本地坐标：x = 观众看过去的右手，y = 朝观众，单位公里；z = 楼高的几成。"""
import math
import numpy as np


def build(G):
    mesh, flat, paint, LL, CAM, VE, FAR = (G[k] for k in ('mesh', 'flat', 'paint', 'LL', 'CAM', 'VE', 'FAR'))
    S = 1.5 if FAR else 1.12                         # 地标加宽，配楼不动：主次分开
    pi = math.pi; at_ = []
    glass = lambda stops, z1, r=.24: paint(stops, z1, rough=r)
    GOLD, GOLD_D, WHITE, RED, DARK = flat('E2A62E', .28, .16), flat('A8741F', .5), flat('F6EFDA', .55, .06), flat('B8392B', .55, .12), flat('1D3F4A', .3)
    STONE, STONE_D = flat('E3D3AB', .8), flat('CDBB90', .8)
    BLUE = glass([(0, 'D5CFA4'), (.2, '7FB0AE'), (.55, '2F7296'), (1, '1D4F82')], .8)
    TEAL = glass([(0, 'D5CFA4'), (.2, '77AE9C'), (.55, '24696F'), (1, '174B5C')], .85)
    STEEL, NAVY = glass([(0, 'DDD8B6'), (.25, 'B4CBC8'), (1, '7FA6B8')], .85), glass([(0, 'D5CFA4'), (.25, '6F9FAE'), (1, '1E4A80')], .85)
    MIRROR = glass([(0, 'D5CFA4'), (.2, '86B5B4'), (.6, '3B7F9C'), (1, '2A648F')], .7, .14)
    PEARL = glass([(0, 'DFD8B4'), (.25, 'B9D2C4'), (1, '86B4B6')], .7)
    SLATE = glass([(0, 'D5CFA4'), (.25, '7FA79B'), (1, '3A6664')], .7)

    class T:
        """一栋楼：prism 起体块，bands 楼层线，fins 竖肋。"""
        def __init__(s, lo, la, m, yaw=0., k=1., off=(0, 0)):
            s.p = np.array(LL(lo, la)) + (np.array(off) if FAR else 0); at_.append(s.p); s.h = m / 1000 * VE; s.k = S * k
            v = np.array(CAM[:2]) - s.p; t = math.atan2(v[1], v[0]) + yaw; s.y = np.array([math.cos(t), math.sin(t)]); s.x = np.array([-s.y[1], s.y[0]])
        def w(s, q): return s.p + (s.x * q[0] + s.y * q[1]) * s.k
        def prism(s, poly, z0, z1, mat, smooth=False):
            """z0 / z1 可以是数，也可以是 f(x, y)（斜顶）。"""
            f = lambda z, q: (z(*q) if callable(z) else z) * s.h
            n = len(poly); v = [(*s.w(q), f(z, q)) for z in (z0, z1) for q in poly]
            return mesh(v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))], mat, smooth)
        def loft(s, secs, mat, smooth=False):
            n = len(secs[0][1]); v = [(*s.w(q), z * s.h) for z, P in secs for q in P]
            f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(secs) - 1) for i in range(n)]
            return mesh(v, f + [tuple(range(n))[::-1], tuple((len(secs) - 1) * n + i for i in range(n))], mat, smooth)
        def bands(s, poly, zs, mat, t=.0035, out=1.025):
            v, f = [], []
            for z in zs:
                P = poly(z) if callable(poly) else poly; b = len(v); v += [(*s.w((q[0] * out, q[1] * out)), (z + e) * s.h) for e in (0, t) for q in P]
                f += [(b + i, b + (i + 1) % len(P), b + len(P) + (i + 1) % len(P), b + len(P) + i) for i in range(len(P))] + [tuple(range(b + len(P), b + 2 * len(P)))]
            return mesh(v, f, mat)
        def fins(s, poly, step, z0, z1, mat, wd=.0011, dp=.0012, skip=0):
            """沿外墙等距立竖肋。"""
            v, f = [], []; P = np.array(poly, float); n = len(P)
            for i in range(n):
                a, b = P[i], P[(i + 1) % n]; L = np.hypot(*(b - a))
                if L < step * .9: continue
                t = (b - a) / L; o = np.array([t[1], -t[0]]); m = int(round(L / step))
                for j in range(0, m + 1):
                    c = a + t * L * j / m; q = [c - t * wd, c + t * wd, c + t * wd + o * dp, c - t * wd + o * dp]; k = len(v)
                    v += [(*s.w(r), z * s.h) for z in (z0, z1) for r in q]; f += [(k + e, k + (e + 1) % 4, k + 4 + (e + 1) % 4, k + 4 + e) for e in range(4)] + [(k + 4, k + 5, k + 6, k + 7)]
            return mesh(v, f, mat)
        def mast(s, x, y, z0, z1, r, mat):
            C = lambda r: [(x + r * math.cos(t), y + r * math.sin(t)) for t in np.linspace(0, 2 * pi, 10, endpoint=False)]
            s.loft([(z0, C(r)), (z0 + (z1 - z0) * .5, C(r * .62)), (z1, C(r * .15))], mat)

    def box(w, d, x=0, y=0, ch=0):
        w, d = w / 2, d / 2
        q = [(-w, -d), (w, -d), (w, d), (-w, d)] if not ch else [(-w + ch, -d), (w - ch, -d), (w, -d + ch), (w, d - ch), (w - ch, d), (-w + ch, d), (-w, d - ch), (-w, -d + ch)]
        return [(a + x, b + y) for a, b in q]
    def notch(w, d, c):                              # 四角内凹（装饰艺术的退角）
        w, d = w / 2, d / 2; return [(-w + c, -d), (w - c, -d), (w - c, -d + c), (w, -d + c), (w, d - c), (w - c, d - c), (w - c, d), (-w + c, d), (-w + c, d - c), (-w, d - c), (-w, -d + c), (-w + c, -d + c)]
    def curve(rx, ry, lob=0, m=3, ph=0, n=72): return [(rx * (1 + lob * math.cos(m * t + ph)) * math.cos(t), ry * (1 + lob * math.cos(m * t + ph)) * math.sin(t)) for t in np.linspace(0, 2 * pi, n, endpoint=False)]
    Z = np.arange

    # ── Eureka Tower 297 m：蓝玻璃 + 白格线，顶上十层金玻璃斜顶，一道红线从金冠垂下 ──
    e = T(144.9645, -37.8216, 297, .42); B = box(.060, .044, ch=.007)
    e.prism(B, 0, .81, BLUE); e.bands(B, Z(.03, .81, .0215), WHITE, .0032); e.fins(B, .0105, 0, .81, WHITE, .0006, .0009)
    for x, top in ((-.0335, .70), (.0335, .755)): W_ = box(.012, .034, x); e.prism(W_, 0, top, MIRROR); e.fins(W_, .011, 0, top, WHITE, .0006, .0008); e.prism(box(.013, .035, x), top, top + .006, WHITE)
    C = box(.054, .040, ch=.006); slope = lambda x, y: .972 - x * .95
    e.prism(C, .81, slope, GOLD); e.bands(C, Z(.832, .94, .0205), GOLD_D, .0028, 1.012); e.fins(C, .0105, .81, .944, GOLD_D, .0005, .0007)
    e.prism(box(.056, .042, ch=.006), .872, .884, DARK)                       # 88 层观景台那圈
    e.prism(box(.020, .003, -.010, .0215), .70, .812, GOLD)                   # 金色顺着正面垂下一截
    e.prism(box(.0036, .0036, .0125, .0222), .40, .955, RED); e.prism(box(.0024, .0030, .0170, .0222), .30, .955, WHITE)
    e.mast(-.016, 0, .97, 1.035, .0011, WHITE)

    # ── Australia 108 319 m：圆润修长，七十层处横挑出一圈五角星形金框，往上斜着收顶 ──
    e = T(144.9630, -37.8241, 319, .2); lo = lambda s=1.: curve(.0275 * s, .0235 * s, .075, 3, .5)
    e.prism(lo(), 0, .70, STEEL, True); e.bands(lo(), Z(.05, .655, .040), WHITE, .0026, 1.02)
    up = lambda z: lo(.93 - .10 * max(0, (z - .80) / .2) ** 2)
    e.loft([(z, up(z)) for z in np.linspace(.70, .93, 14)], STEEL, True); e.bands(up, Z(.752, .925, .040), WHITE, .0026, 1.02)
    for sx, top in ((1., .955), (.80, .978), (.58, 1.)):                     # 顶上弧墙一层套一层，斜着削下来
        q = [(x * sx * .86 + .0225 * (1 - sx) * .8, y * sx * .86) for x, y in lo()]; e.prism(q, .92, lambda x, y, t=top: t + x * .5, STEEL); e.bands(q, [top - .022], WHITE, .003, 1.01)
    for t in np.linspace(0, 2 * pi, 7, endpoint=False) + .25:                # 楼身浅灰蓝，夹深蓝竖条
        P = [(.0275 * 1.012 * (1 + .075 * math.cos(3 * u + .5)) * math.cos(u), .0235 * 1.012 * (1 + .075 * math.cos(3 * u + .5)) * math.sin(u)) for u in np.linspace(t, t + .36, 6)]
        for z0, z1, k in ((0, .665, 1), (.715, .90, .93)): e.prism(P + [(0, 0)] if k == 1 else [(x * k, y * k) for x, y in P] + [(0, 0)], z0, z1, NAVY)
    # 金星（所有者给了实景图）：五角星是楼的一层横截面，厚厚一圈金框水平挑出来，楼从中间穿过；每个尖角两侧是深色开口
    r1, r2, z0, z1 = .060, .029, .662, .716; star = [((r1, r2)[i % 2] * math.cos(pi / 2 + .22 + i * pi / 5), (r1, r2)[i % 2] * math.sin(pi / 2 + .22 + i * pi / 5)) for i in range(10)]
    e.prism(star, z0, z1, GOLD); v, f = [], []; h = z1 - z0
    for i in range(0, 10, 2):
        for j in (i - 1, i + 1):
            A, B_ = np.array(star[i]), np.array(star[j % 10]); o = (A + B_) / 2 - A * .55; o = o / np.hypot(*o) * .0006; b = len(v)
            for t, z in ((.10, z0 + h * .24), (.62, z0 + h * .24), (.62, z0 + h * .76), (.10, z0 + h * .76)): v.append((*e.w(A + (B_ - A) * t + o), z * e.h))
            f.append((b, b + 1, b + 2, b + 3))
    mesh(v, f, DARK)

    # ── Prima Pearl 254 m：珠光白，三面弧形（往南让一点，别挡住星芒）──
    e = T(144.9602, -37.8240, 254, -.3, off=(.0, -.17)); q = curve(.0255, .0215, .10, 3, 1.4)
    e.prism(q, 0, .97, PEARL, True); e.bands(q, Z(.03, .955, .0225), WHITE, .0060, 1.02)
    e.prism([(x * .82, y * .82) for x, y in q], .97, lambda x, y: .995 + x * .9, PEARL)
    for t in (1.05, 1.75, 2.45): x, y = min(q, key=lambda r: abs(math.atan2(r[1], r[0]) - t)); e.prism(box(.0022, .0022, x * 1.02, y * 1.02), 0, .97, SLATE)

    # ── Rialto 251 m：一高一低两座蓝镜面塔贴在一起，切角 ──
    e = T(144.9578, -37.8190, 251, .34)
    for x, w, d, top in ((.0190, .046, .044, .955), (-.0235, .042, .042, .73)):
        q = box(w, d, x, 0, .013); e.prism(q, 0, top, MIRROR)
        c = T.__new__(T); c.__dict__.update(e.__dict__); c.p = e.w((x, 0)); q0 = box(w, d, 0, 0, .013)
        c.bands(q0, Z(.03, top, .0235), DARK, .0034, 1.006); c.fins(q0, .018, 0, top, WHITE, .0008, .0008)
        c.prism(box(w * .98, d * .98, 0, 0, .013), top, top + .007, WHITE); c.prism(box(w * .76, d * .76, 0, 0, .010), top + .007, top + .042, MIRROR)
    e.mast(.0190, 0, .99, 1.11, .0012, WHITE)

    # ── 120 Collins 265 m：浅花岗岩，装饰艺术一层层退台，顶上长针 ──
    e = T(144.9692, -37.8139, 265, .5)
    for z0, z1, w in ((0, .60, .050), (.60, .69, .043), (.69, .76, .034), (.76, .81, .024)):
        q = notch(w, w, w * .13); e.prism(q, z0, z1, TEAL); e.fins(q, w / 7, z0, z1 + .010, STONE, .0013, .0016); e.bands(q, Z(z0 + .02, z1, .040), STONE, .0055, 1.02); e.prism(notch(w * 1.03, w * 1.03, w * .13), z1 - .010, z1, STONE)
    e.loft([(.81, box(.017, .017)), (.845, box(.013, .013)), (.872, box(.004, .004))], GOLD); e.mast(0, 0, .86, 1.06, .0019, GOLD)

    # ── 101 Collins 260 m：灰绿玻璃，四角小尖塔围着中间的灯笼顶和长针 ──
    e = T(144.9707, -37.8152, 260, .28); q = box(.047, .047, ch=.006)
    e.prism(q, 0, .72, SLATE); e.bands(q, Z(.03, .72, .021), STONE, .0035, 1.012); e.fins(q, .0117, 0, .725, STONE, .0010, .0012); e.prism(box(.049, .049, ch=.006), .715, .727, STONE)
    for x in (-1, 1):
        for y in (-1, 1): e.loft([(.727, box(.008, .008, x * .017, y * .017)), (.765, box(.008, .008, x * .017, y * .017)), (.79, box(.001, .001, x * .017, y * .017))], STONE)
    q = box(.026, .026, ch=.005); e.prism(q, .727, .80, SLATE); e.fins(q, .008, .727, .803, STONE, .0010, .0010); e.loft([(.80, box(.027, .027)), (.872, box(.003, .003))], GOLD); e.mast(0, 0, .86, 1.05, .0018, GOLD)

    # ── Bourke Place 254 m：浅色石格，四坡顶加天线 ──
    e = T(144.9540, -37.8153, 254, .35); q = box(.046, .046, ch=.009)
    e.prism(q, 0, .80, SLATE); e.bands(q, Z(.02, .80, .0235), STONE, .0095, 1.02); e.fins(q, .0095, 0, .80, STONE, .0012, .0014); e.prism(box(.048, .048, ch=.009), .79, .803, STONE)
    e.loft([(.803, box(.040, .040, ch=.008)), (.835, box(.034, .034, ch=.007)), (.885, box(.010, .010, ch=.002))], TEAL); e.mast(0, 0, .88, 1.02, .0013, WHITE)

    # ── Aurora 271 m：椭圆，白色波浪竖条绕着蓝玻璃 ──
    e = T(144.9628, -37.8097, 271, .5); q = curve(.029, .0205); e.prism(q, 0, lambda x, y: .985 + x * .7, BLUE, True); e.bands(q, Z(.03, .955, .029), MIRROR, .003, 1.006); v, f = [], []
    zz = np.linspace(0, .955, 60)
    for k in range(11):
        b = len(v)
        for z in zz:
            t = 2 * pi * k / 11 + .16 * math.sin(z * 13 + k * .9)
            for sg in (-1, 1): u = t + sg * (.085 + .045 * math.sin(z * 9 + k)); v.append((*e.w((.029 * 1.03 * math.cos(u), .0205 * 1.03 * math.sin(u))), z * e.h))
        f += [(b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i + 2) for i in range(len(zz) - 1)]
    mesh(v, f, WHITE)
    return at_
