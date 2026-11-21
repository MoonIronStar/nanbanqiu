"""道具 / 角色资产：球罐、球拍、小毛小绒牵手（p84 的站位算法）。"""
from . import asset
from lib import *
from mao3 import figure3, DOWN_L, DOWN_R


@asset('can_pair', base_y=1050)
def can_pair(a=15, y=1050, xs=(310, 770)):
    """两只球罐碰杯（85）。"""
    def can(i, bx, by, ang):
        h, w = 430, 112
        return f'''<g transform="translate({bx} {by}) rotate({ang})">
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
</g>'''
    sp = ''.join(f'<path d="M540 640 L{540+d*math.cos(t):.0f} {640+d*math.sin(t):.0f}" stroke="#FFF3C8" stroke-width="5" stroke-linecap="round"/>'
                 for t, d in [(-1.9, 90), (-1.45, 120), (-1.0, 90), (-2.3, 60), (-.7, 60)])
    return f'{can(1, xs[0], y, a)}{can(2, xs[1], y, -a)}\n<g opacity=".95">{sp}</g>'


@asset('racket_raised', foot=(850, 1030))
def racket_raised():
    """举起致歉的球拍（87）。"""
    return f'''<g transform="translate(850 1030) rotate(18)" stroke="{C['cream']}" stroke-width="7" stroke-linecap="round" fill="none">
<ellipse cx="0" cy="-60" rx="34" ry="46"/><path d="M0 -14 V50"/><path d="M-22 -80 H22 M-26 -60 H26 M-20 -40 H20" stroke-width="2.5" opacity=".7"/>
<path d="M0 50 V90" stroke-width="12"/></g>'''


@asset('net_cord_ball', ground_y=758)
def net_cord_ball():
    """擦网的球：虚线轨迹 + 网带上的球与阴影（87）。"""
    return f'''<path d="M120 560 Q300 440 470 600" fill="none" stroke="{C['lime']}" stroke-width="5" stroke-dasharray="3 14" stroke-linecap="round" opacity=".8"/>
<path d="M610 680 Q700 700 760 790" fill="none" stroke="{C['lime']}" stroke-width="5" stroke-dasharray="3 14" stroke-linecap="round" opacity=".8"/>
<ellipse cx="545" cy="758" rx="95" ry="14" fill="#000" opacity=".4" filter="url(#bl14)"/>
{ball('n', 540, 668, 78, rot=-40)}'''


@asset('mao_rong_pair', ground_y=1100)
def mao_rong_pair(gy=1100, xm=372, xr=716, rm=150, rr=138):
    """小毛（左）小绒（右）牵手并排站在地面线 gy 上（p84 站位）。"""
    cym, cyr = gy - 1.53 * rm, gy - 1.53 * rr
    mx, my = (xm + xr) / 2, gy - 150
    hm = ((mx - 5 - xm) / rm, (my - cym) / rm)
    hr = ((mx + 5 - xr) / rr, (my - cyr) / rr)
    a1 = figure3('m', xm, 0, rm, dict(L=DOWN_L, R=((1.32, .55), hm), legs='stand'), 'happy', gy=gy)
    a2 = figure3('r', xr, 0, rr, dict(L=((-1.32, .55), hr), R=DOWN_R, legs='stand'), 'happy', gy=gy, char='rong', look=1)
    return a1 + a2


@asset('bag_items', ground_y=1200, safe=(40, 400, 1040, 1200))
def bag_items():
    """球包里的东西（86）：半瓶水 / 不属于自己的球 / 袜子 / 握把带 / 创可贴 + 标签。"""
    def lab(x, y, t, s=None):
        o = f'<text x="{x}" y="{y}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="25" fill="{C["cream"]}">{t}</text>'
        if s:
            o += f'<text x="{x}" y="{y+32}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="21" fill="{C["cream"]}" opacity=".62">{s}</text>'
        return o
    bottle = f'''<g transform="translate(200 720) rotate(-8)">
<rect x="-52" y="-150" width="104" height="300" rx="34" fill="#BFE3EE" opacity=".35" stroke="#DDF1F6" stroke-width="4"/>
<path d="M-48 10 H48 V118 Q48 146 20 146 H-20 Q-48 146 -48 118 Z" fill="#7CC4DA" opacity=".75"/>
<rect x="-26" y="-186" width="52" height="40" rx="8" fill="{C['lime']}"/></g>'''
    sock = f'''<g transform="translate(420 985) rotate(14)"><path d="M-60 -70 H20 V10 Q20 30 60 38 Q96 46 90 78 Q84 104 40 100 H-40 Q-70 98 -60 60 Z" fill="#D8452F"/>
<rect x="-60" y="-86" width="80" height="26" rx="8" fill="#F7EBD6"/><path d="M-30 20 q40 22 70 4" stroke="#F4A593" stroke-width="5" fill="none" opacity=".6"/></g>'''
    grip = f'''<g transform="translate(720 1010)"><circle r="82" fill="{C['lime']}"/><circle r="30" fill="#0B3B2A"/>
{''.join(f'<path d="M{math.cos(a)*36:.0f} {math.sin(a)*36:.0f} L{math.cos(a)*80:.0f} {math.sin(a)*80:.0f}" stroke="#8FB82A" stroke-width="3"/>' for a in [i*math.pi/9 for i in range(18)])}</g>'''
    aid = f'''<g transform="translate(930 850) rotate(-24)"><rect x="-70" y="-24" width="140" height="48" rx="24" fill="#E7B98A"/><rect x="-24" y="-24" width="48" height="48" fill="#F3D9B8"/>
{''.join(f'<circle cx="{x}" cy="{y}" r="2.6" fill="#C48B5C"/>' for x in (-52,-40,-28,28,40,52) for y in (-10,0,10))}</g>'''
    return f'''<rect x="40" y="400" width="1000" height="800" rx="26" fill="#0B3B2A" stroke="#176B4D" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round"/>
<ellipse cx="690" cy="640" rx="190" ry="26" fill="#000" opacity=".35" filter="url(#bl14)"/>
{bottle}{ball('x', 700, 620, 165, rot=-30)}{sock}{grip}{aid}
{lab(200, 960, '半瓶水', '上周的')}
{lab(700, 840, '不知道谁的球', '一直没还')}
{lab(420, 1150, '一只袜子', '另一只在车上')}
{lab(720, 1130, '握把带', '买来没缠')}
{lab(930, 960, '创可贴', '用过一张')}'''
