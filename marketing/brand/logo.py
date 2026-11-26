"""南伴球标志（规范 v1.0）：符号 / 横式 / 竖式 / 签名式 / 头像 的 SVG 生成器。

来源：claude.ai 页面 HsgcFhsvmiunzDJ6CM9LMH（标志规范 v1.0）。几何在 100 单位网格里：
  大球 r1=26 圆心(40,40)；小球 r2=16.5 圆心(67,66)；留白环 3.2（小球外镂空 r=19.7）；
  球缝 -22° / +28°，线宽 .14r，平涂单色（球缝与留白环是镂空，透出底色）。
文字已转曲（glyphs.json：南伴球 + 英文 NANBANQIU 字形），不依赖字体。
比例以中文字标墨迹高度 h 为单位（字号 F 时 h=0.94F，F=100 → h=94）。

用法：python3 marketing/brand/logo.py [输出目录]   # 生成 mark / horizontal / stacked / signature / avatar
"""
import json, os, itertools

R1, C1 = 26.0, (40.0, 40.0)
R2, C2 = 16.5, (67.0, 66.0)
RING = 3.2
BBOX = (14.0, 14.0, 83.5, 82.5)      # 符号墨迹外框 69.5 × 68.5
LIME, DEEP, WHITE = '#C6EA3D', '#0B3B2A', '#FFFFFF'
F = 100.0                            # 字号（字身 1000 → scale .1）
H = 94.0                             # 字墨迹高 h = .94F
BASE = 84.9                          # 基线到字墨迹顶
_G = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'glyphs.json')))
_uid = itertools.count(1)


def _seam(r, cx, cy, ang):
    """球缝：两条对称弧（相对圆心），线宽 .14r，作镂空。"""
    a, b, c = r * .669, r * .743, r * .3
    d = (f'M{-a:.2f} {-b:.2f} C{-c:.2f} {-r*.3398:.2f} {-c:.2f} {r*.3398:.2f} {-a:.2f} {b:.2f}'
         f'M{a:.2f} {-b:.2f} C{c:.2f} {-r*.3398:.2f} {c:.2f} {r*.3398:.2f} {a:.2f} {b:.2f}')
    return d


def mark(fill=LIME, x=0.0, y=0.0, s=1.0):
    """符号。(x,y,s) = 100 网格原点平移与缩放；fill 可为 'currentColor'。"""
    n = next(_uid)
    (c1x, c1y), (c2x, c2y) = C1, C2
    return (
        f'<g transform="translate({x:.2f} {y:.2f}) scale({s:.4f})">'
        f'<mask id="nbqma{n}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">'
        f'<rect width="100" height="100" fill="#fff"/>'
        f'<circle cx="{c2x}" cy="{c2y}" r="{R2+RING}" fill="#000"/>'
        f'<path d="{_seam(R1,c1x,c1y,-22)}" transform="translate({c1x} {c1y}) rotate(-22)" '
        f'stroke="#000" stroke-width="{.14*R1:.2f}" stroke-linecap="round" fill="none"/></mask>'
        f'<mask id="nbqmb{n}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">'
        f'<rect width="100" height="100" fill="#fff"/>'
        f'<path d="{_seam(R2,c2x,c2y,28)}" transform="translate({c2x} {c2y}) rotate(28)" '
        f'stroke="#000" stroke-width="{.14*R2:.2f}" stroke-linecap="round" fill="none"/></mask>'
        f'<circle cx="{c1x}" cy="{c1y}" r="{R1}" fill="{fill}" mask="url(#nbqma{n})"/>'
        f'<circle cx="{c2x}" cy="{c2y}" r="{R2}" fill="{fill}" mask="url(#nbqmb{n})"/></g>')


def _mark_h(hgt, left, top, fill):
    """符号按墨迹高 hgt 放置，墨迹外框左上角落在 (left, top)。"""
    s = hgt / 68.5
    return mark(fill, left - BBOX[0] * s, top - BBOX[1] * s, s), 69.5 * s


def _cjk(x, base, fill, f=F, track=.16):
    out, pitch = [], f * (1 + track)
    for i, ch in enumerate('南伴球'):
        out.append(f'<path transform="translate({x - 5.6 + i*pitch:.2f} {base:.2f}) scale({f/1000:.4f} {-f/1000:.4f})" d="{_G["cjk"][ch]}"/>')
    return f'<g fill="{fill}">{"".join(out)}</g>', 3 * f + 2 * f * track - 11.2


def _svg(w, h, body, bg=None):
    r = f'<rect width="{w:.1f}" height="{h:.1f}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.1f} {h:.1f}" width="{w:.0f}" height="{h:.0f}">{r}{body}</svg>'


def horizontal(sym=LIME, ink=WHITE, bg=None):
    """横式：符号高 1.25h，与字上下中线对齐，间距 .75x（x=小球直径），字距 .16em。"""
    hh = 1.25 * H
    m, mw = _mark_h(hh, 0, 0, sym)
    gap = .75 * 2 * R2 * hh / 68.5
    top = (hh - H) / 2
    t, _ = _cjk(mw + gap, top + BASE, ink)
    w = mw + gap + 2 * F * 1.16 + 92.8 + 0.0
    return _svg(w, hh, m + t, bg)


def stacked(sym=LIME, ink=WHITE, bg=None):
    """竖式（无英文行）：符号高 1.9h 水平居中；符号到字 .55h；字距 .24em。"""
    sh = 1.9 * H
    wtext = 2 * F * 1.24 + 92.8
    m, mw = _mark_h(sh, (wtext - 69.5 * sh / 68.5) / 2, 0, sym)
    top = sh + .55 * H
    t, _ = _cjk(0, top + BASE, ink, track=.24)
    return _svg(wtext, top + H, m + t, bg)


def signature(sym=LIME, ink=WHITE, bg=None):
    """签名式：符号高 .55h，中心对准「伴」「球」字缝；符号底到字顶 .12h；字距 .32em。"""
    wtext = 2 * F * 1.32 + 92.8
    sh = .55 * H
    cx = (F * 1.32 - 5.6 + F + F * 2.64 - 5.6) / 2 - .35   # 「伴」「球」字缝（规范值 242.05）
    mw = 69.5 * sh / 68.5
    m, _ = _mark_h(sh, cx - mw / 2, 0, sym)
    top = sh + .12 * H
    t, _ = _cjk(0, top + BASE, ink, track=.32)
    return _svg(wtext, top + H, m + t, bg)


def avatar(size=2048, bg=DEEP, sym=LIME, ink=WHITE):
    """头像 A（竖式比例，居中）：方形，平台自行裁圆。"""
    v = stacked(sym, ink)
    import re
    vw, vh = [float(x) for x in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', v).groups()]
    k = size * .52 / vw * 1.0
    inner = v[v.index('>') + 1:v.rindex('</svg>')]
    return _svg(size, size, f'<g transform="translate({(size-vw*k)/2:.1f} {(size-vh*k)/2:.1f}) scale({k:.4f})">{inner}</g>', bg).replace(f'width="{size:.0f}" height="{size:.0f}"', f'width="{size}" height="{size}"')


if __name__ == '__main__':
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'svg')
    os.makedirs(out, exist_ok=True)
    for name, fn in [('mark', lambda: _svg(69.5, 68.5, mark(LIME, -14, -14))), ('horizontal', horizontal), ('stacked', stacked),
                     ('signature', signature), ('avatar', avatar)]:
        p = os.path.join(out, name + '.svg'); open(p, 'w').write(fn()); print(p)
