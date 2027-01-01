"""出图后的像素自检（只警告）：字标圆点对比、缩略图可辨、下半部大片空白。文字出界 / 互压在 build.py 的 TEXT_CHECK。
入口：pixel_checks(PIL 图 1080×1350, svg 字符串) → 警告列表。阈值用 87 张已发布海报标定（见 --calibrate）。
"""
import re
# Pillow 在用到的函数里才 import：build.py 开头就引本模块，缺库时要让 ensure_render_deps() 先有机会补装 / 说明

LIME_L = 0.72  # #C6EA3D 的相对亮度，近似


def _lum(rgb):
    f = lambda c: (c / 255 / 12.92) if c / 255 <= .03928 else ((c / 255 + .055) / 1.055) ** 2.4
    r, g, b = (f(c) for c in rgb[:3]); return .2126 * r + .7152 * g + .0722 * b


def dot_contrast(im, svg):
    """字标圆点（荧光黄绿）和它周围底色的对比度；没有字标返回 None。"""
    m = re.search(r'translate\(540 ([\d.]+)\)">\s*<circle cx="-14" cy="-4" r="11"', svg)
    if not m: return None
    cy = float(m.group(1)) - 4
    ring = [im.getpixel((int(526 + r * dx), int(cy + r * dy))) for r in (19, 22) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (.7, .7), (-.7, -.7), (.7, -.7), (-.7, .7))]
    bg = sum(_lum(p) for p in ring) / len(ring)
    hi, lo = max(LIME_L, bg), min(LIME_L, bg)
    return (hi + .05) / (lo + .05)


def thumb_range(im):
    """360 宽缩略图亮度的 5–95 分位跨度（0–255）：太小 = 糊成一片，缩略图认不出。"""
    from PIL import Image
    g = im.convert('L').resize((360, 450), Image.LANCZOS).getdata()
    s = sorted(g); n = len(s); return s[int(n * .95)] - s[int(n * .05)]


def empty_ratio(im, y0=700, y1=1190, cell=45, tol=14):
    """下半部（扣掉字标带）里「几乎纯色」格子的比例：高 = 大片空白。"""
    from PIL import Image
    g = im.convert('L').resize((360, 450), Image.LANCZOS); k = cell // 3
    n = e = 0
    for y in range(y0 // 3, y1 // 3 - k + 1, k):
        for x in range(0, 360 - k + 1, k):
            lo, hi = g.crop((x, y, x + k, y + k)).getextrema(); n += 1; e += (hi - lo) < tol
    return e / n


LIMITS = dict(dot=1.5, thumb=45, empty=.68)


def logo_ringed(svg):
    """字标双球（紧挨着的两颗同色圆）带描边：浅底上就是黑圈，官方标志没有描边（01-01 所有者点名）。"""
    return any('stroke=' in m[1] + m[3] for m in re.finditer(r'<circle ([^>]*fill="([^"]+)"[^>]*)/>\s*<circle ([^>]*fill="\2"[^>]*)/>', svg)
               if m[2].upper() in ('#C6EA3D', '#176B4D', '#0B3B2A'))


def pixel_checks(im, svg):
    out = []
    if logo_ringed(svg): out.append('标志小球有描边（黑圈）：去掉 stroke，用 footer.mark()')
    d = dot_contrast(im, svg)
    if d is not None and d < LIMITS['dot']: out.append(f'字标圆点和底色对比只有 {d:.1f}（<{LIMITS["dot"]}），看不见：底部加深色条再放字标')
    t = thumb_range(im)
    if t < LIMITS['thumb']: out.append(f'缩略图明暗跨度只有 {t}（<{LIMITS["thumb"]}），缩成 360 宽可能认不出主体')
    e = empty_ratio(im)
    if e > LIMITS['empty']: out.append(f'下半部 {e:.0%} 是纯色空白（>{LIMITS["empty"]:.0%}），检查是不是空了一大片')
    return out
