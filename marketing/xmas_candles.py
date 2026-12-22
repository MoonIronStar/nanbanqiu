"""圣诞「有你在，真好」双烛（289 暖光 / 290 象牙白 / 291 暖光直立）：poster(name, upright) 返回 3:4（1080×1440）的 SVG 内容。

蜡烛是所有者认可的形状：完整、笔直，不加蜡泪；底色明亮温暖。
"""
import math
import random
from lib import *
from footer import mark

SER = "'Songti SC','Noto Serif CJK SC',serif"
TALL, FLOOR = 1440, 1150
PAL = {
    '暖光': dict(bg=[(0, '#FFE7B4'), (.26, '#F2A566'), (.55, '#BC5A45'), (1, '#8A3A3C')], table=('#A4553F', '#7A3632'), line='#FFD9A0',
               t1='#FFF9EC', t2='#FFFDF4', sub='#FFF3DC', hi='#FFEFC6', wax=('#FFF9EC', '#F6E5C4'), ink='#fff', ring='#7A3632', glow=('#FFF2C8', .75)),
    '象牙白': dict(bg=[(0, '#FFE9B0'), (.34, '#FDF0D2'), (1, '#F6E9CF')], table=('#EEDCB8', '#E6D0A6'), line='#D2AE74',
                t1='#163A2C', t2='#A82F22', sub='#5A4A34', hi='#A82F22', wax=('#FFFDF6', '#EBD3A2'), ink='#0B3B2A', ring='#E9D6AE', glow=('#FFD36E', .6)),
}


def tx(t, y, size, fill, weight=900, ls=10):
    return f'<text x="{540 + ls / 2:.0f}" y="{y}" text-anchor="middle" font-family="{SER}" font-weight="{weight}" font-size="{size}" letter-spacing="{ls}" fill="{fill}">{t}</text>'


def glow(x, y, r, color, op, blur='bl28'):
    return f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="{color}" opacity="{op}" filter="url(#{blur})"/>'


def candle(x, ang, h, band):
    return f'''<g transform="translate({x} {FLOOR}) rotate({ang})"><rect x="-46" y="{-h}" width="92" height="{h}" rx="15" fill="url(#wax)"/>
<rect x="-31" y="{-h + 12}" width="14" height="{h - 32}" rx="7" fill="#fff" opacity=".55"/><ellipse cy="{-h + 2}" rx="46" ry="12" fill="#FFDD9C"/><ellipse cy="{-h + 2}" rx="28" ry="6" fill="#FFF0C8"/>
<rect x="-46" y="-98" width="92" height="26" fill="{band}"/><path d="M0 {-h - 2} v-24" stroke="#5A3822" stroke-width="6" stroke-linecap="round"/></g>'''


def flame(x, y, s, a, g):
    halo = glow(x, y - 55 * s, round(170 * s), g[0], g[1] * .7, "bl60") + glow(x, y - 55 * s, round(60 * s), g[0], g[1])
    return halo, f'''<g transform="translate({x:.0f} {y:.0f}) rotate({a}) scale({s})"><path d="M0 0 C-40 -10 -44 -56 0 -136 C44 -56 40 -10 0 0Z" fill="url(#fl)"/>
<path d="M0 -6 C-20 -14 -22 -42 0 -84 C22 -42 20 -14 0 -6Z" fill="#FFF8DC"/></g>'''


def _draw(p, upright):
    rnd = random.Random(12)
    defs = ('<defs><radialGradient id="bg" gradientUnits="userSpaceOnUse" cx="540" cy="830" r="900">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in p['bg']) + '</radialGradient>'
            f'<linearGradient id="tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{p["table"][0]}"/><stop offset="1" stop-color="{p["table"][1]}"/></linearGradient>'
            f'<linearGradient id="wax" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="{p["wax"][1]}"/><stop offset=".4" stop-color="{p["wax"][0]}"/><stop offset="1" stop-color="{p["wax"][1]}"/></linearGradient>'
            '<linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC14D"/><stop offset=".6" stop-color="#FFAE34"/><stop offset="1" stop-color="#F5842A"/></linearGradient></defs>')
    dots = ''
    for _ in range(46):
        x, y = rnd.uniform(40, 1040), rnd.uniform(40, 800)
        if 220 < x < 860 and 180 < y < 530: continue
        rr = rnd.choice([3, 4, 5, 9, 14])
        dots += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rr}" fill="{p["glow"][0]}" opacity="{rnd.uniform(.35, .8):.2f}" filter="url(#bl6)"/>'
    spec = [(452, 0, 430, '#C8402F'), (628, 0, 352, '#176B4D')] if upright else [(360, 19.6, 400, '#C8402F'), (720, -19.6, 400, '#176B4D')]
    candles, halos, flames = '', '', ''
    for i, (x, ang, h, band) in enumerate(spec):
        candles += candle(x, ang, h, band)
        a = math.radians(ang)
        halo, fire = flame(x + (h + 24) * math.sin(a), FLOOR - (h + 24) * math.cos(a), (1.1, .9)[i], (5, -5)[i], p['glow'])
        halos += halo
        flames += fire
    shadows = ''.join(f'<ellipse cx="{x + 12}" cy="{FLOOR + 6}" rx="{rx}" ry="13" fill="#4A1E10" opacity=".3" filter="url(#bl6)"/>' for x, rx in ((spec[0][0], 70), (spec[1][0], 70), (528, 54)))
    return (f'{defs}<rect width="{W}" height="{TALL}" fill="url(#bg)"/>{dots}{glow(540, 740, 200, p["glow"][0], p["glow"][1], "bl60")}'
            f'<rect y="{FLOOR}" width="{W}" height="{TALL - FLOOR}" fill="url(#tb)"/><rect y="{FLOOR}" width="{W}" height="4" fill="{p["line"]}" opacity=".8"/>'
            f'{glow(540, FLOOR + 30, 200, p["glow"][0], .28, "bl60")}{shadows}{candles}{halos}{ball("g", 540, FLOOR - 40, 48, -14)}{flames}'
            f'{tx("圣诞快乐", 130, 32, p["hi"], 700, 22)}<path d="M286 119 H370 M710 119 H794" stroke="{p["hi"]}" stroke-width="1.6" opacity=".8"/>'
            f'{tx("有你在，", 330, 92, p["t1"])}{tx("真好。", 462, 92, p["t2"])}'
            f'{tx("愿这个圣诞，你被温暖照亮。", 1258, 34, p["sub"], 700, 7)}{mark(1362, p["ink"], .7, ring=p["ring"], dots="#C6EA3D" if p["ink"] == "#fff" else "#176B4D")}'
            f'{grain(.1).replace(chr(34) + str(H) + chr(34), chr(34) + str(TALL) + chr(34))}')

def poster(name, upright=False):
    return _draw(PAL[name], upright).replace(SANS, "'PingFang SC'," + SANS)
