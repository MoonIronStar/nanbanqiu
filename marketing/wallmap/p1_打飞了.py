"""D「打飞了，不用说不好意思。」——正面看一面红砖练习墙（App 立体砖墙图标的红），下午的太阳、桉树叶影、球网高度白线、旧球印，
标题像刷在墙上的白漆字。一颗球刚碰到墙，影子落在墙上。"""
import os as _os
_HERE = _os.path.dirname(_os.path.abspath(__file__))
_MK = _os.path.dirname(_HERE)
_os.makedirs('/tmp/twm', exist_ok=True)

import sys, math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, _HERE)
import compose as C

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/twm/D.png'
W, H = 2160, 2700
WALL_H = 1820                      # 墙脚的 y（1px ≈ 1mm）
BW, BHt, M = 222, 72, 13           # 砖长、砖高、灰缝
rng = np.random.default_rng(21)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# —— 砖块编号图 ——
course = BHt + M
row = ((WALL_H - yy) // course).astype(int)                 # 从墙脚往上数
ry = (WALL_H - yy) - row * course                           # 0..course，在这一皮里的高度
off = np.where(row % 2 == 0, 0, (BW + M) // 2)
cx = ((xx + off) // (BW + M)).astype(int)
rx = (xx + off) - cx * (BW + M)
in_brick = (rx >= M / 2) & (rx < M / 2 + BW) & (ry >= M / 2) & (ry < M / 2 + BHt) & (yy < WALL_H)
bid = row * 97 + cx
# 每块砖的颜色
uniq, inv = np.unique(bid, return_inverse=True)
inv = inv.reshape(bid.shape)
n = len(uniq)
pal = np.array([[0xC4, 0x51, 0x3A], [0xB8, 0x4A, 0x35], [0xCE, 0x5E, 0x45], [0xA9, 0x43, 0x30], [0xC9, 0x5A, 0x3C], [0xB0, 0x52, 0x3E], [0xD3, 0x6A, 0x4E]], np.float32)
bcol = pal[rng.integers(0, len(pal), n)] * rng.uniform(.9, 1.07, (n, 1))
dark = rng.random(n) < .07
bcol[dark] *= .72
base = bcol[inv]
# 砖边倒角：到砖边的距离
ex = np.minimum(rx - M / 2, M / 2 + BW - rx); ey = np.minimum(ry - M / 2, M / 2 + BHt - ry)
edge = np.clip(np.minimum(ex, ey) / 7, 0, 1)
# 左上来光：上沿亮，下沿暗
top_hi = np.clip(1 - (M / 2 + BHt - ry) / 6, 0, 1) * in_brick      # ry 大 = 靠上
bot_lo = np.clip(1 - (ry - M / 2) / 6, 0, 1) * in_brick
fine = ndi.gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), .9)
mid = ndi.gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), 5)
speck = (rng.random((H, W)) < .004).astype(np.float32)
speck = ndi.gaussian_filter(speck, .8) * 3
brick = base * (0.86 + 0.14 * edge)[..., None] * (1 + 0.05 * fine + 0.06 * mid - 0.25 * speck)[..., None]
brick = brick * (1 + .16 * top_hi - .2 * bot_lo)[..., None]
# 灰浆：凹进去，上方砖的下沿投下一道影
mort_col = np.array([0xD9, 0xCD, 0xB8], np.float32)
mort = mort_col * (1 + 0.07 * fine)[..., None]
groove_sh = np.clip(1 - np.abs(ry - (M / 2 + BHt)) / 9, 0, 1) * (ry > M / 2 + BHt) + np.clip(1 - (M / 2 - ry) / 6, 0, 1) * (ry < M / 2) * 0
mort = mort * (1 - .28 * ndi.gaussian_filter(((ry > M / 2 + BHt) | (ry < 3)).astype(np.float32), 1.2))[..., None]
ib = ndi.gaussian_filter(in_brick.astype(np.float32), .7)[..., None]
img = brick * ib + mort * (1 - ib)

# 球网高度白线（0.914 m）：白漆盖在砖上，灰缝里薄一点
line_y = WALL_H - 914
lm = np.clip(1 - np.abs(yy - line_y) / 26, 0, 1); lm = np.clip(lm * 3, 0, 1)
lm *= (1 - .25 * (1 - in_brick)) * (0.92 + .08 * fine)
paint = np.array([0xF4, 0xEF, 0xE4], np.float32)
img = img * (1 - lm[..., None]) + paint * (0.9 + 0.1 * edge)[..., None] * lm[..., None]

# 旧球印：淡淡的绿灰毛圆斑，集中在白线上方
marks = np.zeros((H, W), np.float32)
for _ in range(70):
    mx = rng.normal(1250, 380); my = rng.normal(line_y - 260, 170)
    r = rng.uniform(16, 26)
    marks += np.exp(-(((xx - mx) ** 2 + (yy - my) ** 2) / (r * r))) * rng.uniform(.25, .6)
marks = np.clip(marks, 0, 1) * (yy < WALL_H)
img = img * (1 - .32 * marks[..., None]) + np.array([90, 110, 60], np.float32) * (.32 * marks[..., None])

# —— 地面：南伴绿硬地（略带透视的明暗）+ 墙脚接触阴影 ——
g = np.clip((yy - WALL_H) / (H - WALL_H), 0, 1)
court = np.array([0x16, 0x66, 0x49], np.float32) * (0.82 + .22 * g)[..., None] * (1 + .03 * fine)[..., None]
img = np.where((yy >= WALL_H)[..., None], court, img)
contact = np.exp(-np.clip(yy - WALL_H, 0, None) / 28) * (yy >= WALL_H)
img = img * (1 - .45 * contact[..., None])
# 地上一条白线（底线）
bl = np.clip(1 - np.abs(yy - (WALL_H + 520)) / 7, 0, 1) * 0  # 12-19 HAN：去掉底部白线
img = img * (1 - bl[..., None]) + np.array([0xEE, 0xF4, 0xEE], np.float32) * bl[..., None]

# —— 光：下午太阳从左上；右上角桉树叶影 ——
sun = 1.12 - 0.34 * np.clip((xx * .7 + yy * .5) / (W * .7 + WALL_H * .5), 0, 1)
leaf = np.zeros((H // 4, W // 4), np.float32)
lyy, lxx = np.mgrid[0:H // 4, 0:W // 4].astype(np.float32)
for _ in range(240):
    cx0 = rng.normal(W * .9 / 4, 62); cy0 = rng.normal(WALL_H * .12 / 4, 55)
    ang = rng.normal(1.25, .35); L = rng.uniform(14, 30); Wd = rng.uniform(2.2, 4.5)
    ca, sa = math.cos(ang), math.sin(ang)
    u = (lxx - cx0) * ca + (lyy - cy0) * sa; v = -(lxx - cx0) * sa + (lyy - cy0) * ca
    leaf = np.maximum(leaf, ((u / L) ** 2 + (v / Wd) ** 2 < 1).astype(np.float32))
for _ in range(6):  # 几根细枝
    pass
leaf = ndi.gaussian_filter(leaf, 1.6)
leaf = np.array(Image.fromarray(leaf).resize((W, H), Image.BICUBIC))
leaf *= (yy < WALL_H)
leaf *= 1 - .75 * ((yy > 360) & (yy < 820) & (xx < 1840))
shadow_tint = np.array([.64, .62, .70], np.float32)
img = img * sun[..., None]
img = img * (1 - leaf[..., None] * (1 - shadow_tint) * 1.15)

# —— 这一球：刚碰墙弹开，墙上有它的影子 ——
bx, by, br = 1935, 118, 58
sh = np.exp(-(((xx - (bx + 70)) / (br * 1.25)) ** 2 + ((yy - (by + 60)) / (br * 1.1)) ** 2) * 1.5)
img = img * (1 - .5 * sh[..., None])
# 碰墙的那一点：一枚新鲜的绿球印
fm = np.exp(-(((xx - 1640) ** 2 + (yy - 330) ** 2) / (24 ** 2)))
img = img * (1 - .35 * fm[..., None]) + np.array([170, 200, 70], np.float32) * (.35 * fm[..., None])

# —— 粉笔「正」字计数：打墙的人数连续回合 ——
from PIL import ImageDraw
cm = Image.new('L', (W, H), 0); cd = ImageDraw.Draw(cm)
def zheng(x0, y0, sz, nstroke, jit):
    j = lambda: rng.normal(0, jit)
    S = [((0, 0), (1, 0)), ((.5, 0), (.5, 1)), ((.5, .48), (.92, .48)), ((.12, .42), (.12, 1)), ((-.04, 1), (1.04, 1))]
    for (a, b) in S[:nstroke]:
        cd.line([(x0 + a[0] * sz + j(), y0 + a[1] * sz + j()), (x0 + b[0] * sz + j(), y0 + b[1] * sz + j())], fill=255, width=11)
zx, zy, zs = 1250, 1180, 150
for k in range(3): zheng(zx + k * 205, zy, zs, 5, 2)
zheng(zx + 3 * 205, zy, zs, 3, 2)
cm = np.array(cm).astype(np.float32) / 255
grainc = (rng.random((H, W)) < .62).astype(np.float32)
cm = ndi.gaussian_filter(cm * grainc, .9) * 1.25
cm = np.clip(cm, 0, .82) * (0.75 + 0.25 * in_brick)
cm *= 0  # 12-19 HAN：去掉正字
img = img * (1 - cm[..., None]) + np.array([240, 236, 226], np.float32) * cm[..., None]
img = np.clip(img, 0, 255)
bg = Image.fromarray(img.astype(np.uint8))

# —— 白漆标题（刷在墙上，砖纹透出来）——
paint_svg = C.svg_layer(f'''<g font-family={C.SERIF!r} font-weight="900" fill="#fff">
<text x="70" y="250" font-size="104" letter-spacing="3">打飞了，</text>
<text x="70" y="378" font-size="104" letter-spacing="3">不用说不好意思。</text></g>''')
pm = np.array(C.render_svg(paint_svg))[..., 3].astype(np.float32) / 255
pm = ndi.gaussian_filter(pm, .6)
lum = img.mean(axis=2) / 255
tex = 0.95 + 0.18 * (lum - lum.mean())
pa = pm * (0.97 - 0.12 * (1 - in_brick)) * np.clip(0.94 + 0.06 * fine, 0, 1)
pc = np.array([0xF6, 0xF1, 0xE6], np.float32) * np.clip(tex, .7, 1.05)[..., None] * sun[..., None] * (1 - leaf[..., None] * .25)
img = img * (1 - pa[..., None]) + pc * pa[..., None]
bg = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

from lib import ball
import sys as _s
_s.path.insert(0, _MK)
from lib import COMMON
body = f'''
<defs><linearGradient id="trl" gradientUnits="userSpaceOnUse" x1="690" y1="275" x2="948" y2="66"><stop offset="0" stop-color="#F3ECDD" stop-opacity="0"/><stop offset=".55" stop-color="#F3ECDD" stop-opacity=".55"/><stop offset="1" stop-color="#F3ECDD" stop-opacity=".9"/></linearGradient></defs><path d="M690 275 C770 150 850 84 948 66" fill="none" stroke="url(#trl)" stroke-width="2.6" stroke-dasharray="1.5 9" stroke-linecap="round"/>{ball('D', bx / 2, by / 2, br / 2, rot=-35)}
<rect x="277" y="996" width="112" height="38" rx="19" fill="#F3ECDD"/>
<text x="333" y="1022" text-anchor="middle" font-family={C.SANS!r} font-size="20" font-weight="700" letter-spacing="4" fill="{C.DEEP}">新上线</text>
<text x="411" y="1030" font-family={C.SERIF!r} font-size="44" font-weight="700" letter-spacing="5" fill="#F3ECDD">墨尔本<tspan fill="{C.LIME}">网球墙</tspan>地图</text>
<text x="540" y="1084" text-anchor="middle" font-family={C.SERIF!r} font-size="26" font-weight="500" letter-spacing="4" fill="#F3ECDD" opacity=".9">先跟墙练，练到<tspan fill="{C.LIME}" font-weight="700">敢约人</tspan>。</text>
<path d="M0 1236 Q540 1172 1080 1236 L1080 1350 L0 1350 Z" fill="{C.DEEP}"/>
<path d="M0 1236 Q540 1172 1080 1236" fill="none" stroke="#F3ECDD" stroke-opacity=".28" stroke-width="1"/>
{C.logo(540, 1256, 104)}
{C.url_spaced(540, 1322, 11, .78)}
'''
C.compose(bg, body, OUT, defs=COMMON)
print(OUT)
