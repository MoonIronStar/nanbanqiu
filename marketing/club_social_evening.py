"""Club Social「一个晚上」三张（3:4，327–329）：出门 → 双打 → 约下周。暖灯夜场，人是主角（所有者 01-01：多数是晚上、大家来双打、走出去融入当地社区）。
夜景守总纲第 0 条：靛蓝天 + 暖黄灯，人被照亮、衣服有颜色，不用黑剪影。人物、对白为示意。"""
import math, random
from club_social_art import *
import people
from people import person

people.POSES.update({
    'ready': dict(hip=(0, -152), neck=(14, -266), head=(24, -296), fk=(32, -84), ff=(28, 0), bk=(-20, -84), bf=(-34, 0),
                  fs=(20, -256), fe=(44, -208), fh=(72, -216), bs=(4, -256), be=(28, -202), bh=(66, -208)),
    'hit': dict(hip=(0, -160), neck=(10, -280), head=(18, -311), fk=(32, -88), ff=(50, 0), bk=(-24, -82), bf=(-56, -4),
                fs=(18, -270), fe=(50, -256), fh=(84, -246), bs=(-2, -270), be=(-32, -232), bh=(-54, -216)),
    'over': dict(hip=(0, -168), neck=(4, -290), head=(6, -322), fk=(18, -86), ff=(30, 0), bk=(-14, -86), bf=(-34, 0),
                 fs=(16, -282), fe=(36, -328), fh=(44, -384), bs=(-4, -282), be=(-34, -304), bh=(-46, -350)),
})
NIGHT = '#F7EBD6'
DEFS = ('<defs>' + ''.join(f'<filter id="b{d}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="{d}"/></filter>' for d in (3, 8, 24))
        + '<linearGradient id="sky" x2="0" y2="1"><stop offset="0" stop-color="#1D2B66"/><stop offset=".5" stop-color="#3B4390"/><stop offset=".8" stop-color="#8A6AA6"/><stop offset="1" stop-color="#F0A36C"/></linearGradient>'
        '<radialGradient id="lg"><stop offset="0" stop-color="#FFF6D2"/><stop offset=".16" stop-color="#FFE9A0" stop-opacity=".75"/><stop offset=".5" stop-color="#FFDC84" stop-opacity=".2"/><stop offset="1" stop-color="#FFDC84" stop-opacity="0"/></radialGradient>'
        '<radialGradient id="pool"><stop offset="0" stop-color="#FFF0A8" stop-opacity=".62"/><stop offset=".6" stop-color="#FFE58A" stop-opacity=".24"/><stop offset="1" stop-color="#FFE58A" stop-opacity="0"/></radialGradient></defs>')


def sky(h, seed):
    r = random.Random(seed)
    o = f'<rect width="1080" height="{h}" fill="url(#sky)"/>'
    return o + ''.join(f'<circle cx="{r.uniform(20, 1060):.0f}" cy="{r.uniform(20, h * .55):.0f}" r="{r.uniform(.9, 2.3):.1f}" fill="#FFF6DC" opacity="{r.uniform(.35, .9):.2f}"/>' for _ in range(70))


def trees(base, amp, n, c, seed, bottom):
    r = random.Random(seed)
    return ''.join(f'<ellipse cx="{(i + .5) * 1080 / n + r.uniform(-24, 24):.0f}" cy="{base + r.uniform(-12, 12):.0f}" rx="{1080 / n * .75:.0f}" ry="{amp + r.uniform(0, 20):.0f}" fill="{c}"/>' for i in range(n)) + f'<rect y="{base}" width="1080" height="{bottom - base}" fill="{c}"/>'


def lamp(x, top, foot, k=1.0, glow=190):
    return (f'<circle cx="{x}" cy="{top}" r="{glow}" fill="url(#lg)"/><path d="M{x} {top}V{foot}" stroke="#D9D3C0" stroke-width="{7 * k:.1f}"/>'
            f'<rect x="{x - 34 * k:.0f}" y="{top - 11 * k:.0f}" width="{68 * k:.0f}" height="{22 * k:.0f}" rx="{5 * k:.0f}" fill="#F4EFDF"/>'
            + ''.join(f'<circle cx="{x + d * k:.0f}" cy="{top}" r="{7.5 * k:.1f}" fill="#FFF9DA"/>' for d in (-21, 0, 21)))


def clubhouse(x, y, w, k=1.0, sign='TENNIS CLUB'):
    """(x, y) = 左下角。坡屋顶、暖窗、外廊一串小灯。"""
    h, rf = 118 * k, 74 * k
    o = f'<ellipse cx="{x + w / 2}" cy="{y}" rx="{w * .62}" ry="{60 * k}" fill="url(#pool)"/>'
    o += f'<rect x="{x}" y="{y - h}" width="{w}" height="{h}" fill="#F3DDB0"/><path d="M{x - 22 * k} {y - h + 4}L{x + 40 * k} {y - h - rf}H{x + w - 40 * k}L{x + w + 22 * k} {y - h + 4}Z" fill="#B9553A"/><path d="M{x - 22 * k} {y - h + 4}H{x + w + 22 * k}" stroke="#FFF1CF" stroke-width="{7 * k}"/>'
    n = max(3, int(w / (82 * k)))
    for i in range(n):
        wx = x + w * (i + .5) / n
        if i == n // 2:
            o += f'<rect x="{wx - 20 * k}" y="{y - 84 * k}" width="{40 * k}" height="{84 * k}" fill="#FFE08A"/><rect x="{wx - 20 * k}" y="{y - 84 * k}" width="{40 * k}" height="{84 * k}" fill="none" stroke="#FFFBEA" stroke-width="{4 * k}"/>'
        else:
            o += f'<rect x="{wx - 27 * k}" y="{y - 84 * k}" width="{54 * k}" height="{46 * k}" fill="#FFD873" stroke="#FFFBEA" stroke-width="{4 * k}"/><path d="M{wx} {y - 84 * k}v{46 * k}" stroke="#FFFBEA" stroke-width="{3 * k}"/>'
    o += T(x + w / 2, y - h - rf * .34, sign, 22 * k, '#FFF6E0', 700, ls=5 * k)
    m = 12
    o += f'<path d="M{x - 18 * k} {y - h + 8}' + ''.join(f'q{(w + 36 * k) / 4 / 2} {24 * k} {(w + 36 * k) / 4} 0' for _ in range(4)) + '" fill="none" stroke="#7A5A3A" stroke-width="2"/>'
    for i in range(m + 1):
        t = i / m * 4 % 1; lx = x - 18 * k + (w + 36 * k) * i / m; ly = y - h + 8 + 48 * k * t * (1 - t)
        o += f'<circle cx="{lx:.0f}" cy="{ly:.0f}" r="{11 * k:.0f}" fill="#FFE9A0" opacity=".45"/><circle cx="{lx:.0f}" cy="{ly:.0f}" r="{4.4 * k:.1f}" fill="#FFF9DA"/>'
    return o


def who(x, y, s, pose, flip, i, rk=None, bag=None, skirt=None):
    """一组不同肤色、发型、衣服的人；i 选人。脚下带软影。"""
    L = [dict(skin=0, hair=0, top='#F2C94C', bottom='#FFFFFF', skirt=True, hairstyle='pony'), dict(skin=2, hair=3, top='#FFFFFF', bottom='#2F8A6E', hairstyle='cap'),
         dict(skin=0, hair=0, top='#F07B52', bottom='#3A4A86', hairstyle='short'), dict(skin=3, hair=3, top='#8ED9B0', bottom='#F7F2E6', hairstyle='bob', skirt=True),
         dict(skin=1, hair=1, top='#9CC8F0', bottom='#F3E6CC', hairstyle='short'), dict(skin=0, hair=2, top='#F7F2E6', bottom='#B9553A', hairstyle='long', skirt=True)]
    d = dict(L[i % 6])
    if skirt is not None: d['skirt'] = skirt
    return (f'<ellipse cx="{x + 4 * s:.0f}" cy="{y + 1}" rx="{58 * s:.0f}" ry="{11 * s:.0f}" fill="#123A2E" opacity=".42" filter="url(#b3)"/>'
            + person(x, y, s, pose, flip, sleeve='short', shoe='#FFFFFF', racket_hand=rk, bag=bag, **d))


def say(cx, y, txt, ww, tx, size=32):
    return (f'<path d="M{tx - 15} {y + 26}H{tx + 15}L{tx} {y + 66}Z" fill="#FFFDF4"/><rect x="{cx - ww / 2}" y="{y - 38}" width="{ww}" height="76" rx="38" fill="#FFFDF4"/>' + T(cx, y + size * .36, txt, size, INK, 700))


def finish(o, lines, sub):
    return '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block}</style>' + wrap(DEFS + ball_def() + o + head(lines, sub, '#FFF8E6', '#F3E7D0', '#FFF8E6') + foot(''), '#1D2B66')


def courts(vy, far, near, span, clip_y, lanes=(-1, 0, 1), half=.62, gap=1.62):
    """一排球场的正面透视。返回 (svg, 投影函数)。"""
    net = vy + 2 / (1 / (far - vy) + 1 / (near - vy))
    dep = lambda t: vy + 1 / (1 / (near - vy) + t * (1 / (far - vy) - 1 / (near - vy)))       # t=0 近底线 … 1 远底线
    px = lambda u, y: 540 + u * (y - vy)
    o = ''
    for c in lanes:
        C0 = c * gap
        q = lambda u, t: f'{px(C0 + u, dep(t)):.1f} {dep(t):.1f}'
        o += f'<path d="M{q(-half - .12, -.06)}L{q(half + .12, -.06)}L{q(half + .1, 1.1)}L{q(-half - .1, 1.1)}Z" fill="#3E9A68"/><path d="M{q(-half, 0)}L{q(half, 0)}L{q(half, 1)}L{q(-half, 1)}Z" fill="#62B46C"/>'
        o += f'<ellipse cx="{px(C0, net):.0f}" cy="{dep(.35):.0f}" rx="{half * (near - vy) * .95:.0f}" ry="{(near - far) * .52:.0f}" fill="url(#pool)"/>'
        def L(u0, t0, u1, t1, w=.007):
            a, b = dep(t0), dep(t1)
            if abs(t0 - t1) < 1e-6:
                th = max(2, (a - vy) * w * 1.3); return f'<rect x="{px(C0 + u0, a):.1f}" y="{a - th / 2:.1f}" width="{(u1 - u0) * (a - vy):.1f}" height="{th:.1f}" fill="#FFFDF0"/>'
            return f'<path d="M{px(C0 + u0 - w, a):.1f} {a:.1f}L{px(C0 + u0 + w, a):.1f} {a:.1f}L{px(C0 + u1 + w, b):.1f} {b:.1f}L{px(C0 + u1 - w, b):.1f} {b:.1f}Z" fill="#FFFDF0"/>'
        s = half * .75
        for u in (-half, half, -s, s): o += L(u, 0, u, 1)
        for t, u in ((0, half), (1, half), (.23, s), (.77, s)): o += L(-u, t, u, t)
        o += L(0, .23, 0, .77)
    def net_svg(c, k=1.0):
        h = (net - vy) * .135 * k; a, b = px(c * gap - half - .06, net), px(c * gap + half + .06, net)
        g = ''.join(f'<path d="M{a + i:.0f} {net - h:.0f}V{net:.0f}"/>' for i in range(0, int(b - a), 9)) + ''.join(f'<path d="M{a:.0f} {net - j:.0f}H{b:.0f}"/>' for j in range(0, int(h), 9))
        return f'<g stroke="#174A38" stroke-width="1.3" opacity=".55">{g}</g><rect x="{a:.0f}" y="{net - h - 5:.0f}" width="{b - a:.0f}" height="7" fill="#FFFDF4"/><path d="M{a:.0f} {net - h - 6:.0f}V{net + 3:.0f}M{b:.0f} {net - h - 6:.0f}V{net + 3:.0f}" stroke="#F4EFDF" stroke-width="5"/>'
    return o, px, dep, net_svg, gap, vy


# ---------- 327 · 出门，往有灯的地方走 ----------
def street():
    hz = 742
    o = sky(hz + 10, 327) + trees(hz - 66, 34, 11, '#4B5C8E', 1, hz) + trees(hz - 34, 26, 15, '#3C7A6C', 2, hz)
    o += f'<rect y="{hz}" width="1080" height="{1440 - hz}" fill="#4F9A6C"/>'
    # 街尽头：亮着灯的俱乐部
    o += f'<ellipse cx="540" cy="{hz - 40}" rx="430" ry="230" fill="url(#pool)"/>'
    for x in (344, 736): o += lamp(x, 540, hz + 4, .8, 170)
    o += clubhouse(412, hz - 4, 256, .74)
    o += f'<path d="M330 {hz}H750L786 {hz + 66}H294Z" fill="#62B46C"/><g fill="none" stroke="#FFFDF0" stroke-width="3"><path d="M362 {hz + 8}H718L742 {hz + 56}H338ZM540 {hz + 8}V{hz + 56}"/></g><path d="M346 {hz + 14}H734V{hz + 30}H346Z" fill="#174A38" opacity=".28"/><path d="M346 {hz + 13}H734" stroke="#FFFDF4" stroke-width="4"/>'
    for x, y, p, f, i in ((410, hz + 18, 'ready', 1, 2), (470, hz + 46, 'hit', 1, 0), (620, hz + 44, 'ready', -1, 1), (676, hz + 18, 'over', -1, 5)):
        o += who(x, y, .2, p, f, i, 'fh')
    # 路
    o += f'<path d="M474 {hz + 66}H606L1010 1440H70Z" fill="#6E6A94"/><path d="M474 {hz + 66}L70 1440H-30L452 {hz + 66}ZM606 {hz + 66}L1010 1440H1110L628 {hz + 66}Z" fill="#E8D3AE"/><path d="M500 {hz + 66}H580L760 1440H320Z" fill="#FFE39A" opacity=".2" filter="url(#b24)"/>'
    for a, b in ((.03, .1), (.17, .28), (.39, .56), (.72, .98)):
        ya, yb = hz + 66 + a * 560, hz + 66 + b * 560
        o += f'<path d="M{540 - 2 - a * 7} {ya}H{540 + 2 + a * 7}L{540 + 2 + b * 7} {yb}H{540 - 2 - b * 7}Z" fill="#FFF3D0" opacity=".85"/>'
    # 两边的房子，远小近大，家家亮着窗、开着门
    H = [(330, 850, .5, 1, '#E9B58C', '#8A4E5E'), (750, 850, .5, -1, '#BFD8C8', '#4A5C8E'), (214, 968, .84, 1, '#F0D9A8', '#4A5C8E'), (866, 968, .84, -1, '#F2C3A0', '#8A4E5E'), (50, 1166, 1.34, 1, '#CFE3D2', '#B9553A'), (1030, 1166, 1.34, -1, '#F3E0B4', '#3C6E78')]
    for x, y, k, side, wall, roof in H:
        w, h = 200 * k, 124 * k; l = x - w / 2
        o += f'<rect x="{l}" y="{y - h}" width="{w}" height="{h}" fill="{wall}"/><path d="M{l - 16 * k} {y - h + 3}L{x} {y - h - 84 * k}L{l + w + 16 * k} {y - h + 3}Z" fill="{roof}"/><path d="M{l - 16 * k} {y - h + 3}H{l + w + 16 * k}" stroke="#FFF6E0" stroke-width="{6 * k}"/>'
        dx = x + side * 52 * k; wx = x - side * 38 * k
        o += f'<ellipse cx="{dx}" cy="{y}" rx="{70 * k}" ry="{22 * k}" fill="url(#pool)"/><rect x="{dx - 21 * k}" y="{y - 88 * k}" width="{42 * k}" height="{88 * k}" fill="#FFE08A" stroke="#FFFBEA" stroke-width="{4 * k}"/>'
        o += f'<rect x="{wx - 32 * k}" y="{y - 88 * k}" width="{64 * k}" height="{48 * k}" fill="#FFD873" stroke="#FFFBEA" stroke-width="{4 * k}"/><path d="M{wx} {y - 88 * k}v{48 * k}M{wx - 32 * k} {y - 64 * k}h{64 * k}" stroke="#FFFBEA" stroke-width="{3 * k}"/>'
    # 各家出来的人，都背着拍子往灯那边走
    for x, y, s, f, i, bag in ((480, 872, .27, 1, 4, '#F2C94C'), (604, 890, .29, -1, 3, '#F07B52'), (420, 972, .4, 1, 5, '#2F8A6E'), (648, 968, .4, -1, 1, '#F2C94C'), (694, 976, .4, -1, 0, '#3A4A86'), (300, 1298, .94, 1, 2, '#176B4D')):
        o += who(x, y, s, 'walk', f, i, None, bag)
    o += who(842, 1272, .86, 'five', -1, 4, None, '#B9553A') + say(884, 872, '你也去？', 190, 826, 32)
    return finish(o, ['出门', '往有灯的地方走'], '附近的俱乐部，晚上亮着灯，等人来双打')


# ---------- 328 · 住了三年，今晚认识了邻居 ----------
def doubles():
    hz = 690
    o = sky(hz + 10, 328) + trees(hz - 70, 40, 9, '#4B5C8E', 3, hz) + trees(hz - 30, 30, 13, '#3C7A6C', 4, hz)
    o += f'<rect y="{hz}" width="1080" height="{1440 - hz}" fill="#3B8C62"/>'
    for x in (92, 988): o += lamp(x, 500, 760, 1.0, 230)
    o += lamp(540, 532, 690, .7, 130)
    o += clubhouse(300, hz + 14, 480, 1.0)
    for x, s, p, f, i in ((338, .3, 'hold', 1, 4), (388, .3, 'drink', -1, 3), (640, .3, 'hold', 1, 5), (700, .3, 'five', -1, 2), (748, .3, 'hold', -1, 1)):
        o += who(x, hz + 18, s, p if p != 'drink' else 'hold', f, i)
    c, px, dep, net, gap, vy = courts(560, 756, 1150, 1, 0)
    o += c
    def pl(lane, u, t, k, p, f, i):
        y = dep(t); return y, who(px(lane * gap + u, y), y, (y - vy) * .00098 * k, p, f, i, 'fh')
    F, N = [], []
    for lane, off in ((-1, 2), (0, 0), (1, 4)):
        F += [pl(lane, -.3, .9, 1.15, 'ready', 1, off + 1), pl(lane, .26, .66, 1.1, 'over' if lane == 0 else 'ready', -1, off + 2)]
        N += [pl(lane, -.3, .06, 1, 'hit', 1, off), pl(lane, .3, .24, 1, 'ready', -1, off + 3)]
    o += ''.join(s for _, s in sorted(F, key=lambda a: a[0])) + ''.join(net(k) for k in (-1, 0, 1)) + ''.join(s for _, s in sorted(N, key=lambda a: a[0]))
    o += B(566, 842, 9, 20)
    # 近处：场边的人招手，新来的背着包走进来
    o += '<rect y="1206" width="1080" height="240" fill="#E8CFA0"/><rect y="1200" width="1080" height="10" fill="#FFF3D0"/>'
    o += who(190, 1318, .9, 'walk', 1, 2, None, '#176B4D')
    o += who(752, 1318, .9, 'five', -1, 3) + who(858, 1322, .9, 'hold', -1, 4) + who(966, 1318, .9, 'hold', -1, 0)
    o += say(846, 918, '正好，四个了', 262, 748, 32)
    return finish(o, ['住了三年', '今晚认识了邻居'], '俱乐部 Social：晚上开灯，大家一起来双打')


# ---------- 329 · 打完了，下周三又约上了 ----------
def again():
    hz = 800
    o = sky(hz + 10, 329) + trees(hz - 90, 46, 8, '#4B5C8E', 5, hz) + trees(hz - 44, 34, 12, '#3C7A6C', 6, hz)
    for x in (70, 1010): o += lamp(x, 560, hz + 20, 1.1, 260)
    o += clubhouse(330, hz + 6, 420, .92)
    o += f'<rect y="{hz}" width="1080" height="{1440 - hz}" fill="#58AD69"/><ellipse cx="540" cy="1090" rx="640" ry="290" fill="url(#pool)"/>'
    o += f'<path d="M0 {hz + 40}H1080" stroke="#FFFDF0" stroke-width="5"/><path d="M250 {hz + 40}L-60 1330M830 {hz + 40}L1140 1330" stroke="#FFFDF0" stroke-width="9"/>'
    for x, f, i, p in ((928, 1, 3, 'hold'), (990, -1, 4, 'five')):
        o += who(x, hz + 74, .36, p, f, i)
    # 球网顺着视线伸进去
    o += '<path d="M540 1062L540 1288L540 870L540 790Z" fill="none"/>'
    o += '<g opacity=".9"><path d="M531 858L549 858L556 1262H524Z" fill="#174A38" opacity=".4"/></g><path d="M533 800H547L553 1062H527Z" fill="#FFFDF4"/><path d="M527 1062H553V1084H527Z" fill="#E4DFCF"/><rect x="530" y="1080" width="20" height="186" fill="#F4EFDF"/><ellipse cx="546" cy="1268" rx="40" ry="8" fill="#123A2E" opacity=".4" filter="url(#b3)"/>'
    s = 1.1
    o += who(286, 1222, 1.06, 'hold', 1, 2) + who(806, 1222, 1.06, 'five', -1, 5)
    o += who(457, 1266, s, 'teach', 1, 0, None) + who(623, 1266, s, 'teach', -1, 1, None)
    o += B(716, 1268, 17, 10)
    o += say(318, 806, 'Same time next week?', 370, 452, 29) + say(672, 806, '来！', 130, 640, 32)
    return finish(o, ['最后一局打完', '下周三又约上了'], '俱乐部 Social 多是每周固定一晚，去几次就熟了')
