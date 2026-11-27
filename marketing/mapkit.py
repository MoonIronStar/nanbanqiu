"""地图海报引擎（真实 OSM 底图）。把 8 轮草稿里验证过的做法收成一个模块：新海报 ≈ 5 行。
用法（海报源文件 marketing/posters/pNN_xxx.py）：
    from lib import *
    import mapkit
    META = dict(id=NN, slug='map-xxx', title='附近有局', lines=['附近有局，', '随时开打。'], style=['地图'], tone='亮色', demo=True, concept='…', use='…')
    def svg(): return mapkit.poster('ball', '鼠尾草')          # kind: ball 大网球窗口 | racket 球拍窗口 | ground 大地透视
命令行预览：python3 marketing/mapkit.py ball 鼠尾草 /tmp/a.png        # 也可 racket / ground
调色板：PALETTES（ball / racket 共用，8 种）；GROUND_PALETTES（ground，3 种）。改色 = 复制一项改色值，不要改函数。
数据：marketing/digest/osm_melb.json（osm_base.py 生成，© OpenStreetMap contributors，海报上要标注）；球场是 treasure.py 的 DEMO 示意数据（demo=True）。
已上线：261 球 / 262 拍 / 263 大地（PR #804）。改引擎后 build.py 要 --force（缓存只认 pNN 源码）；SVG id 全局唯一。
经验与坑：.claude/skills/nanbanqiu-map-poster/SKILL.md ；草稿库：marketing/digest/proto/map_poster/README.md"""
import sys, json, math, ast, re, os, random
MK = os.path.dirname(os.path.abspath(__file__))
if MK not in sys.path: sys.path.insert(0, MK)
from lib import *
import footer
from footer_qr import qr_svg
OSM = json.load(open(os.path.join(MK, 'digest', 'osm_melb.json'), encoding='utf-8'))
_src = open(os.path.join(MK, 'digest', 'treasure.py'), encoding='utf-8').read()
DEMO = ast.literal_eval(re.search(r'DEMO = (\[.*?\])\n', _src, re.S).group(1))   # (名, 区, lng, lat, 局数, 空位)
COS = math.cos(math.radians(37.87))
CLAY, CREAM, DEEP, LIME, SAND = '#C95F36', '#F4E7D0', '#0B3B2A', '#C6EA3D', '#FFE9D0'
HEAD = ('附近有局，', '随时开打', '。')
def esc(s): return str(s).replace('&', '&amp;')
def mapl(pal, box, K, lng_c, lat_c, cid, chip=True, avoid=(), chip_dx=40, chip_dy=-98):
    x0, y0, x1, y1 = box; CX, CY = (x0 + x1) / 2, (y0 + y1) / 2
    P = lambda lng, lat: (CX + (lng - lng_c) * K, CY + (lat_c - lat) * K / COS)
    poly = lambda rs: ' '.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), r)) + 'Z' for r in rs)
    pth = lambda k: ''.join(poly(p) for p in OSM.get(k, []))
    lin = lambda k: ''.join('M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in map(lambda c: P(*c), l)) for l in OSM.get(k, []))
    random.seed(7)
    m = f'<clipPath id="{cid}"><rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}"/></clipPath><g clip-path="url(#{cid})"><rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}" fill="{pal['land']}"/>'
    m += ''.join(f'<path d="{pth(k)}" fill="{pal['green']}" fill-rule="evenodd"/>' for k in ('grass', 'wood', 'park'))
    m += f'<path d="{pth("ocean")}" fill="{pal['sea']}" fill-rule="evenodd"/><path d="{pth("water")}" fill="{pal['sea']}" fill-rule="evenodd"/><path d="{lin("river")}" stroke="{pal['sea']}" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
    if pal.get('rail', True): m += f'<path d="{lin("rail")}" fill="none" stroke="{pal['road']}" stroke-opacity=".28" stroke-width=".8" stroke-dasharray="6 4"/>'
    for k, w, o in [('n', .6, .3), ('r', .8, .32), ('s', 1.3, .6), ('p', 1.9, .78), ('t', 2.4, .9), ('m', 3.0, .95)]:
        if k not in pal.get('rc', 'nrsptm'): continue
        w *= pal.get('rw', 1)
        m += f'<path d="{lin(k)}" fill="none" stroke="{pal['road']}" stroke-opacity="{o*pal.get('ro',1)}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    pins = []
    for nm, sb, lng, lat, gm, sp in sorted(DEMO, key=lambda v: v[5]):
        x, y = P(lng, lat)
        if x0 + 50 < x < x1 - 50 and y0 + 50 < y < y1 - 50 and not any(a[0] < x < a[2] and a[1] < y < a[3] for a in avoid): pins.append((x, y, sp))
    if pal.get('npins'):
        keep = []
        for p_ in sorted(pins, key=lambda p: -p[2]):
            if all(math.hypot(p_[0] - q[0], p_[1] - q[1]) > pal.get('gap', 110) for q in keep): keep.append(p_)
        pins = sorted(keep[:pal['npins']], key=lambda p: p[2])
    if pal.get('ghost'): pins = []
    for i, (x, y, sp) in enumerate(pins):
        r = 8 + sp * 1.8; t = random.random()
        for j in range(2):
            u = (t + j / 2) % 1
            m += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*(1.25+u*3.6)*pal.get('rs',1):.0f}" fill="none" stroke="{pal['ping']}" stroke-opacity="{.95*(1-u):.2f}" stroke-width="{3.2-u*1.4:.1f}"/>'
        m += (f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{3+sp*.8:.1f}" fill="{pal["ping"]}" fill-opacity=".75"/>' if pal.get('ghost') else ball(f'{cid}v{i}', round(x), round(y), r, -22))
    taken = [(x - 70, y - 40, x + 70, y + 40) for x, y, _ in pins] + list(avoid); lab = ''
    for nm, cl, lng, lat in OSM['places']:
        t = nm.upper()
        if t not in ('MELBOURNE', 'ST KILDA', 'RICHMOND', 'BRIGHTON', 'BOX HILL', 'GLEN WAVERLEY', 'FOOTSCRAY', 'NORTHCOTE', 'CAULFIELD', 'DONCASTER', 'CLAYTON', 'BRUNSWICK', 'PRAHRAN', 'HAWTHORN', 'CAMBERWELL', 'MALVERN', 'FITZROY', 'COBURG', 'WILLIAMSTOWN', 'DANDENONG', 'PRESTON', 'MOONEE PONDS'): continue
        x, y = P(lng, lat); w = len(t) * 12 + 8; rc = (x - w / 2, y - 14, x + w / 2, y + 6)
        if x0 + 40 < rc[0] and rc[2] < x1 - 40 and y0 + 30 < rc[1] and rc[3] < y1 - 30 and not any(not (rc[2] < a[0] or rc[0] > a[2] or rc[3] < a[1] or rc[1] > a[3]) for a in taken):
            taken.append((rc[0] - 24, rc[1] - 10, rc[2] + 24, rc[3] + 10))
            lab += f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="13" letter-spacing="5" fill="{pal['ink']}" opacity=".62">{t}</text>'
    if pal.get('labels', True): m += lab
    if chip and pins:
        hx, hy, _ = max(pins, key=lambda p: p[2]); cw, ch = 268, 52
        cx0 = min(max(hx + chip_dx, x0 + 24), x1 - 24 - cw); cy0 = hy + chip_dy
        m += f'<path d="M{hx+14:.0f} {hy-14:.0f} L{cx0+24:.0f} {cy0+ch:.0f}" stroke="{pal['chip']}" stroke-width="1.8" fill="none"/><rect x="{cx0:.0f}" y="{cy0:.0f}" width="{cw}" height="{ch}" rx="26" fill="{pal['chip']}"/><circle cx="{cx0+26:.0f}" cy="{cy0+26:.0f}" r="7" fill="{pal['chipdot']}"/><text x="{cx0+44:.0f}" y="{cy0+33:.0f}" font-family="{SANS}" font-weight="700" font-size="21" letter-spacing="1" fill="{pal['chiptx']}">周六 08:00 · 缺 2 位</text>'
    return m + '</g>'
def qr(x, y, s=116, ink=SAND):
    ty = y + s + 30
    return f'<g>{qr_svg(x, y, s, ink=ink, hole=None)}<circle cx="{x+6}" cy="{ty-5.5}" r="6" fill="{LIME}" stroke="{ink}" stroke-opacity=".6" stroke-width="1.2"/><text x="{x+19}" y="{ty}" textLength="{s-19}" lengthAdjust="spacing" font-family="{SANS}" font-weight="600" font-size="15.5" fill="{ink}">扫码加入球局</text></g>'
def footer_row(ink, dot, bg, qink=None):
    return (f'<g transform="translate(-80 0)">{footer.mark(1226, ink, ring=bg, dots=dot)}</g>' + qr(578, 1160, 116, qink or ink).replace('fill="#C6EA3D"', f'fill="{dot}"'))


def chrome(P, head=HEAD):
    """页眉（左上落款）+ 标题一行 + 底部字标和二维码 + 地图版权。head = (前半句, 后半句, 句号)。"""
    b = footer.top_lockup(color=P['ink'], y=84)
    b += f'<text x="84" y="196" font-family="{SERIF}" font-weight="700" font-size="82" letter-spacing="4" fill="{P["t1"]}">{head[0]}<tspan fill="{P["t2"]}">{head[1]}</tspan>{head[2]}</text>'
    b += footer_row(P['ink'], P['dot'], P['bg'], P['ink'])
    b += credit(P['ink'])
    return b
def credit(ink, x=84, y=1316, anchor='start', op=.62):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-family="{SANS}" font-size="13" letter-spacing="1" fill="{ink}" opacity="{op}">地图 © OpenStreetMap contributors · 球场位置为示意</text>'

def mkpal(bg, g_green, g_sea, g_road, g_ro, wl, wg, wr, ws, t1, t2, ink, outl, ping, dot=LIME):
    base = dict(ink='#000', rc='sptm', rail=False, labels=False, npins=9, gap=95, chip=LIME, chipdot=DEEP, chiptx=DEEP)
    win = dict(base, bg=bg, land=wl, green=wg, sea=ws, road=wr, ro=.9, ping=LIME)
    gh = dict(base, bg=bg, land=bg, green=g_green, sea=g_sea, road=g_road, ro=g_ro, ping=ping, ghost=True, rs=1.7, npins=16, gap=70)
    return dict(bg=bg, win=win, gh=gh, t1=t1, t2=t2, ink=ink, outl=outl, dot=dot)
PALETTES = {
 '红土': mkpal('#C95F36', '#C25830', '#D0704A', '#EE9B76', .36, '#0B3B2A', '#14503A', '#F4E7D0', '#F4E7D0', '#F4E7D0', '#0B3B2A', '#F4E7D0', '#F4E7D0', '#F4E7D0'),
 '澳网蓝': mkpal('#2C68AE', '#2862A5', '#3A78BE', '#8FB6E3', .45, '#0E2A4D', '#143761', '#EAF3FC', '#EAF3FC', '#F2F8FF', '#0E2A4D', '#F2F8FF', '#F2F8FF', '#F2F8FF'),
 '鼠尾草': mkpal('#A8B79B', '#9EAE91', '#B7C5AB', '#7D8F70', .5, '#0B3B2A', '#14503A', '#F4EBD7', '#F4EBD7', '#0B3B2A', '#B4532A', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
 '纸本米': mkpal('#EFE6D2', '#E6DCC3', '#F6EFDD', '#CDBF9F', .6, '#0B3B2A', '#14503A', '#F4EBD7', '#F4EBD7', '#0B3B2A', '#C2410C', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
 '夜玉': mkpal('#176B4D', '#14604A', '#1D7857', '#4FA27F', .5, '#0A3325', '#0F4331', '#E9F7E0', '#E9F7E0', '#F4E7D0', '#C6EA3D', '#F4E7D0', '#F4E7D0', '#F4E7D0'),
 '雾蓝': mkpal('#8FA8B8', '#869FB0', '#9DB4C2', '#6F8CA0', .5, '#12304A', '#1A3E5E', '#EAF0F5', '#EAF0F5', '#12304A', '#B4532A', '#12304A', '#12304A', '#12304A', '#12304A'),
 '蜜桃': mkpal('#E9BBA8', '#E3B09B', '#F0C8B8', '#C9806A', .5, '#0B3B2A', '#14503A', '#FBEDE0', '#FBEDE0', '#0B3B2A', '#C2410C', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
 '芥黄': mkpal('#DDA93F', '#D6A038', '#E6B857', '#B07F1E', .5, '#0B3B2A', '#14503A', '#FFF3D6', '#FFF3D6', '#0B3B2A', '#8A3A12', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
}
def _off(c, d):
    """曲线 c 向两侧各偏移 d，返回两条平行线。"""
    A, B = [], []
    for i, (x, y) in enumerate(c):
        a, b = c[max(i - 1, 0)], c[min(i + 1, len(c) - 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; ln = math.hypot(dx, dy) or 1
        A.append((x - dy / ln * d, y + dx / ln * d)); B.append((x + dy / ln * d, y - dx / ln * d))
    return A, B
def BALLP(P, head=HEAD):
    cx, cy, r = 540, 705, 425; w, g = P['win'], P['gh']
    b = f'<rect width="{W}" height="{H}" fill="{P["bg"]}"/>' + mapl(g, (0, cy - 725, W, cy + 725), 3500, 145.085, -37.855, 'bg', chip=False)
    b += f'<circle cx="{cx+18}" cy="{cy+18}" r="{r}" fill="none" stroke="{P["outl"]}" stroke-width="3.5" opacity=".9"/>'
    s = r / 100; sc = w['sea']
    b += f'<clipPath id="bc"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath><g clip-path="url(#bc)">{mapl(w, (0, cy-r, W, cy+r), 3500, 145.085, -37.855, "bm", chip=True, chip_dx=60, chip_dy=-120)}'
    # 球缝：与小球同一条曲线（真实网球的双瓣缝线），半透明带 + 两条细边线，窗内地图透出来
    b += f'<g transform="translate({cx} {cy}) rotate(-22)">'
    for sg in (-1, 1):
        c = _bez((sg * 67 * s, -74 * s), (sg * 30 * s, -34 * s), (sg * 30 * s, 34 * s), (sg * 67 * s, 74 * s), 60)
        A, B = _off(c, 19)
        b += f'<path d="{_d(c, False)}" fill="none" stroke="{sc}" stroke-opacity=".2" stroke-width="38" stroke-linecap="butt"/>'
        b += ''.join(f'<path d="{_d(l, False)}" fill="none" stroke="{sc}" stroke-opacity=".85" stroke-width="1.7"/>' for l in (A, B))
    b += '</g>'
    # 毛绒质感 + 球体明暗（很淡）
    b += (f'<g transform="translate({cx} {cy}) scale({s})"><circle r="100" fill="#000" filter="url(#fuzz)" opacity=".16" style="mix-blend-mode:multiply"/>'
          f'<circle r="100" fill="url(#bsh)"/></g>')
    b += '</g>'
    b += f'<circle cx="{cx}" cy="{cy}" r="{r-1.5}" fill="none" stroke="{sc}" stroke-opacity=".5" stroke-width="3"/>'
    b += '<defs><radialGradient id="bsh" cx="34%" cy="28%" r="90%"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset=".82" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient></defs>'
    return b + chrome(P, head)

def _sg(v): return 1 if v >= 0 else -1
def egg(rx, ry, n=2.0, k=0.0, N=160, t0=0.0, t1=2 * math.pi):
    """球拍拍头轮廓：略呈蛋形的超椭圆，上宽下窄（局部坐标，原点在拍头中心，y 向下）。"""
    pts = []
    for i in range(N + 1):
        t = t0 + (t1 - t0) * i / N; s, c = math.sin(t), math.cos(t)
        pts.append((rx * _sg(s) * abs(s) ** (2 / n) * (1 + k * c), -ry * _sg(c) * abs(c) ** (2 / n)))
    return pts
def _d(pts, close=True): return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + ('Z' if close else '')
def _bez(p0, p1, p2, p3, n=28):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0], u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    return out
def _ribbon(c, w0, w1):
    """沿中线 c 生成宽度从 w0 渐变到 w1 的带状多边形。"""
    L, R = [], []
    for i, (x, y) in enumerate(c):
        a, b = c[max(i - 1, 0)], c[min(i + 1, len(c) - 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln, dx / ln; w = (w0 + (w1 - w0) * i / (len(c) - 1)) / 2
        L.append((x + nx * w, y + ny * w)); R.append((x - nx * w, y - ny * w))
    return L + R[::-1]
def racket_parts(rx=248, ry=300, fw=36, throat=96, hlen=210):
    """球拍各部件（局部坐标）：返回 dict(frame, shafts, handle, ...)，全是闭合路径 d。"""
    outer, inner, mid = egg(rx + fw / 2, ry + fw / 2), egg(rx - fw / 2, ry - fw / 2), egg(rx, ry)
    frame = _d(outer) + _d(inner[::-1])
    hy0 = ry + fw / 2 + throat; shafts = []
    for sg in (-1, 1):
        t = math.pi + sg * -.58                     # 拍框底部两侧的接点
        px, py = rx * math.sin(t), -ry * math.cos(t)
        c = _bez((px, py - 6), (px * .8, py + 40), (sg * 30, hy0 - 40), (sg * 17, hy0 + 8))
        shafts.append(_d(_ribbon(c, 30, 24)))
    # 拍柄：八角形手感，中段略粗，尾端外扩
    hw = [(0, 22), (.1, 24), (.5, 26), (.86, 27.5), (1, 34)]
    def half(f):
        for (a, wa), (b, wb) in zip(hw, hw[1:]):
            if f <= b: return wa + (wb - wa) * (f - a) / (b - a)
        return hw[-1][1]
    ys = [hy0 - 4 + hlen * i / 30 for i in range(31)]
    hp = [(-half(i / 30), y) for i, y in enumerate(ys)] + [(half(i / 30), y) for i, y in reversed(list(enumerate(ys)))]
    handle = _d(hp)
    return dict(outer=outer, inner=inner, mid=mid, frame=frame, shafts=shafts, handle=handle, hy0=hy0, hend=hy0 - 4 + hlen, half=half, hlen=hlen, rx=rx, ry=ry, fw=fw)

def RACKETP(P, head=HEAD):
    w, g = dict(P['win'], ro=.48), P['gh']
    th = 30; cx, cy = 640, 560
    R = racket_parts(); rx, ry, fw = R['rx'], R['ry'], R['fw']
    frame_c, grip_c, line_c = w['sea'], w['land'], P['bg']
    b = f'<rect width="{W}" height="{H}" fill="{P["bg"]}"/>' + mapl(g, (0, 625 - 725, W, 625 + 725), 3300, 145.075, -37.85, 'rg', chip=False)
    sil = f'<path d="{R["frame"]}" fill-rule="evenodd"/>' + ''.join(f'<path d="{s}"/>' for s in R['shafts']) + f'<path d="{R["handle"]}"/>'
    # 错位描边：整支球拍的外轮廓（并集），用 mask 挖掉内部，只留外圈
    b += (f'<defs><mask id="rko" maskUnits="userSpaceOnUse" x="-600" y="-700" width="1200" height="1700"><rect x="-600" y="-700" width="1200" height="1700" fill="#fff"/><g fill="#000">{sil}</g></mask></defs>'
          f'<g transform="translate({cx+18} {cy+18}) rotate({th})"><g mask="url(#rko)" fill="none" stroke="{P["outl"]}" stroke-width="7" stroke-linejoin="round">{sil}</g></g>')
    b += f'<g transform="translate({cx} {cy}) rotate({th})"><g mask="url(#rko)" fill="none" stroke="{w["land"]}" stroke-width="6" stroke-linejoin="round">{sil}</g></g>'
    inner_pts = R['inner']
    b += f'<clipPath id="rh"><path transform="translate({cx} {cy}) rotate({th})" d="{_d(inner_pts)}"/></clipPath><g clip-path="url(#rh)">{mapl(w, (0, 190, W, 1060), 3300, 145.075, -37.85, "rm", chip=False)}</g>'
    # 拍线：16 根主线 × 19 根横线，夹在拍框内侧；中间略密，两侧略疏，更像真实线床
    iw, ih = rx - fw / 2, ry - fw / 2
    mains = ''.join(f'<line x1="{x:.1f}" y1="{-ih-6}" x2="{x:.1f}" y2="{ih+6}"/>' for x in [iw * (-1 + 2 * (i + 1) / 7) for i in range(6)])
    cross = ''.join(f'<line x1="{-iw-6}" y1="{y:.1f}" x2="{iw+6}" y2="{y:.1f}"/>' for y in [ih * (-1 + 2 * (i + 1) / 8) for i in range(7)])
    b += f'<g transform="translate({cx} {cy}) rotate({th})">'
    b += f'<clipPath id="rl"><path d="{_d(inner_pts)}"/></clipPath><g clip-path="url(#rl)" stroke="{frame_c}" stroke-width="5" stroke-opacity=".8">{mains}{cross}</g>'
    # 拍喉两根杆 + 拍柄
    b += ''.join(f'<path d="{s}" fill="{frame_c}"/>' for s in R['shafts'])
    b += f'<path d="{R["frame"]}" fill="{frame_c}" fill-rule="evenodd"/>'
    # 拍框细节：中线凹槽、穿线孔、顶部护框（深色）
    # 拍柄：深色握把 + 斜向缠带 + 尾端护帽
    hy0, hend, hlen, half = R['hy0'], R['hend'], R['hlen'], R['half']
    b += f'<path d="{R["handle"]}" fill="{frame_c}"/><clipPath id="rgp"><path d="{R["handle"]}"/></clipPath>'
    b += f'<g clip-path="url(#rgp)"><rect x="-40" y="{hy0+26}" width="80" height="{hlen-52}" fill="{grip_c}"/>'
    b += ''.join(f'<line x1="-34" y1="{y+17}" x2="34" y2="{y-17}" stroke="{frame_c}" stroke-opacity=".5" stroke-width="2.6"/>' for y in range(int(hy0 + 32), int(hend - 22), 20))
    b += f'<line x1="0" y1="{hy0+26}" x2="0" y2="{hend-26}" stroke="#000" stroke-opacity=".18" stroke-width="1.4"/>'
    b += ''.join(f'<line x1="{sx*half(.5)*.55:.1f}" y1="{hy0+26}" x2="{sx*half(.5)*.55:.1f}" y2="{hend-26}" stroke="#000" stroke-opacity=".12" stroke-width="1.2"/>' for sx in (-1, 1))
    b += f'<rect x="-40" y="{hy0+14}" width="80" height="12" fill="{frame_c}"/><line x1="-40" y1="{hy0+26}" x2="40" y2="{hy0+26}" stroke="{grip_c}" stroke-opacity=".7" stroke-width="2"/>'
    b += f'<rect x="-40" y="{hend-26}" width="80" height="40" fill="{frame_c}"/><line x1="-40" y1="{hend-26}" x2="40" y2="{hend-26}" stroke="{grip_c}" stroke-opacity=".7" stroke-width="2.4"/>'
    b += f'<line x1="-40" y1="{hend-12}" x2="40" y2="{hend-12}" stroke="{grip_c}" stroke-opacity=".25" stroke-width="1.4"/></g>'
    b += f'<path d="{R["handle"]}" fill="none" stroke="{grip_c}" stroke-opacity=".0"/>'
    b += '</g>'
    return b + chrome(P, head)


def mk(S=1.5, b=.0006, K=3000, lng_near=145.27, lat_c=-37.862, yb=1480, cx=585, lat_shift=0):
    def proj(lng, lat):
        dist = (lng_near - lng) * K; a = (lat - lat_c) * K / COS
        if dist < 0: dist = 0
        f = 1 / (1 + b * dist)
        return cx + S * a * f, yb - S * dist * f, f        # x, y, 缩放
    return proj
def land_scene(pal, proj, nping=7):
    def pts(r, close=False): return 'M' + 'L'.join(f'{proj(*c)[0]:.1f} {proj(*c)[1]:.1f}' for c in r) + ('Z' if close else '')
    poly = lambda rs: ' '.join(pts(r, True) for r in rs)
    polys = lambda k: ' '.join(poly(p) for p in OSM.get(k, []))
    lin = lambda k: ''.join(pts(l) for l in OSM.get(k, []))
    b = f'<rect width="{W}" height="{H}" fill="{pal["sea"]}"/><g mask="url(#gfade)"><g mask="url(#gfade2)">'
    # 陆地 = 保留范围的大矩形 − 海洋（evenodd）
    far = [(144.82, -38.08), (145.32, -38.08), (145.32, -37.62), (144.82, -37.62)]
    b += f'<path d="{pts(far, True)} {polys("ocean")}" fill="{pal["land"]}" fill-rule="evenodd"/>'
    b += f'<path d="{polys("water")}" fill="{pal["sea"]}" fill-rule="evenodd"/>'
    b += ''.join(f'<path d="{polys(k)}" fill="{pal["green"]}" fill-rule="evenodd"/>' for k in ('park', 'grass', 'wood'))
    b += f'<path d="{lin("river")}" stroke="{pal["sea"]}" stroke-width="3" fill="none" stroke-linecap="round"/>'
    for k, w, o in [('s', .9, .35), ('p', 1.5, .6), ('t', 2.0, .8), ('m', 2.6, .9)]:
        b += f'<path d="{lin(k)}" fill="none" stroke="{pal["road"]}" stroke-opacity="{o}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    # 大地向右上方渐隐（蒙版渐变），不再被一刀切断：透明线从 (0,760) 斜到 (1080,600)，往下 260px 全不透明
    b += ('</g></g><defs><linearGradient id="gfade2g" gradientUnits="userSpaceOnUse" x1="0" y1="400" x2="0" y2="620"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="gfade2" maskUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1350"><rect width="1080" height="1350" fill="url(#gfade2g)"/></mask><linearGradient id="gfadeg" gradientUnits="userSpaceOnUse" x1="470" y1="1080" x2="1010" y2="330">'
          '<stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff"/><stop offset=".75" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
          '<mask id="gfade" maskUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1350"><rect width="1080" height="1350" fill="url(#gfadeg)"/></mask></defs>')
    # 球场：立在地面上
    random.seed(7); cand = []
    for nm, sb, lng, lat, gm, sp in DEMO:
        x, y, f = proj(lng, lat)
        if 30 < x < W - 30 and 600 < y < 1120: cand.append((x, y, f, sp))
    keep = []
    for p in sorted(cand, key=lambda p: -p[3]):
        if all(math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.8) > 110 for q in keep): keep.append(p)
    pins = sorted(keep[:nping], key=lambda p: p[1]); out = ''; balls = ''
    for i, (x, y, f, sp) in enumerate(pins):
        R = (26 + sp * 5) / 1.0                                   # 地面半径（世界像素）
        t = random.random()
        for j in range(2):
            u = (t + j / 2) % 1; rr = R * (1.0 + u * 3.2) * f * 1.25
            out += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{rr:.0f}" ry="{rr*.36:.0f}" fill="none" stroke="{pal["ping"]}" stroke-opacity="{.95*(1-u):.2f}" stroke-width="{3.2-u*1.4:.1f}"/>'
        br = (14 + sp * 3) * (0.55 + f * .9)
        out += f'<ellipse cx="{x+br*.25:.0f}" cy="{y+2:.0f}" rx="{br*.95:.0f}" ry="{br*.3:.0f}" fill="{pal["shadow"]}" opacity=".35"/>'
        balls += ball(f'v{i}', round(x), round(y - br * .85), br, -22)
    b += out + balls
    return b, pins
def POSTER(pal, proj):
    b, pins = land_scene(pal, proj)
    hx, hy, hf, hs = max(pins, key=lambda p: p[3]); cw, ch = 268, 52
    cx0 = min(max(hx + 56, 60), W - 60 - cw); cy0 = hy - 150
    b += f'<path d="M{hx+22:.0f} {hy-70:.0f} L{cx0+26:.0f} {cy0+ch:.0f}" stroke="{pal["chip"]}" stroke-width="1.8" fill="none"/><rect x="{cx0:.0f}" y="{cy0:.0f}" width="{cw}" height="{ch}" rx="26" fill="{pal["chip"]}"/><circle cx="{cx0+26:.0f}" cy="{cy0+26:.0f}" r="7" fill="{LIME}"/><text x="{cx0+44:.0f}" y="{cy0+33:.0f}" font-family="{SANS}" font-weight="700" font-size="21" letter-spacing="1" fill="{pal["chiptx"]}">周六 08:00 · 缺 2 位</text>'
    fs = 116
    b += footer.top_lockup(color=pal['t1'], y=84)
    b += f'<text x="80" y="262" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="2" fill="{pal["t1"]}">附近有局<tspan>，</tspan></text><text x="80" y="392" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="2" fill="{pal["t2"]}">随时开打</text>' + ball('hd', 80 + 4 * (fs + 2) + 32, 392 - 18, 21, -22)
    b += f'<g transform="translate(-380 -2)">{footer.mark(1250, pal["f"], ring=pal["land"], dots=LIME)}</g>' + qr(884, 1170, 100, pal['f']).replace('fill="#C6EA3D"', f'fill="{LIME}"')
    b += credit(pal["f"], op=.9)
    return b
GROUND_PALETTES = {
 'clay': dict(sea='#F4E7D0', land='#C95F36', green='#BE5530', road='#FFE9D0', ping='#F4E7D0', shadow='#5A2410', chip='#0B3B2A', chiptx='#F4E7D0', t1='#0B3B2A', t2='#C95F36', f='#F4E7D0', light=True),
 'blue': dict(sea='#E4EEF8', land='#2C68AE', green='#265F9F', road='#F2F8FF', ping='#F2F8FF', shadow='#0A2447', chip='#0E2A4D', chiptx='#F2F8FF', t1='#0E2A4D', t2='#2C68AE', f='#F2F8FF', light=False),
 'jade': dict(sea='#F1ECDA', land='#176B4D', green='#12604A', road='#E9F7E0', ping='#F1ECDA', shadow='#05261B', chip='#0B3B2A', chiptx='#F1ECDA', t1='#0B3B2A', t2='#176B4D', f='#F1ECDA', light=False),
}


def light(c): c = c.lstrip('#'); r, g, b = (int(c[i:i+2], 16) for i in (0, 2, 4)); return (r * .3 + g * .59 + b * .11) > 150

def poster(kind='ball', palette='鼠尾草', head=HEAD):
    """返回整页 HTML（lib.page）。kind: ball | racket | ground；palette 见 PALETTES / GROUND_PALETTES。"""
    if kind == 'ground':
        P = GROUND_PALETTES[palette]; body = POSTER(P, mk()) + grain(.08, light=P['light']); return page(body, bg=P['sea'])
    P = PALETTES[palette]; body = (BALLP if kind == 'ball' else RACKETP)(P, head)
    return page(body + grain(.1, light=light(P['bg'])), bg=P['bg'])

def render_png(html, path):
    from playwright.sync_api import sync_playwright
    open(path + '.html', 'w', encoding='utf-8').write(html)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        pg.goto('file://' + os.path.abspath(path + '.html')); pg.screenshot(path=path); br.close()

if __name__ == '__main__':
    kind, pal, out = (sys.argv[1:4] + ['/tmp/mapkit.png'])[:3] if len(sys.argv) > 3 else (sys.argv[1], sys.argv[2], '/tmp/mapkit.png')
    render_png(poster(kind, pal), out); print(out)
