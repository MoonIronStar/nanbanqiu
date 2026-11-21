"""文字块资产：直接转 lib 的小工具，配置里只写参数。"""
from . import asset
import lib


@asset('tag')
def tag(**kw): return lib.tag(**kw)


@asset('headline')
def headline(**kw): return lib.headline(**kw)


@asset('wordmark')
def wordmark(**kw): return lib.wordmark(**kw)


@asset('grain')
def grain(op=.16, light=False): return lib.grain(op, light)


@asset('caption', safe=(24, 24, 1056, 1326))
def caption(text, x=540, y=1178, size=26, ls=3, op=.8, color='#F7EBD6', anchor='middle'):
    op = ('%g' % op).lstrip('0')  # 与原海报写法一致（.8 而不是 0.8）
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-family="{lib.SANS}" font-weight="500" font-size="{size}" letter-spacing="{ls}" fill="{color}" opacity="{op}">{text}</text>'


@asset('flat_bg')
def flat_bg(fill): return f'<rect width="{lib.W}" height="{lib.H}" fill="{fill}"/>'
