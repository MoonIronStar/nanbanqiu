import math
from lib import W, H
from . import layer, A


@layer
def sunset_hills(sun=(540, 830), ground=1100):
    """日落草坡（p84）：渐变天空 + 光芒 + 光晕 + 鸟 + 云 + 三层平涂山丘。"""
    sx, sy = sun
    rays = ''.join(f'<path d="M{sx} {sy} L{sx + 1400*math.cos(a):.0f} {sy + 1400*math.sin(a):.0f} L{sx + 1400*math.cos(a+.06):.0f} {sy + 1400*math.sin(a+.06):.0f} Z"/>'
                   for a in [math.pi + i * math.pi / 15 for i in range(16)])
    birds = ''.join(f'<path transform="translate({x} {y}) scale({s})" d="M-14 0 Q-7 -9 0 0 Q7 -9 14 0" fill="none" stroke="#0B3B2A" stroke-width="3" stroke-linecap="round"/>'
                    for x, y, s in [(830, 560, 1.1), (910, 520, .8), (190, 640, .8)])
    return A(f'''
<defs><linearGradient id="bgsun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F5F66"/><stop offset=".38" stop-color="#7FB5A8"/><stop offset=".66" stop-color="#F6C69A"/><stop offset="1" stop-color="#FFD9A0"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bgsun)"/>
<g fill="#FFF6D8" opacity=".17">{rays}</g>
<circle cx="{sx}" cy="{sy}" r="360" fill="#FFE9B0" opacity=".55" filter="url(#bl60)"/>
<circle cx="{sx}" cy="{sy}" r="92" fill="#FFF3C8"/>
{birds}
<g opacity=".95"><ellipse cx="170" cy="740" rx="150" ry="28" fill="#FFF6E6" filter="url(#bl14)"/><ellipse cx="920" cy="700" rx="170" ry="30" fill="#FFF6E6" filter="url(#bl14)"/></g>
<path d="M0 930 Q300 880 580 935 T1080 915 V1350 H0 Z" fill="#6FA58A"/>
<path d="M0 985 Q320 945 640 990 T1080 975 V1350 H0 Z" fill="#8CC27A"/>
<path d="M0 1040 Q300 1010 560 1040 T1080 1030 V1350 H0 Z" fill="#B5DA86"/>''',
             ground=ground, light=sun, safe=(80, 100, 1000, 600), top='#1F5F66')


@layer
def sunset_front():
    """日落草坡的最前一条深绿带，盖在角色脚下。"""
    return A('<path d="M0 1186 Q540 1156 1080 1186 V1350 H0 Z" fill="#0B3B2A"/>')


@layer
def night_glow(top='#14503B', mid='#2B6F4E', bot='#0A2A1E', glow=(540, 700), ground=1062):
    """暮色深绿底 + 一团暖光 + 地面阴影（p85）。"""
    return A(f'''
<defs><linearGradient id="bgnight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/><stop offset=".55" stop-color="{mid}"/><stop offset="1" stop-color="{bot}"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bgnight)"/>
<circle cx="{glow[0]}" cy="{glow[1]}" r="330" fill="#FFD98A" opacity=".28" filter="url(#bl60)"/>
<ellipse cx="540" cy="{ground}" rx="400" ry="34" fill="#000" opacity=".45" filter="url(#bl28)"/>''',
             ground=ground, light=glow, safe=(80, 100, 1000, 560), top=top)


@layer
def flat_tray(bg='#0E4331', tray='#0B3B2A', y=400):
    """纯色底 + 虚线描边的平铺托盘（p86 俯拍）。"""
    return A(f'''
<rect width="{W}" height="{H}" fill="{bg}"/>
<rect x="40" y="{y}" width="1000" height="800" rx="26" fill="{tray}" stroke="#176B4D" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round"/>''',
             safe=(80, 100, 1000, 380))


@layer
def night_court(net_y=742):
    """夜场球网与网带（p87）：径向夜色 + 网格 + 渐隐 + 网带白边。"""
    mesh = ''.join(f'<path d="M{x} 790 L{x+60} 1180" stroke="#E6F0E9" stroke-width="2" opacity=".18"/><path d="M{x+300} 790 L{x+240} 1180" stroke="#E6F0E9" stroke-width="2" opacity=".18"/>' for x in range(-300, 1100, 60))
    return A(f'''
<defs><radialGradient id="bgcourt" cx="50%" cy="0%" r="95%"><stop offset="0" stop-color="#2C7B5A"/><stop offset=".6" stop-color="#0E4331"/><stop offset="1" stop-color="#04150E"/></radialGradient>
<linearGradient id="fd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E4331" stop-opacity="0"/><stop offset=".8" stop-color="#04150E" stop-opacity=".9"/></linearGradient><clipPath id="nc"><rect x="0" y="790" width="1080" height="400"/></clipPath></defs>
<rect width="{W}" height="{H}" fill="url(#bgcourt)"/>
<g clip-path="url(#nc)">{mesh}<g opacity=".15">{''.join(f'<path d="M0 {y} H1080" stroke="#E6F0E9" stroke-width="2"/>' for y in range(830, 1190, 40))}</g></g>
<rect x="0" y="790" width="1080" height="400" fill="url(#fd)"/><rect x="0" y="{net_y}" width="1080" height="56" fill="#F4F7F2"/><rect x="0" y="796" width="1080" height="10" fill="#000" opacity=".3"/>
<path d="M0 {net_y} H1080" stroke="#fff" stroke-width="3"/>''',
             ground=net_y, light=(540, 0), safe=(80, 100, 1000, 560), top='#2C7B5A')


@layer
def wide_court(w=1080, h=460, top='#0B3B2A', mid='#176B4D', bot='#072A1D', ground=372):
    """2.35:1 横幅（公众号头图）：深绿渐变 + 中间一团暖光 + 一条球场底线 + 地面渐暗。原生 1080×460。"""
    return A(f'''
<defs><linearGradient id="bgwide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/><stop offset=".62" stop-color="{mid}"/><stop offset="1" stop-color="{bot}"/></linearGradient></defs>
<rect width="{w}" height="{h}" fill="url(#bgwide)"/>
<ellipse cx="{w//2}" cy="{h//2 - 10}" rx="420" ry="190" fill="#FFD98A" opacity=".16" filter="url(#bl60)"/>
<path d="M0 {ground} H{w} M{w//2} {ground} V{h}" stroke="#F7EBD6" stroke-width="3" opacity=".22"/>
<path d="M0 {ground} H{w} V{h} H0 Z" fill="#04120C" opacity=".35"/>''',
             ground=ground, light=(w // 2, h // 2), safe=(320, 60, 760, 400), top=top)
