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


def far_files():
    """方向 4「远眺」排字要的三样：(无字底图, 球场数据, 球场画面坐标)。刚渲过且三样齐全就用 /tmp/twm 的，
    否则整套退回仓库 素材/（12-29 存的定稿画面）。三样必须同一套：混用会让引线指错地方、处数对不上画面。
    /tmp 里是低清草稿时，出成品要设 NBQ_FAR=素材 强制用存好的底图。"""
    new = [f'/tmp/twm/{f}' for f in ('far_shot.png', 'court.json', 'far_spots.json')]
    old = [_os.path.join(_HERE, '素材', f) for f in ('远眺_无字底图_2160x2700.jpg', '球场位置_1229.json', '远眺_球场画面坐标.json')]
    use = new if all(map(_os.path.exists, new)) and _os.environ.get('NBQ_FAR') != '素材' else old
    print('画面取自', _os.path.dirname(use[0]))
    return use


def svg_layer(body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350"><defs>{defs}</defs>{body}</svg>'


def render_svg(svg, zoom=2):
    b = resvg_py.svg_to_bytes(svg_string=svg, zoom=zoom, font_dirs=['/usr/share/fonts'])
    return Image.open(io.BytesIO(bytes(b))).convert('RGBA')


def compose(bg, body, out, defs=''):
    base = bg if isinstance(bg, Image.Image) else Image.open(bg)
    base = base.convert('RGBA').resize((2160, 2700))
    top = render_svg(svg_layer(body, defs))
    base.alpha_composite(top)
    base.convert('RGB').save(out, optimize=True)
    return out


def logo(cx, cy, w, on='dark'):
    return el.use('M-03', cx, cy, w, on=on)
