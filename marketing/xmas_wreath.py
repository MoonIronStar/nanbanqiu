"""圣诞「愿你平安」花环（287 夜色 / 288 象牙白）：poster(night) 返回 SVG 内容。

字体按定稿时的样子指定宋体 / 苹方在前（所有者认可的就是这一版），没有时退到思源。
"""
import math
import random
from lib import *
from footer import mark

SER = "'Songti SC','Noto Serif CJK SC',serif"
CX, CY, R = 540, 590, 350

# 叶子渐变：(名, 根部色, 尖端色)
LEAF = [('a', '#082E20', '#155C3D'), ('b', '#0E4630', '#23774F'), ('c', '#1A5E40', '#46966A'),
        ('e', '#4F7C6C', '#A9C6B4'), ('f', '#3F6B60', '#86AC9C'), ('g', '#3C7A45', '#9CBB62'),
        ('r', '#8E1F17', '#D8503A'), ('s', '#B02A1E', '#F0775C')]


def at(t, dr=0):
    return CX + (R + dr) * math.cos(t), CY + (R + dr) * math.sin(t)


def blade(x, y, a, l, w, g, rib=True):
    """一片叶：带弧度的叶形 + 中脉。"""
    mid = f'<path d="M4 0 Q{l * .5:.0f} {-w * .12:.1f} {l * .86:.0f} {w * .05:.1f}" stroke="#E9F2DC" stroke-width="1.3" fill="none" opacity=".34"/>' if rib else ''
    return (f'<g transform="translate({x:.1f} {y:.1f}) rotate({a:.1f})"><path d="M0 0 C{l * .22:.0f} {-w:.0f} {l * .68:.0f} {-w * .82:.0f} {l:.0f} {w * .08:.0f} '
            f'C{l * .66:.0f} {w * .72:.0f} {l * .24:.0f} {w * .9:.0f} 0 0Z" fill="url(#l{g})"/>{mid}</g>')


def layer(rnd, n, grads, lmin, lmax, w, drmin, drmax, rib=True, phase=0):
    """顺时针编织的一圈叶子：沿切线走，向内向外交替张开。"""
    out = ''
    for i in range(n):
        t = i / n * 2 * math.pi + phase + rnd.uniform(-.025, .025)
        x, y = at(t, rnd.uniform(drmin, drmax))
        side = 1 if i % 2 else -1
        a = math.degrees(t) + 90 + side * rnd.uniform(10, 40)
        l = rnd.uniform(lmin, lmax)
        out += blade(x, y, a, l, w * l / lmax, rnd.choice(grads), rib)
    return out


def sprig(rnd, t, dr, s=1.0):
    """澳洲圣诞花：一簇小五瓣花，中间密、边上疏。"""
    x, y = at(t, dr)
    out = ''.join(blade(x, y, rnd.uniform(0, 360), 58 * s, 13 * s, 'b') for _ in range(5))
    pts = sorted(((rnd.gauss(0, 19 * s), rnd.gauss(0, 17 * s)) for _ in range(30)), key=lambda p: -math.hypot(*p))
    for dx, dy in pts:
        r0, g = rnd.uniform(0, 72), rnd.choice('rrs')
        out += ''.join(blade(x + dx, y + dy, r0 + k * 72, 13 * s, 6.5 * s, g, False) for k in range(5))
        out += f'<circle cx="{x + dx:.1f}" cy="{y + dy:.1f}" r="{2.6 * s:.1f}" fill="#FFD9A0"/>'
    return out


def glow(x, y, r, color, op, blur='bl14'):
    return f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="{color}" opacity="{op}" filter="url(#{blur})"/>'


def wreath(night):
    rnd = random.Random(25)
    shade = '#010C08' if night else '#6B5326'
    base = f'<circle cx="{CX}" cy="{CY + 22}" r="{R}" fill="none" stroke="{shade}" stroke-width="128" opacity="{.6 if night else .2}" filter="url(#bl28)"/>'
    core = f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="#0A3525" stroke-width="44"/>'
    g = base + core
    g += layer(rnd, 150, 'aab', 80, 128, 23, -34, 34)
    g += layer(rnd, 120, 'bbc', 70, 112, 21, -34, 34, phase=.02)
    g += layer(rnd, 54, 'ef', 66, 100, 30, -40, 40, phase=.05)        # 尤加利
    g += layer(rnd, 80, 'ccg', 52, 92, 16, -36, 36, phase=.09)
    # 网球嵌在叶子里，上面再盖几片叶
    for i, (deg, r) in enumerate(((100, 46), (222, 38), (340, 42))):
        x, y = at(math.radians(deg), 4)
        g += glow(x + 8, y + 16, r, shade, .7) + ball(f'w{night}{i}', round(x), round(y), r, deg + 40)
        for k, off in enumerate((-.19, -.135)):
            px, py = at(math.radians(deg) + off, (-1) ** k * 24)
            g += blade(px, py, deg + 90 + (-1) ** k * 24, 66, 14, 'c')
    for deg, dr, s in ((30, 8, 1.06), (47, -16, .66), (160, -2, .98), (268, -10, .72), (290, 14, .9), (308, -8, .58)):
        g += sprig(rnd, math.radians(deg), dr, s)
    # 细灯串：一条绕着花环起伏的线 + 暖光点
    wire = 'M' + ' L'.join('{:.0f} {:.0f}'.format(*at(t, 44 * math.sin(t * 7 + .6))) for t in (i / 240 * 2 * math.pi for i in range(241)))
    g += f'<path d="{wire}" fill="none" stroke="#E7C679" stroke-width="1.6" opacity=".55"/>'
    for i in range(26):
        t = i / 26 * 2 * math.pi + .07
        x, y = at(t, 44 * math.sin(t * 7 + .6))
        s = rnd.uniform(.75, 1.2)
        g += glow(x, y, round(26 * s), '#FFBE55', .75) + glow(x, y, round(9 * s), '#FFE3A0', .95, 'bl6') + f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{4.6 * s:.1f}" fill="#FFFBEA"/>'
    # 底部一个细红缎带结
    bx, by = at(math.pi / 2, 20)
    bx -= 150
    by -= 36
    g += f'''<g transform="translate({bx + 150:.0f} {by + 44:.0f}) scale(.82)">
<path d="M-8 6 C-26 52 -30 92 -66 138 L-44 134 L-40 156 C-10 112 -4 62 8 10Z" fill="#96241A"/>
<path d="M8 6 C24 56 44 88 70 128 L48 130 L48 152 C16 116 2 66 -8 10Z" fill="#B23527"/>
<path d="M0 0 C-30 -46 -108 -44 -96 0 C-86 36 -30 24 0 0Z" fill="#C23F2D"/><path d="M0 0 C30 -46 108 -44 96 0 C86 36 30 24 0 0Z" fill="#AE3224"/>
<path d="M-18 -6 C-40 -24 -70 -26 -82 -8 M18 -6 C40 -24 70 -26 82 -8" stroke="#F08A70" stroke-width="4" fill="none" opacity=".6" stroke-linecap="round"/>
<ellipse rx="18" ry="16" fill="#8E1F17"/></g>'''
    return g


def tx(t, y, size, fill, font=SER, weight=900, ls=10, op=1):
    return f'<text x="{540 + ls / 2:.0f}" y="{y}" text-anchor="middle" font-family="{font}" font-weight="{weight}" font-size="{size}" letter-spacing="{ls}" fill="{fill}" opacity="{op}">{t}</text>'


def poster(night):
    rnd = random.Random(7)
    defs = '<defs>' + ''.join(f'<linearGradient id="l{n}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>' for n, a, b in LEAF)
    if night:
        defs += '<radialGradient id="bg" cx="50%" cy="44%" r="70%"><stop offset="0" stop-color="#24684A"/><stop offset=".5" stop-color="#103D2C"/><stop offset="1" stop-color="#061D16"/></radialGradient></defs>'
        back = f'<rect width="{W}" height="{H}" fill="url(#bg)"/>' + glow(CX, CY, 210, '#FFC266', .2, 'bl60') + glow(CX, CY, 100, '#FFD58C', .16, 'bl60')
        ink, soft, accent, ring, dots = '#FFF5DE', '#E9DFC6', '#FFD88A', '#061D16', '#C6EA3D'
        dust = ''.join(glow(rnd.uniform(40, 1040), rnd.choice([rnd.uniform(30, 190), rnd.uniform(990, 1200)]), rnd.choice([3, 4, 6, 11]), '#FFD88A', round(rnd.uniform(.16, .5), 2), 'bl6') for _ in range(46))
    else:
        defs += '<radialGradient id="bg" cx="50%" cy="44%" r="72%"><stop offset="0" stop-color="#FFFDF4"/><stop offset=".55" stop-color="#FAF0DA"/><stop offset="1" stop-color="#EBDCBC"/></radialGradient></defs>'
        back = f'<rect width="{W}" height="{H}" fill="url(#bg)"/>' + glow(CX, CY, 220, '#FFE2A0', .6, 'bl60')
        ink, soft, accent, ring, dots = '#163A2C', '#5A4A34', '#A82F22', '#F1E4C8', '#176B4D'
        dust = ''
    body = (f'{defs}{back}{dust}{wreath(night)}'
            f'{tx("愿你", CY - 26, 122, ink, ls=18)}{tx("平安", CY + 130, 122, ink, ls=18)}'
            f'{tx("圣诞快乐", 126, 34, accent, SER, 700, 22)}'
            f'<path d="M270 114 H362 M718 114 H810" stroke="{accent}" stroke-width="1.6" opacity=".7"/>'
            f'{tx("这一年，辛苦了。", 1150, 40, soft, SER, 400, 10)}'
            f'{mark(1274, "#fff" if night else "#0B3B2A", .66, ring=ring, dots=dots)}{grain(.14, not night)}')
    return body.replace(SANS, "'PingFang SC'," + SANS)
