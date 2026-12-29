"""「江山多娇，去打一场。」云深版：站在 Dandenong 山上往西远眺，山丘一重重没进晨雾，一座座球场浮出山头，天际线隐约在尽头（贾岛「只在此山中，云深不知处」）。
真实高程（起伏夸张）；城市位置真实、体量放大；球场放在真实小丘上，是示意。地形、地图署名必须留。
跑：python3 -B p10_云深.py gaze 输出.png 720 16"""
import sys
RAW = sys.argv[:]; sys.argv = ['p6', 'lib'] + RAW[2:]
import p6_江山图卷 as S6
from p6_江山图卷 import *
S6.G.KIND = 'gaze'; rg = np.random.default_rng(8); SKY = 'F6E7C6'
CAM, AT, LENS, SHIFT = np.array((41., -9.5, 9.6)), np.array((3., -1., .5)), 50, .155
f_ = (AT - CAM) / np.linalg.norm(AT - CAM); r_ = np.cross(f_, (0, 0, 1)); r_ /= np.linalg.norm(r_); u_ = np.cross(r_, f_); F = LENS / 36 * 1350
def shot(x, y, z): d = np.array((x, y, z)) - CAM; k = F / (d @ f_); return 540 + k * (d @ r_), 675 - k * (d @ u_) + SHIFT * 1350, k
# 地形：平原上的缓丘放大成一重重山头
base = np.clip(ndi.gaussian_filter(E_, 2.2) - 8, 0, None) / 1000
Z = 15 * base ** .92; gyy, gxx = np.mgrid[0:1200, 0:1200]; wx, wy = X0 + gxx / 1199 * (X1 - X0), Y1 - gyy / 1199 * (Y1 - Y0)
Z = np.minimum(Z, 3.2 + (Z - 3.2) * .35); Z[SEA] = 0; Z = ndi.gaussian_filter(Z, 1.3)
city_d = np.hypot(wx, wy); Z = Z * np.clip((city_d - 4) / 7, 0, 1)
zz = lambda x, y: float(Z[int(np.clip((Y1 - y) / (Y1 - Y0) * 1199, 0, 1199)), int(np.clip((x - X0) / (X1 - X0) * 1199, 0, 1199))])
# 球场：挑看得见的小丘顶，由近到远，近大远小
pk = (ndi.maximum_filter(Z, 13) == Z) & (Z > .35); cand = []
for j, i in zip(*np.where(pk)):
    x, y = wx[j, i], wy[j, i]; z = Z[j, i]
    if (np.array((x, y, z)) - CAM) @ f_ < 7 or np.hypot(x, y) < 9: continue
    sx, sy, k = shot(x, y, z)
    if not (70 < sx < 1010 and 640 < sy < 1185): continue
    t = np.linspace(.03, .97, 90)[:, None]; ray = CAM + (np.array((x, y, z + .1)) - CAM) * t
    if any(zz(a, b) > c for a, b, c in ray): continue
    cand.append((sy, sx, x, y, k))
cand.sort(reverse=True); PIC = []
for sy, sx, x, y, k in cand:
    px = 26 + 165 * np.clip((sy - 640) / 480, 0, 1) ** 1.35
    if all(np.hypot(sx - a, (sy - b) * 1.9) > (px + q) * .78 for a, b, q, *_ in PIC): PIC.append((sx, sy, px, x, y, px / k))
print('courts', len(PIC), [tuple(round(float(v), 1) for v in p) for p in PIC])
ANG = math.radians(68)
for *_, x, y, L in PIC:                              # 山头削平一小块
    h = zz(x, y); d = np.hypot(wx - x, wy - y); w = np.clip(1.9 - d / (L * .60), 0, 1); w = w * w * (3 - 2 * w); Z = Z * (1 - w) + (h - .02) * w
S6.Z = Z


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
    cd, ge, sx, nz = N('ShaderNodeCameraData'), N('ShaderNodeNewGeometry'), N('ShaderNodeSeparateXYZ'), N('ShaderNodeTexNoise'); L(ge.outputs['Position'], sx.inputs[0]); L(ge.outputs['Position'], nz.inputs['Vector']); nz.inputs['Scale'].default_value = .16; nz.inputs['Detail'].default_value = 4
    dist = cd.outputs['View Distance']; far = mp(dist, 12, 75, 0, .86, 'LINEAR')
    top = mt('ADD', mt('MULTIPLY', nz.outputs[0], 1.5), mp(dist, 9, 34, .15, .75)); low = mt('MULTIPLY', mp(mt('DIVIDE', sx.outputs[2], top), .15, 1, 1, 0), mp(dist, 7, 17, .25, .96))
    f = mt('MULTIPLY', mt('SUBTRACT', 1, mt('MULTIPLY', mt('SUBTRACT', 1, far), mt('SUBTRACT', 1, low))), k); lp = N('ShaderNodeLightPath'); f = mt('MULTIPLY', f, lp.outputs['Is Camera Ray'])
    e, mx = N('ShaderNodeEmission'), N('ShaderNodeMixShader'); e.inputs[0].default_value = lin(SKY); L(f, mx.inputs[0]); L(src, mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], out.inputs[0]); return m


def mesh(v, f, mat, smooth=False):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float, q)) for q in v], [], f); me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new('m', me); sc.collection.objects.link(o); return o


def loft(secs, mat, smooth=False):
    n = len(secs[0][1]); v = [(x, y, z) for z, p in secs for x, y in p]
    return mesh(v, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(secs) - 1) for i in range(n)] + [tuple(range(n))[::-1], tuple((len(secs) - 1) * n + i for i in range(n))], mat, smooth)


def shade():
    """石绿山头、石青山脊：按高度和坡向设色，存成整幅底图。"""
    rel_ = np.clip(Z / 3, 0, 1); n = lambda s, a: np.array(Image.fromarray((ndi.gaussian_filter(rg.normal(0, 1, (1200 // s, 1200 // s)), 2) * 7).astype(np.float32)).resize((1200, 1200), Image.BICUBIC)) * a
    mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]; q = np.clip(rel_ * 1.5 + n(12, .10), 0, 1)
    c = mix(hx('B4C396'), hx('55A07A'), np.clip(q * 2.4, 0, 1)); c = mix(c, hx('1F7560'), np.clip(q * 1.9 - .75, 0, 1)); c = mix(c, hx('1F5F6E'), np.clip(q * 2.2 - 1.35, 0, 1) * .45); c[SEA] = hx('4F9A9A')
    Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((3600, 3600), Image.BICUBIC).save(f'{T}/gaze.png')


def ground():
    shade(); m = 1500; xs, ys = np.linspace(X0, 42, m), np.linspace(-32, 32, m); gx, gy = np.meshgrid(xs, ys); z = ndi.map_coordinates(Z, [(Y1 - gy) / (Y1 - Y0) * 1199, (gx - X0) / (X1 - X0) * 1199], order=1)
    me = bpy.data.meshes.new('l'); i = np.arange(m * m).reshape(m, m); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); me.from_pydata(np.stack([gx, gy, z], -1).reshape(-1, 3).tolist(), [], f.tolist())
    uv = me.uv_layers.new(); co = np.stack([(gx - X0) / (X1 - X0), (gy - Y0) / (Y1 - Y0)], -1).reshape(-1, 2); uv.data.foreach_set('uv', co[f.reshape(-1)].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', [True] * len(f))
    mt = bpy.data.materials.new('g'); t, N, L = nodes(mt); o, b, im = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled'), N('ShaderNodeTexImage'); im.image = bpy.data.images.load(f'{T}/gaze.png'); b.inputs['Roughness'].default_value = .95; L(im.outputs[0], b.inputs[0]); L(b.outputs[0], o.inputs[0]); fog(mt); me.materials.append(mt); sc.collection.objects.link(bpy.data.objects.new('l', me))


circ = lambda x, y, r, n=24: [(x + r * math.cos(t), y + r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]
A_ = math.radians(21)
rect = lambda x, y, w, d, a=A_: [(x + p * math.cos(a) - q * math.sin(a), y + p * math.sin(a) + q * math.cos(a)) for p, q in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]
def city(S=5.2, V=12.5):
    """尽头的天际线：剪影一样的一组楼，Eureka 金顶、尖塔、两座带桅杆的塔认得出。"""
    a, b, g, w = [fog(solid(c, .8), q) for c, q in (('2F7C76', .80), ('5C9C8D', .86), ('D79A2E', .55), ('FBF3DE', .6))]; P = lambda lo, la: tuple(v * S for v in XY(lo, la)); H = lambda m: m / 1000 * V
    def tw(p, wd, z0, z1, m, d=None): loft([(z, rect(*p, wd * S, (d or wd) * S)) for z in (H(z0), H(z1))], m)
    def ms(p, z0, z1, m, r=.006): loft([(H(z0), circ(*p, r * S, 8)), (H(z1), circ(*p, r * S * .3, 8))], m)
    e = P(144.9645, -37.8216); tw(e, .085, 0, 238, a, .07); tw(e, .078, 238, 270, g, .06); tw(e, .05, 270, 297, g)
    q = P(144.9630, -37.8241); loft([(H(z), circ(*q, .040 * S * s)) for z, s in ((0, 1), (270, 1), (300, .88), (319, .6))], a, True); loft([(H(z), circ(*q, .040 * S * s)) for z, s in ((205, 1), (212, 1.4), (226, 1.4), (234, 1))], g)
    for (lo, la), h in (((144.9692, -37.8139), 265), ((144.9707, -37.8152), 260)):
        q = P(lo, la); tw(q, .07, 0, h * .7, a); tw(q, .05, h * .7, h * .84, a); ms(q, h * .8, h * 1.08, g, .012)
    q = P(144.9578, -37.8190); tw(q, .065, 0, 251, a); ms(q, 250, 275, a); q = P(144.9540, -37.8153); tw(q, .06, 0, 224, a); ms(q, 224, 254, a); tw(P(144.9628, -37.8097), .07, 0, 271, a); tw(P(144.9602, -37.8240), .06, 0, 254, a)
    q = P(144.9687, -37.8235); loft([(H(z), circ(*q, r * S)) for z, r in ((0, .08), (25, .045), (60, .024), (110, .012), (215, .002))], w, True)
    for bu in range(9):
        for bv in range(5):
            for _ in range(3):
                u, v = bu * .2 + rg.uniform(0, .17), bv * .2 + rg.uniform(0, .17); x, y = -.65 + u * math.cos(A_) - v * math.sin(A_), -.75 + u * math.sin(A_) + v * math.cos(A_); c = math.exp(-((bu - 4) / 3.2) ** 2 - ((bv - 1.8) / 2.4) ** 2); tw((x * S, y * S), rg.uniform(.045, .07), 0, 30 + 165 * c * rg.beta(1.7, 2), a if rg.random() < .4 else b)
    for _ in range(26): tw((rg.uniform(-.8, .5) * S, rg.uniform(-1.5, -.85) * S), rg.uniform(.04, .06), 0, rg.uniform(40, 150), b)


def court_tex(col, f):
    k = 60; w, h = int(31 * k), int(16.5 * k); im = Image.new('RGB', (w, h), tuple(int(v) for v in hx(col) * .82)); D = ImageDraw.Draw(im); X, Y = (lambda x: w / 2 + x * k), (lambda y: h / 2 + y * k); L, W, s, v = 11.885, 5.485, 4.115, 6.4
    D.rectangle([X(-L), Y(-W), X(L), Y(W)], fill=tuple(int(v) for v in hx(col))); ln = lambda a, b, c, d: D.line([X(a), Y(b), X(c), Y(d)], fill=(255, 250, 236), width=22)
    for q in (-1, 1): ln(-L, q * W, L, q * W); ln(-L, q * s, L, q * s); ln(q * L, -W, q * L, W); ln(q * v, -s, q * v, s)
    ln(-v, 0, v, 0); im.save(f); return f


def courts():
    im = bpy.data.images.load(court_tex('C4512F', f'{T}/gc.png')); m = bpy.data.materials.new('c'); t, N, K = nodes(m); o, b, tx = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled'), N('ShaderNodeTexImage'); tx.image = im; b.inputs['Roughness'].default_value = .8; K(tx.outputs[0], b.inputs[0]); K(tx.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .12; K(b.outputs[0], o.inputs[0]); fog(m, .62)
    side, post = fog(solid('8E3A25', .8), .62), fog(solid('FBF3DE', .7, emit=.1), .6); tree = [fog(solid(c, .95)) for c in ('1F6354', '2F7F66', '5B9A74')]; balls = []
    for q in tree:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1); o = bpy.context.object; c = np.array([p.co for p in o.data.vertices]); D = rg.normal(0, 1, (16, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; c *= (.8 + .22 * np.exp(9 * (c @ D.T - 1)).max(1))[:, None]; c[:, 2] += .6; o.data.vertices.foreach_set('co', c.astype(np.float32).ravel()); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.materials.append(q); balls.append(o.data); bpy.data.objects.remove(o)
    ca, sa = math.cos(ANG), math.sin(ANG)
    for n, (*_, x, y, L) in enumerate(PIC):
        z = zz(x, y) + .05; W = L * .53; g = lambda a, b: (x + a * ca - b * sa, y + a * sa + b * ca); cr = [g(p * L / 2, q * W / 2) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        loft([(z - .3, cr), (z, cr)], side); o = mesh([(*p, z + .004) for p in cr], [(0, 1, 2, 3)], m); uv = o.data.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
        nt = [g(-.004 * L, -W * .37), g(.004 * L, -W * .37), g(.004 * L, W * .37), g(-.004 * L, W * .37)]; loft([(z, nt), (z + L * .036, nt)], post)
        if n == 0: tennis(L * .032, (*g(L * .26, W * .1), z + L * .034))
        for _i in range(46):                         # 山头的树，绕着球场，前面稀后面密
            t = rg.uniform(0, 2 * math.pi); q = rg.uniform(1.12, 1.9); a, b_ = math.cos(t) * L * .5 * q, math.sin(t) * W * .62 * q
            if abs(a) < L * .56 and abs(b_) < W * .6: continue
            X, Y = g(a, b_); front = (np.array((X, Y)) - (x, y)) @ f_[:2] < 0
            if front and rg.random() < .6: continue
            r = L * rg.uniform(.035, .065); o = bpy.data.objects.new('t', balls[rg.integers(3)]); sc.collection.objects.link(o); o.location = (X, Y, zz(X, Y) - .02); o.scale = (r, r, r * rg.uniform(1, 1.7)); o.rotation_euler = (0, 0, t)


sun_only((-1, 9, 6.2), 4.1, .72, SKY); ground(); city(); courts()
camera(CAM, AT, LENS, (0, SHIFT))
note = vert('只在此山中，', 1000, 118, 25, C.DEEP, 500, 1.3) + vert('云深不知处。', 950, 118, 25, C.DEEP, 500, 1.3)
C.compose(shoot(False), f'''<g {SER} font-weight="700" fill="{C.DEEP}" font-size="112" letter-spacing="4"><text x="72" y="226">江山多娇，</text><text x="72" y="360">去打一场。</text></g>
<text x="80" y="92" {SAN} font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">墨尔本公共网球场 · 第二期上线</text>{note}{C.logo(540, 1280, 150)}<text x="1048" y="1330" text-anchor="end" {SAN} font-size="10" fill="#F8EBD1" opacity=".75">地形 Terrain Tiles, © Geoscience Australia</text>''', OUT)
