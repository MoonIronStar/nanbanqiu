from lib import C, SANS, tag as _tag, headline as _headline, wordmark as _wordmark, grain as _grain
from . import layer, A


@layer
def tag(text, **kw):
    return A(_tag(text, **kw))


@layer
def headline(lines, colors=None, **kw):
    if colors: kw['colors'] = tuple(colors)
    return A(_headline(lines, **kw))


@layer
def wordmark(cy=1268, color='#F7EBD6', sub=False, op=.95):
    return A(_wordmark(cy, color, sub=sub, op=op))


@layer
def grain(op=.18, light=False):
    return A(_grain(op, light))


@layer
def note(text, x, y, size=26, ls=3, op=.8, weight=500, color=C['cream']):
    """一行小字（底注 / 气泡旁白）。"""
    return A(f'<text x="{x}" y="{y}" text-anchor="middle" font-family="{SANS}" font-weight="{weight}" font-size="{size}" letter-spacing="{ls}" fill="{color}" opacity="{op}">{text}</text>')


@layer
def label(x, y, t, s=None):
    """物件名 + 一行副标（p86）。"""
    o = f'<text x="{x}" y="{y}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="25" fill="{C["cream"]}">{t}</text>'
    if s: o += f'<text x="{x}" y="{y+32}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="21" fill="{C["cream"]}" opacity=".62">{s}</text>'
    return A(o)
