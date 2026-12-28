"""Club Social 图形版海报（3:4，292–295）：不放手机，一张讲一个点。
公共骨架：胶囊标签 + 两行宋体标题 + 一行说明 + 画面 + 深绿弧形落款。俱乐部名、时间、价格都是虚构示例。"""
from lib import *
from assets.newball import new_ball
import footer

W2, H2 = 1080, 1440
INK, GREEN, CREAM, IVORY, LIME, GREY = '#0B3B2A', '#176B4D', '#F7F2E6', '#F5F2EA', '#C6EA3D', '#5E6B63'


def T(x, y, s, size, fill=INK, w=400, a='middle', ls=0, f=SANS, extra=''):
    return f'<text x="{x}" y="{y}" text-anchor="{a}" font-family="{f}" font-weight="{w}" font-size="{size}" letter-spacing="{ls}" fill="{fill}" {extra}>{s}</text>'


def head(lines, sub, ink=INK, sub_fill=GREY, chip=GREEN):
    o = (f'<rect x="426" y="84" width="228" height="46" rx="23" fill="none" stroke="{chip}" stroke-width="1.5"/>'
         f'<circle cx="456" cy="107" r="7" fill="{LIME}"/>' + T(558, 114, 'Club Social', 20, chip, 600, ls=4))
    o += ''.join(T(543, 248 + i * 100, t, 72, ink, 700, ls=6, f=SERIF) for i, t in enumerate(lines))
    return o + T(541, 424, sub, 28, sub_fill, ls=2)


def foot(note, note_fill=GREY, arc=INK):
    return (T(540, 1236, note, 19, note_fill, ls=1)
            + f'<path d="M0 {H2 - 98}Q540 {H2 - 172} {W2} {H2 - 98}V{H2}H0Z" fill="{arc}"/>'
            + footer.mark(1352, CREAM, size=.8)
            + T(540, 1400, 'www.NanBanQiu.app', 18, CREAM, ls=3, extra='opacity=".8"'))


def wrap(body, bg=IVORY):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W2}" height="{H2}" viewBox="0 0 {W2} {H2}">'
            f'<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="20"/></filter></defs>'
            f'<rect width="{W2}" height="{H2}" fill="{bg}"/>{body}</svg>')


# ---------- 公共：一张画面里要很多颗球时，图只嵌一次 ----------
import base64, math, random
from assets.newball import ASSET, SPAN


def ball_def():
    d = base64.b64encode(open(ASSET, 'rb').read()).decode()
    return f'<defs><image id="B" x="{-50 * SPAN}" y="{-50 * SPAN}" width="{100 * SPAN}" height="{100 * SPAN}" href="data:image/webp;base64,{d}"/></defs>'


def B(x, y, r, rot=0, extra=''):
    return f'<use href="#B" transform="translate({x:.1f} {y:.1f}) rotate({rot:.0f}) scale({r / 50:.3f})" {extra}/>'


def shade(x, y, rx, ry, a=.2):
    """软投影：径向渐变，小椭圆也不会出硬边。"""
    k = f'g{int(x)}{int(y)}'
    return (f'<radialGradient id="{k}"><stop offset="0" stop-color="#0C1608" stop-opacity="{a * 1.5:.2f}"/><stop offset="1" stop-color="#0C1608" stop-opacity="0"/></radialGradient>'
            f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx * 1.3:.1f}" ry="{ry * 1.5:.1f}" fill="url(#{k})"/>')


# ---------- 292 · 球三个一筒 ----------
def four():
    o = ball_def() + head(['球，三个一筒', '人，到了再凑'], '一个人出门也行：俱乐部 Social 里，有人一起打')
    cx, top, r = 540, 530, 96
    w, h = 2 * r + 24, 6 * r + 40
    x = cx - w / 2
    o += shade(cx + 26, top + h + 4, w * .72, 30, .28)
    o += f'<rect x="{x}" y="{top}" width="{w}" height="{h}" rx="30" fill="#DCE9E2" opacity=".7"/>'
    for i, rot in enumerate((-28, 34, -8)):
        o += B(cx, top + 24 + r + i * 2 * r, r, rot)
    o += (f'<rect x="{x}" y="{top}" width="{w}" height="{h}" rx="30" fill="none" stroke="#7E9B8C" stroke-width="3"/>'
          f'<rect x="{x + 22}" y="{top + 20}" width="20" height="{h - 40}" rx="10" fill="#fff" opacity=".55"/>'
          f'<rect x="{x + w - 30}" y="{top + 20}" width="7" height="{h - 40}" rx="3" fill="#fff" opacity=".4"/>'
          f'<rect x="{x - 6}" y="{top - 20}" width="{w + 12}" height="34" rx="12" fill="#B7C3BC"/><rect x="{x - 6}" y="{top - 20}" width="{w + 12}" height="10" rx="5" fill="#E6ECE8"/>'
          f'<rect x="{x - 4}" y="{top + h - 16}" width="{w + 8}" height="24" rx="10" fill="{INK}"/>')
    # 掀开的盖子，靠在筒边
    o += shade(cx + 282, top + h + 6, 100, 16, .25)
    o += (f'<g transform="translate({cx + 270} {top + h - 30}) rotate(-14)"><ellipse rx="112" ry="36" fill="{GREEN}"/>'
          f'<ellipse cy="-9" rx="112" ry="34" fill="#2F8A6E"/><ellipse cy="-9" rx="82" ry="23" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/></g>')
    return wrap(o + foot('非会员能否参加、要不要订位，以各俱乐部说明为准'))


# ---------- 293 · 跟着球过一周 ----------
def week():
    o = ball_def() + head(['这一周', '球落在哪一天'], '周几、几点有俱乐部 Social，翻日程就看到')
    days = '一二三四五六日'
    times = ['19:00', '18:30', '19:30', '10:00', '19:00', '14:00', '09:30']
    band = {'晚上': 600, '下午': 780, '上午': 940}
    for k, y in band.items():
        o += f'<path d="M64 {y}H1016" stroke="#C9D3CB" stroke-width="2" stroke-dasharray="2 12" stroke-linecap="round"/>' + T(1016, y - 14, k, 22, '#8A998F', a='end', ls=2)
    ys = [600, 612, 588, 940, 600, 780, 946]
    pts = [(150 + i * 130, ys[i]) for i in range(7)]
    d = f'M22 790Q60 {ys[0] - 190} {pts[0][0]} {pts[0][1]}'
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        d += f'Q{(x1 + x2) / 2} {min(y1, y2) - 175} {x2} {y2}'
    o += f'<path d="{d}" fill="none" stroke="{GREEN}" stroke-width="7" stroke-dasharray="1 19" stroke-linecap="round"/>'
    o += f'<rect x="36" y="1070" width="1008" height="128" rx="30" fill="{GREEN}"/><path d="M76 1098H1004" stroke="#fff" stroke-width="3" opacity=".7"/>'
    for i, (x, y) in enumerate(pts):
        hot = i == 2
        r = 52 if hot else 36
        o += f'<path d="M{x} {y + r + 8}V1070" stroke="{GREEN}" stroke-width="1.5" opacity=".3"/>'
        o += shade(x + 8, y + r + 4, r * .9, 12, .2) + B(x, y, r, -30 + i * 23)
        o += T(x, y + r + 44, times[i], 30 if hot else 26, INK, 700)
        if hot:
            o += f'<circle cx="{x}" cy="1148" r="38" fill="{CREAM}"/>'
        o += T(x, 1161, days[i], 36, INK if hot else CREAM, 700, f=SERIF)
    return wrap(o + foot('示例日程：时间为虚构，实际以页面为准'))


# ---------- 294 · 一张球票 ----------
def ticket():
    o = head(['出门之前', '先看清楚'], '几点开始、能不能去、多少钱，写在同一页', CREAM, '#BFD6CA', CREAM)
    x, y, w, h, cut = 170, 490, 740, 690, 270
    r, n = 34, 26
    path = (f'M{x + r} {y}H{x + w - r}Q{x + w} {y} {x + w} {y + r}V{y + cut - n}A{n} {n} 0 0 0 {x + w} {y + cut + n}'
            f'V{y + h - r}Q{x + w} {y + h} {x + w - r} {y + h}H{x + r}Q{x} {y + h} {x} {y + h - r}V{y + cut + n}'
            f'A{n} {n} 0 0 0 {x} {y + cut - n}V{y + r}Q{x} {y} {x + r} {y}Z')
    o += f'<path d="{path}" transform="translate(0 22)" fill="#000" opacity=".28" filter="url(#sh)"/><path d="{path}" fill="{CREAM}"/>'
    o += (T(x + 60, y + 72, '今晚', 30, GREEN, 700, a='start', ls=4)
          + T(x + 54, y + 182, '19:30', 112, INK, 700, a='start', ls=2)
          + T(x + 60, y + 234, '北园网球俱乐部 · 1.4 公里', 28, GREY, a='start', ls=1)
          + f'<path d="M{x + 48} {y + cut}H{x + w - 48}" stroke="#9FAE9F" stroke-width="3" stroke-dasharray="2 14" stroke-linecap="round"/>')
    for i, (k, v) in enumerate([('能不能去', '非会员能去，要先订位'), ('费用', '会员 $5 · 非会员 $10'),
                                 ('水平', '所有水平'), ('场地', '人造草 · 6 片 · 有灯光')]):
        ry = y + cut + 84 + i * 86
        o += T(x + 60, ry, k, 27, GREY, a='start', ls=1) + T(x + 240, ry, v, 33, INK, 600, a='start')
        if i < 3:
            o += f'<path d="M{x + 60} {ry + 30}H{x + w - 60}" stroke="#E2DCCB" stroke-width="2"/>'
    o += new_ball(x + w - 108, y + 118, 58)
    return wrap(o + foot('示例球票：俱乐部与数据为虚构 · 出发前以俱乐部公布为准', '#9DBBAC', '#072A1E'), INK)


# ---------- 295 · 傍晚球场 ----------
def dusk():
    hz = 800
    o = ('<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E3F86"/><stop offset=".55" stop-color="#6D6FB4"/>'
         '<stop offset=".82" stop-color="#F0A77C"/><stop offset="1" stop-color="#FFD79A"/></linearGradient>'
         '<radialGradient id="lamp"><stop offset="0" stop-color="#FFF6D8" stop-opacity="1"/><stop offset=".25" stop-color="#FFE3A0" stop-opacity=".6"/><stop offset="1" stop-color="#FFD27A" stop-opacity="0"/></radialGradient>'
         '<linearGradient id="turf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6FB27C"/><stop offset="1" stop-color="#1F7A55"/></linearGradient></defs>')
    o += f'<rect width="{W2}" height="{hz}" fill="url(#sky)"/>'
    for sx, sy, sr in [(92, 70, 3), (200, 180, 2), (330, 52, 2), (840, 66, 3), (968, 196, 2), (760, 150, 2), (70, 330, 2), (1010, 360, 2)]:
        o += f'<circle cx="{sx}" cy="{sy}" r="{sr}" fill="#FFF6D8" opacity=".8"/>'
    # 远处树线
    o += f'<path d="M0 {hz}V752Q90 712 180 752Q260 708 360 756Q450 730 540 758Q650 716 750 752Q850 706 940 750Q1010 724 1080 744V{hz}Z" fill="#4C6A62"/>'
    o += f'<rect y="{hz}" width="{W2}" height="{H2 - hz}" fill="url(#turf)"/>'
    # 灯柱
    for lx in (108, 972):
        o += (f'<path d="M{lx} {hz + 40}V520" stroke="#2D3D63" stroke-width="10"/><rect x="{lx - 42}" y="496" width="84" height="30" rx="8" fill="#2D3D63"/>'
              f'<circle cx="{lx}" cy="516" r="190" fill="url(#lamp)"/>' + ''.join(f'<circle cx="{lx + dx}" cy="511" r="9" fill="#FFFBE8"/>' for dx in (-24, 0, 24)))
    # 球场透视
    def P(u, t):  # u: -1..1 横向；t: 0 近端底线 → 1 远端底线
        d = t / (1.9 - 0.9 * t)
        yy = 1200 + (830 - 1200) * d
        half = 500 + (232 - 500) * d
        return 540 + u * half, yy

    def seg(a, b, sw):
        (x1, y1), (x2, y2) = P(*a), P(*b)
        return f'<path d="M{x1:.1f} {y1:.1f}L{x2:.1f} {y2:.1f}" stroke="#FFF9E8" stroke-width="{sw}" stroke-linecap="square"/>'
    o += '<path d="M' + 'L'.join('%.1f %.1f' % P(*p) for p in [(-1, 0), (1, 0), (1, 1), (-1, 1)]) + 'Z" fill="#2F8A6E"/>'
    o += ''.join(seg(a, b, s) for a, b, s in [((-1, 0), (1, 0), 9), ((-1, 1), (1, 1), 4), ((-1, 0), (-1, 1), 6), ((1, 0), (1, 1), 6),
                                              ((-.75, 0), (-.75, 1), 5), ((.75, 0), (.75, 1), 5), ((-.75, .23), (.75, .23), 6),
                                              ((-.75, .77), (.75, .77), 4), ((0, .23), (0, .77), 5)])
    (nl, ny), (nr, _) = P(-1.12, .5), P(1.12, .5)
    top = ny - 62
    o += f'<rect x="{nl:.0f}" y="{top:.0f}" width="{nr - nl:.0f}" height="62" fill="{INK}" opacity=".28"/>'
    o += ''.join(f'<path d="M{nl + i:.0f} {top:.0f}v62" stroke="#FFF9E8" stroke-width="1" opacity=".35"/>' for i in range(14, int(nr - nl), 14))
    o += f'<path d="M{nl:.0f} {top:.0f}H{nr:.0f}" stroke="#FFF9E8" stroke-width="8"/><path d="M{nl:.0f} {top - 6:.0f}V{ny + 6:.0f}M{nr:.0f} {top - 6:.0f}V{ny + 6:.0f}" stroke="{INK}" stroke-width="10"/>'
    o += new_ball(668, 1086, 46)
    o += head(['你下班了', '球场刚上班'], '附近俱乐部的 Social：几点开始、离你多远', '#FFF9E8', '#F3ECFF', '#FFF9E8')
    return wrap(o + foot('能否参加、费用和场次，以各俱乐部公布为准', '#FFF9E8'))
