"""字层合成：背景 PNG（2160×2700）+ 1080×1350 坐标的 SVG 字层（resvg 2× 渲染）→ 成图。"""
import os as _os
_HERE = _os.path.dirname(_os.path.abspath(__file__))
_MK = _os.path.dirname(_HERE)
_os.makedirs('/tmp/twm', exist_ok=True)

import io, sys
import numpy as np
from PIL import Image
import resvg_py

sys.path.insert(0, _MK)
import el  # 官方标志

SERIF = "'Noto Serif CJK SC'"
SANS = "'Noto Sans CJK SC'"
DEEP, GREEN, LIME, CREAM = '#0B3B2A', '#176B4D', '#C6EA3D', '#F3ECDD'


def svg_layer(body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350"><defs>{defs}</defs>{body}</svg>'


def render_svg(svg, zoom=2):
    b = resvg_py.svg_to_bytes(svg_string=svg, zoom=zoom, font_dirs=['/usr/share/fonts'])
    return Image.open(io.BytesIO(bytes(b))).convert('RGBA')


ZOOM = int(_os.environ.get('NBQ_ZOOM', 2))   # 2=2160x2700，4=4320x5400 高清


def compose(bg, body, out, defs=''):
    base = bg if isinstance(bg, Image.Image) else Image.open(bg)
    base = base.convert('RGBA').resize((1080 * ZOOM, 1350 * ZOOM), Image.LANCZOS)
    top = render_svg(svg_layer(body, defs), ZOOM)
    base.alpha_composite(top)
    base.convert('RGB').save(out, optimize=True)
    return out


def logo(cx, cy, w, on='dark'):
    return el.use('M-03', cx, cy, w, on=on)


def url_spaced(cx, y, size=11, op=.7, fill='#F3ECDD', pitch=1.9):
    """拆字网址 W W W · NANBANQIU · A P P：每个字母单独定位（不成词），点用小圆代替字符，
    Inter Display ExtraLight。比连排文字更不容易被 OCR / 机器识别成网址，人眼仍读得出。"""
    items = [('t', c) for c in 'WWW'] + [('d', '.')] + [('t', c) for c in 'NANBANQIU'] + [('d', '.')] + [('t', c) for c in 'APP']
    p = size * pitch
    gap = p * .55                                   # 点两侧额外留白
    widths = [(p * .55 if k == 'd' else p) + (gap * 2 if k == 'd' else 0) for k, _ in items]
    x = cx - sum(widths) / 2
    out = f'<g opacity="{op}" fill="{fill}" font-family="\'Inter Display\',\'Inter\'" font-size="{size}" font-weight="200" text-anchor="middle">'
    for (k, c), w in zip(items, widths):
        mid = x + w / 2
        out += (f'<circle cx="{mid:.1f}" cy="{y - size * .08:.1f}" r="{size * .07:.2f}"/>' if k == 'd'
                else f'<text x="{mid:.1f}" y="{y}">{c}</text>')
        x += w
    return out + '</g>'
