"""方向 4「远眺」的文字排版（只排字，2 秒一张）。画面用 p8_雅拉江山.py far 渲好的 /tmp/twm/far_shot.png。
题目化用林升「山外青山楼外楼」。四至地名和处数都从正式站数据算出来，不写死。
跑：python3 -B p8_展签排版.py A|B 输出.png"""
import json, sys
import compose as C
from PIL import Image
K, OUT = sys.argv[1:3]; T = '/tmp/twm'
d = json.load(open(f'{T}/court.json')); P = d.get('places') or d['data']['places']; N = len(P); p = [q for q in P if q.get('suburb')]
f = lambda k, s: max(p, key=lambda q: s * float(q[k]))['suburb']
FOUR = [('东', f('lng', 1)), ('南', f('lat', -1)), ('西', f('lng', -1)), ('北', f('lat', 1))]; print(N, FOUR)
cn = lambda n: ('' if n < 20 else '二三四五六七八九'[n // 10 - 2]) + ('十' if n > 9 else '') + ('' if n % 10 == 0 else '〇一二三四五六七八九'[n % 10])
SER, SAN, INK, RED = f'font-family="{C.SERIF}"', f'font-family="{C.SANS}"', C.DEEP, '#A93B2A'
def t(s, x, y, z, w=400, sp=0, a='start', fam=SER, c=INK, o=1): return f'<text x="{x}" y="{y}" {fam} font-size="{z}" font-weight="{w}" letter-spacing="{sp}" text-anchor="{a}" fill="{c}" opacity="{o}">{s}</text>'
def v(s, x, y, z, w=400, k=1.18, c=INK, o=1): return ''.join(t(q, x, y + z * (.88 + k * i), z, w, 0, 'middle', c=c, o=o) for i, q in enumerate(s))
def ln(x0, y0, x1, y1, w=.9, o=.7): return f'<line x1="{x0}" y1="{y0}" x2="{x1}" y2="{y1}" stroke="{INK}" stroke-width="{w}" opacity="{o}"/>'
def seal(x, y, s='新上线', w=34): return f'<rect x="{x}" y="{y}" width="{w}" height="{w * (.12 + .82 * len(s)):.0f}" rx="3" fill="{RED}"/>' + v(s, x + w / 2, y + w * .14, w * .66, 600, 1.2, '#F8EBD1')
CRED = '地图 © OpenStreetMap contributors · 地形 Terrain Tiles, © Geoscience Australia'
# 引线注释：只标三处（所有者 12-29：六处还是多，要小、要不显眼）；数字是引线高度
MARK = {'Bulleen': 38, 'Croydon': 66, 'Clayton': 60}
def notes(tr, k, z=12):
    o = ''; Q = json.load(open(f'{T}/far_spots.json'))
    for su, h in MARK.items():
        q = [a for a in Q if a[2] == su]
        if not q: print('画面里没有这个区，换一个：', su); continue
        x, y = tr(*max(q, key=lambda a: a[1])[:2]); o += ln(round(x, 1), round(y - h * k, 1), round(x, 1), round(y, 1), .7, .5) + f'<circle cx="{x:.1f}" cy="{y:.1f}" r="1.8" fill="#E2A62E"/>' + t(su, round(x + .6, 1), round(y - h * k - 8, 1), z, 400, 1.2, 'middle', o=.72)
    return o
shot = Image.open(f'{T}/far_shot.png').convert('RGB')
if K == 'A':
    L_, R_ = 72, 1008; Z = 80; TT = '墨尔本公共网球场地图'      # 主标题一行通栏：不断句（竖排两列把「公共」和「网球场」拆开过，所有者说读着不舒服）
    b = t('山外青山场外场', L_, 92, 21, 500, 6) + t('MELBOURNE PUBLIC TENNIS COURT MAP', R_ + 2, 90, 11, 400, 2.4, 'end', SAN, o=.75) + ln(L_, 112, R_, 112)
    b += ''.join(t(q, round(L_ + Z / 2 + i * (R_ - L_ - Z) / (len(TT) - 1), 1), 214, Z, 600, 0, 'middle') for i, q in enumerate(TT)) + ln(L_, 250, R_, 250)
    for i, (k, s) in enumerate(FOUR): x = L_ + i * 196; b += t(k, x, 284, 17, 600) + t(s, x + 27, 284, 15, 400, .8)
    b += f'<rect x="{R_ - 92}" y="265" width="92" height="28" rx="3" fill="{RED}"/>' + t('二期上线', R_ - 44.5, 284.5, 16, 600, 3, 'middle', c='#F8EBD1') + t(f'城东城西，城南城北，{cn(N)}处球场。', L_, 322, 15, 400, 1.6, o=.85)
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
