"""「江山多娇，去打一场。」收藏印版：俯视的墨尔本青绿地图（海湾轮廓一眼认出），每片真实球场是一方朱砂印（古画上的收藏印）。
地图 © OpenStreetMap contributors；地形 Terrain Tiles（含 © Geoscience Australia）必须署名。印章互相推开一点，位置是示意。
跑：python3 -B p9_收藏印.py seal 输出.png（纯平面，十几秒；底图缓存来自 p6 的 painting()）"""
import sys
ARG = sys.argv[:]; sys.argv = ['p6', 'lib', *ARG[2:3], '540', '8']
from p6_江山图卷 import *
import p6_江山图卷 as S6
OUT = ARG[2]; W, H = 1080, 1350; K = 24.0; CX, CY = 5.0, -8.5                    # 每公里像素、画心
sx = lambda x: W / 2 + (x - CX) * K; sy = lambda y: H * .60 - (y - CY) * K
u0, u1 = CX - W / 2 / K, CX + W / 2 / K; v1, v0 = CY + H * .60 / K, CY - H * .40 / K
rg = np.random.default_rng(4); Q = 2
gx, gy = np.meshgrid(np.linspace(u0, u1, W * Q), np.linspace(v1, v0, H * Q)); ro, co = (Y1 - gy) / (Y1 - Y0) * 1199, (gx - X0) / (X1 - X0) * 1199
smp = lambda a, s=0: ndi.map_coordinates(ndi.gaussian_filter(a.astype(np.float32), s), [ro, co], order=1, mode='nearest')
mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]; ss = lambda v, a, b: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1))
z, sea = smp(rel, 1.2), np.clip(smp(SEA, 1) * 3 - 1, 0, 1); wash = np.array(Image.fromarray((ndi.gaussian_filter(rg.normal(0, 1, (68, 54)), 3) * 10).astype(np.float32)).resize((W * Q, H * Q), Image.BICUBIC))
c = mix(hx('E9DDB6'), hx('B9CBA0'), np.clip(.5 + wash * .3, 0, 1)); c = mix(c, hx('5E9F80'), ss(z + wash * .015, .03, .20)); c = mix(c, hx('1F6A5C'), ss(z + wash * .02, .16, .45)); c = mix(c, hx('1D4F6E'), ss(z, .4, .85))
dy, dx = np.gradient(ndi.gaussian_filter(z, 2)); c = c * np.clip(1 + (dx * .8 + dy * .9) * -26, .72, 1.22)[..., None]
d = json.load(open(os.path.join(os.path.dirname(HERE), 'digest', 'osm_melb.json'))); im = {k: Image.new('L', (W * Q, H * Q)) for k in ('pk', 'rv', 'rd')}; D = {k: ImageDraw.Draw(v) for k, v in im.items()}
P = lambda l: [(sx(x) * Q, sy(y) * Q) for x, y in (XY(*q) for q in l)]
for k in ('park', 'wood', 'grass'):
    for p in d[k]:
        if len(p[0]) > 2: D['pk'].polygon(P(p[0]), fill=255)
for k, w, o in (('s', 1, 90), ('p', 2, 150), ('t', 2, 210), ('m', 3, 255)):
    for l in d[k]:
        if len(l) > 1: D['rd'].line(P(l), fill=o, width=w)
yr = json.load(open(os.path.join(os.path.dirname(HERE), 'digest', 'yarra_main.json')))
for l in d['river']:
    if len(l) > 1: D['rv'].line(P(l), fill=190, width=4, joint='curve')
D['rv'].line(P(yr), fill=255, width=11, joint='curve')
allx = np.array([XY(*q) for k in ('p', 's') for l in d[k] for q in l]); bx0, by0 = np.percentile(allx, .3, 0); bx1, by1 = np.percentile(allx, 99.7, 0); print('路网范围', bx0, by0, bx1, by1)
FD = ss(np.minimum(np.minimum(gx - bx0, bx1 - gx), np.minimum(gy - by0, by1 - gy)) + wash * 1.2, 0, 6)     # 路网到数据边界淡出
A = lambda k, s: ndi.gaussian_filter(np.asarray(im[k]).astype(np.float32) / 255, s)
c = mix(c, hx('7DB08A'), A('pk', 1.2) * .75 * FD); c = mix(c, hx('FBF1D6'), A('rd', .6) * .8 * FD)
dist = ndi.distance_transform_edt(sea > .5) / Q; wob = np.array(Image.fromarray((ndi.gaussian_filter(rg.normal(0, 1, (90, 72)), 2.5) * 40).astype(np.float32)).resize((W * Q, H * Q), Image.BICUBIC))
wv = np.clip((np.sin((dist + wob * .12 * np.clip(dist / 60, 0, 1)) / 1.75) - .55) * 2.6, 0, 1) * (.18 + .5 * np.exp(-dist / 70))                       # 顺着海岸的水纹
w = mix(hx('0F4A4C'), hx('3E9089'), np.exp(-dist / 38)); w = mix(w, hx('E8DDB4'), wv * .7); c = mix(c, w, sea); c = mix(c, hx('1D6F74'), A('rv', .8) * (1 - sea) * FD)
yy = np.linspace(0, H, H * Q)[:, None] + wash * 16; c = mix(c, hx('F6E7C6'), (1 - ss(yy, 372, 560)) * np.ones_like(z)); c = c * (1 + rg.normal(0, .028, z.shape)[..., None])
bg = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((2160, 2700))
p = places(1.75); s = []
def seal_(x, y, h, hero=False):
    w = h * .56; g = lambda a, b, e, f: f'<line x1="{x + a * w:.2f}" y1="{y + b * h:.2f}" x2="{x + e * w:.2f}" y2="{y + f * h:.2f}"/>'; W2, L2, a, v = .33, .385, .245, .207; lw = max(h * .024, .8)
    q = ''.join(g(k * W2, -L2, k * W2, L2) + g(-W2, k * L2, W2, k * L2) + (g(k * a, -L2, k * a, L2) + g(-a, k * v, a, k * v)) for k in (-1, 1)) + g(0, -v, 0, v) + g(-W2 - .07, 0, W2 + .07, 0)
    return f'<rect x="{x - w / 2:.1f}" y="{y - h / 2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{h * .05:.1f}" fill="#B8331F"/><g stroke="#FBF1DA" stroke-width="{lw:.2f}" stroke-linecap="square" fill="none">{q}</g>'
for x, y in p:
    if 20 < sx(x) < 1040 and 470 < sy(y) < 1240: s.append(seal_(sx(x), sy(y), 30))
hero = seal_(196, 1010, 270)
C.compose(bg, f'''<defs><filter id="r" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/></filter></defs>{"".join(s)}<g filter="url(#r)">{hero}</g>
<g {SER} font-weight="700" fill="{C.DEEP}" font-size="112" letter-spacing="4"><text x="72" y="226">江山多娇，</text><text x="72" y="360">去打一场。</text></g>
<text x="80" y="92" {SAN} font-size="23" letter-spacing="4" fill="{C.GREEN}" font-weight="500">墨尔本公共网球场 · 第二期上线</text>{C.logo(540, 1280, 150)}{credit('#F8EBD1', .75)}''', OUT)
print('seals', len(s))
