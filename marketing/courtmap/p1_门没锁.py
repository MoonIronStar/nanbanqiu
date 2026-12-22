"""A「门没锁，网也在。」——站在公园球场的围网外，近处是对焦清楚的铁丝网，门开了一道缝，
门闩垂着，一截链子没上锁；门里是被傍晚的太阳照着的球场（虚焦）。地上是铁丝网的菱形影子。"""
import sys, os
import numpy as np
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C
from cam import Cam

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pc/p1.jpg'
W, H, Z = C.W, C.H, C.Z
IMG_H = 990 * Z                                  # 画面高度，下面是深绿条
rng = np.random.default_rng(5)
FY = 1.7                                         # 围网离镜头 1.7 m
cam = Cam(W, IMG_H, (0., 0., 1.40), -9., 66, cy=IMG_H * .46)
d = cam.rays()
yy, xx = np.mgrid[0:IMG_H, 0:W].astype(np.float32)
SUN = np.array([.55, -.62, -.36]); SUN /= np.linalg.norm(SUN)   # 太阳在左后方，光朝镜头这边
# ======== 背景：门里的球场（之后整体虚焦）========
CX = -1.6                                        # 球场中线相对镜头的 x
BY = FY + 6.4                                    # 底线
L, Wd, Ws = 23.77, 5.485, 4.115
X, Y, T = cam.floor(d)
ground = np.isfinite(T) & (T < 300)
U = X - CX; V = Y - BY
pix = T / cam.f * 1.0
def line(a, c, w, m): return np.clip((w / 2 + pix - np.abs(a - c)) / (2 * pix), 0, 1) * m
inV = (V >= -.05) & (V <= L + .05); inU = np.abs(U) <= Wd + .05
ln = np.zeros_like(X)
for c in (0, L): ln = np.maximum(ln, line(V, c, .08, inU))
for c in (-Wd, Wd, -Ws, Ws): ln = np.maximum(ln, line(U, c, .05, inV))
for c in (L / 2 - 6.4, L / 2 + 6.4): ln = np.maximum(ln, line(V, c, .05, np.abs(U) <= Ws))
ln = np.maximum(ln, line(U, 0, .05, (V >= L / 2 - 6.4) & (V <= L / 2 + 6.4)))
inside = inU & inV
surround = (np.abs(U) < Wd + 3.66) & (V > -6.4) & (V < L + 6.4)
alb = np.where(inside[..., None], C.hexrgb('#3A9A6A'), np.where(surround[..., None], C.hexrgb('#24704F'), C.hexrgb('#3F5E3A')))
alb = alb * (1 - ln[..., None]) + C.hexrgb('#F2F2EA') * ln[..., None]
# 网的影子（太阳在网后，影子往镜头方向拉长）
k = (V - L / 2) / (-SUN[1]) if False else None
t_up = (BY + L / 2 - Y) / (-SUN[1] + 1e-6)          # 从地面点逆着光走到网平面
zc = -SUN[2] * t_up * -1
xc = X - SUN[0] * t_up * -1 - CX
zc = t_up * (-SUN[2])
xc = (X + t_up * (-SUN[0])) - CX
nh = .914 + .156 * (np.abs(xc) / (Wd + .914)) ** 2
net_sh = (Y < BY + L / 2) & (t_up > 0) & (np.abs(xc) <= Wd + .914) & (zc < nh)
sun_lit = 1.0 - .38 * net_sh
floor = alb * (.62 + .5 * sun_lit)[..., None] * C.hexrgb('#FFE2B8')[None, None] / 235
floor = np.where(ground[..., None], floor, 0)
# 天空 + 远处树林
hy = cam.cy
s = np.clip((hy - yy) / hy, 0, 1)
sky = C.hexrgb('#F6D9A6') * (1 - s[..., None]) + C.hexrgb('#CFD9C6') * s[..., None]
img = np.where(ground[..., None], floor, sky)
far_y = BY + L + 6.4 + 4
xs = np.arange(W)
n1 = ndi.gaussian_filter1d(rng.normal(0, 1, W), 25 * Z) * 55 * Z + ndi.gaussian_filter1d(rng.normal(0, 1, W), 5 * Z) * 9 * Z
tree_top = hy - (175 * Z + n1)
treem = (yy > tree_top[None, :]) & (~ground | (Y > far_y))
tc = C.hexrgb('#3E5E3A') * (1 + .12 * ndi.gaussian_filter(rng.normal(0, 1, (IMG_H, W)).astype(np.float32), 6 * Z))[..., None]
# 树冠边上被太阳照亮一点
rim = np.clip((yy - tree_top[None, :]) / (25 * Z), 0, 1)
tc = tc * (1.25 - .35 * rim)[..., None]
img = np.where(treem[..., None], tc, img)
# 远端围网（虚的一层）和网
for yplane, hgt, alpha in ((far_y - 4, 3.6, .18),):
    fx, fz, ft = cam.plane_y(d, yplane)
    m = (fz >= 0) & (fz <= hgt) & (ft < np.where(np.isfinite(T), T, 1e9))
    img = np.where(m[..., None], img * (1 - alpha) + C.hexrgb('#5C6A60') * alpha, img)
nx, nz, nt = cam.plane_y(d, BY + L / 2)
nhh = .914 + .156 * (np.abs(nx - CX) / (Wd + .914)) ** 2
netm = (np.abs(nx - CX) <= Wd + .914) & (nz >= 0) & (nz <= nhh)
img = np.where(netm[..., None], img * .62, img)
tape = netm & (nhh - nz < .055)
img = np.where(tape[..., None], C.hexrgb('#FBF6EA'), img)
for sx in (CX - Wd - .914, CX + Wd + .914):
    a = cam.proj((sx, BY + L / 2, 0)); b = cam.proj((sx, BY + L / 2, 1.07))
    w_ = max(2, int(.08 * cam.f / a[2])); img[int(b[1]):int(a[1]), int(a[0] - w_ / 2):int(a[0] + w_ / 2) + 1] = C.hexrgb('#2A332D')
# 虚焦：远处更虚
bg = np.stack([ndi.gaussian_filter(img[..., c], 5 * Z) for c in range(3)], -1)
# 傍晚的逆光：左上一团暖光
glow = np.exp(-(((xx - W * .08) / (W * .55)) ** 2 + ((yy - IMG_H * .30) / (IMG_H * .45)) ** 2))
bg = bg * np.array([1.04, .99, .9]) + C.hexrgb('#FFC98A') * glow[..., None] * .30
# ======== 近处：铁丝网（固定的网面 + 往里开的门扇）========
P = .07                                         # 菱形边距（m）
WIRE = .0042
def mesh(a, z, scale):
    """在网面坐标 (a, z)（米）上画菱形铁丝网，返回 (覆盖率, 朝光的亮度)。scale = 每像素多少米。"""
    u1 = (a + z) / P; u2 = (a - z) / P
    d1 = np.abs(u1 - np.round(u1)) * P / 1.414; d2 = np.abs(u2 - np.round(u2)) * P / 1.414
    hw = WIRE / 2
    c1 = np.clip((hw + scale * .7 - d1) / (scale * 1.4), 0, 1)
    c2 = np.clip((hw + scale * .7 - d2) / (scale * 1.4), 0, 1)
    # 编织：交叉点附近一根在上，一根在下（轻微明暗）
    cov = np.maximum(c1, c2)
    # 朝光：铁丝的左上沿亮
    side1 = np.sign(u1 - np.round(u1)); side2 = np.sign(u2 - np.round(u2))
    hi = np.where(c1 >= c2, .5 + .5 * side1 * np.clip(1 - d1 / hw, 0, 1), .5 - .5 * side2 * np.clip(1 - d2 / hw, 0, 1))
    return cov, hi
HX, GW, GH = -.62, 1.25, 2.15                    # 门轴的 x、门宽、门高
LX = HX + GW                                     # 门闩柱
fx, fz, ft = cam.plane_y(d, FY)
scale_f = FY / cam.f
fixed = ((fx < HX - .03) | (fx > LX + .03) | (fz > GH + .06)) & (fz >= 0) & (fz <= 3.4)
cov_f, hi_f = mesh(fx, fz, scale_f)
cov_f = cov_f * fixed
# 门扇：绕门轴往里转 58°
phi = np.radians(58)
nrm = np.array([-np.sin(phi), np.cos(phi), 0.])
den = d[..., 0] * nrm[0] + d[..., 1] * nrm[1]
with np.errstate(divide='ignore', invalid='ignore'):
    tg = ((HX - 0) * nrm[0] + (FY - 0) * nrm[1]) / den
gxp = tg * d[..., 0]; gyp = tg * d[..., 1]; gzp = cam.pos[2] + tg * d[..., 2]
sg = (gxp - HX) * np.cos(phi) + (gyp - FY) * np.sin(phi)
leaf = (tg > 0) & (sg >= .03) & (sg <= GW - .03) & (gzp >= .06) & (gzp <= GH - .03)
cov_g, hi_g = mesh(sg, gzp, tg / cam.f)
cov_g = cov_g * leaf
# 门框（圆管 40 mm）：门扇四边 + 中间一根横档
def tube_mask(a, z, scale, segs, r=.021):
    m = np.zeros_like(a); hl = np.zeros_like(a)
    for (a0, z0, a1, z1) in segs:
        if a0 == a1:
            dist = np.abs(a - a0); inside = (z >= z0) & (z <= z1)
        else:
            dist = np.abs(z - z0); inside = (a >= a0) & (a <= a1)
        c = np.clip((r + scale * .7 - dist) / (scale * 1.4), 0, 1) * inside
        m = np.maximum(m, c)
        hl = np.maximum(hl, c * np.clip(1 - dist / r, 0, 1))
    return m, hl
segs_g = [(0, 0.05, 0, GH), (GW, .05, GW, GH), (0, GH, GW, GH), (0, .05, GW, .05), (0, 1.1, GW, 1.1)]
tg_m, tg_h = tube_mask(sg, gzp, tg / cam.f, segs_g)
tg_m = tg_m * (tg > 0) * (gzp > 0) * (gzp < GH + .05) * (sg > -.05) * (sg < GW + .05)
# 固定围网：门轴柱、门闩柱（60 mm）、门上横杆
segs_f = [(HX - .04, 0, HX - .04, 3.4), (LX + .04, 0, LX + .04, 3.4), (-9, GH + .06, 9, GH + .06), (-9, 3.38, 9, 3.38)]
tf_m, tf_h = tube_mask(fx, fz, scale_f, segs_f, .03)
# ======== 地面：近处水泥路 + 铁丝网的影子（光从网后来）========
gX, gY, gT = cam.floor(d)
near = np.isfinite(gT) & (gY < FY)
tb = (FY - gY) / (-SUN[1] + 1e-9)                # 从地面点逆光走到网面
ax = gX + tb * (-SUN[0]); az = tb * (-SUN[2])
covs, _ = mesh(ax, az, .006)
covs = covs * ((ax < HX) | (ax > LX) | (az > GH)) * (az < 3.4)
covs = ndi.gaussian_filter(covs, 1.2 * Z)
conc = C.hexrgb('#CDBFA6') * (1 + .06 * ndi.gaussian_filter(rng.normal(0, 1, (IMG_H, W)).astype(np.float32), .8 * Z))[..., None]
conc = conc * (1.05 - .5 * covs)[..., None]
conc *= np.clip(1.08 - (gT - 1.7) / 25, .7, 1.1)[..., None]
bg = np.where(near[..., None], conc, bg)
# 门里地面（门洞下沿往里）别被水泥覆盖：near 只在网前
# ======== 合成：铁丝网是深色涂塑钢丝，逆光的那边有一道暖边 ========
wire_d = C.hexrgb('#2B3A31'); wire_h = C.hexrgb('#F3D193')
img = bg.copy()
for cov, hi in ((cov_g, hi_g), (cov_f, hi_f)):
    col = wire_d * (1 - hi[..., None] * .2) + wire_h * (np.clip(hi - .62, 0, 1) * 2.4)[..., None] * .9
    img = img * (1 - cov[..., None]) + col * cov[..., None]
for m, hl in ((tg_m, tg_h), (tf_m, tf_h)):
    col = C.hexrgb('#1F2A24') * (1 - m[..., None] * 0) + C.hexrgb('#FFD28A') * (np.clip(hl - .62, 0, 1) * 1.5)[..., None]
    img = img * (1 - m[..., None]) + col * m[..., None]
img = C.vignette(img, .28, .45, .45)
img = C.grain(img, 3.0)
full = np.zeros((H, W, 3), np.float32); full[:] = C.hexrgb(C.DEEP); full[:IMG_H] = img
# ======== 矢量：门闩、垂下的链子、球、字 ========
def P2(x, z, y=FY):
    q = cam.proj((x, y, z)); return q[0] / Z, q[1] / Z
lx, lz = P2(LX + .04, 1.1)
# 链子：从门闩柱上垂下一截（没锁）
links = ''
cx_, cy_ = lx - 4, lz + 6
for i in range(9):
    ang = 0 if i % 2 == 0 else 90
    links += f'<ellipse cx="{cx_ + i * 1.2:.1f}" cy="{cy_ + i * 15:.1f}" rx="{5 if ang==0 else 3:.1f}" ry="{9 if ang==0 else 9:.1f}" fill="none" stroke="url(#steel)" stroke-width="2.8"/>'
gx1, gz1 = P2(HX + GW * np.cos(phi), 1.1, FY + GW * np.sin(phi))
latch = f'<path d="M{lx-2:.1f} {lz-14:.1f} h-22 v26 h22" fill="none" stroke="url(#steel)" stroke-width="6" stroke-linejoin="round"/>'
bx, bz = P2(.55, .0335, FY + 1.3)
br = .0335 * cam.f / (FY + 1.3 - 0) / Z
body = f'''<g filter="url(#soft)">{latch}{links}</g>
<ellipse cx="{bx+br*1.6:.1f}" cy="{bz+br*.7:.1f}" rx="{br*2.4:.1f}" ry="{br*.5:.1f}" fill="#000" opacity=".25"/>
<circle cx="{bx:.1f}" cy="{bz:.1f}" r="{br:.1f}" fill="url(#ball)"/>
{C.eyebrow('新上线 · 墨尔本公共网球场', 84, 1066, C.LIME)}
{C.title(['门没锁，网也在。'], 80, 1150, 70, '#F3EFE4')}
{C.logo(540, 1250, 140)}
<text x="540" y="1316" text-anchor="middle" font-family="{C.SANS}" font-size="13" fill="#FFFFFF" opacity=".5" letter-spacing="4">WWW.NANBANQIU.APP</text>'''
defs = '''<radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#F6FFB0"/><stop offset=".55" stop-color="#C6EA3D"/><stop offset="1" stop-color="#8AA82A"/></radialGradient>
<linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9C4B6"/><stop offset=".5" stop-color="#7C7A72"/><stop offset="1" stop-color="#3C3B37"/></linearGradient>
<filter id="soft"><feDropShadow dx="2" dy="3" stdDeviation="1.5" flood-opacity=".35"/></filter>'''
C.compose(full, body, OUT, defs)
print(OUT)
