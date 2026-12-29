"""3D 墨尔本的海面和天气，任何机位都能套。由 场景.py --天气=晴空 调用。加新天气：在 SKY 里抄一行改颜色。
原场景的海是画在底图上的，带一道道波纹线（所有者 12-29：不要波纹线，要美丽自然的大海），这里盖一层真的水面。"""
import math, os, random
import bpy
from mathutils import Vector
from 场景_配件 import HERE, lin, mat, mesh, ranges
# 地平线色（= 雾色）、天顶色、云（多少, 色）、太阳（强度, 色, 方向, 柔度）、环境光、雾的倍数（远, 地面）、海（近岸, 深处）
SKY = {
    '晨雾': dict(hor='F6E7C6', top='F6E7C6', cloud=(0, 'FFFFFF'), sun=(3.9, 'FFEFD7', None, .012), amb=.68, fog=(1, 1), sea=('8CC4B4', '2F7F8E')),
    '晴空': dict(hor='DCEDF0', top='4C97D2', cloud=(.75, 'FFFFFF'), sun=(4.6, 'FFF6E6', None, .009), amb=.80, fog=(.62, .12), sea=('7FD0C4', '15709C')),
    '日落': dict(hor='FAD3A6', top='7C8DBB', cloud=(.7, 'F79C84'), sun=(4.6, 'FFBE86', (-6, -1.6, 2.1), .02), amb=.72, fog=(.62, .15), sea=('C9B8A6', '3A6D96')),
    '阴雨': dict(hor='C6CFCE', top='8C9BA2', cloud=(.55, '78878F'), sun=(1.1, 'E4ECEE', None, .6), amb=.72, fog=(1.1, .9), sea=('8FA9A4', '4D6E75')),
    '夜晚': dict(hor='34486E', top='0B1734', cloud=(.22, '5A6C94'), sun=(.55, 'A9C2FF', None, .02), amb=.30, fog=(.9, .5), sea=('2C5470', '10294A')),
}


def _n(t, kind, **k):
    n = t.nodes.new('ShaderNode' + kind)
    for a, v in k.items(): setattr(n, a, v)
    return n


def sea(c, night=False):
    """自然的海：近岸浅、往外深，细碎的水面反光；没有线条。掩膜 素材/海面.png：红 = 是不是海，绿 = 离岸远近。"""
    o = bpy.data.objects['land']; b = [Vector(q) * o.scale.x for q in o.bound_box]; x0, x1, y0, y1 = min(q.x for q in b), max(q.x for q in b), min(q.y for q in b), max(q.y for q in b)
    m = mat('2F7F8E').copy(); m.name = 'sea'; t = m.node_tree; L = t.links.new; bs = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    im = _n(t, 'TexImage', interpolation='Cubic', extension='EXTEND'); im.image = bpy.data.images.load(os.path.join(HERE, '素材', '海面.png')); im.image.colorspace_settings.name = 'Non-Color'; sp = _n(t, 'SeparateColor'); L(im.outputs[0], sp.inputs[0])
    ge = _n(t, 'NewGeometry'); big = _n(t, 'TexNoise'); big.inputs['Scale'].default_value = 1.3; big.inputs['Detail'].default_value = 4; L(ge.outputs['Position'], big.inputs['Vector'])      # 大片深浅不一
    ad = _n(t, 'Math', operation='MULTIPLY_ADD'); L(big.outputs[0], ad.inputs[0]); ad.inputs[1].default_value = .35; su = _n(t, 'Math', operation='SUBTRACT'); L(sp.outputs[1], su.inputs[0]); su.inputs[1].default_value = .17; L(su.outputs[0], ad.inputs[2])
    cr = _n(t, 'ValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = .02, .62; e[0].color, e[1].color = lin(c[0]), lin(c[1]); L(ad.outputs[0], cr.inputs[0]); L(cr.outputs[0], bs.inputs['Base Color'])
    h = None
    for s, k in ((38, .30), (150, .22)):             # 风吹的细浪：只改反光，不画线
        nz, bp = _n(t, 'TexNoise'), _n(t, 'Bump'); nz.inputs['Scale'].default_value = s; nz.inputs['Detail'].default_value = 3; nz.inputs['Distortion'].default_value = .6; L(ge.outputs['Position'], nz.inputs['Vector']); bp.inputs['Strength'].default_value = k; bp.inputs['Distance'].default_value = .3 / s; L(nz.outputs[0], bp.inputs['Height'])
        if h: L(h, bp.inputs['Normal'])
        h = bp.outputs[0]
    L(h, bs.inputs['Normal']); bs.inputs['Roughness'].default_value = .22 if night else .30; bs.inputs['Specular IOR Level'].default_value = .5; L(sp.outputs[0], bs.inputs['Alpha'])
    mesh([(x0, y0, .0135), (x1, y0, .0135), (x1, y1, .0135), (x0, y1, .0135)], [(0, 1, 2, 3)], m, [0, 0, 1, 0, 1, 1, 0, 1])


def mask():
    """重做 素材/海面.png（改了底图才需要）：从打包的底图按颜色分出海湾，去掉河和湖。要先打开场景。"""
    import io
    import numpy as np
    from PIL import Image
    from scipy import ndimage as ndi
    Image.MAX_IMAGE_PIXELS = None
    a = np.asarray(Image.open(io.BytesIO(bpy.data.images['shanshui.png'].packed_file.data)).convert('RGB').resize((2000, 2000), Image.BOX)).astype(float)
    m = (a[..., 2] > a[..., 0] * 1.12) & (a[..., 2] > a[..., 1] * .86); m = ndi.binary_opening(ndi.binary_closing(m, iterations=5), iterations=6); lab, n = ndi.label(m); k = np.zeros_like(m)
    for j in range(1, n + 1):
        q = lab == j
        if q.sum() > 60000 and ndi.center_of_mass(q)[0] > 1100: k |= q
    k = ndi.binary_fill_holes(ndi.binary_dilation(k, iterations=3)); d = np.clip(ndi.distance_transform_edt(k) / 110, 0, 1) ** .7; s = np.clip(ndi.gaussian_filter(k.astype(float), 1.6), 0, 1)
    return Image.fromarray((np.dstack([s, d, 0 * s]) * 255).astype(np.uint8))


def sky(S, moon=None):
    w = bpy.context.scene.world.node_tree; L = w.links.new; bg = [n for n in w.nodes if n.type == 'BACKGROUND']
    tc, sx = _n(w, 'TexCoord'), _n(w, 'SeparateXYZ'); L(tc.outputs['Generated'], sx.inputs[0]); cr = _n(w, 'ValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = .0, .30; e[0].color, e[1].color = lin(S['hor']), lin(S['top']); cr.color_ramp.interpolation = 'EASE'; L(sx.outputs[2], cr.inputs[0]); col = cr.outputs[0]
    def mix(f, a, c):
        m = _n(w, 'Mix', data_type='RGBA'); L(f, m.inputs[0]); L(a, m.inputs[6]); m.inputs[7].default_value = lin(c) if isinstance(c, str) else c; return m.outputs[2]
    if moon is not None:                             # 星星 + 月亮
        vo = _n(w, 'TexVoronoi'); vo.inputs['Scale'].default_value = 70; L(tc.outputs['Generated'], vo.inputs['Vector']); mr = _n(w, 'MapRange'); L(vo.outputs['Distance'], mr.inputs[0])
        for i, v in enumerate((.02, .075, .8, 0)): mr.inputs[i + 1].default_value = v
        col = mix(mr.outputs[0], col, 'F6E7C6'); dt = _n(w, 'VectorMath', operation='DOT_PRODUCT'); L(tc.outputs['Generated'], dt.inputs[0]); dt.inputs[1].default_value = moon.normalized()
        for a, b, k in ((.90, 1.004, .34), (.99962, .99974, 1)):      # 月晕、月面
            mr = _n(w, 'MapRange', interpolation_type='SMOOTHSTEP'); L(dt.outputs['Value'], mr.inputs[0])
            for i, v in enumerate((a, b, 0, k)): mr.inputs[i + 1].default_value = v
            col = mix(mr.outputs[0], col, '8E9CC8' if a < .95 else 'FFF1D0')
    if S['cloud'][0]:                                # 云：按天穹投影，越靠近地平线越扁
        dv = _n(w, 'Math', operation='ADD'); L(sx.outputs[2], dv.inputs[0]); dv.inputs[1].default_value = .10; vd = _n(w, 'VectorMath', operation='DIVIDE'); L(tc.outputs['Generated'], vd.inputs[0]); L(dv.outputs[0], vd.inputs[1]); nz = _n(w, 'TexNoise'); nz.inputs['Scale'].default_value = .85; nz.inputs['Detail'].default_value = 7; nz.inputs['Roughness'].default_value = .56; L(vd.outputs[0], nz.inputs['Vector'])
        mr, fd, mu = _n(w, 'MapRange', interpolation_type='SMOOTHSTEP'), _n(w, 'MapRange', interpolation_type='SMOOTHSTEP'), _n(w, 'Math', operation='MULTIPLY'); L(nz.outputs[0], mr.inputs[0]); L(sx.outputs[2], fd.inputs[0])
        for n, q in ((mr, (.50, .74, 0, S['cloud'][0])), (fd, (.01, .10, 0, 1))):
            for i, v in enumerate(q): n.inputs[i + 1].default_value = v
        L(mr.outputs[0], mu.inputs[0]); L(fd.outputs[0], mu.inputs[1]); col = mix(mu.outputs[0], col, S['cloud'][1])
    for b in bg: L(col, b.inputs[0])
    bg[0].inputs[1].default_value = S['amb']


def lights():
    """夜里亮灯：楼的窗、路、球场的灯。"""
    for m in list(bpy.data.materials):
        t = m.node_tree; bs = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None) if t else None
        if not bs: continue
        L = t.links.new; k = m.name.split('.')[0]
        if k == 'paint':                             # 窗：按位置分格，随机亮一部分
            ge, sc, wn, gt, sn, mu = _n(t, 'NewGeometry'), _n(t, 'VectorMath', operation='SNAP'), _n(t, 'TexWhiteNoise'), _n(t, 'MapRange'), _n(t, 'SeparateXYZ'), _n(t, 'Math', operation='MULTIPLY')
            L(ge.outputs['Position'], sc.inputs[0]); sc.inputs[1].default_value = (.0052, .0052, .0064); L(sc.outputs[0], wn.inputs['Vector']); L(wn.outputs['Value'], gt.inputs[0])
            for i, v in enumerate((.70, 1, 0, 1.15)): gt.inputs[i + 1].default_value = v
            L(ge.outputs['Normal'], sn.inputs[0]); lt = _n(t, 'Math', operation='LESS_THAN'); L(sn.outputs[2], lt.inputs[0]); lt.inputs[1].default_value = .5; L(gt.outputs[0], mu.inputs[0]); L(lt.outputs[0], mu.inputs[1]); L(mu.outputs[0], bs.inputs['Emission Strength']); bs.inputs['Emission Color'].default_value = lin('FFC879')
        elif k == 'p':                               # 路：底图上最亮的奶油色
            im = next(n for n in t.nodes if n.type == 'TEX_IMAGE'); s, mr = _n(t, 'SeparateColor'), _n(t, 'MapRange'); L(im.outputs[0], s.inputs[0]); L(s.outputs[0], mr.inputs[0])
            for i, v in enumerate((.60, .88, 0, .6)): mr.inputs[i + 1].default_value = v
            L(mr.outputs[0], bs.inputs['Emission Strength']); bs.inputs['Emission Color'].default_value = lin('FFB65C')
        elif k == 'img':                             # 球场开灯
            im = next(n for n in t.nodes if n.type == 'TEX_IMAGE'); L(im.outputs[0], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = .75
        elif k == 'solid' and not bs.inputs['Base Color'].is_linked: bs.inputs['Emission Color'].default_value = bs.inputs['Base Color'].default_value; bs.inputs['Emission Strength'].default_value = max(bs.inputs['Emission Strength'].default_value, .16)


def rain(f):
    """濛濛细雨：出图后叠一层很淡的斜丝，不画大雨点。"""
    from PIL import Image, ImageDraw, ImageFilter
    im = Image.open(f).convert('RGB'); w, h = im.size; r = random.Random(3); k = w / 1080
    for n, ln, a, bl in ((900, 30, 46, .5), (260, 62, 58, .9)):
        ov = Image.new('L', im.size); d = ImageDraw.Draw(ov)
        for _ in range(n): x, y, q = r.uniform(-20, w + 60), r.uniform(-60, h), ln * k * r.uniform(.6, 1.3); d.line((x, y, x - q * .17, y + q), fill=int(a * r.uniform(.4, 1)), width=max(1, round(k)))
        im.paste((240, 245, 245), mask=ov.filter(ImageFilter.GaussianBlur(bl * k)))
    im.save(f)


def apply(name, cam):
    S = SKY[name]; night = name == '夜晚'; sea(S['sea'], night); moon = None
    if name != '晨雾':
        f = cam.matrix_world.to_quaternion() if cam.rotation_mode == 'QUATERNION' else cam.rotation_euler.to_quaternion(); moon = f @ Vector((.17, .30, -1)) if night else None; sky(S, moon)
    def q(m, n):
        if n.type == 'EMISSION': n.inputs[0].default_value = lin(S['hor'])
        if n.type == 'MAP_RANGE':
            v = [round(n.inputs[i].default_value, 2) for i in (1, 2)]
            if n.inputs[0].is_linked and n.inputs[0].links[0].from_socket.name == 'View Distance' and n.interpolation_type == 'LINEAR' and n.inputs[3].default_value < .06 and n.outputs[0].is_linked and v != [3.2, 60]: n.inputs[4].default_value = min(.97, n.inputs[4].default_value * S['fog'][0])
            if v == [.1, 1]: n.inputs[3].default_value = min(.95, n.inputs[3].default_value * S['fog'][1])
    ranges(q)
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            e, c, d, a = S['sun']; o.data.energy, o.data.color, o.data.angle = e, lin(c)[:3], a
            if d: o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
    if night: lights()
