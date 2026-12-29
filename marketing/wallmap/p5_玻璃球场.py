"""「墨尔本公共网球场 · 第二期上线」玻璃球场（Blender Cycles 光线追踪；没用地图，不需要 OSM 署名）。
口味：美术馆的铸玻璃，颜色收敛、大留白；斑斓来自透光和叠色。彩虹果冻 / 冰棍版 12-29 被否（「可爱的女生果冻色」）。
  light 一片玻璃球场，影子是一片光做的球场   row 几片依次立着，颜色叠在一起   plan 俯视叠片
跑：pip install bpy resvg_py scipy numpy pillow；python3 p5_玻璃球场.py light 输出.png [宽=810] [采样=64]"""
import math, os, random, sys
import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import compose as C
KIND, OUT = sys.argv[1], sys.argv[2]
RW = int(sys.argv[3]) if len(sys.argv) > 3 else 810
SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 64
PAPER = np.array([0xF8, 0xEB, 0xD1], np.float32)
lin = lambda h: tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)
PINE, JADE, AMBER, LAKE, OCHRE = '2E8A62', 'A9D3BC', 'E3AE57', '4F8FB0', 'C8674A'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def nodes(m):
    m.use_nodes = True; t = m.node_tree; t.nodes.clear(); return t, t.nodes.new, t.links.new


def glass(col, rough=.06, ior=1.22, shadow=None):
    """铸玻璃：透射 + 清漆高光；影子是带颜色的光（shadow = 影子颜色，默认同色）。"""
    m = bpy.data.materials.new('glass'); t, N, L = nodes(m)
    out, mix, tr, pr, lp = N('ShaderNodeOutputMaterial'), N('ShaderNodeMixShader'), N('ShaderNodeBsdfTransparent'), N('ShaderNodeBsdfPrincipled'), N('ShaderNodeLightPath')
    for k, v in {'Transmission Weight': 1, 'Roughness': rough, 'IOR': ior, 'Coat Weight': .6, 'Coat Roughness': .02}.items(): pr.inputs[k].default_value = v
    pr.inputs['Base Color'].default_value = lin(col); tr.inputs['Color'].default_value = lin(shadow or col)
    L(lp.outputs['Is Shadow Ray'], mix.inputs[0]); L(pr.outputs[0], mix.inputs[1]); L(tr.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
    return m


def etched():
    """线 = 喷砂的白：看上去是白线，光能穿过去，所以影子里的线是亮的。"""
    m = solid('FFFDF6', .5, emit=.1); t = m.node_tree; out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); pr = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    mix, tr, lp = t.nodes.new('ShaderNodeMixShader'), t.nodes.new('ShaderNodeBsdfTransparent'), t.nodes.new('ShaderNodeLightPath')
    t.links.new(lp.outputs['Is Shadow Ray'], mix.inputs[0]); t.links.new(pr.outputs[0], mix.inputs[1]); t.links.new(tr.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], out.inputs[0])
    return m


def solid(col, rough=.5, bump=0, scale=60, emit=0):
    m = bpy.data.materials.new('solid'); t, N, L = nodes(m)
    out, pr = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled')
    pr.inputs['Base Color'].default_value = lin(col); pr.inputs['Roughness'].default_value = rough
    pr.inputs['Emission Color'].default_value = lin(col); pr.inputs['Emission Strength'].default_value = emit
    if bump:
        nz, bp = N('ShaderNodeTexNoise'), N('ShaderNodeBump'); nz.inputs['Scale'].default_value = scale
        bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .02
        L(nz.outputs[0], bp.inputs['Height']); L(bp.outputs[0], pr.inputs['Normal'])
    L(pr.outputs[0], out.inputs[0]); return m


def box(size, loc, mat, r=.0, parent=None, seg=6):
    x, y, z = [v / 2 for v in size]
    me = bpy.data.meshes.new('b')
    me.from_pydata([(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], [],
                   [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    o = bpy.data.objects.new('b', me); sc.collection.objects.link(o); o.location = loc; me.materials.append(mat)
    if r:
        b = o.modifiers.new('r', 'BEVEL'); b.width = r; b.segments = seg
        for p in me.polygons: p.use_smooth = True
    if parent: o.parent = parent
    return o


WHITE = etched()


def pane(L, h, col, loc=(0, 0, 0), rot=(0, 0, 0), margin=.42, lw=.0105, rough=.06, shadow=None, ior=1.22):
    """一片玻璃球场（长边沿本地 Y，厚度沿 Z）。线嵌穿玻璃：线的位置是实心白条，两面都看得见。"""
    W = L * 10.97 / 23.77; bw, bl = W + 2 * margin, L + 2 * margin
    p = bpy.data.objects.new('pane', None); sc.collection.objects.link(p); p.location = loc; p.rotation_euler = rot
    m = glass(col, rough, ior, shadow); w, al, sv = lw * L, W * 1.372 / 10.97, L * 6.4 / 23.77
    box((bw, bl, h), (0, 0, 0), m, min(.05, h * .25), p, 5)
    # 影子里要有亮线：玻璃投影时按本地坐标把线的位置放行（材质里算）
    t = m.node_tree; N, K = t.nodes.new, t.links.new
    tc, sp = N('ShaderNodeTexCoord'), N('ShaderNodeSeparateXYZ'); K(tc.outputs['Object'], sp.inputs[0])

    def mt(op, a, b=None):
        n = N('ShaderNodeMath'); n.operation = op
        for q, v in zip(n.inputs, (a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): q.default_value = v
            else: K(v, q)
        return n.outputs[0]
    ax, ay = mt('ABSOLUTE', sp.outputs[0]), mt('ABSOLUTE', sp.outputs[1])
    seg = lambda u, c, v, lim: mt('MULTIPLY', mt('LESS_THAN', mt('ABSOLUTE', mt('SUBTRACT', u, c)), w / 2), mt('LESS_THAN', v, lim))
    on = 0.
    for q in (seg(ax, W / 2, ay, L / 2 + w / 2), seg(ax, W / 2 - al, ay, L / 2), seg(ay, L / 2, ax, W / 2), seg(ay, sv, ax, W / 2 - al), seg(ax, 0., ay, sv), seg(ay, 0., ax, W / 2 + margin * .55)): on = mt('MAXIMUM', on, q)
    on = mt('MAXIMUM', on, N('ShaderNodeNewGeometry').outputs['Backfacing'])
    tr = next(n for n in t.nodes if n.type == 'BSDF_TRANSPARENT'); mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'
    K(on, mx.inputs[0]); mx.inputs[6].default_value = lin(shadow or col); mx.inputs[7].default_value = (1, 1, 1, 1); K(mx.outputs[2], tr.inputs['Color'])
    for z in (h / 2 + .004, -h / 2 - .004):
        ln = lambda sx, sy, x, y: box((sx, sy, .008), (x, y, z), WHITE, 0, p)
        for k in (-1, 1):
            ln(w, L + w, k * W / 2, 0); ln(W, w, 0, k * L / 2); ln(w, L, k * (W / 2 - al), 0); ln(W - 2 * al, w, 0, k * sv)
        ln(w, 2 * sv, 0, 0); ln(W + margin * 1.1, w, 0, 0)
    return p


def tennis(r, loc, rot=(.5, .3, .4)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r, location=loc)
    o = bpy.context.object; o.data.materials.append(solid('CDEB3A', .95, bump=.55, scale=26, emit=.06))
    for p in o.data.polygons: p.use_smooth = True
    cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r * .045; sp = cu.splines.new('POLY'); n = 160
    sp.points.add(n - 1); sp.use_cyclic_u = True
    for i in range(n):
        a = i / n * 2 * math.pi
        sp.points[i].co = [r * v for v in (.75 * math.cos(a) + .25 * math.cos(3 * a), .75 * math.sin(a) - .25 * math.sin(3 * a), .866 * math.sin(2 * a))] + [1]
    c = bpy.data.objects.new('s', cu); sc.collection.objects.link(c); cu.materials.append(solid('F7FBE8', .8)); c.parent = o
    o.rotation_euler = rot; return o


def camera(loc, at, lens, shift=(0, 0)):
    cd = bpy.data.cameras.new('c'); cd.lens = lens; cd.shift_x, cd.shift_y = shift
    c = bpy.data.objects.new('c', cd); sc.collection.objects.link(c); c.location = loc
    c.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = c


def light(kind, loc, at, energy, size, col='FFFFFF'):
    ld = bpy.data.lights.new('l', kind); ld.energy = energy; ld.color = lin(col)[:3]
    if kind == 'SUN': ld.angle = size
    else: ld.size = size
    o = bpy.data.objects.new('l', ld); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


def stage(sun=(-5, 6, 6), world=.55, power=3.2, soft=.014):
    w = bpy.data.worlds.new('w'); sc.world = w; t, N, L = nodes(w)
    o, b = N('ShaderNodeOutputWorld'), N('ShaderNodeBackground'); b.inputs[0].default_value = lin('FFF6E6'); b.inputs[1].default_value = world; L(b.outputs[0], o.inputs[0])
    box((400, 400, .1), (0, 0, -.05), solid('F6E8CD', .9))
    light('SUN', sun, (0, 0, 0), power, soft, 'FFF1DC')


def shoot(ref_on=True):
    sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
    cy.max_bounces = 14; cy.transmission_bounces = 12; cy.transparent_max_bounces = 24; cy.caustics_refractive = cy.caustics_reflective = False
    cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03
    sc.render.resolution_x, sc.render.resolution_y = RW, RW * 5 // 4
    sc.view_settings.view_transform = 'Standard'
    f = f'/tmp/twm/{KIND}_raw.png'; sc.render.filepath = f; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
    im = np.asarray(Image.open(f).convert('RGB').resize((2160, 2700), Image.LANCZOS)).astype(np.float32)
    ref = np.median(im[60:260, 60:2100].reshape(-1, 3), 0) if ref_on else PAPER; im = im * (PAPER / ref)          # 顶部留白对齐到海报奶油底
    g = np.random.default_rng(3).normal(0, 1, im.shape[:2]).astype(np.float32)
    return Image.fromarray(np.clip(im * (1 + g * .022)[..., None], 0, 255).astype(np.uint8))


def text(bg, title, x=84, y=252, anchor='start', size=108):
    t = ''.join(f'<text x="{x - 6 if anchor == "start" else x}" y="{y + size * 1.19 * i:.0f}" font-size="{size}" letter-spacing="2">{s}</text>' for i, s in enumerate(title))
    yb = y + size * 1.19 * (len(title) - 1)
    C.compose(bg, f'''<g text-anchor="{anchor}"><g font-family={C.SANS!r}><text x="{x}" y="{y - size - 16:.0f}" font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">墨尔本公共网球场 · 第二期上线</text></g>
<g font-family={C.SERIF!r} font-weight="700" fill="{C.DEEP}">{t}</g></g>
{C.logo(540, 1284, 150, on='light')}''', OUT)


R90 = math.radians(90)
if KIND == 'light':
    stage((3.6, 7.2, 5.9), .3, 3.6)
    light('AREA', (-9, -6, 9), (0, 0, 3), 260, 4)
    L = 6.5; m = .4
    pane(L, .42, '3C9A70', (1.95, .9, L / 2 + m), (R90, 0, math.radians(-14)), margin=m, shadow='2FA374')
    tennis(.3, (-2.35, -4.6, .3))
    camera((0, -25, 13.2), (0, -.55, 2.5), 53)
    text(shoot(), ['天亮了，', '去打球。'])

if KIND == 'row':
    stage((-4.6, 6.2, 6.4), .3, 3.6)
    light('AREA', (-9, -8, 10), (0, 0, 3), 300, 4)
    L = 5.2; m = .32
    for i, (c, sh) in enumerate(((LAKE, '4A9CC8'), (JADE, '8FD0AE'), ('3C9A70', '2FA374'), (AMBER, 'F2B445'), (OCHRE, 'DE6A48'))):
        pane(L, .24, c, (2.2 - i * 1.18, 3.3 - i * 1.5, L / 2 + m), (R90, 0, math.radians(-24)), margin=m, shadow=sh)
    tennis(.27, (3.1, -4.1, .27))
    camera((0, -25, 13.4), (.15, -.2, 2.75), 52)
    text(shoot(), ['又多了', '好几片。'])

if KIND == 'plan':
    stage((-5, 6, 9), .4, 3.4, .02)
    light('AREA', (-7, 8, 12), (0, 0, 0), 420, 5)
    G = (('8CCBAA', '6FC79B'), ('F0CB86', 'F2BE62'), ('9CC7DC', '7CBCDC'), ('E9A78F', 'E98F72'))
    for (x, y, a, z), (c, sh) in zip(((-1.95, -1.05, 0, .2), (1.05, -.1, 90, .7), (2.0, -3.1, 0, 1.2), (-1.0, -4.05, 90, 1.7)), G):   # 风车形，四片首尾相叠
        pane(5.6, .15, c, (x, y, z), (0, 0, math.radians(a)), margin=.34, lw=.0095, shadow=sh, rough=.03, ior=1.12)
    tennis(.3, (3.2, 3.0, .3))
    camera((0, -.01, 32), (0, 0, 0), 72)
    text(shoot(), ['今天，', '打哪一片？'])
print(OUT)
