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
