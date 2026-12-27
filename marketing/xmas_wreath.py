"""圣诞「愿你平安」朴素花环（287 夜色 / 288 象牙白）：poster(night) 返回 SVG 内容。

所有者在朴素版与精修版（灯串、缎带）之间选了朴素版。夜色版只换配色，版式不动。
字体按定稿时的样子指定宋体 / 苹方在前，没有时退到思源。
"""
import math
import random
from lib import *
from footer import mark

SER = "'Songti SC','Noto Serif CJK SC',serif"
GOLD = '#FFD88A'


def tx(t, x, y, size, fill, font=SER, weight=900, ls=8, op=1):
    return f'<text x="{x}" y="{y}" text-anchor="middle" font-family="{font}" font-weight="{weight}" font-size="{size}" letter-spacing="{ls}" fill="{fill}" opacity="{op}">{t}</text>'


def grad(id, stops):
    return f'<linearGradient id="{id}" x1="0" y1="0" x2="0" y2="1">{"".join(f"<stop offset=\'{o}\' stop-color=\'{c}\'/>" for o, c in stops)}</linearGradient>'


def glow(x, y, r, color='#FFC861', op=.6, blur='bl28'):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" opacity="{op}" filter="url(#{blur})"/>'


def star(x, y, s=1.0):
    """一颗很亮的星：长短光芒 + 光晕。"""
    ray = lambda a, L, w: f'<path d="M0 {-w} L{L} 0 L0 {w}Z" fill="#FFF6DC" transform="rotate({a})"/>'
    rays = ''.join(ray(a, 190 if a == 90 else 120, 6) for a in (0, 90, 180, 270)) + ''.join(ray(a, 46, 5) for a in (45, 135, 225, 315))
    return f'{glow(x, y, 150 * s, GOLD, .35, "bl60")}{glow(x, y, 46 * s, "#FFF1C4", .9, "bl14")}<g transform="translate({x} {y}) scale({s})">{rays}<circle r="14" fill="#FFFDF4"/></g>'


def stars(n, seed, ymax):
    rnd = random.Random(seed)
    return ''.join(f'<circle cx="{rnd.uniform(0, W):.0f}" cy="{rnd.uniform(0, ymax):.0f}" r="{rnd.uniform(1, 3):.1f}" fill="#FFF4DC" opacity="{rnd.uniform(.25, .75):.2f}"/>' for _ in range(n))


def _ivory():
    """愿你平安：花环（常绿叶、尤加利、澳洲圣诞花、网球）"""
    rnd = random.Random(9)
    cx, cy, R = 540, 600, 340
    def leaf(x, y, a, l, w, c):
        return f'<path d="M0 0 Q{l * .45:.0f} {-w} {l} 0 Q{l * .45:.0f} {w} 0 0Z" fill="{c}" transform="translate({x:.0f} {y:.0f}) rotate({a:.0f})"/>'
    def ring(n, cols, lmin, lmax, w, jit):
        g = ''
        for i in range(n):
            t = i / n * 2 * math.pi + rnd.uniform(-.03, .03)
            rr = R + rnd.uniform(-jit, jit)
            deg = math.degrees(t) + 90 + rnd.choice([-1, 1]) * rnd.uniform(18, 52)
            g += leaf(cx + rr * math.cos(t), cy + rr * math.sin(t), deg, rnd.uniform(lmin, lmax), w, rnd.choice(cols))
        return g
    greens = ring(230, ['#0F4A33', '#1B6A48', '#2A7F57'], 66, 110, 19, 34) + ring(90, ['#7FA693', '#9DBBA8'], 60, 92, 26, 40) + ring(110, ['#2F8C5E', '#4BA273'], 42, 70, 13, 46)
    def bush(t):
        x, y = cx + R * math.cos(t), cy + R * math.sin(t)
        g = ''
        for _ in range(16):
            fx, fy = x + rnd.uniform(-34, 34), y + rnd.uniform(-34, 34)
            g += ''.join(leaf(fx, fy, k * 72 + rnd.uniform(-9, 9), 17, 7, rnd.choice(['#C8402F', '#DC5A44', '#B23527'])) for k in range(5)) + f'<circle cx="{fx:.0f}" cy="{fy:.0f}" r="3.5" fill="#FFD88A"/>'
        return g
    flowers = ''.join(bush(t) for t in (math.radians(a) for a in (28, 152, 205, 322)))
    balls = ''.join(ball(f'w{i}', round(cx + R * math.cos(math.radians(a))), round(cy + R * math.sin(math.radians(a))), 38, a) for i, a in enumerate((90, 250, 355)))
    lights = ''.join(glow(cx + (R + d) * math.cos(math.radians(a)), cy + (R + d) * math.sin(math.radians(a)), 20, GOLD, .9, 'bl14')
                     + f'<circle cx="{cx + (R + d) * math.cos(math.radians(a)):.0f}" cy="{cy + (R + d) * math.sin(math.radians(a)):.0f}" r="6" fill="#FFF8DE"/>'
                     for a, d in [(12, 8), (60, -20), (118, 14), (176, -14), (228, 20), (285, -10), (338, 16)])
    return f'''<rect width="{W}" height="{H}" fill="#F8EEDB"/>{glow(cx, cy, 300, "#FFE3A0", .75, "bl60")}
{greens}{flowers}{balls}{lights}
{tx('愿你平安。', 540, 626, 72, '#173F2E')}
{tx('这一年，辛苦了。', 540, 1100, 36, '#5A4A34', SANS, 500, 6)}
{tx('圣诞快乐。', 540, 1166, 30, '#B23527', SANS, 700, 8)}
{mark(1268, '#0B3B2A', .8, ring='#F8EEDB', dots='#176B4D')}{grain(.18, True)}'''

NIGHT = {'#F8EEDB': '#0C3326', '#FFE3A0': '#3F7A55', '#0F4A33': '#1F6145', '#1B6A48': '#2E835B', '#2A7F57': '#419A6C',
         '#173F2E': '#FFF5DE', '#5A4A34': '#EADFC4'}


def poster(night):
    body = _ivory()
    if night:
        swaps = [(mark(1268, '#0B3B2A', .8, ring='#F8EEDB', dots='#176B4D'), mark(1268, '#fff', .8, ring='#0C3326')),
                 (tx('圣诞快乐。', 540, 1166, 30, '#B23527', SANS, 700, 8), tx('圣诞快乐。', 540, 1166, 30, '#FFD88A', SANS, 700, 8)),
                 (grain(.18, True), grain(.14))] + list(NIGHT.items())
        for a, b in swaps:
            body = body.replace(a, b)
    return body.replace(SANS, "'PingFang SC'," + SANS)
