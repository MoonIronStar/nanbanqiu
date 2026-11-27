from lib import C, SANS, tag as _tag, headline as _headline, wordmark as _wordmark, grain as _grain
from . import layer, A
import footer as _footer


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
def footer_mark(cy=1262, color='#fff', size=1.0, sub=False, ring='#0B3B2A', dots='#C6EA3D', op=1):
    """新海报落款：纯 logo（footer.mark），不要再用 wordmark；弧形底栏用 footer.with_footer 包整张图。"""
    return A(_footer.mark(cy, color, size, sub, ring, dots, op))


@layer
def top_lockup(x=84, y=86, size=21, overshoot=12, url='www.NanBanQiu.app', color='#F7EBD6', op=.92, **kw):
    """【T-01 左上角落款】`南伴球  网址` + 细线；线长自动 = 文字右端 + overshoot（默认 12px ≈ 3%，所有者 11-26 定）。元素库见 skill nanbanqiu-poster/元素库.md。"""
    return A(_footer.top_lockup(x, y, size, overshoot, url, color, op, **kw))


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
