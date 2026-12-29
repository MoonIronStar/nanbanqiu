"""3D 墨尔本的配件：海报场景里没有、换机位才看得见的东西。由 场景.py 调用，开场景后几秒现搭，不另存大文件。
位置取自 OSM 真实坐标，体量夸张，是示意；没有对过实景照片。要加新地标：照 westgate() 写一个函数，在 dress() 里调用。"""
import json, math, os, random
import bpy
import numpy as np
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); D = bpy.data
KX, KY = 111.32 * math.cos(math.radians(37.814)) * .2, 110.57 * .2
XY = lambda lo, la: ((lo - 144.9625) * KX, (la + 37.814) * KY)      # 经纬度 → 场景坐标（郊外比例）
lin = lambda h: tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)
_mat = {}


def ranges(fn):
    for m in D.materials:
        for n in (m.node_tree.nodes if m.node_tree else ()): fn(m, n)


def fog(near, far, top, mist):
    """雾：离镜头 near 开始、far 最浓（top，0~1）；mist = 贴地薄雾的浓度。按导出时的数值认节点。"""
    hit = [0, 0]
    def f(m, n):
        if n.bl_idname != 'ShaderNodeMapRange': return
        v = [round(n.inputs[i].default_value, 2) for i in (1, 2, 3, 4)]
        if v == [4, 16, .05, .74]: n.inputs[1].default_value, n.inputs[2].default_value, n.inputs[3].default_value, n.inputs[4].default_value = near, far, 0, top; hit[0] += 1
        if v == [.1, 1, .86, 0]: n.inputs[3].default_value = mist; hit[1] += 1
        if v == [3.6, 5.6, .27, .05]: n.inputs[3].default_value = .10      # 原来近处的雾有半座楼高，是给海报机位用的
    ranges(f); assert min(hit), '没找到雾的节点：场景重新导出过？对一下 p8_雅拉江山.py 的 fog()'


def city_scale(s):
    """整座城绕市中心缩小：原比例比郊外大 5 倍，会盖住海岸线。"""
    for o in D.objects:
        if o.type != 'MESH' or o.name == 'land' or o.data.users > 20: continue
        b = [o.matrix_world @ Vector(c) for c in o.bound_box]
        if max(p.x for p in b) < 2.03 and max(p.x for p in b) - min(p.x for p in b) < .95: o.matrix_world = Matrix.Scale(s, 4) @ o.matrix_world
    def f(m, n):                                     # 楼的颜色和楼层线按高度算，跟着缩
        if not m.name.startswith('paint') or n.bl_idname != 'ShaderNodeMath' or n.inputs[1].is_linked or not n.inputs[0].is_linked or n.inputs[0].links[0].from_node.bl_idname != 'ShaderNodeSeparateXYZ': return
        if n.operation == 'DIVIDE': n.inputs[1].default_value *= s
        if n.operation == 'MULTIPLY' and n.inputs[1].default_value > 20: n.inputs[1].default_value /= s
    ranges(f)


def mat(c, rough=.7):
    """新颜色：复制一个带雾的纯色材质再换色。"""
    if c not in _mat:
        m = next(m for m in D.materials if m.name.startswith('solid.0')).copy(); b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(c); b.inputs['Roughness'].default_value = rough; b.inputs['Emission Strength'].default_value = 0; _mat[c] = m
    return _mat[c]


def mesh(v, f, m, uv=None):
    me = D.meshes.new('x'); me.from_pydata([tuple(map(float, q)) for q in v], [], f); me.materials.append(m); o = D.objects.new('x', me); bpy.context.scene.collection.objects.link(o)
    if uv: me.uv_layers.new().data.foreach_set('uv', uv)
    return o


def beam(a, b, w, h, m):
    """a 到 b 一根方梁，宽 w 高 h（竖直的就当柱子用）。"""
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.cross(Vector((0, 0, 1))) if abs(d.z) < .99 else Vector((1, 0, 0)); s.normalize(); u = s.cross(d); s, u = s * w / 2, u * h / 2
    return mesh([p + q for p in (a, b) for q in (-s - u, s - u, s + u, -s + u)], [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, i + 4, (i + 1) % 4 + 4, (i + 1) % 4) for i in range(4)], m)


_g = []
def gz(x, y):
    """地面高度：地形是规则网格，直接按行列查（逐点 ray_cast 每次都会重算整个场景，几分钟出不来）。"""
    if not _g:
        o = D.objects['land']; v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3) * o.scale.x; n = round(len(v) ** .5); assert n * n == len(v), '地形不再是方格网，gz() 要改'
        _g.append(v.reshape(n, n, 3))
    G = _g[0]; n = len(G) - 1; r = lambda q, a, b: min(max(round((q - a) / (b - a) * n), 0), n); byrow = abs(G[1, 0, 1] - G[0, 0, 1]) > 1e-6       # 行是 y 还是 x
    return float(G[r(y, G[0, 0, 1], G[-1, 0, 1]), r(x, G[0, 0, 0], G[0, -1, 0])][2] if byrow else G[r(x, G[0, 0, 0], G[-1, 0, 0]), r(y, G[0, 0, 1], G[0, -1, 1])][2])


OSM = json.load(open(os.path.join(HERE, '..', 'digest', 'osm_melb.json')))
SEA = [XY(*p) for p in max((r for poly in OSM['ocean'] for r in poly), key=len)]
def inside(x, y, R):
    k = False
    for (a, b), (c, d) in zip(R, R[1:] + R[:1]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a: k = not k
    return k


def westgate():
    """西门大桥：斜拉桥，两座塔立在桥面正中，单索面；走向取自 OSM 的 M1。"""
    W, G, S = mat('F6EFDA', .5), mat('C9BE9C'), mat('E2A62E', .4); c, e = Vector((-1.09, -.365)), Vector((.81, -.586)); z0 = .085
    at = lambda t, z: (c.x + e.x * t, c.y + e.y * t, z); H = lambda t: z0 * (1 - max(0, abs(t) - .15) / .27) + .02 * max(0, abs(t) - .15) / .27
    T = [-.42 + i * .03 for i in range(29)]
    for a, b in zip(T, T[1:]): beam(at(a, H(a)), at(b, H(b)), .030, .010, W)
    for t in T[1:-1:2]:
        if abs(t) > .13: beam(at(t, 0), at(t, H(t)), .010, .018, G)
    for t in (-.105, .105):
        beam(at(t, 0), at(t, z0), .030, .024, G); beam(at(t, z0), at(t, .25), .010, .010, S)
        for i in range(1, 6):
            for sg in (-1, 1): beam(at(t, .25 - (5 - i) * .012), at(t + sg * i * .019, z0 + .004), .0026, .0026, W)


def stkilda():
    """St Kilda：沙滩、栈桥和桥头的小亭子、棕榈；往南 Brighton 的彩色更衣小屋；海上几片白帆。"""
    SA, WH, TR, GR, RO = mat('F3DFA6', .9), mat('FBF6E6', .5), mat('8A6A45'), mat('3E8C6A'), mat('B4532F'); rg = random.Random(4)
    C = [Vector(p) for p in SEA if -.02 < p[0] < 1.6 and -3.2 < p[1] < -.9]; C.sort(key=lambda p: -p.y); q = [C[0]]
    for p in C[1:]:
        if .03 < (p - q[-1]).length < .25 and p.y < q[-1].y - .02: q.append(p)
    q = [sum((q[min(max(i + j, 0), len(q) - 1)] for j in range(-2, 3)), Vector((0, 0))) / 5 for i in range(len(q))]; n = []
    for i in range(len(q)): d = (q[min(i + 1, len(q) - 1)] - q[max(i - 1, 0)]).normalized(); n.append(Vector((-d.y, d.x)))       # 朝内陆
    v = [(*(p + m * k), z) for p, m in zip(q, n) for k, z in ((-.022, .013), (.026, .019))]; mesh(v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(q) - 1)], SA)
    for p, m in zip(q, n):                           # 滨海路的棕榈
        for _ in range(3 if p.y > -1.9 else 1):
            x, y = p + m * rg.uniform(.032, .05) + Vector((m.y, -m.x)) * rg.uniform(-.03, .03); z = gz(x, y); h = rg.uniform(.035, .05); beam((x, y, z), (x, y, z + h), .0025, .0025, TR)
            for k in range(7): t = k * .9; beam((x, y, z + h), (x + .017 * math.cos(t), y + .017 * math.sin(t), z + h - .006), .005, .0015, GR)
    p0 = Vector(XY(144.9725, -37.8640)); a = Vector((-.9, -.44)).normalized(); s = Vector((-a.y, a.x)); P = [p0 - a * .03, p0 + a * .20, p0 + a * .28 + s * .05]     # 栈桥，末端折一下
    for u, w in zip(P, P[1:]):
        beam((*u, .034), (*w, .034), .012, .005, WH)
        for i in range(9): r = u.lerp(w, (i + .5) / 9); beam((*r, 0), (*r, .034), .003, .003, TR)
    k = P[1]; beam((k.x - .018, k.y, .052), (k.x + .018, k.y, .052), .026, .03, WH); mesh([(k.x + i, k.y + j, .067) for i, j in ((-.022, -.017), (.022, -.017), (.022, .017), (-.022, .017))] + [(k.x, k.y, .094)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], RO); beam((*k, .09), (*k, .115), .003, .003, WH)
    b = min(range(len(q)), key=lambda i: abs(q[i].y + 2.29)); d = Vector((n[b].y, -n[b].x))
    for i in range(12):                              # Brighton 更衣小屋
        x, y = q[b] + n[b] * .02 + d * (i - 5.5) * .021; h = mat(('C4513A', 'F2C84B', '2F78AE', '3E8C6A', 'FBF6E6')[i % 5]); beam((x, y, .018), (x, y, .036), .015, .015, h); beam((x, y, .036), (x, y, .041), .018, .018, WH)
    for x, y in ((-.18, -1.42), (-.32, -1.62), (-.05, -1.72), (-.5, -1.45), (.02, -2.05), (-.42, -2.1), (-.7, -1.85), (-.22, -2.5)):      # 帆
        h = rg.uniform(.05, .075); mesh([(x, y, .02), (x + h * .5, y + h * .12, .022), (x, y, .02 + h), (x - .004, y, .02), (x - h * .28, y - h * .06, .022), (x - .004, y, .02 + h * .8)], [(0, 1, 2), (3, 4, 5)], WH); beam((x - h * .3, y - h * .07, .015), (x + h * .5, y + h * .12, .015), .012, .008, TR)


def courts(cam, L):
    """55 处球场全部重摆（位置真实，太挤的推开），微微朝向镜头。原场景只有东边 18 处，而且朝着海报机位。"""
    img = sorted((m for m in D.materials if m.name.startswith('img')), key=lambda m: m.name); glade, skins = img[-1], img[:-1]; side = [m for m in D.materials if m.name.startswith('solid')][-4:]; use = set(img) | set(side)
    D.batch_remove([o for o in D.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0] in use and max(o.dimensions) > .2])
    P = [Vector(XY(p['lng'], p['lat'])) for p in json.load(open(os.path.join(HERE, '素材', '球场位置_1229.json')))['places']]
    for _ in range(60):
        for i, a in enumerate(P):
            for b in P[:i]:
                d = a - b; g = d.length
                if g < L * 1.15: d = (d / g if g > 1e-6 else Vector((1, 0))) * (L * 1.15 - g) * .25; a += d; b -= d
    for i, p in enumerate(P):
        v = Vector((p.x - cam.x, p.y - cam.y)).normalized(); W = L * .56; t = math.radians(62); c, s = math.cos(t), math.sin(t); z = max(gz(p.x + a * L * .5, p.y + b * L * .5) for a in (-1, 0, 1) for b in (-1, 0, 1))
        g = lambda x, y, h: (lambda e: (*(p + e), z + .006 + h + (e @ v + W / 2) * .14))(Vector((x * c - y * s, x * s + y * c))); Q = [(-L / 2, -W / 2), (L / 2, -W / 2), (L / 2, W / 2), (-L / 2, W / 2)]; UV = [0, 0, 1, 0, 1, 1, 0, 1]; k = (i * 7 + i // 4) % 4
        mesh([g(x * 2.3, y * 3.4, -.003) for x, y in Q], [(0, 1, 2, 3)], glade, UV); mesh([g(x, y, h) for h in (-.01, L * .012) for x, y in Q], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], side[k]); mesh([g(x, y, L * .013) for x, y in Q], [(0, 1, 2, 3)], skins[k], UV)
    return P


def trees(P, L):
    """城西和近郊的公园种树（原场景只在东郊种）；去掉落在海里和压住球场的。"""
    crown = {o.data for o in D.objects if o.type == 'MESH' and o.data.users > 20}; old = [o for o in D.objects if o.type == 'MESH' and o.data in crown]; crown = sorted(crown, key=lambda m: m.name); rg = random.Random(7)
    near = lambda x, y: any((x - p.x) ** 2 + (y - p.y) ** 2 < (L * .62) ** 2 for p in P)
    D.batch_remove([o for o in old if near(o.location.x, o.location.y) or o.location.y < -1 and o.location.x < 1.8 and inside(o.location.x, o.location.y, SEA)])
    for k in ('park', 'wood', 'grass'):
        for poly in OSM[k]:
            R = [XY(*p) for p in poly[0]]; xs, ys = [p[0] for p in R], [p[1] for p in R]; w, h = max(xs) - min(xs), max(ys) - min(ys)
            if max(xs) < -2.6 or min(xs) > 1.4 or max(ys) < -2.6 or min(ys) > 2.6: continue
            for _ in range(min(60, int(w * h / .0011))):
                x, y = min(xs) + rg.random() * w, min(ys) + rg.random() * h
                if not inside(x, y, R) or near(x, y) or math.hypot(x, y) < .42: continue
                o = D.objects.new('t', rg.choice(crown)); bpy.context.scene.collection.objects.link(o); r = rg.uniform(.007, .013); o.location = (x, y, gz(x, y) - .003); o.scale = (r, r, r * rg.uniform(.9, 1.3)); o.rotation_euler = (0, 0, rg.uniform(0, 6))

    for _ in range(9000):                            # 丹德农山脊密林：站在山后往城里看时的前景
        x, y = rg.gauss(7.0, .65), rg.uniform(-3.2, 2.2); z = gz(x, y)
        if z < .2 or near(x, y): continue
        o = D.objects.new('t', rg.choice(crown)); bpy.context.scene.collection.objects.link(o); r = rg.uniform(.012, .024); o.location = (x, y, z - .006); o.scale = (r, r, r * rg.uniform(1, 1.5)); o.rotation_euler = (0, 0, rg.uniform(0, 6))


def ridge_green():
    """站在山上时脚下的山体改成林地绿：原来的石青色在树缝里看着像水。"""
    t = D.objects['land'].data.materials[0].node_tree; N, L = t.nodes.new, t.links.new; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); src = b.inputs['Base Color'].links[0].from_socket
    g, s, r, m = N('ShaderNodeNewGeometry'), N('ShaderNodeSeparateXYZ'), N('ShaderNodeMapRange'), N('ShaderNodeMix'); m.data_type = 'RGBA'; L(g.outputs['Position'], s.inputs[0]); L(s.outputs[0], r.inputs[0])
    for i, v in enumerate((5.6, 6.4, 0, .92)): r.inputs[i + 1].default_value = v
    L(r.outputs[0], m.inputs[0]); L(src, m.inputs[6]); m.inputs[7].default_value = lin('3C6B4A'); L(m.outputs[2], b.inputs['Base Color'])


def dress(cam, L):
    bpy.context.view_layer.update(); trees(courts(cam, L), L); westgate(); stkilda()
    if cam.x > 5: ridge_green()
