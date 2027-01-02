"""B「墨尔本，到处都是墙。」——真实街道网格渲染成一面刷了绿漆的砖墙，几块荧光砖 = 网球墙（示意）。
地图 © OpenStreetMap contributors。输出背景 PNG（无字），字层由 compose.py 叠。
"""
import os as _os
_HERE = _os.path.dirname(_os.path.abspath(__file__))
_MK = _os.path.dirname(_HERE)
_os.makedirs('/tmp/twm', exist_ok=True)

import json, math, sys, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

OSM = _os.path.join(_MK, 'digest', 'osm_melb.json')
W, H = 2160, 2700
SS = 2  # 超采样


def build(center=(144.963, -37.812), width_km=5.6, rot=0.0, seed=7, out='/tmp/twm/B_bg.png', lime_n=11, classes=('n', 'r', 's', 'p', 't', 'm', 'rail'), box=(180, 520, 1980, 2140), gap=360, oy=0, n_min=0, dissolve=None, palette=None, bev=7.0, wall_rgb=(0xD4, 0xF0, 0x4A), glow_k=0.55, glow_rgb=(200, 240, 60)):
    d = json.load(open(OSM))
    lon0, lat0 = center
    kx = 111.32 * math.cos(math.radians(lat0))  # km per deg lon
    ky = 110.57
    px_per_km = W / width_km
    cr, sr = math.cos(math.radians(rot)), math.sin(math.radians(rot))

    def P(x, y, s=1):
        dx = (x - lon0) * kx; dy = -(y - lat0) * ky
        rx = dx * cr - dy * sr; ry = dx * sr + dy * cr
        return ((W / 2 + rx * px_per_km) * s, (H / 2 + oy + ry * px_per_km) * s)

    S = SS
    mort = Image.new('L', (W * S, H * S), 0)
    water = Image.new('L', (W * S, H * S), 0)
    dm, dw = ImageDraw.Draw(mort), ImageDraw.Draw(water)
    # 水面
    for k in ('ocean', 'water'):
        for poly in d[k]:
            for ring_i, ring in enumerate(poly):
                pts = [P(x, y, S) for x, y in ring]
                if len(pts) > 2:
                    dw.polygon(pts, fill=255 if ring_i == 0 else 0)
    for line in d['river']:
        pts = [P(x, y, S) for x, y in line]
        if len(pts) > 1: dw.line(pts, fill=255, width=int(10 * S))
    # 砖缝 = 路
    widths = dict(m=26, t=20, p=15, s=12, r=9, n=6, rail=7)
    for k in classes:
        w = int(widths[k] * S)
        for line in d[k]:
            pts = [P(x, y, S) for x, y in line]
            if k == 'n' and sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)) / S < n_min:
                continue
            if len(pts) > 1:
                dm.line(pts, fill=255, width=w, joint='curve')
    mort = np.array(mort.resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
    wat = np.array(water.resize((W, H), Image.LANCZOS)).astype(np.float32) / 255

    solid = (mort < 0.5) & (wat < 0.5)
    lab, n = ndi.label(solid)
    sizes = ndi.sum(np.ones_like(lab), lab, index=np.arange(n + 1))
    rng = np.random.default_rng(seed)
    # 绿漆砖：几档绿，带小随机
    greens = np.array([[0x17, 0x6B, 0x4D], [0x1C, 0x75, 0x55], [0x14, 0x62, 0x47], [0x22, 0x7D, 0x5B], [0x19, 0x70, 0x50], [0x12, 0x5C, 0x43]], np.float32)
    if palette is not None: greens = np.array(palette, np.float32)
    cols = greens[rng.integers(0, len(greens), n + 1)] * rng.uniform(0.94, 1.06, (n + 1, 1))
    # 荧光砖：选中等大小、离中心适中、彼此分散的块
    objs = ndi.find_objects(lab)
    cand = []
    for i in range(1, n + 1):
        sl = objs[i - 1]
        if sl is None: continue
        bh, bw = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if not (3000 < sizes[i] < 90000): continue
        if sizes[i] / (bh * bw) < 0.80 or not (1.4 < bw / bh < 5): continue
        cand.append(i)
    print('cand', len(cand))
    com = ndi.center_of_mass(solid, lab, cand)
    picks = []
    order = rng.permutation(len(cand))
    for j in order:
        cy, cx = com[j]
        if not (box[0] < cx < box[2] and box[1] < cy < box[3]): continue
        if all((cx - px) ** 2 + (cy - py) ** 2 > gap ** 2 for _, px, py in picks):
            picks.append((cand[j], cx, cy))
        if len(picks) >= lime_n: break
    if dissolve:
        y0, y1 = dissolve
        allc = ndi.center_of_mass(solid, lab, range(1, n + 1))
        keep = np.ones(n + 1, bool)
        objs2 = ndi.find_objects(lab)
        for i, (cy, cx) in enumerate(allc, 1):
            t = min(max((cy - y0) / (y1 - y0), 0), 1)
            keep[i] = rng.random() < t * t * (3 - 2 * t)
            sl = objs2[i - 1]
            if sl is not None and cy < y1 + 260:
                bh, bw = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
                if sizes[i] / max(bh * bw, 1) < 0.82 or sl[0].start < y0 - 60 or bh > 240: keep[i] = False
        for i, _, _ in picks: keep[i] = True
        solid = solid & keep[lab]
        wat = wat * (ndi.gaussian_filter((np.arange(H)[:, None] > y1 + 300).astype(np.float32) * np.ones((1, W), np.float32), 1))
    is_lime = np.zeros(n + 1, bool)
    for i, _, _ in picks: is_lime[i] = True
    lime = np.array(wall_rgb, np.float32)
    cols[is_lime] = lime
    tiny = sizes < 60
    base = cols[lab]
    # 倒角：块内到砖缝的距离 → 高度 → 法线光照（左上来光）
    dist = ndi.distance_transform_edt(solid)
    h = np.clip(dist / bev, 0, 1)
    h = 1 - (1 - h) ** 2
    h = ndi.gaussian_filter(h, 1.3)
    gy, gx = np.gradient(h)
    shade = 1 + (-gx * 0.9 - gy * 1.1) * 4.2
    shade = np.clip(shade, 0.55, 1.45)[..., None]
    # 刷漆质感：细噪 + 大尺度斑驳
    noise = rng.normal(0, 1, (H, W)).astype(np.float32)
    fine = ndi.gaussian_filter(noise, 0.8) * 0.06
    blot = ndi.gaussian_filter(rng.normal(0, 1, (H // 8, W // 8)).astype(np.float32), 3)
    blot = np.array(Image.fromarray(blot).resize((W, H), Image.BICUBIC)) * 0.25
    tex = (1 + fine + blot)[..., None]
    brick = base * shade * tex
    # 荧光砖额外：毛绒 + 微光
    # 砖缝：奶油色灰浆，靠近砖的地方被砖的投影压暗（右下）
    mortar_col = np.array([0xEF, 0xE6, 0xD2], np.float32)
    sh = ndi.shift(solid.astype(np.float32), (5, 4), order=1)
    sh = ndi.gaussian_filter(sh, 3)
    mtex = 1 + ndi.gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), 0.7) * 0.05
    mortar = mortar_col * (1 - 0.35 * sh)[..., None] * mtex[..., None]
    # 水：深青，水面细纹
    water_col = np.array([0x2C, 0x6E, 0x86], np.float32)
    ripple = 1 + ndi.gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), (0.6, 6)) * 0.08
    wat_img = water_col * ripple[..., None] * (1 - 0.25 * sh)[..., None]
    a_m = np.clip(np.maximum(mort, (~solid).astype(np.float32) * (wat < 0.5)), 0, 1)[..., None]
    a_w = np.clip(wat, 0, 1)[..., None]
    img = brick * (1 - a_m) + mortar * a_m
    img = img * (1 - a_w) + wat_img * a_w
    # 荧光砖的光晕（铺在灰浆上）
    lm = is_lime[lab] & solid
    glow = ndi.gaussian_filter(lm.astype(np.float32), 22)
    img = img + (np.array(glow_rgb, np.float32) * glow[..., None] * glow_k) * (1 - lm[..., None])
    img = np.clip(img, 0, 255).astype(np.uint8)
    Image.fromarray(img).save(out)
    json.dump([(float(x), float(y)) for _, x, y in picks], open(out + '.json', 'w'))
    print('blocks', n, 'lime', len(picks), out)


if __name__ == '__main__':
    build()
