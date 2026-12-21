"""手写字转路径：把 Ma Shan Zheng / Zhi Mang Xing（SIL OFL）的字形导成 SVG 路径，出图不依赖系统字体。
hand(text, x, y, size, font='mang', ls=0, jitter=0, seed=1, fill='#fff') → 逐字微旋转 / 微升降的 <g>；x 为左端，y 为基线。"""
import os, random
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = {'mang': 'fonts/ZhiMangXing.ttf', 'shan': 'fonts/MaShanZheng.ttf'}
_cache = {}


def _font(k):
    if k not in _cache:
        f = TTFont(os.path.join(HERE, FONTS[k])); _cache[k] = (f, f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm)
    return _cache[k]


def width(text, size, font='mang', ls=0):
    f, gs, cm, upm = _font(font)
    return sum(gs[cm[ord(c)]].width * size / upm + ls for c in text) - ls


def hand(text, x, y, size, font='mang', ls=0, jitter=0, seed=1, fill='#fff', rot=0):
    f, gs, cm, upm = _font(font); rnd = random.Random(seed); s = size / upm; out = []; cx = x
    for c in text:
        g = gs[cm[ord(c)]]; adv = g.width * s
        pen = SVGPathPen(gs); g.draw(TransformPen(pen, (s, 0, 0, -s, 0, 0))); d = pen.getCommands()
        if d:
            dy = rnd.uniform(-jitter, jitter) * size; a = rot + rnd.uniform(-jitter, jitter) * 60
            out.append(f'<path transform="translate({cx:.1f} {y + dy:.1f}) rotate({a:.1f} {adv/2:.1f} {-size*.35:.1f})" d="{d}"/>')
        cx += adv + ls
    return f'<g fill="{fill}">{"".join(out)}</g>'
