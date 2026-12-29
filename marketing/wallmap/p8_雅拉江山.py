"""「江山多娇，去打一场。」第二版：江 = 雅拉河（真实河道，加宽），山 = 墨尔本天际线（青绿设色），球场像荷叶一样平躺着顺流浮在河上。
机位在 Melbourne Park 上游，朝西北看市中心；路网、公园、河道来自 OSM，远山来自真实高程。地标位置真实，体量夸张（示意）。
地图 © OpenStreetMap contributors；地形 Terrain Tiles（含 © Geoscience Australia）——画面角落必须留。
  yarra 球场浮在河上（12-29 被否：球场是被发现的，不该流动）   find 用《桃花源记》：缘溪行（雅拉河上一叶小舟），忽逢桃花林，每丛桃花里藏着一片球场；城从雾里升起，真实街道是林间小路
  far 从城市上空往东远眺郊外，球场按真实位置星星点点散在薄霭里（杜牧「南朝四百八十寺，多少楼台烟雨中」，不画雨）
跑：python3 -B p8_雅拉江山.py find 输出.png [宽] [采样] [--tex 重画底图]"""
import sys
_RAW = ARG = sys.argv[:]; sys.argv = ['p6', 'lib'] + ARG[2:]
import p6_江山图卷 as S6
from p6_江山图卷 import *
ARG = ['p8'] + _RAW[1:]             # p6 里也有 ARG，星号导入会盖掉
from scipy.interpolate import splprep, splev
from scipy.spatial import cKDTree
KIND = S6.G.KIND = ARG[1]
rg = np.random.default_rng(11); SKY = 'F6E7C6'
FIND = ARG[1] == 'find'
CAM, AT, LENS, SHIFT = (3.35, -2.60, 1.0), (.40, -.56, .42), 46, (0, .088)
FAR = ARG[1] == 'far'; FS = .2                         # far：城外按 1:5 收进画面
if FAR: CAM, AT, LENS, SHIFT = (-3.45, -1.0, 2.35), (2., .02, .85), 41, (0, .045)
VE = 2.75                                            # 楼高夸张
CREAM_, GOLD, INK = 'F4E6C4', 'D9A441', '1B4F66'
A21 = math.radians(21); GU, GV = np.array([math.cos(A21), math.sin(A21)]), np.array([-math.sin(A21), math.cos(A21)])   # Hoddle Grid 朝向

# ── 河 ──
RV = np.array([(4.1, -1.95), (3.55, -2.12), (3.0, -2.2), (2.55, -2.06), (2.25, -1.72), (2.0, -1.47), (1.62, -1.36), (1.36, -1.08), (1.08, -.72), (.8, -.6), (.45, -.62), (-.05, -.72), (-.35, -.9), (-.62, -1.05), (-1.2, -1.02), (-2.0, -.85), (-3.0, -.62)])
tck, _ = splprep(RV.T, s=.004); RS = np.array(splev(np.linspace(0, 1, 4000), tck)).T
ARC = np.r_[0, np.cumsum(np.hypot(*np.diff(RS, axis=0).T))]
WID = np.interp(RS[:, 0], [-3, .3, .9, 1.6, 2.3, 4], [.06, .08, .135, .25, .36, .42])       # 半宽
TREE = cKDTree(RS)
def at(s): i = int(np.searchsorted(ARC, s)); d = RS[i + 5] - RS[i - 5]; return RS[i], math.atan2(d[1], d[0]), WID[i]
S_BR = ARC[np.argmin(np.hypot(RS[:, 0] - .56, RS[:, 1] + .6))]

# ── 球场：离桥多远（公里）、横向偏移（半宽的几成）、转角、长、色 ──
COURTS = [(1.27, -.10, 24, .39, 0), (.87, .38, 4, .255, 2), (.61, -.34, 14, .20, 1), (.42, .32, -4, .155, 3), (.285, -.22, 10, .125, 0), (.165, .2, -4, .10, 2)]
HUE = ['2C7C9C'] * 4 if FIND else ['2C8A5F', '2E7396', 'C9824A', '7DB79A']
def court_pose():
    r = []
    for d, off, a, L, c in COURTS:
        p, th, w = at(S_BR - d); n = np.array([-math.sin(th), math.cos(th)]); q = p + n * off * w; r.append((q[0], q[1], th + math.radians(a), L, c))
    return r
POSE = court_pose()
FIND = KIND == 'find'; TAG = '_f' if FIND else ''
def shot(x, y, z=.07):                               # 世界坐标 → 1080×1350 画面坐标 + 每公里像素
    f = np.subtract(AT, CAM); f = f / np.linalg.norm(f); a = np.cross(f, (0, 0, 1)); a /= np.linalg.norm(a); d = np.subtract((x, y, z), CAM); k = LENS / 36 * 1350 / (d @ f); return 540 + k * (d @ a), 675 - k * (d @ np.cross(a, f)) + SHIFT[1] * 1350, k
def spot(sx, sy, z=.07):                             # 画面坐标 → 地面坐标
    f = np.subtract(AT, CAM); f = f / np.linalg.norm(f); a = np.cross(f, (0, 0, 1)); a /= np.linalg.norm(a); u = np.cross(a, f); F = LENS / 36 * 1350
    d = f + a * (sx - 540) / F + u * (675 + SHIFT[1] * 1350 - sy) / F; q = np.array(CAM) + d * (z - CAM[2]) / d[2]; return q[:2]
# 藏着的球场：画面位置、长度（像素）、色。朝向一律南北（真实球场就是这样，免得对着太阳）
HIDE = [(300, 1085, 250, 0), (842, 1010, 92, 0), (130, 946, 78, 0), (985, 1168, 120, 0), (452, 918, 44, 0), (905, 902, 46, 0)]
if FIND:
    POSE = []
    for sx, sy, px, c in HIDE: q = spot(sx, sy); POSE.append((q[0], q[1], math.radians(90 - 4), px / shot(*q)[2], c))

# ── 近景底图 ──
BX, BY, PX = (-2.6, 4.4), (-3.6, 2.6), int(os.environ.get('NBQ_PX', 900))      # 草稿 500 就够，定稿 900
def near():
    w, h = int((BX[1] - BX[0]) * PX), int((BY[1] - BY[0]) * PX)
    d = json.load(open(os.path.join(os.path.dirname(HERE), 'digest', 'osm_melb.json')))
    P = lambda l: [((x - BX[0]) * PX, (BY[1] - y) * PX) for x, y in (XY(*q) for q in l)]
    vis = lambda q: any(-200 < a < w + 200 and -200 < b < h + 200 for a, b in q)
    def layer(polys=(), lines=()):
        im = Image.new('L', (w, h)); D = ImageDraw.Draw(im)
        for k in polys:
            for p in d[k]:
                q = P(p[0])
                if len(q) > 2 and vis(q): D.polygon(q, fill=255)
        for k, wd in lines:
            for l in d[k]:
                q = P(l)
                if len(q) > 1 and vis(q): D.line(q, fill=255, width=max(1, round(wd * PX / 900)), joint='curve')
        return np.asarray(im).astype(np.float32) / 255
    mix = lambda a, b, t: a * (1 - t) + b * t
    nz = lambda s, k=1.: np.array(Image.fromarray(ndi.gaussian_filter(rg.normal(0, 1, (h // s + 1, w // s + 1)), 2).astype(np.float32) * 7).resize((w, h), Image.BICUBIC)) * k
    c = mix(hx('C2BA88'), hx('94B283'), np.clip(.45 + nz(60) * .35, 0, 1)[..., None])
    pk = ndi.gaussian_filter(layer(('park', 'grass', 'wood')), 3)[..., None]; c = mix(c, mix(hx('6FAE84'), hx('3F8F6C'), np.clip(.5 + nz(40) * .4, 0, 1)[..., None]), pk * .9)
    for k, wd, op in (('n', 4, .6), ('r', 5, .65), ('s', 9, .85), ('p', 11, .95), ('t', 13, .95), ('m', 13, .7)): c = mix(c, hx('F6E9C6'), (ndi.gaussian_filter(layer((), ((k, wd),)), .8) * op)[..., None])
    lake = ndi.gaussian_filter(layer(('water',)), 1.5)
    yy, xx = np.mgrid[0:h, 0:w]; wx, wy = BX[0] + (xx + .5) / PX, BY[1] - (yy + .5) / PX
    q = 3; ds, ii = TREE.query(np.stack([wx[::q, ::q], wy[::q, ::q]], -1).reshape(-1, 2), workers=-1); sh = wx[::q, ::q].shape
    big = lambda a: np.array(Image.fromarray(a.reshape(sh).astype(np.float32)).resize((w, h), Image.BICUBIC))
    if FIND: road = np.maximum(layer((), (('s', 20), ('p', 26), ('t', 30), ('m', 30))), layer((), (('r', 9),)) * .5)
    dist, wid = big(ds), big(WID[ii]); u = dist / wid; edge = nz(30) * .012; riv = np.clip((1 + edge - u) * wid * PX / 2.5, 0, 1)
    # 等宽水纹顺着河走；球场四周一圈圈涟漪
    ring = np.full((h, w), 9., np.float32)
    for x, y, a, L, _ in POSE:
        dx, dy = wx - x, wy - y; p_, q_ = np.abs(dx * math.cos(a) + dy * math.sin(a)) - L * .5, np.abs(-dx * math.sin(a) + dy * math.cos(a)) - L * .27
        ring = np.minimum(ring, (np.hypot(np.clip(p_, 0, None), np.clip(q_, 0, None)) + np.minimum(np.maximum(p_, q_), 0)) / L)
    clear = np.clip((.16 - ring) * 12, 0, 1)[..., None] if FIND else 0
    if FIND: ring = np.full((h, w), 9., np.float32)
    flow = np.clip((np.sin((u + nz(24) * .05) * 26) - .80) * 5, 0, 1) * np.clip(.5 + nz(26) * .9, 0, 1) * np.clip((ring - .2) * 8, 0, 1)
    rip = np.clip((np.sin((ring + nz(30) * .008) * 2 * math.pi / .062) - .55) * 3, 0, 1) * np.clip(1 - ring / .22, 0, 1) * (ring > .01)
    wat = mix(hx('1F6A78'), hx('6DB0A5'), np.clip(u ** 3 * .9 + nz(50) * .12, 0, 1)[..., None])
    wat = mix(wat, hx('E9DDB0'), np.clip(flow * .42 + rip * .8, 0, 1)[..., None])
    bank = np.exp(-((u - 1.0) * wid * PX / 7) ** 2)[..., None]
    if FIND: c = mix(mix(hx('8FB486'), hx('F1E4BE'), ndi.gaussian_filter(road, 2)[..., None]), hx('D8D3A0'), clear * .85); wat = mix(mix(hx('8DBDB0'), hx('DCE3C4'), np.clip(u ** 2 + nz(50) * .1, 0, 1)[..., None]), hx('F6ECCB'), np.clip(flow * .7, 0, 1)[..., None])         # 林间空地：浅一点的草
    wt = np.maximum(riv, lake); c = mix(c, hx('3A8E92'), lake[..., None]); c = mix(c, wat, riv[..., None]); c = mix(c, hx('F3E2B2'), bank * .85)
    c = c * (1 + ndi.gaussian_filter(rg.normal(0, 1, (h, w)).astype(np.float32), .8) * .05)[..., None]
    f = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy)) / (PX * .6)
    Image.fromarray(np.dstack([np.clip(c, 0, 255), np.clip(f, 0, 1) * 255]).astype(np.uint8)).save(f'{T}/near{TAG}.png'); Image.fromarray((wt * 255).astype(np.uint8)).save(f'{T}/near{TAG}_w.png')
    Image.fromarray(((np.clip(1 - ndi.gaussian_filter(road, 4 * PX / 900) * 1.6, 0, 1) if FIND else np.clip(pk[..., 0], 0, 1)) * (u > 1.12) * (lake < .1) * 255).astype(np.uint8)).resize((w // 6, h // 6)).save(f'{T}/near{TAG}_p.png')
if not FAR and not os.path.exists(f'{T}/near{TAG}.png') or '--tex' in ARG and not FAR: near()
rg = np.random.default_rng(12)                       # 重置：楼和树的位置不随底图清晰度变


# ── 雾：离得越远越融进绢底；地面起一层薄雾，楼和山从雾里长出来 ──
def finish(m, t, src, out, f, k):
    N, L = t.nodes.new, t.links.new; a, b = N('ShaderNodeMath'), N('ShaderNodeMath'); a.operation = b.operation = 'MULTIPLY'; lp = N('ShaderNodeLightPath'); L(f, a.inputs[0]); a.inputs[1].default_value = k; L(a.outputs[0], b.inputs[0]); L(lp.outputs['Is Camera Ray'], b.inputs[1])
    e, mx = N('ShaderNodeEmission'), N('ShaderNodeMixShader'); e.inputs[0].default_value = lin(SKY); L(b.outputs[0], mx.inputs[0]); L(src, mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], out.inputs[0]); return m


def fog(m, k=1.):
    t = m.node_tree; N, L = t.nodes.new, t.links.new; out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); src = out.inputs[0].links[0].from_socket
    def mp(v, a, b, lo, hi, kind='SMOOTHSTEP'):
        n = N('ShaderNodeMapRange'); n.interpolation_type = kind; L(v, n.inputs[0])
        for i, x in enumerate((a, b, lo, hi)): n.inputs[i + 1].default_value = x
        return n.outputs[0]
    def mt(op, a, b):
        n = N('ShaderNodeMath'); n.operation = op
        for s, v in zip(n.inputs, (a, b)):
            if isinstance(v, (int, float)): s.default_value = v
            else: L(v, s)
        return n.outputs[0]
    cd, ge, sx = N('ShaderNodeCameraData'), N('ShaderNodeNewGeometry'), N('ShaderNodeSeparateXYZ'); L(ge.outputs['Position'], sx.inputs[0]); dist = cd.outputs['View Distance']
    nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .9; L(ge.outputs['Position'], nz.inputs['Vector'])
    far = mp(dist, 3.2, 60, 0, .70, 'LINEAR'); far = mt('POWER', far, .62)
    top = mt('ADD', .10, mt('MULTIPLY', nz.outputs[0], .34)); top = mt('ADD', top, mp(dist, 5, 40, 0, .55))
    if FAR:
        nz.inputs['Scale'].default_value = .75; nz.inputs['Detail'].default_value = 3; far = mp(dist, 4, 16, .05, .74, 'LINEAR'); top = mt('ADD', mt('MULTIPLY', mp(nz.outputs[0], .40, .66, 0, 1), .42), mp(dist, 3.6, 5.6, .27, .05))
        return finish(m, t, src, out, mt('SUBTRACT', 1, mt('MULTIPLY', mt('SUBTRACT', 1, far), mt('SUBTRACT', 1, mt('MULTIPLY', mp(mt('DIVIDE', sx.outputs[2], top), .1, 1, .86, 0), 1)))), k)
    if FIND: top = mt('MULTIPLY', top, 1.35)
    low = mt('MULTIPLY', mp(mt('DIVIDE', sx.outputs[2], top), 0, 1, 1, 0), mp(dist, 3.3, 5.6, 0, .97))
    f = mt('MULTIPLY', mt('MAXIMUM', far, low), k); lp = N('ShaderNodeLightPath'); f = mt('MULTIPLY', f, lp.outputs['Is Camera Ray'])
    e, mx = N('ShaderNodeEmission'), N('ShaderNodeMixShader'); e.inputs[0].default_value = lin(SKY); L(f, mx.inputs[0]); L(src, mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], out.inputs[0]); return m


def paint(stops, z1, floors=0, rough=.55, rand=0., rib=0):
    """设色：颜色顺着高度晕染（低处赭石，往上石绿、石青），淡淡的楼层线。"""
    m = bpy.data.materials.new('paint'); t, N, L = nodes(m); o, b = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = rough
    ge, sx, dv, cr = N('ShaderNodeNewGeometry'), N('ShaderNodeSeparateXYZ'), N('ShaderNodeMath'), N('ShaderNodeValToRGB'); L(ge.outputs['Position'], sx.inputs[0]); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = z1; L(sx.outputs[2], dv.inputs[0]); L(dv.outputs[0], cr.inputs[0])
    e = cr.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (p, c) in zip(e, stops): q.position = p; q.color = lin(c)
    col = cr.outputs[0]
    if rand:
        oi, hs = N('ShaderNodeObjectInfo'), N('ShaderNodeHueSaturation'); mr = N('ShaderNodeMapRange'); L(oi.outputs['Random'], mr.inputs[0]); mr.inputs[3].default_value = 1 - rand; mr.inputs[4].default_value = 1 + rand
        L(mr.outputs[0], hs.inputs['Value']); L(col, hs.inputs['Color']); col = hs.outputs[0]
    if floors and not FIND:
        s1, s2, mx = N('ShaderNodeMath'), N('ShaderNodeMath'), N('ShaderNodeMix'); s1.operation = 'FRACT'; mu = N('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = floors; L(sx.outputs[2], mu.inputs[0]); L(mu.outputs[0], s1.inputs[0])
        s2.operation = 'LESS_THAN'; s2.inputs[1].default_value = .24; L(s1.outputs[0], s2.inputs[0]); m2 = N('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = .26; L(s2.outputs[0], m2.inputs[0])
        tc, sg = N('ShaderNodeTexCoord'), N('ShaderNodeSeparateXYZ'); L(tc.outputs['Generated'], sg.inputs[0]); ad = N('ShaderNodeMath'); L(sg.outputs[0], ad.inputs[0]); L(sg.outputs[1], ad.inputs[1])
        k9 = N('ShaderNodeMath'); k9.operation = 'MULTIPLY'; k9.inputs[1].default_value = 7; L(ad.outputs[0], k9.inputs[0]); fr = N('ShaderNodeMath'); fr.operation = 'FRACT'; L(k9.outputs[0], fr.inputs[0]); lt = N('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = .2; L(fr.outputs[0], lt.inputs[0])
        w2 = N('ShaderNodeMath'); w2.operation = 'MULTIPLY'; w2.inputs[1].default_value = .2; L(lt.outputs[0], w2.inputs[0]); mxx = N('ShaderNodeMath'); mxx.operation = 'MAXIMUM'; L(m2.outputs[0], mxx.inputs[0]); L(w2.outputs[0], mxx.inputs[1]); m2 = mxx
        mx.data_type = 'RGBA'; L(m2.outputs[0], mx.inputs[0]); L(col, mx.inputs[6]); mx.inputs[7].default_value = lin('EADFB4'); col = mx.outputs[2]
    L(col, b.inputs['Base Color']); L(b.outputs[0], o.inputs[0]); return fog(m)


QL = [(0, 'D9CC99'), (.22, '7FB394'), (.6, '2F8270'), (1, '1F5F80')]
if FIND: QL = [(0, 'BFD0AC'), (.3, '7FB09B'), (.65, '3F8577'), (1, '285F72')]
M_GEN = [paint(q, .62, 58, rand=.16) for q in (QL, [(0, 'D9CC99'), (.3, '8FBFA0'), (1, '3E8E84')], [(0, 'DCCB98'), (.35, 'D3B884'), (1, 'B08A5A')], [(0, 'D9CC99'), (.3, '6FA9A8'), (1, '2C6A8C')])]
M_TALL = paint([(0, 'D9CC99'), (.18, '6FAE97'), (.55, '1F6F74'), (1, '163F66')], .85, 52)
M_GRN = paint([(0, 'D9CC99'), (.2, '7DB794'), (.6, '2C7F66'), (1, '1C5A55')], .8, 52)
if FIND:
    M_GEN = [paint(q, .62, rand=.07) for q in (QL, [(0, 'C6D2AE'), (.4, '8DB8A2'), (1, '5A9A8B')], [(0, 'C6D2AE'), (.4, 'A3C1A4'), (1, '79AB97')], [(0, 'BFD0AC'), (.35, '74A8A0'), (1, '386F86')])]
    M_TALL, M_GRN = paint([(0, 'BFD0AC'), (.3, '6DA595'), (.65, '256B6C'), (1, '1B4A68')], .85), paint([(0, 'BFD0AC'), (.3, '6DA595'), (.65, '2B7362'), (1, '1C5455')], .8)
flat = lambda c, r=.5, e=0: fog(solid(c, r, emit=e))
M_GOLD, M_WHITE, M_STONE, M_OCH, M_RED, M_COP, M_DARK = flat('DDA63A', .3, .12), flat('F7EFD9', .5, .12), flat('E2CD9C', .8), flat('E3A93F', .7, .1), flat('B4553A', .7), flat('4FA38A', .45, .05), flat('24453F', .5)

if FIND: M_OCH, M_RED, M_STONE, M_COP = flat('E9D9AE', .7, .08), flat('B9C7A0', .8), flat('F0E3C0', .8, .05), flat('2F8573', .5, .03)


def mesh(v, f, mat, smooth=False):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float, q)) for q in v], [], f); me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new('m', me); sc.collection.objects.link(o); return o


def loft(secs, mat, smooth=False):
    """secs: [(z, [(x,y)…])…] 逐层相接，上下封口。"""
    n = len(secs[0][1]); v = [(x, y, z) for z, p in secs for x, y in p]; f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(secs) - 1) for i in range(n)]
    return mesh(v, f + [tuple(range(n))[::-1], tuple((len(secs) - 1) * n + i for i in range(n))], mat, smooth)


def rect(p, w, d, a=A21, ch=0): 
    c, s = math.cos(a), math.sin(a); w, d = w / 2, d / 2
    q = [(-w, -d), (w, -d), (w, d), (-w, d)] if not ch else [(-w + ch, -d), (w - ch, -d), (w, -d + ch), (w, d - ch), (w - ch, d), (-w + ch, d), (-w, d - ch), (-w, -d + ch)]
    return [(p[0] + x * c - y * s, p[1] + x * s + y * c) for x, y in q]
circ = lambda p, r, n=40, ry=None, a=0: [(p[0] + r * math.cos(t) * math.cos(a) - (ry or r) * math.sin(t) * math.sin(a), p[1] + r * math.cos(t) * math.sin(a) + (ry or r) * math.sin(t) * math.cos(a)) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]
tower = lambda p, w, d, z0, z1, mat, a=A21, ch=0: loft([(z0, rect(p, w, d, a, ch)), (z1, rect(p, w, d, a, ch))], mat)
mast = lambda p, z0, z1, r=.004, mat=None: loft([(z0, circ(p, r, 10)), (z1, circ(p, r * .3, 10))], mat or M_GOLD)
LL = lambda lo, la: np.array(XY(lo, la))


ST = LL(144.9676, -37.8176) + np.array([.03, .09])          # 车站大门
def in_front(p):                                     # 车站大门到镜头之间不放楼
    if FAR and np.hypot(*(p - ST)) < .30: return True
    v = np.array(CAM[:2]) - ST; v /= np.hypot(*v); d = p - ST; return -.17 < d @ v < 1 and abs(d[0] * v[1] - d[1] * v[0]) < .17

def city():
    H = lambda m: m / 1000 * VE; keep = []
    import importlib; keep += importlib.import_module('p8_地标').build(globals())      # 最高几栋逐栋细模
    p = LL(144.9735, -37.8146); keep.append(p); tower(p, .05, .05, 0, H(150), M_GEN[1], A21 + .78); tower(p + GU * .07, .05, .05, 0, H(150), M_GEN[1], A21 + .78)
    keep += [LL(144.9687, -37.8214) + np.array([-.17, -.18])] * FAR + [LL(144.9674, -37.8178), LL(144.9660, -37.8184), LL(144.9645, -37.819), LL(144.9684, -37.8213), LL(144.9676, -37.8168)]; K = np.array(keep); NEAR_ = .10 if FAR else .062; ori = LL(144.9553, -37.8213)
    # 网格里的楼：中间高，四周低
    for bu in range(8):
        for bv in range(5):
            for su in range(3):
                for sv in range(2):
                    p = ori + GU * (.03 + bu * .226 + .035 + su * .064) + GV * (.05 + bv * .215 + .05 + sv * .09)
                    if np.hypot(*(K - p).T).min() < NEAR_ or in_front(p): continue
                    c = math.exp(-((bu - 3.6) / 3.4) ** 2 - ((bv - 1.8) / 2.2) ** 2); hh = 28 + 175 * c * rg.beta(1.7, 2.1)
                    w, d = rg.uniform(.038, .058), rg.uniform(.04, .07); mt = M_GEN[rg.choice(4, p=[.36, .28, .14, .22])]
                    tower(p, w, d, 0, H(hh), mt, A21, .006 if rg.random() < .5 else 0)
                    if hh > 75 and rg.random() < .6: tower(p, w * .6, d * .6, H(hh), H(hh + 11), mt)
                    if hh > 110 and rg.random() < .3 and not FAR: mast(p, H(hh), H(hh + 30), .003)
    for _ in range(90):                                # Southbank
        p = np.array([rg.uniform(-.75, .32), rg.uniform(-1.5, -.8)]); ds, i = TREE.query(p)
        if ds < WID[i] + .06 or np.hypot(*(K - p).T).min() < (.105 if FAR else .075) or RS[i, 1] < p[1]: continue
        K = np.vstack([K, p]); w = rg.uniform(.036, .055); tower(p, w, w * rg.uniform(.8, 1.3), 0, H(rg.uniform(35, 150)), M_GEN[rg.choice(4, p=[.36, .28, .14, .22])], A21 + .3)


def spire():
    """Arts Centre 尖塔：白色网架的裙摆收成一根针。"""
    p = LL(144.9687, -37.8214) + np.array([.03, -.05]) + (np.array([-.20, -.13]) if FAR else 0); n = 20; h = .62      # far：从 Eureka 背后让出来
    sec = [(0.03 + z * h, r) for z, r in ((0, .105), (.05, .072), (.12, .05), (.22, .034), (.34, .022), (.48, .013), (.62, .007))]
    loft([(0, circ(p, .115, 40)), (.035, circ(p, .115, 40))], M_STONE)
    for wv, mt in ((.0042, M_WHITE),):
        v, f = [], []
        for k, (z, r) in enumerate(sec): v += [(x, y, z) for x, y in circ(p, r, n, a=k * math.pi / n)]
        for k in range(len(sec) - 1):
            for i in range(n): a, b, c, d = k * n + i, k * n + (i + 1) % n, (k + 1) * n + i, (k + 1) * n + (i - 1) % n; f += [(a, b, c), (a, c, d)]
        o = mesh(v, f, mt); w = o.modifiers.new('w', 'WIREFRAME'); w.thickness = wv
    mast(p, .03 + h * .6, .03 + h * 1.12, .005)


def station(p, a, s=1.):
    """弗林德斯街车站：赭黄墙、大拱窗、一排钟、绿铜穹顶，长长一翼带钟楼。a = 正面朝向。"""
    R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]); W = lambda x, y: tuple(p + R @ np.array([x, y]) * s)     # 本地 +x 朝观众，y 横向
    bx = lambda x0, x1, y0, y1, z0, z1, m: loft([(z * s, [W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)]) for z in (z0, z1)], m)
    bx(-.10, .0, -.062, .062, 0, .105, M_OCH); bx(-.10, .006, -.066, .066, .105, .114, M_STONE); bx(-.10, .006, -.066, .066, 0, .012, M_STONE)
    for y in (-.054, .054): bx(-.022, .008, y - .014, y + .014, 0, .135, M_OCH); bx(-.024, .010, y - .016, y + .016, .135, .142, M_STONE); loft([(.142 * s, circ(W(-.007, y), .013 * s, 20)), (.158 * s, circ(W(-.007, y), .010 * s, 20)), (.166 * s, circ(W(-.007, y), .002 * s, 20))], M_COP, True)
    def arc(r, x, m, z=.05, n=28):
        q = [(math.cos(t) * r, math.sin(t) * r) for t in np.linspace(0, math.pi, n)]; pt = [(-r, -.045)] + [(-u, v) for u, v in q] + [(r, -.045)]
        mesh([(*W(x, u), (z + v) * s) for u, v in pt], [tuple(range(len(pt)))], m)
    arc(.040, .0072, M_STONE); arc(.033, .0084, M_DARK)
    for u in (-.018, 0, .018): bx(.0086, .0098, u - .0012, u + .0012, .012, .05 + math.sqrt(.033 ** 2 - u * u), M_GOLD)
    for i in range(-3, 4): mesh([(*W(.0105, i * .0095 + .0036 * math.cos(t)), (.036 + .0036 * math.sin(t)) * s) for t in np.linspace(0, 2 * math.pi, 18, endpoint=False)], [tuple(range(18))], M_WHITE)
    c = W(-.045, 0); prof = lambda L: [(z * s, circ(c, r * s, 40)) for z, r in L]
    loft(prof([(.114, .046), (.15, .046)]), M_OCH, False); loft(prof([(.15, .049), (.156, .049)]), M_STONE)
    for t in np.linspace(0, 2 * math.pi, 16, endpoint=False): q = (c[0] + .0465 * s * math.cos(t), c[1] + .0465 * s * math.sin(t)); tower(q, .007 * s, .007 * s, .122 * s, .146 * s, M_DARK, t)
    loft(prof([(.156 + .052 * math.sin(t), max(.046 * math.cos(t), .006)) for t in np.linspace(0, 1.5, 14)]), M_COP, True); loft(prof([(.207, .008), (.222, .008), (.232, .001)]), M_GOLD)
    # 长翼（向左后方）：红砖 + 赭黄带 + 拱窗
    L = .46; bx(-.085, -.02, -.062 - L, -.062, 0, .072, M_RED); bx(-.088, -.017, -.062 - L, -.062, .072, .079, M_STONE); bx(-.087, -.018, -.062 - L, -.062, .034, .040, M_OCH); bx(-.075, -.03, -.062 - L, -.062, .079, .088, M_COP)
    for i in range(22):
        y = -.078 - i * .0205; bx(-.0195, -.0175, y - .0055, y + .0055, .006, .029, M_DARK); bx(-.0195, -.0175, y - .0055, y + .0055, .045, .064, M_STONE)
    y = -.062 - L; bx(-.075, -.03, y - .02, y + .02, 0, .15, M_OCH); bx(-.078, -.027, y - .023, y + .023, .15, .156, M_STONE); loft([(.156 * s, circ(W(-.052, y), .02 * s, 24)), (.178 * s, circ(W(-.052, y), .012 * s, 24)), (.19 * s, circ(W(-.052, y), .001, 24))], M_COP, True)
    mesh([(*W(-.026, y + .011 * math.cos(t)), (.128 + .011 * math.sin(t)) * s) for t in np.linspace(0, 2 * math.pi, 24, endpoint=False)], [tuple(range(24))], M_WHITE)


def bridge():
    """Princes Bridge：三个拱 + 桥上一辆黄绿有轨电车。"""
    i = int(np.searchsorted(ARC, S_BR)); c, th, w = at(S_BR); n = np.array([-math.sin(th), math.cos(th)]); t = np.array([math.cos(th), math.sin(th)]); half = w + .06; z1, dw = .062, .028
    out = [(-half, 0)]; span = 2 * w / 3
    for k in range(3):
        x0 = -w + k * span; r = span / 2 - .007
        out += [(x0 + span / 2 - r * math.cos(q), .046 * math.sin(q)) for q in np.linspace(0, math.pi, 16)]
    out += [(half, 0), (half, z1), (-half, z1)]; m = len(out)
    v = [(*(c + n * x + t * sgn * dw), z) for sgn in (-1, 1) for x, z in out]
    o = mesh(v, [tuple(range(m)), tuple(range(m, 2 * m))[::-1]] + [(j, (j + 1) % m, m + (j + 1) % m, m + j) for j in range(m)], M_STONE)
    a = math.atan2(n[1], n[0])
    for sg in (-1, 1): tower(c + t * sg * dw, 2 * half, .005, z1, z1 + .009, M_WHITE, a)
    for k in range(7):
        for sg in (-1, 1): q = c + n * (-w + k * w / 3) + t * sg * dw; mast(q, z1, z1 + .036, .0022, M_DARK)
    q = c + n * w * .1 - t * .006
    tower(q, .10, .024, z1 + .004, z1 + .019, flat('2F7D4F', .4, .05), a, .004); tower(q, .098, .022, z1 + .019, z1 + .031, flat('F2D064', .4, .15), a, .004); tower(q, .10, .024, z1 + .031, z1 + .036, flat('2F7D4F', .4, .05), a, .004)
    for sg in (-1, 1):
        for j in range(8): tower(q + n * (-.042 + j * .012) + t * sg * .0112, .008, .002, z1 + .021, z1 + .029, M_DARK, a)


def arenas():
    """MCG 和 Rod Laver Arena（屋顶开着，里面是蓝色的场）。"""
    p = LL(144.9834, -37.8200) + .04; n = 64; prof = [(0, .125, .105), (.075, .140, .120), (.085, .138, .118), (.080, .092, .074), (.055, .090, .072), (.012, .072, .054)]
    v = [(x, y, z) for z, a, b in prof for x, y in circ(p, a, n, b, .3)]; f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(prof) - 1) for i in range(n)]
    o = mesh(v, f, M_WHITE); o.data.materials.append(M_COP); o.data.polygons.foreach_set('material_index', [1 if n * 3 <= i or i < n else 0 for i in range(len(f))]); mesh([(x, y, .013) for x, y in circ(p, .072, n, .054, .3)], [tuple(range(n))], flat('57A86B', .8))
    for t in np.linspace(.3, 2 * math.pi + .3, 6, endpoint=False):
        q = p + np.array([math.cos(t) * .150, math.sin(t) * .130]); mast(q, 0, .19, .004, M_WHITE); tower(q, .034, .006, .185, .208, M_WHITE, math.atan2(AT[1] - CAM[1], AT[0] - CAM[0]) + math.pi / 2)
    p = LL(144.9785, -37.8216) + np.array([.18, .11]); a = A21 + .5
    sec = [(0, .098, .3), (.05, .112, .3), (.066, .108, .3)]
    loft([(z, circ(p, r, 48, r * .86, a)) for z, r, _ in sec], M_COP); loft([(.066, circ(p, .104, 48, .09, a)), (.074, circ(p, .09, 48, .076, a))], M_WHITE); u = np.array([math.cos(a), math.sin(a)])
    tower(p, .078, .056, .070, .0752, flat('2E86C1', .6, .1), a); court_lines(p, .056, a, .0757)
    for sg in (-1, 1):
        tower(p + u * sg * .067, .05, .10, .074, .088, M_WHITE, a)
        for y in (-.05, .05): mast(p + u * sg * .085 + np.array([-u[1], u[0]]) * y, .06, .135, .003, M_WHITE)


def court_lines(p, L, a, z):
    W = L * .4615; al = W * .125; sv = L * .269; w = .0012; c, s = math.cos(a), math.sin(a); g = lambda x, y: np.array([p[0] + x * c - y * s, p[1] + x * s + y * c])
    for x, y, lx, ly in [(0, k * W / 2, L, w) for k in (-1, 1)] + [(0, k * (W / 2 - al), L, w) for k in (-1, 1)] + [(k * L / 2, 0, w, W) for k in (-1, 1)] + [(k * sv, 0, w, W - 2 * al) for k in (-1, 1)] + [(0, 0, 2 * sv, w), (0, 0, w, W * 1.1)]: tower(g(x, y), lx, ly, z, z + .0006, M_WHITE, a)


def court_tex(i, col, rim=None):
    """一片球场的面：设色晕染 + 白线，四角圆。"""
    w, h = 1000, 560; f = f'{T}/court{i}.png'; k = 1000 / 28.5; r = np.random.default_rng(i); im = Image.new('L', (w * 2, h * 2)); D = ImageDraw.Draw(im); X = lambda x: (w / 2 + x * k) * 2; Y = lambda y: (h / 2 + y * k) * 2
    ln = lambda a, b, c, d: D.line([X(a), Y(b), X(c), Y(d)], fill=255, width=17)
    L, W, s, v = 11.885, 5.485, 4.115, 6.4
    for q in (-1, 1): ln(-L, q * W, L, q * W); ln(-L, q * s, L, q * s); ln(q * L, -W, q * L, W); ln(q * v, -s, q * v, s)
    ln(-v, 0, v, 0); m = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32)[..., None] / 255
    n = np.array(Image.fromarray((ndi.gaussian_filter(r.normal(0, 1, (30, 50)), 3) * 10).astype(np.float32)).resize((w, h), Image.BICUBIC)); yy, xx = np.mgrid[0:h, 0:w]
    c0 = hx(col); e = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy)) / 60.
    c = c0 * (1 + n * .10)[..., None]; c = c * (1 - .0) + (hx('F4E6C4') - c) * (np.clip(1 - e, 0, 1) ** 2 * .45)[..., None]      # 边缘微微透亮，像叶缘
    if rim:                                          # 场内一色、场边一色
        q = ((np.abs((xx - w / 2) / k) < L) & (np.abs((yy - h / 2) / k) < W))[..., None]; c = np.where(q, c, hx(rim) * (1 + n * .08)[..., None])
    Image.fromarray(np.clip(c * (1 - m) + hx('FFFBEE') * m, 0, 255).astype(np.uint8)).save(f); return f


def leaf(x, y, a, L, ci, seed, flat_=False):
    """一片浮在水上的球场：薄，四边像荷叶微微翘起、起伏；中间一道矮网。"""
    r = np.random.default_rng(seed); W = L * .56; nu, nv = 60, 34; u, v = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(-1, 1, nv)); rad = .20         # 圆角
    X_, Y_ = u * L / 2, v * W / 2; cr = W * rad; ex, ey = np.clip(np.abs(X_) - (L / 2 - cr), 0, None), np.clip(np.abs(Y_) - (W / 2 - cr), 0, None); q = np.maximum(ex, ey) / np.maximum(np.hypot(ex, ey), 1e-9); q = np.where(np.minimum(ex, ey) > 0, q, 1)
    X2, Y2 = np.sign(X_) * (np.abs(X_) - ex + ex * q), np.sign(Y_) * (np.abs(Y_) - ey + ey * q); ph = r.uniform(0, 6)
    zf = lambda s, t: L * (.046 * np.abs(s) ** 3 + .030 * np.abs(t) ** 3 + .016 * np.sin(s * 2.6 + ph) * (.35 + t * t) + .010 * np.sin(t * 3 + s * 2 + ph))
    if flat_: zf = lambda s, t: 0 * s - L * .055 + .003          # 平铺在地上
    Zc = zf(u, v) + L * .055; m = court_mats[ci]; c, s = math.cos(a), math.sin(a); g = lambda X, Y: (x + X * c - Y * s, y + X * s + Y * c)
    gx, gy = g(X2, Y2); i = np.arange(nu * nv).reshape(nv, nu); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    o = mesh(np.stack([gx, gy, Zc + .072], -1).reshape(-1, 3), f.tolist(), m, True); uv = o.data.uv_layers.new(); co = np.stack([X2 / L + .5, Y2 / W + .5], -1).reshape(-1, 2); uv.data.foreach_set('uv', co[f.reshape(-1)].astype(np.float32).ravel())
    so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = L * .011; so.offset = -1; o.modifiers.new('ss', 'SUBSURF').render_levels = 1
    n = 40; t = np.linspace(-1, 1, n); w = W * .40; z0 = zf(np.zeros(n), t * .8) + L * .055 + .073; nh = L * (.040 - .006 * (1 - t ** 2)); xs, ys = g(np.zeros(n), t * w)
    mesh([*zip(xs, ys, z0), *zip(xs, ys, z0 + nh)], [(j, j + 1, n + j + 1, n + j) for j in range(n - 1)], M_NET); mesh([*zip(xs, ys, z0 + nh * .86), *zip(xs, ys, z0 + nh * 1.04)], [(j, j + 1, n + j + 1, n + j) for j in range(n - 1)], M_WHITE)
    for k in (0, -1): mast((xs[k], ys[k]), z0[k], z0[k] + nh[k] * 1.08, L * .006, M_WHITE)
    return g, zf


def img_mat(f, rough=.5, coat=0, alpha=False, water=None, mist=1.):
    m = bpy.data.materials.new('img'); t, N, L = nodes(m); o, b, im = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled'), N('ShaderNodeTexImage'); im.image = bpy.data.images.load(f, check_existing=True); im.interpolation = 'Cubic'; im.extension = 'EXTEND'
    b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .15; L(im.outputs[0], b.inputs['Base Color'])
    if water:
        w, mr = N('ShaderNodeTexImage'), N('ShaderNodeMapRange'); w.image = bpy.data.images.load(water); w.image.colorspace_settings.name = 'Non-Color'; L(w.outputs[0], mr.inputs[0]); mr.inputs[3].default_value = .9; mr.inputs[4].default_value = .16; L(mr.outputs[0], b.inputs['Roughness'])
        nz, bp, ge = N('ShaderNodeTexNoise'), N('ShaderNodeBump'), N('ShaderNodeNewGeometry'); nz.inputs['Scale'].default_value = 26; L(ge.outputs['Position'], nz.inputs['Vector']); bp.inputs['Strength'].default_value = .25; bp.inputs['Distance'].default_value = .006; L(nz.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    if alpha: L(im.outputs[1], b.inputs['Alpha'])
    L(b.outputs[0], o.inputs[0]); return fog(m, mist)


def ground():
    v = [(BX[0], BY[0], .07), (BX[1], BY[0], .07), (BX[1], BY[1], .07), (BX[0], BY[1], .07)]; o = mesh(v, [(0, 1, 2, 3)], img_mat(f'{T}/near{TAG}.png', alpha=True, water=f'{T}/near{TAG}_w.png')); uv = o.data.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])


def trees(n=15000):
    pk = np.asarray(Image.open(f'{T}/near{TAG}_p.png')) > 120; ys, xs = np.where(pk); h, w = pk.shape; base = []
    for k, c in enumerate(('2F7F5C', '4F9B6C', '1F6A5C', '8FB06A', 'C9A050')):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1); o = bpy.context.object; co = np.array([q.co for q in o.data.vertices]); r = np.random.default_rng(k)
        bump = sum(.16 * np.exp(6 * (co @ d - 1)) for d in (lambda z: z / np.linalg.norm(z, axis=1)[:, None])(r.normal(0, 1, (14, 3)))); co *= (.82 + bump)[:, None]; co[:, 2] = co[:, 2] * .85 + .7
        o.data.vertices.foreach_set('co', co.astype(np.float32).ravel()); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.materials.append(paint([(0, '2B6A55'), (.55, c), (1, c)], .13, rough=.9, rand=.14)); base.append(o.data); bpy.data.objects.remove(o)
    K = np.array([LL(144.9834, -37.82) + .04, LL(144.9785, -37.8216) + .165, LL(144.9684, -37.8213), LL(144.9674, -37.8178)]); cam = np.array(CAM[:2])
    pts = [((xs[i] + rg.random()) * 6 / PX + BX[0], BY[1] - (ys[i] + rg.random()) * 6 / PX) for i in rg.choice(len(xs), n)]
    gr = ndi.gaussian_filter(rg.normal(0, 1, (240, 280)), 3.2); gr /= gr.std(); pts = [q for q in pts if gr[int((q[1] - BY[0]) * 38), int((q[0] - BX[0]) * 39)] > -.75 or rg.random() < .05]
    for s in np.arange(.05, ARC[-1] - .1, .011):       # 两岸的行道树
        i = int(np.searchsorted(ARC, s)); p, th, wd = at(np.clip(s, ARC[8], ARC[-8]))
        for sg in (-1, 1):
            if rg.random() < .72: pts.append(tuple(p + np.array([-math.sin(th), math.cos(th)]) * sg * (wd * 1.1 + rg.uniform(.008, .05))))
    for x, y in pts:
        p = np.array([x, y]); dd = np.hypot(*(K - p).T); s, i = TREE.query(p)
        if dd[0] < .19 or dd[1] < .15 or dd[2] < .13 or dd[3] < .2 or s < WID[i] * 1.07 or np.hypot(*(cam - p)) < .5 or abs(ARC[i] - S_BR) < .09: continue
        sx, sy, _ = shot(x, y)
        if sx > 820 and sy > 1275: continue           # 署名那一角不种树
        r = rg.uniform(.0065, .0145); o = bpy.data.objects.new('t', base[rg.choice(5, p=[.32, .30, .27, .09, .02])]); sc.collection.objects.link(o); o.location = (x, y, .068); o.scale = (r, r, r * rg.uniform(.9, 1.3)); o.rotation_euler = (0, 0, rg.uniform(0, 6))


def crown(k, col, sz):
    """一棵树：一簇簇叶团堆出来的树冠，顶亮底暗，带树干。"""
    r = np.random.default_rng(k); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1); o = bpy.context.object; co = np.array([q.co for q in o.data.vertices]); D = r.normal(0, 1, (46, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
    a, b = co @ D[:9].T, co @ D.T; g = .74 + .24 * np.exp(5 * (a - 1)).max(1) + .17 * np.exp(26 * (b - 1)).max(1); co = co * g[:, None] * (1, 1, sz); co[:, 2] += .55 + .75 * sz
    v = co.tolist(); f = [tuple(p.vertices) for p in o.data.polygons]; bpy.data.objects.remove(o); n = len(v); t = np.linspace(0, 2 * math.pi, 8, endpoint=False)
    v += [(.09 * math.cos(q), .09 * math.sin(q), z) for z in (-.1, .9) for q in t]; f += [(n + i, n + (i + 1) % 8, n + 8 + (i + 1) % 8, n + 8 + i) for i in range(8)]
    m = bpy.data.materials.new('leaf'); T_, N, L = nodes(m); ou, bs, tc, sx, cr, oi, hs, mr = [N('ShaderNode' + q) for q in ('OutputMaterial', 'BsdfPrincipled', 'TexCoord', 'SeparateXYZ', 'ValToRGB', 'ObjectInfo', 'HueSaturation', 'MapRange')]
    L(tc.outputs['Generated'], sx.inputs[0]); L(sx.outputs[2], cr.inputs[0]); e = cr.color_ramp.elements; e[0].position, e[1].position = .25, .95; e[0].color = lin('A9685F' if col in ('EDBFA9', 'DE9C8A') else '17504E'); e[1].color = lin(col)
    L(cr.outputs[0], hs.inputs['Color']); L(oi.outputs['Random'], mr.inputs[0]); mr.inputs[3].default_value, mr.inputs[4].default_value = .8, 1.2; L(mr.outputs[0], hs.inputs['Value']); L(hs.outputs[0], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .95; L(bs.outputs[0], ou.inputs[0]); fog(m)
    o = mesh(v, f, m, True); me = o.data; bpy.data.objects.remove(o); return me


ORI_ = lambda: LL(144.9553, -37.8213)               # Hoddle Grid 西南角：网格里是楼，不种树
def forest(n=90000):
    """公园里的树林：越近越大；给每片球场让出一块空地，近处几棵树冠探过来，遮住一点边。"""
    B = [crown(k, c, z) for k, (c, z) in enumerate((('4C9470', .85), ('35846A', 1.), ('6BA57C', .8), ('2A7A74', 1.5), ('3E8C82', .95), ('93B878', .9), ('EDBFA9', .8), ('DE9C8A', .85)))]
    pk = np.asarray(Image.open(f'{T}/near{TAG}_p.png')).astype(float) / 255; H_, W_ = pk.shape; cs = .05; grid = {}; cam = np.array(CAM[:2])
    g0 = ORI_(); K = [(LL(144.9687, -37.8214), .13), (ST, .24)]
    c = np.stack([rg.uniform(*BX, n), rg.uniform(*BY, n)], -1); ex = []
    for x, y, a, L, _ in POSE: t = rg.uniform(0, 2 * math.pi, 260); q = rg.uniform(.5, 1.25, 260) * L; ex.append(np.stack([x + q * np.cos(t), y + q * np.sin(t)], -1))      # 球场四周种密
    s_ = rg.uniform(.05, ARC[-1] - .1, 1500); ii = np.clip(np.searchsorted(ARC, s_), 8, 3990); th = np.arctan2(*(RS[ii + 5] - RS[ii - 5]).T[::-1]); sg = rg.choice([-1, 1], 1500) * (WID[ii] * 1.08 + rg.uniform(.015, .05, 1500)); bk = RS[ii] + np.stack([-np.sin(th) * sg, np.cos(th) * sg], -1)
    allp = np.vstack(ex + [bk, c]); ne, nb = 260 * len(POSE), 1500; cnt = 0
    for j, (x, y) in enumerate(allp):
        if not (BX[0] + .1 < x < BX[1] - .1 and BY[0] + .1 < y < BY[1] - .1): continue
        p = np.array([x, y]); dv = (p - cam) @ (np.subtract(AT, CAM)[:2] / np.hypot(*np.subtract(AT, CAM)[:2]))
        if dv < .55: continue
        r = .034 * math.exp(-(max(dv, 1) - 1) / 1.6) * rg.uniform(.72, 1.25); d, i = TREE.query(p)
        if d < WID[i] * 1.04 + r * .8 or abs(ARC[i] - S_BR) < .09 and d < .3 or any(np.hypot(*(p - q)) < m for q, m in K) or in_front(p) or (-.05 < (p - g0) @ GU < 1.85 and -.05 < (p - g0) @ GV < 1.2) or (p[0] < .35 and p[1] < -.78 and p[0] > -.8 and p[1] > -1.5): continue
        if j >= ne + nb and rg.random() > pk[min(int((BY[1] - y) / (BY[1] - BY[0]) * H_), H_ - 1), min(int((x - BX[0]) / (BX[1] - BX[0]) * W_), W_ - 1)] * .97: continue
        ok = True; near_ = False
        for X, Y, a, L, _ in POSE:
            u, w = (x - X) * math.cos(a) + (y - Y) * math.sin(a), -(x - X) * math.sin(a) + (y - Y) * math.cos(a); g = np.array([max(abs(u) - L * .5, 0), max(abs(w) - L * .28, 0)])
            if np.hypot(*g) < r * .85 + L * .012: ok = False; break
            near_ |= bool(np.hypot(*g) < L * .30 + .012)
            nearer = shot(x, y)[1] - shot(X, Y)[1]                          # 正前方的树别把球场挡没了
            if nearer > 0 and np.hypot(*g) < r * 3.2 and rg.random() < .72: ok = False; break
        sx, sy, k = shot(x, y)
        if not ok or (sx > 770 and sy > 1285) or (390 < sx < 690 and sy > 1215): continue
        ck = (int(x / cs), int(y / cs)); 
        if any(np.hypot(x - a, y - b) < (r + q) * .74 for i in (-1, 0, 1) for jj in (-1, 0, 1) for a, b, q in grid.get((ck[0] + i, ck[1] + jj), ())): continue
        grid.setdefault(ck, []).append((x, y, r)); o = bpy.data.objects.new('t', B[rg.choice([6, 7]) if near_ and rg.random() < .8 else rg.choice(6, p=[.26, .26, .17, .09, .19, .03])]); sc.collection.objects.link(o); o.location = (x, y, .068); o.scale = (r, r, r * rg.uniform(.9, 1.2)); o.rotation_euler = (0, 0, rg.uniform(0, 6)); cnt += 1
    print('trees', cnt)


SUB = []
def labels():
    """球场注释：一根细引线从场上升起，顶端写所在的区（正式站数据的 suburb）。高低错落；字不压字、不压球场、不被别的线穿过。"""
    from PIL import ImageFont
    ft = ImageFont.truetype(next(p for p in ('/usr/share/fonts/opentype/noto/NotoSerifCJK-Medium.ttc', '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc') if os.path.exists(p)), 100)
    Q = [(*shot(x * FS, y * FS, zat(x, y) * FS + .02), L) for x, y, L in PL]; CB = [(x - L * k * .42, y - L * k * .20, x + L * k * .42, y + L * k * .22) for x, y, k, L in Q]
    hit = lambda a, b, m=0: max(0, min(a[2], b[2]) - max(a[0], b[0]) + m) * max(0, min(a[3], b[3]) - max(a[1], b[1]) + m)
    G_ = []                                          # 同区又挨着的共用一个区名，每处仍有自己的引线
    for i in np.argsort([q[0] for q in Q]):
        g = next((g for g in G_ if SUB[g[0]] == SUB[i] and Q[i][0] - Q[g[0]][0] < 230), None); g.append(i) if g else G_.append([i])
    J = []
    for g in G_:
        P_ = [Q[i][:2] for i in g]; f = float(np.interp(min(p[1] for p in P_), [680, 860], [14.5, 18])); J.append((SUB[g[0]], P_, f, ft.getlength(SUB[g[0]]) / 100 * f + len(SUB[g[0]]) * .8, set(g)))
    best = None; r = np.random.default_rng(4)
    for trial in range(300):                         # 随机换先后，挑总代价最小的一版
        done, cost = {}, 0
        for j in r.permutation(len(J)):
            su, P_, f, w, g = J[j]; xs = [p[0] for p in P_]; x0, x1 = min(xs), max(xs); top = min(p[1] for p in P_); c1 = None
            for h in range(30, 190, 5):
                for t in ((.5,) if len(g) == 1 else (.5, .2, .8)):
                    x = min(x0 + (x1 - x0) * t, 1050 - w / 2); y = top - h; b = (x - w / 2, y - f - 5, x + w / 2, y - 4); ln = [(px - 1, y, px + 1, py) for px, py in P_] + [(x0, y - 1, x1, y + 1)]
                    c = abs(h - 52) * .6 + (900 if b[0] < 26 else 0) + sum(hit(b, q, 5) * 3 for i, q in enumerate(CB) if i not in g) + sum(hit(l, q) * 2 for l in ln[:-1] for i, q in enumerate(CB) if i not in g)
                    for B, ls in done.values(): c += hit(b, B, 8) * 20 + sum(hit(b, l, 5) * 8 for l in ls) + sum(hit(l, B, 5) * 8 for l in ln) + sum(hit(l, m, 4) * .6 for l in ln for m in ls)
                    if c1 is None or c < c1[0]: c1 = (c, b, ln, x, y)
            cost += c1[0]; done[j] = c1[1:3]
        if best is None or cost < best[0]: best = (cost, done)
    print('labels', len(J), 'of', len(Q), 'cost', round(best[0])); o = ''; ink = f'stroke="{C.DEEP}" stroke-width="1.1" stroke-linecap="round" opacity=".78"'
    for j, (b, ls) in best[1].items():
        su, f = J[j][0], J[j][2]
        if len(ls) > 2: l = ls[-1]; o += f'<line x1="{l[0]:.1f}" y1="{l[1] + 1:.1f}" x2="{l[2]:.1f}" y2="{l[1] + 1:.1f}" {ink}/>'
        for l in ls[:-1]: x = l[0] + 1; o += f'<line x1="{x:.1f}" y1="{l[1]:.1f}" x2="{x:.1f}" y2="{l[3]:.1f}" {ink}/><circle cx="{x:.1f}" cy="{l[3]:.1f}" r="2.6" fill="#E2A62E" stroke="#FFFBEE" stroke-width="1"/>'
        o += ''.join(f'<text x="{(b[0] + b[2]) / 2:.1f}" y="{b[3] - 3:.1f}" {SER} font-weight="600" font-size="{f:.1f}" letter-spacing=".8" text-anchor="middle" {q}>{su}</text>' for q in (f'fill="none" stroke="#{SKY}" stroke-width="4" stroke-linejoin="round" opacity=".6"', f'fill="{C.DEEP}"'))
    return o


def court_spots():
    """真实球场位置 → 画面里的大小；顺手把脚下的地整平。"""
    P = places(1.7, lambda x, y: x > 3); r = []; gx, gy = np.meshgrid(np.linspace(X0, X1, 1200), np.linspace(Y1, Y0, 1200))
    d_ = json.load(open(f'{T}/court.json')); d_ = d_.get('places') or d_['data']['places']; nm = [q.get('suburb') or '' for q in d_ if XY(float(q['lng']), float(q['lat']))[0] > 3]      # 与 places() 同序
    for (x, y), su in zip(P, nm, strict=True):
        sx, sy, k = shot(x * FS, y * FS, zat(x, y) * FS)
        if not (22 < sx < 1058 and sy < 1130): continue
        L = (31 + 62 * np.clip((sy - 520) / 400, 0, 1)) / k; r.append((x, y, L)); SUB.append(su); d = np.hypot(gx - x, gy - y) * FS; w = np.clip(1.8 - d / (L * .65), 0, 1); S6.Z = S6.Z * (1 - w) + zat(x, y) * w
    return r


# 场内色、场边色：石青配石绿、石绿配赭、赭石配绿、深青配浅青（示意，不是每处球场的真实颜色）
PAL = [('235F92', '4E9A7C'), ('2A7F5F', 'C08A5C'), ('B4532F', '4C8F70'), ('1F6E86', '7DB3AE')]
def hues(q):
    """挨着的球场不同色，四种用得差不多多；近处的先挑。"""
    q = np.array(q); r = [-1] * len(q); use = [0] * 4
    for i in np.argsort(-q[:, 1]):
        d = np.hypot(*(q - q[i]).T); cost = [use[c] * .5 + sum(120 / (d[j] + 30) for j in range(len(q)) if r[j] == c) for c in range(4)]; r[i] = int(np.argmin(cost)); use[r[i]] += 1
    return r


def clearing():
    """球场四周的一圈新绿：雾散开露出的草地，边缘像水彩晕开。"""
    n = 400; f = f'{T}/clearing.png'; r = np.random.default_rng(5); yy, xx = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]; z = ndi.gaussian_filter(r.normal(0, 1, (n, n)), 26); z /= z.std()
    d = np.hypot(xx, yy) + z * .07; a = np.clip((.95 - d) / .5, 0, 1); a = a * a * (3 - 2 * a) * .85; t = np.clip(d, 0, 1)[..., None]
    Image.fromarray(np.dstack([hx('A9CB8C') * (1 - t) + hx('5FA47C') * t, a * 255]).astype(np.uint8)).save(f); return f


def outskirts():
    """城外：真实球场位置（互相推开一点），一片片蓝、绿、赭的小球场；树是点苔。"""
    import p6_江山图卷 as _p; sc_ = lambda x, y: (x * FS, y * FS, zat(x, y) * FS + .015)
    M_ = [(img_mat(court_tex(20 + i, c, r), .7, mist=.38), fog(solid(r, .8), .38)) for i, (c, r) in enumerate(PAL)]; HU = hues([shot(x * FS, y * FS, zat(x, y) * FS)[:2] for x, y, _ in PL]); B = [crown(k, c, z) for k, (c, z) in enumerate((('4C9470', .85), ('35846A', 1.), ('6BA57C', .8), ('3E8C82', 1.3)))]; keep = []; a, tilt = math.radians(62), math.radians(9); c, s_ = math.cos(a), math.sin(a)
    md = img_mat(clearing(), .9, alpha=True, mist=.5)
    for (x, y, L), hu in zip(PL, HU):
        m, w = M_[hu]; X, Y, Z_ = sc_(x, y); W = L * .56; v = np.subtract((X, Y), CAM[:2]); v /= np.hypot(*v)
        def g(p, q, h=0): e = np.array([X + p * c - q * s_, Y + p * s_ + q * c]); return (*e, Z_ + .004 + h + ((e - (X, Y)) @ v + W * .5) * math.tan(tilt))      # 顺着缓坡微微朝向观者
        cr = [(-L / 2, -W / 2), (L / 2, -W / 2), (L / 2, W / 2), (-L / 2, W / 2)]; mesh([g(p, q, h) for h in (-.012, L * .012) for p, q in cr], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], w); o = mesh([g(p, q, L * .013) for p, q in cr], [(0, 1, 2, 3)], m); uv = o.data.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); keep.append((X, Y, L))
        o = mesh([g(p * L * 1.15, q * L * .95, -.002) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], md); uv = o.data.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
        for _ in range(18):
            t_ = rg.uniform(0, 2 * math.pi); p = g(math.cos(t_) * L * rg.uniform(.62, .95), math.sin(t_) * W * rg.uniform(.85, 1.4)); near_ = (np.array(p[:2]) - (X, Y)) @ v < 0
            if not near_ or rg.random() < .45: put(B, p[:2], L * rg.uniform(.05, .09), sc_)
    K = np.array(keep); gr = ndi.gaussian_filter(rg.normal(0, 1, (300, 300)), 5); gr /= gr.std(); cnt = 0
    for _ in range(26000):
        x, y = rg.uniform(6, 48), rg.uniform(-26, 34)
        if gr[int((x - 6) * 7), int((y + 26) * 4.9)] < rg.uniform(-.2, 1.6): continue
        p = (x * FS, y * FS)
        if (np.hypot(K[:, 0] - p[0], K[:, 1] - p[1]) < K[:, 2] * 1.1).any(): continue
        put(B, p, rg.uniform(.010, .021), sc_); cnt += 1
    print('courts', len(PL), 'trees', cnt)


def put(B, p, r, sc_):
    o = bpy.data.objects.new('t', B[rg.integers(len(B))]); sc.collection.objects.link(o); o.location = (*p, sc_(p[0] / FS, p[1] / FS)[2] - .016); o.scale = (r, r, r * rg.uniform(.9, 1.3)); o.rotation_euler = (0, 0, rg.uniform(0, 6))


if FAR:
    sun_only((1.5, 7, 4.6), 3.9, .68, SKY); q = np.clip(ndi.gaussian_filter(E_, 1.8) - 12, 0, None) / 1000; S6.Z = 3.9 * q ** .9; S6.Z[SEA] = 0; S6.Z = ndi.gaussian_filter(S6.Z, 2.2); PL = court_spots(); REUSE = '--reuse' in ARG; land(); o = bpy.data.objects['land']; o.scale = (FS,) * 3; fog(o.data.materials[0])
    REUSE or (city(), spire(), arenas(), station(ST + (-.02, -.06), math.radians(192), 1.9), '--nocourt' in ARG or outskirts()); camera(CAM, AT, LENS, SHIFT)
    zm = next((a[7:] for a in ARG if a.startswith('--zoom=')), 0)
    if zm:                                           # --zoom=左,上,右,下（占画面几成）：只放大渲这一块自查
        x0, y0, x1, y1 = map(float, zm.split(',')); R_ = sc.render; R_.use_border = R_.use_crop_to_border = True; R_.border_min_x, R_.border_max_x, R_.border_min_y, R_.border_max_y = x0, x1, 1 - y1, 1 - y0
        sc.render.engine = 'CYCLES'; sc.cycles.samples = S6.G.SPP; sc.cycles.use_denoising = True; R_.resolution_x, R_.resolution_y = S6.G.RW, S6.G.RW * 5 // 4; sc.view_settings.view_transform = 'Standard'; R_.filepath = os.path.abspath(OUT); bpy.ops.render.render(write_still=True); sys.exit()
    note = vert('南朝四百八十寺，', 1000, 118, 25, C.DEEP, 500, 1.3) + vert('多少楼台。', 950, 118, 25, C.DEEP, 500, 1.3) if '--note' in ARG else ''
    if not REUSE: shoot(False).save(f'{T}/far_shot.png')
    C.compose(f'{T}/far_shot.png', f'''{labels()}<g {SER} font-weight="700" fill="{C.DEEP}" font-size="112" letter-spacing="4"><text x="72" y="226">江山多娇，</text><text x="72" y="360">去打一场。</text></g>
<text x="80" y="92" {SAN} font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">墨尔本公共网球场 · 第二期上线</text>{note}{C.logo(540, 1280, 150, on='light')}{credit(C.DEEP, .6)}''', OUT); sys.exit()

sun_only((6, 5.5, 4.3) if FIND else (6, 5.5, 5.2), 3.5, .62, SKY)               # 右前方来的晨光
S6.Z = S6.Z * (.8 if FIND else .55); land(); [fog(bpy.data.objects['land'].data.materials[0])]; ground()
court_mats = [img_mat(court_tex(i, c), .38, .35) for i, c in enumerate(HUE)]
M_NET = solid('F7F2E0', .8); t_ = M_NET.node_tree; next(n for n in t_.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Alpha'].default_value = .38
city(); old = set(bpy.data.objects); spire(); bridge()
if not FIND: arenas()
station(ST, math.radians(-30), 1.55)
for o in set(bpy.data.objects) - old: o.location.z += .068          # 站到近景地面上
forest() if FIND else trees()
for k, (x, y, a, L, c) in enumerate(POSE):
    g, zf = leaf(x, y, a, L, c, k, FIND)
    if k == 0: r = L * .042; bx_, by_ = g(L * .24, -L * .10); tennis(r, (bx_, by_, (.076 if FIND else .072 + L * .062) + r))
def boat(sx, sy, px):
    """一叶小舟：船头船尾微翘，一个人站着撑篙，背上一支球拍。"""
    p = spot(sx, sy); L = px / shot(*p)[2]; a = at(ARC[TREE.query(p)[1]])[1] + .12; c, s = math.cos(a), math.sin(a); g = lambda x, y: (p[0] + (x * c - y * s) * L, p[1] + (x * s + y * c) * L); z = .0715
    n = 24; xs = np.linspace(-.5, .5, n); w = .085 * (1 - (2 * np.abs(xs)) ** 2.6) + .004; up_ = .045 + .16 * np.abs(2 * xs) ** 3
    v = [(*g(x, sg * q), z + h * L) for sg in (-1, 1) for x, q, h in zip(xs, w, up_)] + [(*g(x, 0), z - .01 * L) for x in xs]
    o = mesh(v, [(i, i + 1, 2 * n + i + 1, 2 * n + i) for i in range(n - 1)] + [(n + i + 1, n + i, 2 * n + i, 2 * n + i + 1) for i in range(n - 1)], flat('3A2A20', .8), True); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = L * .014
    loft([(z + h * L, circ(g(-.18, 0), r_ * L, 14)) for h, r_ in ((.0, .05), (.16, .042), (.27, .046), (.31, .02))], flat('F6EFDC', .8, .1), True)
    loft([(z + h * L, circ(g(-.18, 0), r_ * L, 14)) for h, r_ in ((.30, .012), (.325, .032), (.355, .034), (.385, .012))], flat('3A2A20', .8), True); loft([(z + h * L, circ(g(-.18, 0), r_ * L, 20)) for h, r_ in ((.365, .085), (.375, .07), (.43, .004))], flat('D9A441', .8), True)
    A_, B_ = np.array([*g(-.44, .17), z - .02 * L]), np.array([*g(-.04, .02), z + .62 * L]); cu = bpy.data.curves.new('p', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = L * .007; sp = cu.splines.new('POLY'); sp.points.add(1); sp.points[0].co, sp.points[1].co = (*A_, 1), (*B_, 1); cu.materials.append(flat('3A2A20', .8)); sc.collection.objects.link(bpy.data.objects.new('p', cu))
if FIND: boat(610, 1120, 120)
camera(CAM, AT, LENS, SHIFT)
NOTE = vert('缘溪行，', 1000, 118, 25, C.DEEP, 500, 1.3) + vert('忽逢球场。', 950, 118, 25, C.DEEP, 500, 1.3) if FIND else ''
C.compose(shoot(False), f'''<g {SER} font-weight="700" fill="{C.DEEP}" font-size="112" letter-spacing="4"><text x="72" y="226">江山多娇，</text><text x="72" y="360">去打一场。</text></g>
<text x="80" y="92" {SAN} font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">墨尔本公共网球场 · 第二期上线</text>{NOTE}{C.logo(540, 1280, 150)}<g text-anchor="end" {SAN} font-size="10.5" fill="{C.DEEP}" opacity=".72"><text x="1048" y="1312">地图 © OpenStreetMap contributors</text><text x="1048" y="1328">地形 Terrain Tiles, © Geoscience Australia</text></g>''', OUT)
