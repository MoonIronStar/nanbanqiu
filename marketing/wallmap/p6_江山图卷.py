"""「墨尔本公共网球场 · 第二期上线」青绿山水图卷：真实地图 + 真实地形画成一卷江山，玻璃球场立在画里。
  vista 站在海湾上空往东看，Yarra 引到 Dandenong 山   scroll 一卷展开的画   plan 俯视整幅地图
地图 © OpenStreetMap contributors；地形 Terrain Tiles（含 © Commonwealth of Australia, Geoscience Australia）——画面角落必须留。
球场位置取自正式站 /api/map/court（55 处）；太挤的互相推开一点，画面是示意。
跑：python3 p6_江山图卷.py vista 输出.png [宽] [采样]"""
import io, json, math, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
ARG = sys.argv[:]; sys.argv = ['p5', 'lib'] + ARG[2:]
import p5_玻璃球场 as G
from p5_玻璃球场 import *
from PIL import ImageDraw
from scipy import ndimage as ndi
KIND = G.KIND = ARG[1]; T = '/tmp/twm'; os.makedirs(T, exist_ok=True)
SRC = os.path.join(HERE, '素材')                     # 重建要用的原始数据都在仓库里（#2149）：同一份数据才复原得出同一座城
LO0, LO1, LA0, LA1 = 144.42, 145.78, -38.42, -37.34
KX, KY = 111.32 * math.cos(math.radians(-37.814)), 110.57
XY = lambda lo, la: ((lo - 144.9625) * KX, (la + 37.814) * KY)      # 公里，原点 CBD
(X0, Y0), (X1, Y1) = XY(LO0, LA0), XY(LO1, LA1)
PK = 44; TWd, THt = int((X1 - X0) * PK), int((Y1 - Y0) * PK)
hx = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def get(u, f, src):
    """优先用仓库里的 src（每次覆盖缓存，免得读到旧的）；没有才联网取。"""
    if os.path.exists(src): shutil.copyfile(src, f)
    elif not os.path.exists(f): subprocess.run(['curl', '-sSf', '-m', '40', '-o', f, u], check=True)
    return f


def dem(z=10):
    n = 2 ** z; tx = lambda lo: (lo + 180) / 360 * n
    ty = lambda la: (1 - np.arcsinh(np.tan(np.radians(la))) / math.pi) / 2 * n
    xs, ys = range(int(tx(LO0)), int(tx(LO1)) + 1), range(int(ty(LA1)), int(ty(LA0)) + 1)
    job = lambda p: (p, np.asarray(Image.open(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{p[0]}/{p[1]}.png', f'{T}/e_{z}_{p[0]}_{p[1]}.png', f'{SRC}/地形/e_{z}_{p[0]}_{p[1]}.png')).convert('RGB')).astype(np.float32))
    big = np.zeros((len(ys) * 256, len(xs) * 256), np.float32)
    with ThreadPoolExecutor(8) as ex:
        for (x, y), a in ex.map(job, [(x, y) for x in xs for y in ys]):
            j, i = (y - ys[0]) * 256, (x - xs[0]) * 256; big[j:j + 256, i:i + 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    lo, la = np.linspace(LO0, LO1, 1200), np.linspace(LA1, LA0, 1200)
    gx, gy = np.meshgrid((tx(lo) - xs[0]) * 256, (ty(la) - ys[0]) * 256)
    return ndi.map_coordinates(big, [gy, gx], order=1)


E_ = dem()                                           # 行 0 = 北
SEA = ndi.gaussian_filter((E_ <= .6).astype(np.float32), 1) > .5
lab, n = ndi.label(SEA); sz = ndi.sum(SEA, lab, range(1, n + 1)); SEA = np.isin(lab, 1 + np.where(np.array(sz) > 3000)[0])
rel = np.clip(ndi.gaussian_filter(E_, 1.6) - 45, 0, None) / 1000
Z = 8.5 * rel ** 1.05; Z[SEA] = 0; Z = ndi.gaussian_filter(Z, .8)


def zat(x, y): return float(Z[int(np.clip((Y1 - y) / (Y1 - Y0) * 1199, 0, 1199)), int(np.clip((x - X0) / (X1 - X0) * 1199, 0, 1199))])


def painting():
    """青绿设色：绢底 → 石绿山腰 → 石青山头；水面细波纹；路是泥金细线。"""
    rg = np.random.default_rng(5); up = lambda a: np.array(Image.fromarray(a.astype(np.float32)).resize((TWd, THt), Image.BICUBIC))
    z = up(Z); sea = np.clip(up(ndi.gaussian_filter(SEA.astype(np.float32), .8)) * 3 - 1, 0, 1)[..., None]
    mix = lambda a, b, t: a * (1 - t) + b * t
    st = lambda v, a, b: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1))[..., None]
    wash = up(ndi.gaussian_filter(rg.normal(0, 1, (THt // 20, TWd // 20)), 5) * 9)
    c = mix(hx('B9B684'), hx('7FA57C'), np.clip(.5 + wash * .3, 0, 1)[..., None])          # 平原：赭绿薄染
    c = mix(c, hx('2F8464'), st(z + wash * .12, .25, 1.3)); c = mix(c, hx('1F5C86'), st(z + wash * .3, 1.7, 3.9))
    gy, gx = np.gradient(z * PK); c = c * np.clip(1 - (gx * .5 + gy * -.35) * .55, .62, 1.28)[..., None]          # 山体晕染
    d = json.load(open(os.path.join(os.path.dirname(HERE), 'digest', 'osm_melb.json')))
    P = lambda line: [((XY(a, b)[0] - X0) * PK, (Y1 - XY(a, b)[1]) * PK) for a, b in line]
    pk = Image.new('L', (TWd, THt)); dp = ImageDraw.Draw(pk); wt = Image.new('L', (TWd, THt)); dw = ImageDraw.Draw(wt)
    for k in ('park', 'wood', 'grass'):
        for poly in d[k]:
            if len(poly[0]) > 2: dp.polygon(P(poly[0]), fill=255)
    for poly in d['water']:
        if len(poly[0]) > 2: dw.polygon(P(poly[0]), fill=255)
    for l in d['river']:
        if len(l) > 1: dw.line(P(l), fill=255, width=17, joint='curve')
    A = lambda im, s=.8: ndi.gaussian_filter(np.asarray(im).astype(np.float32) / 255, s)[..., None]
    c = mix(c, hx('3F9272'), A(pk) * .8)
    yy, xx = np.mgrid[0:THt, 0:TWd].astype(np.float32)
    wob = up(ndi.gaussian_filter(rg.normal(0, 1, (THt // 30, TWd // 30)), 2) * 60)
    rip = np.clip((np.sin((yy + wob + 5 * np.sin(xx / 21)) / 3.6) - .72) * 3, 0, 1)[..., None]
    shore = np.exp(-ndi.distance_transform_edt(sea[..., 0] > .5) / 60)[..., None]
    w = mix(mix(hx('1D5A6E'), hx('6FA7A0'), shore * .8), hx('D9CE9E'), rip * .34)
    c = mix(c, w, sea); c = mix(c, hx('2A6E80'), A(wt))
    rd = Image.new('L', (TWd, THt)); dr = ImageDraw.Draw(rd)
    for k, wd in dict(r=1, s=2, p=3, t=4, m=6).items():
        for l in d[k]:
            if len(l) > 1: dr.line(P(l), fill=150 if k == 'r' else 255, width=wd, joint='curve')
    c = mix(c, hx('F1E3B8'), np.clip(A(rd, .5), 0, 1) * .9)
    silk = 1 + .03 * np.sin(xx * 2.1) * np.sin(yy * 2.1) + ndi.gaussian_filter(rg.normal(0, 1, (THt, TWd)).astype(np.float32), .7) * .06     # 绢纹
    c = np.clip(c * silk[..., None], 0, 255).astype(np.uint8); Image.fromarray(c).save(f'{T}/shanshui.png'); return c


if not os.path.exists(f'{T}/shanshui.png') or '--tex' in ARG: painting()


def land(clip=None, edge=0):
    """真实地形网格；clip=(x0,x1,y0,y1) 只留画心一条。"""
    ax0, ax1, ay0, ay1 = clip or (X0, X1, Y0, Y1); m = 760
    xs, ys = np.linspace(ax0, ax1, m), np.linspace(ay0, ay1, m); gx, gy = np.meshgrid(xs, ys)
    z = ndi.map_coordinates(Z, [(Y1 - gy) / (Y1 - Y0) * 1199, (gx - X0) / (X1 - X0) * 1199], order=1)
    if edge: z = z * np.clip(np.minimum(np.minimum(gy - ay0, ay1 - gy), np.minimum(gx - ax0, ax1 - gx)) / edge, 0, 1)
    me = bpy.data.meshes.new('land'); i = np.arange(m * m).reshape(m, m)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me.from_pydata(np.stack([gx, gy, z + .06], -1).reshape(-1, 3).tolist(), [], f.tolist())
    uv = me.uv_layers.new(); co = np.stack([(gx - X0) / (X1 - X0), (gy - Y0) / (Y1 - Y0)], -1).reshape(-1, 2)
    uv.data.foreach_set('uv', co[f.reshape(-1)].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(f))
    mt = bpy.data.materials.new('p'); t, N, L = nodes(mt); o, b, im = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled'), N('ShaderNodeTexImage')
    im.image = bpy.data.images.load(f'{T}/shanshui.png'); b.inputs['Roughness'].default_value = .85; b.inputs['Specular IOR Level'].default_value = .2
    L(im.outputs[0], b.inputs['Base Color']); L(b.outputs[0], o.inputs[0]); me.materials.append(mt)
    ob = bpy.data.objects.new('land', me); sc.collection.objects.link(ob)


def places(gap, keep=lambda x, y: True):
    d = json.load(open(get('https://www.nanbanqiu.app/api/map/court', f'{T}/court.json', f'{SRC}/球场位置_1229.json'))); ps = d.get('places') or d['data']['places']
    p = np.array([XY(float(q['lng']), float(q['lat'])) for q in ps]); p = p[[keep(*q) for q in p]]
    for _ in range(300):                               # 互相推开，免得叠成一团
        v = p[:, None] - p[None]; r = np.hypot(v[..., 0], v[..., 1]) + np.eye(len(p)) * 99
        p = p + (v / r[..., None] * np.clip(gap - r, 0, None)[..., None] * .25).sum(1)
    return p


TONES = (('3C9A70', '2FA374'), ('E3AE57', 'F2B445'), ('A9D3BC', '8FD0AE'), ('3C9A70', '2FA374'), ('C8674A', 'DE6A48'))


def steles(P, L, yaw, tilt=0):
    for i, (x, y) in enumerate(sorted(P.tolist())):
        c, s = TONES[i % 5]; m = L * .07
        pane(L, L * .07, c, (x, y, zat(x, y) + (L / 2 + m) * math.cos(math.radians(tilt)) - .05), (R90, 0, math.radians(yaw)), margin=m, shadow=s, lw=.02)


def tiles(P, L, yaw, up=.5):
    """平放的小玻璃球场，微微浮起，朝向统一。"""
    for i, (x, y) in enumerate(sorted(P.tolist())):
        c, s = TONES[i % 5]; m = L * .09
        pane(L, L * .06, c, (x, y, zat(x, y) + up), (0, 0, math.radians(yaw)), margin=m, shadow=s, lw=.026)


def hero(x, y, L, yaw, h=.055):
    m = L * .06; pane(L, L * h, '5FBF90', (x, y, zat(x, y) + L / 2 + m), (R90, 0, math.radians(yaw)), margin=m, shadow='2FA374', lw=.0115)


def sun_only(sun, power, world, sky='F3E3C2'):
    w = bpy.data.worlds.new('w'); sc.world = w; t, N, L = nodes(w)
    o, mx, a, b, lp = N('ShaderNodeOutputWorld'), N('ShaderNodeMixShader'), N('ShaderNodeBackground'), N('ShaderNodeBackground'), N('ShaderNodeLightPath')
    a.inputs[0].default_value = lin('FFF3DC'); a.inputs[1].default_value = world; b.inputs[0].default_value = lin(sky); b.inputs[1].default_value = 1
    L(lp.outputs['Is Camera Ray'], mx.inputs[0]); L(a.outputs[0], mx.inputs[1]); L(b.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0])
    light('SUN', sun, (0, 0, 0), power, .012, 'FFF0D8')


SER, SAN = f'font-family={C.SERIF!r}', f'font-family={C.SANS!r}'
vert = lambda s, x, y, size, fill, w=700, k=1.1: f'<g {SER} font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="middle">' + ''.join(f'<text x="{x}" y="{y + size * (.88 + k * i):.0f}">{c}</text>' for i, c in enumerate(s)) + '</g>'
seal = lambda x, y, s='卷二', w=46: f'<rect x="{x}" y="{y}" width="{w}" height="{w * 1.75:.0f}" rx="4" fill="#B23A2A"/>' + vert(s, x + w / 2, y + 6, w * .66, '#F8EBD1', k=1.08)
credit = lambda fill, op=.6: f'<text x="1044" y="1330" text-anchor="end" {SAN} font-size="10" fill="{fill}" opacity="{op}">地图 © OpenStreetMap contributors · 地形 Terrain Tiles, © Geoscience Australia</text>'

if KIND == 'vista':
    sun_only((12, 9, 10.5), 3.4, .5); land()
    hero(-7.4, -1.1, 7.4, -62); far = places(1.5); steles(far[np.hypot(far[:, 0] + 12, far[:, 1] + 1) > 9], 1.35, -72)
    camera((-35, -17, 17.5), (12, -1.2, 0), 42, (0, .165))
    C.compose(shoot(False), f'''<g {SER} font-weight="700" fill="{C.DEEP}" font-size="112" letter-spacing="4"><text x="72" y="226">江山多娇，</text><text x="72" y="360">去打一场。</text></g>
<text x="80" y="92" {SAN} font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">墨尔本公共网球场 · 第二期上线</text>{C.logo(540, 1280, 150)}{credit('#F8EBD1')}''', OUT)

if KIND == 'scroll':
    stage((13, 12, 15), .42, 3.5)
    a, b, c, d = -23, 47, -17, 13; land((a, b, c, d), 1.2)
    silk = solid('E9D6AE', .8, bump=.1, scale=3); brocade = solid('1F4F45', .7, bump=.15, scale=5); wood = solid('5A2E1C', .35)
    box((b - a + 5, d - c + 5, .06), ((a + b) / 2, (c + d) / 2, .0), silk, .02); box((b - a + 9, d - c + 7.4, .05), ((a + b) / 2, (c + d) / 2, -.02), brocade, .02)
    for x, r in ((a - 4.6, 1.5), (b + 4.6, 2.3)):       # 两头的卷轴
        for q, ln, mt in ((r, d - c + 7.4, brocade), (r * .55, d - c + 11, wood)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=q, depth=ln, location=(x, (c + d) / 2, r), rotation=(R90, 0, 0)); o = bpy.context.object; o.data.materials.append(mt)
            bv = o.modifiers.new('r', 'BEVEL'); bv.width = .12; bv.segments = 4; bv.limit_method = 'ANGLE'
            for f in o.data.polygons: f.use_smooth = len(f.vertices) == 4
    P = places(1.9, lambda x, y: a + 2 < x < b - 2 and c + 2 < y < d - 2)
    steles(P[np.hypot((P[:, 0] + 7) / 1.5, P[:, 1] - 1) > 5], 1.9, -72); hero(-1.5, 3.2, 8.8, -72)      # 主角和它的光影里不放小牌
    camera((-58, -31, 58), (9.5, -2.6, 0), 56, (0, .10))
    C.compose(shoot(), f'''{vert('墨尔本球场图', 196, 72, 82, C.DEEP)}{vert('公共网球场第二期上线', 112, 76, 24, C.GREEN, 500, 1.28)}{seal(90, 410, w=44)}{C.logo(930, 1274, 140, on='light')}{credit(C.DEEP, .45).replace('x="1044"', 'x="1000"')}''', OUT)

if KIND == 'plan':
    sun_only((9, 9, 9.5), 3.6, .45); land()
    P = places(3.0); tiles(P[P[:, 1] < 29], 2.55, -24, .9)
    camera((-3, -26, 128), (3.5, 1.5, 0), 62)
    C.compose(shoot(False), f'''<defs><linearGradient id="tp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3E3C2"/><stop offset=".55" stop-color="#F3E3C2" stop-opacity=".82"/><stop offset="1" stop-color="#F3E3C2" stop-opacity="0"/></linearGradient></defs><rect width="1080" height="470" fill="url(#tp)"/>
<text x="80" y="92" {SAN} font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">墨尔本公共网球场 · 第二期上线</text>
<g {SER} font-weight="700" fill="{C.DEEP}" font-size="100" letter-spacing="3"><text x="74" y="212">山河之间，</text><text x="74" y="334">有片球场。</text></g>{C.logo(540, 1280, 150)}{credit('#F8EBD1')}''', OUT)
