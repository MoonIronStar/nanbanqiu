"""Club Social 概念海报（296–299）：不讲功能清单，每张靠网球里的一件小事成立。"""
import math, random
from club_social_art import *


def big(lines, y=208, size=96, fill=INK, gap=124):
    return ''.join(T(546, y + i * gap, t, size, fill, 700, ls=12, f=SERIF) for i, t in enumerate(lines))


def brand(note, arc=INK, note_fill=GREY, label=True):
    return foot(note if label else '', note_fill, arc)


# ---------- 296 · 今晚去哪一片 ----------
def mosaic():
    rnd = random.Random(296)
    o = ball_def() + '<rect y="420" width="1080" height="1020" fill="#E4D9BF"/>'
    cw, ch, gx, gy = 196, 340, 34, 34
    cols = [('#2F8A6E', '#176B4D'), ('#4C86B8', '#2F6490'), ('#CC7650', '#B5603C'), ('#4FA36A', '#3A8A55')]
    g = ''
    hot = (2, 1)
    for j in range(-1, 4):
        for i in range(-1, 6):
            x, y = i * (cw + gx) - 40 + (j % 2) * 96, j * (ch + gy) + 470
            a, b = cols[(i * 3 + j * 2 + (i * j) % 3) % 4]
            g += (f'<rect x="{x + 8}" y="{y + 12}" width="{cw}" height="{ch}" rx="12" fill="#6B5A36" opacity=".22"/>'
                  f'<rect x="{x}" y="{y}" width="{cw}" height="{ch}" rx="12" fill="{b}"/>')
            l, r, t, bt = x + 24, x + cw - 24, y + 34, y + ch - 34
            my, sv = y + ch / 2, (bt - t) * .23
            g += (f'<rect x="{l}" y="{t}" width="{r - l}" height="{bt - t}" fill="{a}"/><g fill="none" stroke="#FFF9EC" stroke-width="3">'
                  f'<rect x="{l}" y="{t}" width="{r - l}" height="{bt - t}"/><path d="M{l + 19} {t}V{bt}M{r - 19} {t}V{bt}M{l + 19} {my - sv}H{r - 19}M{l + 19} {my + sv}H{r - 19}M{x + cw / 2} {my - sv}V{my + sv}"/></g>'
                  f'<path d="M{x + 10} {my}H{x + cw - 10}" stroke="{INK}" stroke-width="5"/>')
            if rnd.random() < .6:
                tx, ty = x + cw + gx / 2, y + rnd.randint(30, ch - 30)
                g += f'<circle cx="{tx + 6}" cy="{ty + 8}" r="22" fill="#6B5A36" opacity=".25"/><circle cx="{tx}" cy="{ty}" r="22" fill="#6E9A4E"/><circle cx="{tx - 6}" cy="{ty - 6}" r="12" fill="#8BB45F"/>'
    o += f'<clipPath id="mc"><rect y="420" width="1080" height="1020"/></clipPath><g clip-path="url(#mc)"><g transform="rotate(-12 540 850)">{g}</g></g>'
    o += '<radialGradient id="glow"><stop offset="0" stop-color="#FFF3B8" stop-opacity=".95"/><stop offset=".5" stop-color="#FFE58A" stop-opacity=".45"/><stop offset="1" stop-color="#FFE58A" stop-opacity="0"/></radialGradient>'
    o += '<circle cx="614" cy="830" r="190" fill="url(#glow)"/>' + shade(636, 884, 68, 30, .4) + B(614, 830, 70, -18)
    o += big(['今晚', '去哪一片'], 180, 96, INK, 126)
    return wrap(o + foot('', GREY, INK), IVORY)


# ---------- 297 · 一筐球 ----------
def basket():
    rnd = random.Random(297)
    cx, cy, R, r = 540, 818, 380, 60
    o = ball_def() + big(['进了同一个筐', '就一起打'], 194, 82, INK, 116)
    o += T(541, 370, '俱乐部 Social：新面孔和常客，同一片场', 28, GREY, ls=2)
    o += shade(cx + 24, cy + 38, R + 12, R + 6, .3)
    o += f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#0E5139"/>'
    wires = ''.join(f'<path d="M{cx - R} {cy + k}H{cx + R}M{cx + k} {cy - R}V{cy + R}"/>' for k in range(-360, 361, 60))
    o += f'<clipPath id="bk"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath><g clip-path="url(#bk)" stroke="#7FAE97" stroke-width="3" opacity=".45" fill="none">{wires}</g>'
    def scatter(n, gap, reach):
        out = []
        for _ in range(9000):
            d, t = reach * math.sqrt(rnd.random()), rnd.uniform(0, 6.283)
            q = (cx + d * math.cos(t), cy + d * math.sin(t))
            if all(math.hypot(q[0] - a, q[1] - b) > gap for a, b in out):
                out.append(q)
            if len(out) == n:
                break
        return out
    o += '<filter id="low"><feColorMatrix type="saturate" values=".8"/><feComponentTransfer><feFuncR type="linear" slope=".55"/><feFuncG type="linear" slope=".62"/><feFuncB type="linear" slope=".55"/></feComponentTransfer></filter>'
    o += '<filter id="old"><feColorMatrix type="saturate" values=".86"/><feComponentTransfer><feFuncR type="linear" slope=".93"/><feFuncG type="linear" slope=".9"/><feFuncB type="linear" slope=".9"/></feComponentTransfer></filter>'
    for x, y in scatter(60, r * 1.35, R - r):
        o += B(x, y, r, rnd.uniform(-90, 90), 'filter="url(#low)"')
    pts = scatter(34, r * 1.72, R - r)
    new = min(pts, key=lambda p: math.hypot(p[0] - 640, p[1] - 700))
    pts.remove(new)
    for x, y in pts:
        o += f'<circle cx="{x + 8:.1f}" cy="{y + 12:.1f}" r="{r - 2}" fill="#03170F" opacity=".45"/>' + B(x, y, r, rnd.uniform(-75, 75), 'filter="url(#old)"')
    o += f'<circle cx="{new[0] + 9:.1f}" cy="{new[1] + 14:.1f}" r="{r}" fill="#03170F" opacity=".55"/>'
    x, y = new
    o += f'<circle cx="{x}" cy="{y}" r="{r + 9}" fill="none" stroke="#FFF9E8" stroke-width="4"/>' + B(x, y, r, -12)
    o += f'<circle cx="{cx}" cy="{cy}" r="{R + 6}" fill="none" stroke="#B9B7AE" stroke-width="20"/><circle cx="{cx}" cy="{cy}" r="{R + 11}" fill="none" stroke="#fff" stroke-width="4" opacity=".8"/>'
    return wrap(o + foot(''))


# ---------- 298 · 打几局就熟了 ----------
def seasoned():
    rnd = random.Random(298)
    o = ball_def() + big(['打几局', '就熟了'], 232, 112, INK, 150)
    o += T(541, 462, '新球是这样，新认识的人也是', 30, GREY, ls=3)
    y0 = 790
    o += f'<rect y="{y0 + 112}" width="1080" height="{1440 - y0 - 112}" fill="#2F8A6E"/><path d="M0 {y0 + 150}H1080" stroke="#FFF9E8" stroke-width="10"/>'
    for i, (x, word) in enumerate(zip((165, 415, 665, 915), ('你好', '再来一局', '打得好', '下周见'))):
        r = 104
        o += shade(x + 14, y0 + 114, r * .92, 20, .32) + B(x, y0, r, (-30, 25, -55, 12)[i])
        # 打得越久：绒毛越乱，沾上场地的印子
        hair = ''
        for _ in range(i * 150):
            a = rnd.uniform(0, 6.283)
            d = r * rnd.uniform(.95, 1.0)
            px, py = x + d * math.cos(a), y0 + d * math.sin(a)
            L = rnd.uniform(3, 4 + i * 4)
            hair += f'M{px:.1f} {py:.1f}q{L * math.cos(a + .5):.1f} {L * math.sin(a + .5):.1f} {L * math.cos(a) * 1.3:.1f} {L * math.sin(a) * 1.3:.1f}'
        if hair:
            o += f'<path d="{hair}" fill="none" stroke="#B9CF45" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>'
        for _ in range(i * 9):
            a, d = rnd.uniform(0, 6.283), r * math.sqrt(rnd.random()) * .82
            o += f'<ellipse cx="{x + d * math.cos(a):.1f}" cy="{y0 + d * math.sin(a):.1f}" rx="{rnd.uniform(5, 17):.1f}" ry="{rnd.uniform(3, 8):.1f}" transform="rotate({rnd.randint(0, 180)} {x + d * math.cos(a):.1f} {y0 + d * math.sin(a):.1f})" fill="{rnd.choice(["#8C6A32", "#2F6B45", "#A5763A"])}" opacity=".17" filter="url(#soft)"/>'
        o += T(x, y0 + 228, word, 34, CREAM, 600, ls=3, f=SERIF)
    o = '<filter id="soft"><feGaussianBlur stdDeviation="1.6"/></filter>' + o
    return wrap(o + foot(''))


# ---------- 299 · 只隔一张网 ----------
def net():
    o = ball_def()
    o += ('<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE0E6"/><stop offset=".7" stop-color="#F7EBCB"/><stop offset="1" stop-color="#FFDDA6"/></linearGradient>'
          '<rect width="1080" height="690" fill="url(#sk)"/>'
          '<path d="M0 690V630Q110 570 220 636Q330 590 450 640Q580 572 700 638Q830 586 940 634Q1020 606 1080 628V690Z" fill="#6E9A72"/>'
          '<rect y="690" width="1080" height="750" fill="#2F8A6E"/>')
    o += '<g stroke="#FFF9E8" fill="none"><path d="M262 760H818" stroke-width="4"/><path d="M262 760L90 1008M818 760L990 1008M540 760V1008" stroke-width="5"/></g>'
    o += shade(470, 842, 30, 9, .35) + B(462, 808, 34, 30)
    top, bot = 876, 1170
    mesh = ''.join(f'M{x} {top}V{bot}' for x in range(0, 1081, 44)) + ''.join(f'M0 {y}H1080' for y in range(top + 40, bot, 44))
    o += f'<path d="{mesh}" stroke="{INK}" stroke-width="4" opacity=".8" fill="none"/>'
    o += f'<path d="M0 {top - 10}Q540 {top + 22} 1080 {top - 10}" stroke="#FFF9E8" stroke-width="30" fill="none"/>'
    o += shade(712, 1212, 108, 26, .45) + B(690, 1108, 116, -24)
    o += big(['和新球友', '只隔一张网'], 214, 100, INK, 138)
    o += T(541, 448, '俱乐部的 Social，到场就能认识', 29, '#3E5A4B', ls=3)
    return wrap(o + foot(''))
