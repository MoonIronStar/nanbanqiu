"""B 第三版「球搭子难觅，墙还不好找吗？」——墨尔本地图铺在地上（近处是海湾、Albert Park、Yarra 河），
到市中心沿 Flinders St 折起来，整片 CBD 立成一面红砖墙。地图 © OpenStreetMap contributors。"""
import os as _os
_HERE = _os.path.dirname(_os.path.abspath(__file__))
_MK = _os.path.dirname(_HERE)
_os.makedirs('/tmp/twm', exist_ok=True)

import sys, os, json, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
sys.path.insert(0, _HERE)
import brickcity, persp, compose as C

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/twm/B3.png'
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
WT = '/tmp/twm/T_red.png'
CENTER, WKM, ROT, OY = (144.9625, -37.8140), 2.72, 20, 160
TW, TH_WALL, TH = 2400, 4400, 9000
FOLD, GX0, GX1 = 2590, 418, 2068
REDS = [[0xC4, 0x51, 0x3A], [0xB8, 0x4A, 0x35], [0xCE, 0x5E, 0x45], [0xA9, 0x45, 0x32], [0xC9, 0x5A, 0x3C], [0xB4, 0x50, 0x3B], [0xD0, 0x66, 0x4B]]
if '--tex' in sys.argv or not os.path.exists(WT):
    brickcity.W, brickcity.H = TW, TH_WALL
    brickcity.build(center=CENTER, width_km=WKM, rot=ROT, oy=OY, out=WT, lime_n=0, palette=REDS, bev=13.0,
                    classes=('n', 'r', 's', 'p', 't', 'm', 'rail'), box=(0, 0, 1, 1), gap=380, seed=11, n_min=190,
                    dissolve=(1560, 1720), wall_rgb=(0xC9, 0x55, 0x3C), glow_k=0.0)
wall = np.array(Image.open(WT)).astype(np.float32)

# —— 地面：同一投影的普通地图（南伴绿地块、奶油色路、蓝水、浅绿公园），往南一直铺到海湾 ——
d = json.load(open(_os.path.join(_MK, 'digest', 'osm_melb.json')))
lon0, lat0 = CENTER
kx, ky = 111.32 * math.cos(math.radians(lat0)), 110.57
ppk = TW / WKM
cr, sr = math.cos(math.radians(ROT)), math.sin(math.radians(ROT))
OY2 = TH_WALL / 2 + OY - TH / 2


def Pt(x, y):
    dx = (x - lon0) * kx; dy = -(y - lat0) * ky
    rx = dx * cr - dy * sr; ry = dx * sr + dy * cr
    return (TW / 2 + rx * ppk, TH / 2 + OY2 + ry * ppk)


LAND, PARK, WATER, ROAD = (0x1F, 0x74, 0x55), (0x4E, 0x9A, 0x70), (0x5E, 0x9F, 0xB4), (0xEF, 0xE6, 0xD2)
fl = Image.new('RGB', (TW, TH), LAND)
dr = ImageDraw.Draw(fl)
for k, col in (('park', PARK), ('grass', PARK), ('wood', PARK), ('ocean', WATER), ('water', WATER)):
    for poly in d[k]:
        for i, ring in enumerate(poly):
            pts = [Pt(x, y) for x, y in ring]
            if len(pts) > 2: dr.polygon(pts, fill=col if i == 0 else LAND)
for line in d['river']:
    pts = [Pt(x, y) for x, y in line]
    if len(pts) > 1: dr.line(pts, fill=WATER, width=22)
for k, w in (('r', 7), ('s', 10), ('p', 14), ('t', 18), ('m', 24), ('rail', 6)):
    for line in d[k]:
        pts = [Pt(x, y) for x, y in line]
        if len(pts) > 1: dr.line(pts, fill=ROAD, width=w, joint='curve')
fl = np.array(fl).astype(np.float32)
rng = np.random.default_rng(4)
fl *= (1 + ndi.gaussian_filter(rng.normal(0, 1, fl.shape[:2]).astype(np.float32), 1.2) * .05)[..., None]

# —— 墙：只留霍德尔网格，墙顶取齐 ——
cream = np.array([0xEF, 0xE6, 0xD2], np.float32)
wt = wall.copy()
side = np.zeros(wt.shape[:2], bool); side[:, :GX0] = True; side[:, GX1:] = True
wt[side] = cream
sat = wt.max(axis=2) - wt.min(axis=2)
brick = sat > 50
op = ndi.binary_opening(brick, structure=np.ones((15, 15), bool))
wt[brick & ~op] = cream; brick &= op
dist = ndi.distance_transform_edt(~brick)
wt[(dist > 17) & ~brick] = cream
frac = brick[:FOLD, GX0:GX1].mean(axis=1)
main_top = int(np.argmax(frac > .45))
wt[:main_top - 14] = cream
brick[:main_top - 14] = False
# 每个街区里砌上小砖（错缝），远看是地图街区，近看是一面砖墙
yy0, xx0 = np.mgrid[0:wt.shape[0], 0:wt.shape[1]]
CH_, BL_ = 30, 74
course = yy0 // CH_
offx = (course % 2) * (BL_ // 2)
colb = (xx0 + offx) // BL_
mline = ((yy0 % CH_) < 4) | (((xx0 + offx) % BL_) < 4)
rng2 = np.random.default_rng(9)
var = rng2.uniform(.86, 1.1, (course.max() + 2, colb.max() + 2))[course, colb]
inb = brick & ~mline
wt = np.where(inb[..., None], wt * var[..., None], wt)
wt = np.where((brick & mline)[..., None], np.array([0xDE, 0xD2, 0xBE], np.float32) * .96, wt)
tex = fl.copy()
tex[:FOLD - 18] = wt[:FOLD - 18]
tex[:FOLD - 18][~brick[:FOLD - 18] & (wt[:FOLD - 18] == cream).all(axis=2)] = cream
# 折缝：地面上那条路（Flinders St）保持奶油色
tex[FOLD - 18:FOLD + 6] = np.where(((fl[FOLD - 18:FOLD + 6] - np.array(LAND, np.float32)) ** 2).sum(axis=2, keepdims=True) < 400, cream, fl[FOLD - 18:FOLD + 6])

# —— 相机 + 地面越远越压缩（把海湾收进画面）——
CH, DW, PITCH, F, CY = 1500, 3000, 14, 2900, 1060
fmap = lambda dd: dd * (1 + (dd / 760.0) ** 1.55)
s = SCALE
Wo, Ho = int(2160 * s), int(2700 * s)
img, info = persp.render(tex, Wo, Ho, cam_h=CH, Dw=DW, pitch_deg=PITCH, f=F * s, ty_fold=FOLD, cy=CY * s, floor_dark=.95, fold_ao=55, floor_map=fmap)
hw = info['hit_wall'][..., None]
img = np.where(hw, img * np.array([1.05, 1.02, .99], np.float32), img)
yy = np.arange(Ho, dtype=np.float32)[:, None, None] / s
deep = np.array([0x0B, 0x3B, 0x2A], np.float32)
b = np.clip((yy - 2400) / 280, 0, 1); b = b * b * (3 - 2 * b)
img = img * (1 - b * .9) + deep * b * .9
bg = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((2160, 2700), Image.LANCZOS)


# —— 地名：找纹理坐标最近的屏幕点 ——
def screen_of(lon, lat):
    tx, ty = Pt(lon, lat)
    TX, TY = info['TX'], info['TY']
    m = info['hit_floor']
    dd = np.where(m, (TX - tx) ** 2 + (TY - ty) ** 2, 1e18)
    iy, ix = np.unravel_index(np.argmin(dd), dd.shape)
    return ix / s / 2, iy / s / 2, dd[iy, ix]


labels = [('YARRA RIVER', 144.9880, -37.8235, 16), ('ALBERT PARK', 144.9700, -37.8450, 16), ('ST KILDA', 144.9790, -37.8640, 15),
          ('PORT PHILLIP BAY', 144.9480, -37.8700, 16), ('SOUTHBANK', 144.9640, -37.8250, 15)]
lab_svg = '<text x="905" y="958" text-anchor="middle" font-family=%r font-size="15" font-weight="700" letter-spacing="5" fill="#F7F1E4" opacity=".95">YARRA RIVER</text>' % C.SANS
for name, lo, la, fs in labels:
    x, y, err = screen_of(lo, la)
    if err < 420 ** 2 and 60 < x < 1020 and 560 < y < 1185:
        lab_svg += f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle" font-family={C.SANS!r} font-size="{fs}" font-weight="700" letter-spacing="5" fill="#F7F1E4" opacity=".95">{name}</text>'
print('labels:', lab_svg.count('<text'), 'TYmax', float(info['TY'][info['hit_floor']].max()), [ (n, [round(v) for v in screen_of(lo, la)[:2]], round(screen_of(lo,la)[2]**.5)) for n, lo, la, fs in labels], 'Pt StKilda', Pt(144.979,-37.864))

# —— 一颗球：从墙上弹回来落在地面 ——
full = np.array(bg).astype(int)
hit_px = ndi.zoom(info['hit_wall'].astype(np.uint8), (2700 / Ho, 2160 / Wo), order=0).astype(bool)
cols = np.where(hit_px.any(axis=0))[0]
rows_wall = np.where(hit_px[:, 1080])[0]
wall_bot = rows_wall.max() / 2
hx, hy = 400, wall_bot - 70
bx_, by_ = 455, wall_bot + 55
ballsvg = (f'<ellipse cx="{bx_ + 4:.1f}" cy="{by_ + 20:.1f}" rx="13" ry="4" fill="#06291b" opacity=".45"/>'
           f'<path d="M{hx:.1f} {hy:.1f} Q{hx + 50:.1f} {hy - 50:.1f} {bx_:.1f} {by_ - 12:.1f}" fill="none" stroke="#F3ECDD" stroke-width="2.2" stroke-dasharray="1.5 7" stroke-linecap="round" opacity=".9"/>')
sys.path.insert(0, _MK)
from lib import ball, COMMON
ballsvg += ball('B3', bx_, by_, 13, rot=-30)

body = f'''
{lab_svg}
{ballsvg}
<g font-family={C.SANS!r}>
  <text x="84" y="128" font-size="24" letter-spacing="5" fill="{C.GREEN}" font-weight="500">—— 新上线 · 网球墙地图 ——</text>
</g>
<g font-family={C.SERIF!r} font-weight="700" fill="{C.DEEP}">
  <text x="76" y="268" font-size="100" letter-spacing="2">球搭子难觅，</text>
  <text x="76" y="392" font-size="100" letter-spacing="2">墙还不好找吗？</text>
</g>
<g font-family={C.SANS!r} fill="{C.DEEP}">
  <text x="84" y="466" font-size="30" font-weight="500">南伴球「墨尔本网球墙地图」</text>
  <text x="84" y="510" font-size="30" opacity=".78">打开就能找到离你最近的一面。</text>
</g>
{C.logo(540, 1252, 170)}
<text x="1040" y="1336" text-anchor="end" font-family={C.SANS!r} font-size="11" fill="#F3ECDD" opacity=".45">地图 © OpenStreetMap contributors</text>
'''
C.compose(bg, body, OUT, defs=COMMON)
print(OUT)
