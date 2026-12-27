from lib import *
from social_concept import wrap, title, foot

META = dict(id=292, slug='social-lights', title='今晚哪几片场还亮着', lines=['今晚，哪几片场还亮着？'],
            style=['Club Social', '俯瞰夜色', '暖灯'], tone='深色', demo=False, size='3:4',
            concept='俯瞰一片街区的蓝紫夜色，只有开 Social 的几片场亮着暖灯、有人在打', use='Club Social 正式站开启后发')

LIT = [(150, 640, 330, 250), (650, 470, 210, 165), (640, 950, 300, 230)]   # x y w h
DIM = [(120, 420, 170, 130), (420, 1085, 150, 112), (880, 760, 150, 118)]


def court(x, y, w, h, lit):
    surf, apron, line, op = ('#3E9C6E', '#B9C76A', '#FFF8E2', .95) if lit else ('#39508A', '#313F77', '#8E9BD0', .55)
    ix, iy, iw, ih = x + w * .11, y + h * .14, w * .78, h * .72
    o = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{apron}"/><rect x="{ix}" y="{iy}" width="{iw}" height="{ih}" fill="{surf}"/>'
    o += f'<g fill="none" stroke="{line}" stroke-width="{2.6 if lit else 1.6}" opacity="{op}"><rect x="{ix}" y="{iy}" width="{iw}" height="{ih}"/>'
    o += f'<path d="M{ix} {iy + ih * .125}H{ix + iw}M{ix} {iy + ih * .875}H{ix + iw}M{ix + iw * .27} {iy + ih * .125}V{iy + ih * .875}M{ix + iw * .73} {iy + ih * .125}V{iy + ih * .875}M{ix + iw * .27} {iy + ih / 2}H{ix + iw * .73}"/></g>'
    o += f'<path d="M{ix + iw / 2} {iy - 8}V{iy + ih + 8}" stroke="{line}" stroke-width="4" opacity="{op}"/>'
    for px, py in ((x - 4, y - 4), (x + w + 4, y - 4), (x - 4, y + h + 4), (x + w + 4, y + h + 4)):
        o += f'<circle cx="{px}" cy="{py}" r="{6 if lit else 4}" fill="{"#FFF3C4" if lit else "#6C78B0"}"/>'
    return o


def player(x, y, shirt, s):
    return (f'<g transform="translate({x} {y}) scale({s})"><ellipse cx="14" cy="14" rx="20" ry="8" fill="#1D4A3A" opacity=".45" transform="rotate(28 14 14)"/>'
            f'<ellipse rx="15" ry="11" fill="{shirt}"/><circle cy="-1" r="8" fill="#5A3A2C"/></g>')


def svg():
    random.seed(292)
    o = '<defs><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#232B5E"/><stop offset=".45" stop-color="#2E3873"/><stop offset="1" stop-color="#2A316A"/></linearGradient>'
    o += '<radialGradient id="glow"><stop offset="0" stop-color="#FFD98A" stop-opacity=".75"/><stop offset=".5" stop-color="#FFB869" stop-opacity=".3"/><stop offset="1" stop-color="#FFB869" stop-opacity="0"/></radialGradient></defs>'
    o += '<rect width="1080" height="1440" fill="url(#gd)"/>'
    town = '<path d="M-40 560C260 520 420 640 600 700S900 660 1130 590M330 330C390 560 520 760 500 940S420 1220 470 1330M-40 1010C200 970 420 900 620 890S940 920 1130 860M850 330C800 500 860 640 1010 720" fill="none" stroke="#4A548F" stroke-width="26" stroke-linecap="round" opacity=".75"/>'
    o += town
    busy = [(x - 34, y - 34, w + 68, h + 68) for x, y, w, h in LIT + DIM]
    for gy in range(372, 1290, 58):
        for gx in range(14, 1090, 66):
            x, y = gx + random.uniform(-14, 14), gy + random.uniform(-10, 10)
            if any(a - 20 < x < a + c and b - 20 < y < b + d for a, b, c, d in busy): continue
            k = random.random()
            if k < .42:
                a = random.choice((-24, -12, 0, 8))
                roof = random.choice(('#515A99', '#5B5796', '#46608F', '#6A5A8E'))
                o += f'<g transform="translate({x:.0f} {y:.0f}) rotate({a})"><rect x="-17" y="-9" width="40" height="28" rx="3" fill="#1D2450" opacity=".55"/><rect x="-21" y="-14" width="40" height="28" rx="3" fill="{roof}"/><path d="M-21 0H19" stroke="#8C90C4" stroke-width="1.5" opacity=".5"/>'
                if random.random() < .22: o += '<rect x="-13" y="4" width="8" height="6" fill="#FFCF7A"/>'
                o += '</g>'
            elif k < .72:
                r = random.uniform(9, 17)
                o += f'<circle cx="{x + 5:.0f}" cy="{y + 6:.0f}" r="{r:.0f}" fill="#1D2450" opacity=".5"/><circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.0f}" fill="{random.choice(("#35707A", "#3D7E80", "#2F6478"))}"/><circle cx="{x - r * .3:.0f}" cy="{y - r * .3:.0f}" r="{r * .45:.0f}" fill="#6BA79A" opacity=".45"/>'
    for c in DIM: o += court(*c, False)
    for x, y, w, h in LIT:
        o += f'<ellipse cx="{x + w / 2}" cy="{y + h / 2}" rx="{w * 1.02}" ry="{h * 1.08}" fill="url(#glow)" style="mix-blend-mode:screen"/>'
    shirts = ['#F4F1E8', '#E8643C', '#F2B134', '#9AD0F0']
    for x, y, w, h in LIT:
        o += court(x, y, w, h, True)
        for i, (fx, fy) in enumerate(((.22, .34), (.29, .68), (.74, .3), (.7, .66))):
            o += player(x + w * fx, y + h * fy, shirts[i], w / 300)
    o += '<path d="M222 724Q318 678 392 776" fill="none" stroke="#F4FFB0" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round"/>' + ball('lb', 398, 784, 13)
    o += title('今晚，哪几片场还亮着？', '俱乐部的 Social，按今天给你排好', '#FFF6E0', '#C9D0F2', size=62)
    o += foot()
    o += grain(.14)
    return wrap(o, '#232B5E')
