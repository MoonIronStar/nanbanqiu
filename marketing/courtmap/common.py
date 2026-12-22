"""公共球场海报共用：SVG 字层（rsvg-convert 渲染）+ numpy 底图合成；官方 logo；颗粒。
坐标一律按 1080×1350 写，Z = 放大倍数（低清 1，高清 2）。"""
import os, sys, subprocess, tempfile, io
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
MK = os.path.dirname(HERE)
sys.path.insert(0, MK)
import el

SERIF = "'Noto Serif CJK SC'"
SANS = "'Noto Sans CJK SC'"
DEEP, GREEN, LIME, CREAM = '#0B3B2A', '#176B4D', '#C6EA3D', '#F3ECDD'
COURT, COURT_D, NET_D = '#2E8A5E', '#1D6244', '#173B2B'   # App 里球场图标的颜色
Z = int(os.environ.get('Z', '1'))
W, H = 1080 * Z, 1350 * Z


def render_svg(body, defs='', w=1080, h=1350, zoom=None):
    zoom = zoom or Z
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>'
    with tempfile.NamedTemporaryFile('w', suffix='.svg', delete=False, encoding='utf-8') as f:
        f.write(svg); p = f.name
    out = subprocess.run(['rsvg-convert', '-z', str(zoom), p], capture_output=True, check=True).stdout
    os.unlink(p)
    return Image.open(io.BytesIO(out)).convert('RGBA')


def to_img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def compose(base, body, out, defs=''):
    base = base if isinstance(base, Image.Image) else to_img(base)
    base = base.convert('RGBA')
    base.alpha_composite(render_svg(body, defs))
    base.convert('RGB').save(out, quality=92) if out.endswith('.jpg') else base.convert('RGB').save(out, optimize=True)
    return out


def logo(cx, cy, w, on='dark'):
    return el.use('M-03', cx, cy, w, on=on)


def grain(img, amt=4.0, seed=0):
    rng = np.random.default_rng(seed)
    return img + rng.normal(0, amt, img.shape[:2])[..., None]


def vignette(img, k=.35, cx=.5, cy=.5):
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx / w - cx) / .75) ** 2 + ((yy / h - cy) / .9) ** 2)
    return img * (1 - k * np.clip(d - .35, 0, 1) ** 1.6)[..., None]


def hexrgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def title(lines, x, y, size, fill='#fff', lh=1.28, weight=900, extra=''):
    t = ''.join(f'<tspan x="{x}" y="{y + i * size * lh:.0f}">{s}</tspan>' for i, s in enumerate(lines))
    return f'<text font-family="{SERIF}" font-weight="{weight}" font-size="{size}" fill="{fill}" letter-spacing="2" {extra}>{t}</text>'


def eyebrow(text, x, y, fill, size=17):
    return f'<text x="{x}" y="{y}" font-family="{SANS}" font-weight="500" font-size="{size}" fill="{fill}" letter-spacing="5">{text}</text>'
