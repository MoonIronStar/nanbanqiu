"""方向 4「远眺」的文字排版（只排字，2 秒一张）。画面用 p8_雅拉江山.py far 渲好的 /tmp/twm/far_shot.png，没有就用 素材/ 里存的。
题目化用林升「山外青山楼外楼」。四至地名和处数都从正式站数据算出来，不写死。
跑：python3 -B p8_展签排版.py M|A|B|V 输出（M 定稿）.png"""
import json, os, sys
import compose as C
import numpy as np
from PIL import Image
K, OUT = sys.argv[1:3]; T, M_ = '/tmp/twm', os.path.join(os.path.dirname(os.path.abspath(__file__)), '素材')
def src(tmp, kept): return p if os.path.exists(p := f'{T}/{tmp}') else os.path.join(M_, kept)      # 刚渲的优先；没有就用仓库里存的素材（新容器不用重渲）
d = json.load(open(src('court.json', '球场位置_1229.json'))); P = d.get('places') or d['data']['places']; N = len(P); p = [q for q in P if q.get('suburb')]
f = lambda k, s: max(p, key=lambda q: s * float(q[k]))['suburb']
FOUR = [('东', f('lng', 1)), ('南', f('lat', -1)), ('西', f('lng', -1)), ('北', f('lat', 1))]; print(N, FOUR)
cn = lambda n: ('' if n < 20 else '二三四五六七八九'[n // 10 - 2]) + ('十' if n > 9 else '') + ('' if n % 10 == 0 else '〇一二三四五六七八九'[n % 10])
SER, SAN, INK, RED = f'font-family="{C.SERIF}"', f'font-family="{C.SANS}"', C.DEEP, '#A93B2A'
def t(s, x, y, z, w=400, sp=0, a='start', fam=SER, c=INK, o=1): return f'<text x="{x}" y="{y}" {fam} font-size="{z}" font-weight="{w}" letter-spacing="{sp}" text-anchor="{a}" fill="{c}" opacity="{o}">{s}</text>'
def v(s, x, y, z, w=400, k=1.18, c=INK, o=1): return ''.join(t(q, x, y + z * (.88 + k * i), z, w, 0, 'middle', c=c, o=o) for i, q in enumerate(s))
def ln(x0, y0, x1, y1, w=.9, o=.7): return f'<line x1="{x0}" y1="{y0}" x2="{x1}" y2="{y1}" stroke="{INK}" stroke-width="{w}" opacity="{o}"/>'
def seal(x, y, s='新上线', w=34): return f'<rect x="{x}" y="{y}" width="{w}" height="{w * (.12 + .82 * len(s)):.0f}" rx="3" fill="{RED}"/>' + v(s, x + w / 2, y + w * .14, w * .66, 600, 1.2, '#F8EBD1')
def stamp(sx, sy, w): return f'<rect x="{sx}" y="{sy}" width="{w}" height="{w}" rx="2.5" fill="{RED}"/>' + ''.join(t(q, sx + w * (.735 if i < 2 else .265), sy + w * (.42 if i % 2 == 0 else .86), w * .4, 700, 0, 'middle', c='#F8EBD1') for i, q in enumerate('二期上线'))      # 方印：右起两列「二期 上线」
CRED = '地图 © OpenStreetMap contributors · 地形 Terrain Tiles, © Geoscience Australia'
# 引线注释：只标三处（所有者 12-29：六处还是多，要小、要不显眼）；数字是引线高度
MARK = {'Bulleen': 38, 'Croydon': 66, 'Clayton': 60}
def notes(tr, k, z=12):
    o = ''; Q = json.load(open(src('far_spots.json', '远眺_球场画面坐标.json')))
    for su, h in MARK.items():
        q = [a for a in Q if a[2] == su]
        if not q: print('画面里没有这个区，换一个：', su); continue
        x, y = tr(*max(q, key=lambda a: a[1])[:2]); o += ln(round(x, 1), round(y - h * k, 1), round(x, 1), round(y, 1), .7, .5) + f'<circle cx="{x:.1f}" cy="{y:.1f}" r="1.8" fill="#E2A62E"/>' + t(su, round(x + .6, 1), round(y - h * k - 8, 1), z, 400, 1.2, 'middle', o=.72)
    return o
shot = Image.open(src('far_shot.png', '远眺_无字底图_2160x2700.jpg')).convert('RGB')
def mist(im):                                        # 右下角楼脚隐进雾里（和别的楼一样），署名落在雾上才看得清；雾的颜色和颗粒取自同高度的空处
    a = np.asarray(im).astype(float); H, X = 160, 1640; y0 = 2700 - H; src = a[y0:, 1240:1460]; fog = np.concatenate([src, src[:, ::-1]] * 3, 1)[:, :2160 - X]
    s = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)); yy, xx = np.mgrid[0:H, 0:fog.shape[1]]
    al = (s((yy - 28) / 50) * s(xx / 110) * .93)[..., None]; a[y0:, X:] = a[y0:, X:] * (1 - al) + fog * al; return Image.fromarray(a.round().astype('uint8'))
if K == 'V':                                         # 三竖行：按词断成 墨尔本 / 公共网球场 / 地图，右起、齐顶
    # 字号 62 / 30 / 18 / 13；左块首行齐「墨」、末行齐「场」，左右两块一样高
    b = ''.join(v(q, 977 - i * 84, 68, 62, 500, 1.16) for i, q in enumerate(('墨尔本', '公共网球场', '地图'))) + stamp(790, 232, 38)
    b += t('山外青山场外场', 71, 98, 30, 500, 5) + t('MELBOURNE PUBLIC TENNIS COURT MAP', 72, 128, 13, 400, 1.1, o=.8)
    b += t(f'{cn(N)}处球场', 72, 272, 18, 500, 2) + ln(72, 290, 336, 290, .8, .5)
    for i, (k, s) in enumerate(FOUR): b += t(k, 72, 322 + i * 31, 18, 500) + t(s, 110, 322 + i * 31, 18, 400, .4, o=.9)
    b += notes(lambda x, y: (x, y), 1.1, 12.5) + C.logo(540, 1284, 128, on='light')
    b += t(CRED, 1044, 1330, 10, 400, 0, 'end', SAN).replace('fill=', 'stroke="#F6E7C6" stroke-width="4" stroke-linejoin="round" fill=') + t(CRED, 1044, 1330, 10, 400, 0, 'end', SAN, o=.85); bg = shot
elif K == 'M':                                       # 泼墨（所有者 12-29 选定）：右上「墨」字题名；左上角是他点名不许动的那版（提交 bbb794a）
    from p8_题字方案 import four
    b = four() + t('山外青山场外场', 72, 106, 24, 500, 6) + t('MELBOURNE PUBLIC TENNIS COURT MAP', 73, 131, 11, 400, 2.75, fam=SAN, o=.75) + ln(72, 152, 392, 152)
    for i, (k, s) in enumerate(FOUR): b += t(k, 72, 186 + i * 29, 16, 500) + t(s, 108, 186 + i * 29, 15.5, 400, 1.2)
    b += ln(72, 292, 392, 292) + t(f'城东城西，城南城北，{cn(N)}处球场。', 72, 322, 15.5, 400, 1.6) + notes(lambda x, y: (x, y), 1.1, 12.5) + C.logo(540, 1296, 92, on='light')
    b += ''.join(t(s, 1044, 1321 + i * 12, 8.5, 400, 0, 'end', SAN, o=.62) for i, s in enumerate(CRED.split(' · '))); bg = mist(shot)      # 署名只做小注：右下角两行淡字，不描边
elif K == 'A':
    # 四级字号：题 88 / 款 27 / 文 16 / 注 12.5；四边留 72；题和细线同宽，左右都齐
    L_, R_, Z = 72, 1008, 88; TT, EN = '墨尔本公共网球场地图', 'MELBOURNE PUBLIC TENNIS COURT MAP'
    b = ''.join(t(q, round(L_ - 3 + Z / 2 + i * (R_ - L_ + 6 - Z) / (len(TT) - 1), 1), 149, Z, 500, 0, 'middle') for i, q in enumerate(TT))
    b += t(EN, L_, 188, 16, 400, 3.2, o=.85) + t(f'{cn(N)}处球场', R_, 188, 16, 500, 3, 'end') + ln(L_, 212, R_, 212, .8, .55)
    for i, (k, s) in enumerate(FOUR): x = L_ + i * 262; b += t(k, x, 244, 16, 600) + t(s, x + 26, 244, 16, 400, .3, o=.9)
    b += v('山外青山', 994, 292, 27, 500, 1.26) + v('场外场', 952, 292, 27, 500, 1.26)                       # 题款：竖排、右起，按诗意断句
    b += stamp(934, 410, 36)
    b += notes(lambda x, y: (x, y), 1.1, 12.5)
    b += C.logo(540, 1284, 128, on='light') + t(CRED, 1044, 1330, 10, 400, 0, 'end', SAN).replace('fill=', 'stroke="#F6E7C6" stroke-width="4" stroke-linejoin="round" fill=') + t(CRED, 1044, 1330, 10, 400, 0, 'end', SAN, o=.85); bg = shot
else:
    M, W = 64, 952; y0, y1 = 322, 1106; pw = W * 2; ph = (y1 - y0) * 2; sc = 2160 / pw
    top = int(2700 - ph * sc - 40); bg = Image.new('RGB', (2160, 2700), '#F4EAD2'); bg.paste(shot.crop((0, top, 2160, int(top + ph * sc))).resize((pw, ph), Image.LANCZOS), (M * 2, y0 * 2))
    b = ln(M, 56, M + W, 56, 1.6, 1) + t('墨尔本公共网球场地图', M, 88, 20, 600, 3) + f'<rect x="{M + 246}" y="69" width="66" height="25" rx="3" fill="{RED}"/>' + t('新上线', M + 280, 87, 15, 600, 2, 'middle', c='#F8EBD1') + t('MELBOURNE PUBLIC TENNIS COURT MAP', M + W, 86, 11, 400, 2.4, 'end', SAN, o=.8) + ln(M, 106, M + W, 106)
    b += t('山外青山', M - 4, 199, 74, 500, 10) + t('场外场', M - 4, 291, 74, 500, 10) + t(N, M + W + 4, 291, 196, 200, -8, 'end') + t('处公共球场', M + W - 236, 289, 16, 500, 3, 'end')
    b += f'<rect x="{M}" y="{y0}" width="{W}" height="{y1 - y0}" fill="none" stroke="{INK}" stroke-width=".9" opacity=".55"/>'
    for i, (k, s) in enumerate(FOUR): x = M + i * (W + 24) / 4; b += ln(x, 1130, x + (W + 24) / 4 - 24, 1130) + t(k, x, 1176, 34, 500) + t(s, x, 1204, 15.5, 400, 1.2)
    b += notes(lambda x, y: (M + x * W / 1080, y0 + (y - top / 2) * W / 1080), W / 1080)
    b += t('城东城西，城南城北。楼台之外，处处有场。', M, 1276, 15.5, 400, 2) + t(CRED, M, 1302, 9.5, 400, 0, 'start', SAN, o=.6) + C.logo(M + W - 58, 1272, 116, on='light')
C.compose(bg, b, OUT)
