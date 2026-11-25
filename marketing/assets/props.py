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


RACKET_VARIANTS = {'white': ('#F4F1E8', '#1E2A22'), 'lime': ('#C6EA3D', '#F4F1E8'), 'dark': ('#1E2A22', '#C6EA3D')}


@layer
def racket_pro(x, y, ang, variant='white', s=1.0, sid='r', frame=None, grip=None):
    """详细球拍（拍框 + 线床 + 拍喉 + 手胶，原 moment.racket）；(x,y)=拍柄底端，ang=偏离竖直角度，s 缩放。variant: white / lime / dark；
    也可直接给 frame / grip 色。sid 同图不能重复。简笔版见 racket（线稿）、racket_lean（斜靠）。"""
    f0, g0 = RACKET_VARIANTS[variant]; frame, grip = frame or f0, grip or g0
    return A(f'<g transform="translate({x} {y}) rotate({ang}) scale({s})">'
             f'<clipPath id="rs{sid}"><ellipse cx="0" cy="-330" rx="74" ry="98"/></clipPath>'
             f'<g clip-path="url(#rs{sid})" stroke="#E8E4D6" stroke-width="2.2" opacity=".9">'
             + ''.join(f'<path d="M{-70 + i * 14} -430 V-230"/>' for i in range(11))
             + ''.join(f'<path d="M-80 {-420 + i * 14} H80"/>' for i in range(14)) + '</g>'
             f'<ellipse cx="0" cy="-330" rx="80" ry="104" fill="none" stroke="{frame}" stroke-width="14"/>'
             f'<path d="M-30 -230 L-9 -150 M30 -230 L9 -150" stroke="{frame}" stroke-width="13" stroke-linecap="round"/>'
             f'<rect x="-11" y="-152" width="22" height="70" rx="6" fill="{frame}"/>'
             f'<rect x="-13" y="-84" width="26" height="84" rx="7" fill="{grip}"/>'
             + ''.join(f'<path d="M-13 {-80 + i * 12} l26 -6" stroke="#FFFFFF" stroke-width="1.4" opacity=".25"/>' for i in range(7))
             + '</g>', ground=y)


@layer
def racket_lean(x, y, s, rot=-20):
    """斜靠着的球拍（拍柄着地点 x,y；原 poet.racket_lean）。"""
    return A(f'<g transform="translate({x} {y}) rotate({rot}) scale({s})"><path d="M0 0 V-30" stroke="#3A2A1E" stroke-width="3" stroke-linecap="round"/>'
             '<ellipse cx="0" cy="-44" rx="10" ry="15" fill="none" stroke="#3A2A1E" stroke-width="2.4"/></g>')


@layer
def bag(x, y, s=1.0, lid='b'):
    """球包（米白帆布，绿肩带，侧面 NANBANQIU 标；原 222 手写）。(x,y)=包底中心，s 缩放，lid 同图不能重复。锚点 top=包口中心。"""
    g = (f'<defs><linearGradient id="bag{lid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F7F0E0"/><stop offset=".7" stop-color="#ECE2CC"/>'
         '<stop offset="1" stop-color="#D9CCB0"/></linearGradient></defs>')
    body = (f'<path d="M330 560 Q330 520 380 516 L720 506 Q770 504 772 548 L790 930 Q790 960 760 960 L340 966 Q310 966 312 936Z" fill="url(#bag{lid})"/>'
            '<path d="M340 600 Q550 584 776 590" stroke="#176B4D" stroke-width="26" fill="none"/><path d="M340 600 Q550 584 776 590" stroke="#0E5139" stroke-width="2" fill="none" opacity=".4"/>'
            '<path d="M380 520 Q550 420 720 512" stroke="#176B4D" stroke-width="14" fill="none" stroke-linecap="round"/>'
            '<path d="M350 540 Q550 528 760 532" stroke="#B9AC90" stroke-width="3" stroke-dasharray="5 5" fill="none"/><rect x="700" y="520" width="16" height="34" rx="6" fill="#C6EA3D"/>'
            '<path d="M312 920 Q550 912 790 916 L790 930 Q790 960 760 960 L340 966 Q310 966 312 936Z" fill="#CDBE9E"/>'
            '<path d="M326 570 L314 930 M776 560 L788 916 M330 918 Q550 908 786 912" stroke="#B9AC90" stroke-width="2.4" stroke-dasharray="7 6" fill="none"/>'
            + ''.join(f'<path d="M{a} 640 q{8 if i % 2 else -6} 120 {2 if i % 2 else -4} 260" stroke="#8C7A5A" stroke-width="10" fill="none" opacity=".03"/>' for i, a in enumerate((380, 460, 640, 730)))
            + '<rect x="420" y="720" width="250" height="140" rx="10" fill="none" stroke="#C9BBA0" stroke-width="3"/>'
            f'<text x="545" y="802" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="26" letter-spacing="10" fill="#B9AC90">NANBANQIU</text>')
    return A(f'{g}<g transform="translate({x} {y}) scale({s}) translate(-551 -963)">{body}</g>', ground=y, top=(x, y - 450 * s))
