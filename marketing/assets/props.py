import math
from lib import C, SERIF, SANS, ball as _ball
from . import layer, A


@layer
def ball(bid, cx, cy, r, rot=-22):
    return A(_ball(bid, cx, cy, r, rot=rot))


@layer
def shadow(cx, cy, rx, ry, op=.4, blur='bl14'):
    return A(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#000" opacity="{op}" filter="url(#{blur})"/>')


@layer
def can(i, x, y, ang, h=430, w=112):
    """球罐（TENNIS ×3 BALLS）。"""
    return A(f'''<g transform="translate({x} {y}) rotate({ang})">
<defs><linearGradient id="cg{i}" x1="0" x2="1"><stop offset="0" stop-color="#8FB82A"/><stop offset=".3" stop-color="#D7F25A"/><stop offset=".7" stop-color="#B7DB3A"/><stop offset="1" stop-color="#6E9A1E"/></linearGradient>
<linearGradient id="lg{i}" x1="0" x2="1"><stop offset="0" stop-color="#C9BFA6"/><stop offset=".4" stop-color="#F7EBD6"/><stop offset="1" stop-color="#B8AC90"/></linearGradient></defs>
<path d="M{-w} {-h} V0 Q0 28 {w} 0 V{-h}" fill="url(#cg{i})"/>
<path d="M{-w} -300 H{w} V-130 H{-w} Z" fill="url(#lg{i})"/>
<path d="M{-w} -130 Q0 -102 {w} -130" fill="none" stroke="#0B3B2A" stroke-width="3" opacity=".25"/>
<text x="0" y="-232" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="34" fill="#0B3B2A">TENNIS</text>
<text x="0" y="-196" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="22" letter-spacing="6" fill="#0B3B2A" opacity=".75">×3 BALLS</text>
<circle cx="0" cy="-165" r="9" fill="{C['lime']}" stroke="#0B3B2A" stroke-width="2"/>
<ellipse cx="0" cy="{-h}" rx="{w}" ry="24" fill="#DDE3DC"/><ellipse cx="0" cy="{-h}" rx="{w-12}" ry="17" fill="#9AA79F"/>
<path d="M-60 {-h-2} a60 22 0 1 1 120 0" fill="none" stroke="#F4F7F2" stroke-width="7" stroke-linecap="round" transform="translate(0 6)"/>
</g>''', top=(x, y - h))


@layer
def sparks(at, rays):
    """碰杯火花：rays = [[角度, 长度], ...]。"""
    x, y = at
    return A('<g opacity=".95">' + ''.join(f'<path d="M{x} {y} L{x+d*math.cos(a):.0f} {y+d*math.sin(a):.0f}" stroke="#FFF3C8" stroke-width="5" stroke-linecap="round"/>' for a, d in rays) + '</g>')


@layer
def trail(d):
    """球的轨迹虚线。"""
    return A(f'<path d="{d}" fill="none" stroke="{C["lime"]}" stroke-width="5" stroke-dasharray="3 14" stroke-linecap="round" opacity=".8"/>')


@layer
def racket(x, y, rot):
    return A(f'''<g transform="translate({x} {y}) rotate({rot})" stroke="{C['cream']}" stroke-width="7" stroke-linecap="round" fill="none">
<ellipse cx="0" cy="-60" rx="34" ry="46"/><path d="M0 -14 V50"/><path d="M-22 -80 H22 M-26 -60 H26 M-20 -40 H20" stroke-width="2.5" opacity=".7"/>
<path d="M0 50 V90" stroke-width="12"/></g>''')


@layer
def bottle(x, y, rot):
    return A(f'''<g transform="translate({x} {y}) rotate({rot})">
<rect x="-52" y="-150" width="104" height="300" rx="34" fill="#BFE3EE" opacity=".35" stroke="#DDF1F6" stroke-width="4"/>
<path d="M-48 10 H48 V118 Q48 146 20 146 H-20 Q-48 146 -48 118 Z" fill="#7CC4DA" opacity=".75"/>
<rect x="-26" y="-186" width="52" height="40" rx="8" fill="{C['lime']}"/></g>''')


@layer
def sock(x, y, rot):
    return A(f'''<g transform="translate({x} {y}) rotate({rot})"><path d="M-60 -70 H20 V10 Q20 30 60 38 Q96 46 90 78 Q84 104 40 100 H-40 Q-70 98 -60 60 Z" fill="#D8452F"/>
<rect x="-60" y="-86" width="80" height="26" rx="8" fill="#F7EBD6"/><path d="M-30 20 q40 22 70 4" stroke="#F4A593" stroke-width="5" fill="none" opacity=".6"/></g>''')


@layer
def grip(x, y):
    sp = ''.join(f'<path d="M{math.cos(a)*36:.0f} {math.sin(a)*36:.0f} L{math.cos(a)*80:.0f} {math.sin(a)*80:.0f}" stroke="#8FB82A" stroke-width="3"/>' for a in [i*math.pi/9 for i in range(18)])
    return A(f'<g transform="translate({x} {y})"><circle r="82" fill="{C["lime"]}"/><circle r="30" fill="#0B3B2A"/>{sp}</g>')


@layer
def plaster(x, y, rot):
    dots = ''.join(f'<circle cx="{a}" cy="{b}" r="2.6" fill="#C48B5C"/>' for a in (-52, -40, -28, 28, 40, 52) for b in (-10, 0, 10))
    return A(f'<g transform="translate({x} {y}) rotate({rot})"><rect x="-70" y="-24" width="140" height="48" rx="24" fill="#E7B98A"/><rect x="-24" y="-24" width="48" height="48" fill="#F3D9B8"/>{dots}</g>')


@layer
def logo(x, y, size=130, r=.22, bare=False):
    """产品图标（icons/icon.svg，双球 logo）按 size 放在 (x, y) 左上角，圆角 r×size；直接内嵌原文件，不重画。"""
    import os
    src = open(os.path.join(os.path.dirname(__file__), '..', '..', 'icons', 'icon.svg'), encoding='utf8').read()
    inner = src[src.index('>') + 1:src.rindex('</svg>')]
    if bare:  # 无底色无边框：去掉绿色底板，只留双球（球上的镂空圈保留，任何底色上都成立）；按球的范围裁 viewBox
        inner = inner.replace('<rect width="100" height="100" fill="url(#lgs501)"/>', '')
        return A(f'<svg x="{x}" y="{y}" width="{size}" height="{size}" viewBox="11 11 76 76">{inner}</svg>', box=(x, y, x + size, y + size))
    return A(f'<clipPath id="logoclip"><rect x="{x}" y="{y}" width="{size}" height="{size}" rx="{size * r:.0f}"/></clipPath>'
             f'<g clip-path="url(#logoclip)"><svg x="{x}" y="{y}" width="{size}" height="{size}" viewBox="0 0 100 100">{inner}</svg></g>',
             box=(x, y, x + size, y + size))
