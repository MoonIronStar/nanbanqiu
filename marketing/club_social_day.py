"""Club Social「白天」四张（3:4，323–326）：俱乐部里真会遇到的四件小事，明亮、带点笑。
骨架沿用 club_social_art 的 head / foot；画面里的人名、年龄都是示意。"""
import math, random
from club_social_art import *
from people import person


def soft(i, d):
    return f'<filter id="{i}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="{d}"/></filter>'


# ---------- 323 · 名牌板：还空着一个钩子 ----------
def pegs():
    rnd = random.Random(323)
    o = ball_def() + f'<defs>{soft("s4", 4)}{soft("s14", 14)}</defs>'
    X, Y, BW, BH = 72, 486, 936, 690
    o += f'<rect x="{X + 8}" y="{Y + 22}" width="{BW}" height="{BH}" rx="14" fill="#3A2A12" opacity=".3" filter="url(#s14)"/>'
    o += f'<rect x="{X}" y="{Y}" width="{BW}" height="{BH}" rx="12" fill="#D9AE74"/><rect x="{X + 3}" y="{Y + 3}" width="{BW - 6}" height="{BH - 6}" rx="10" fill="none" stroke="#F0CF9C" stroke-width="3"/>'
    x0, y0, w, h = X + 26, Y + 26, BW - 52, BH - 52
    o += f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" fill="#1F7A58"/>'
    for i in range(1, 6):
        o += f'<path d="M{x0} {y0 + i * h / 6:.0f}H{x0 + w}" stroke="#176B4D" stroke-width="3"/><path d="M{x0} {y0 + i * h / 6 + 3:.0f}H{x0 + w}" stroke="#2F8A6E" stroke-width="2" opacity=".7"/>'
    o += f'<path d="M{x0} {y0}H{x0 + w}V{y0 + 10}H{x0 + 10}V{y0 + h}H{x0}Z" fill="#0B3B2A" opacity=".28"/>'

    def hook(x, y):
        return (f'<ellipse cx="{x + 3}" cy="{y + 7}" rx="10" ry="7" fill="#06281B" opacity=".22"/><circle cx="{x}" cy="{y}" r="8" fill="#C99A3C"/><circle cx="{x - 2}" cy="{y - 2}" r="3.4" fill="#FBE6A6"/>')

    def label(x, y, name, small='', rot=0.0, fill='#FBF3DF', ink=INK):
        tw, th = 122, 66
        s = f'<g transform="rotate({rot:.1f} {x} {y})"><rect x="{x - tw / 2 + 5}" y="{y - 12 + 8}" width="{tw}" height="{th}" rx="9" fill="#06281B" opacity=".42" filter="url(#s4)"/>'
        s += f'<rect x="{x - tw / 2}" y="{y - 14}" width="{tw}" height="{th}" rx="9" fill="{fill}"/><rect x="{x - tw / 2 + 1}" y="{y - 13}" width="{tw - 2}" height="{th - 2}" rx="8" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>'
        s += T(x, y + (32 if small else 37), name, 25, ink, 700)
        if small:
            s += T(x, y + 48, small, 14, '#7A6A48', 600, ls=1)
        return s + '</g>' + hook(x, y)

    names = [[('Kev', ''), ('Deb', ''), ('阿May', ''), ('Raj', '')],
             [('Stavros', 'SINCE 1974'), ('小周', ''), ('Priya', ''), ('Bruce', '左手')],
             [('Yuki', ''), ('Nonna', ''), ('Tim', ''), None]]
    cw, ch = 250, 360
    for c in range(3):
        cx = x0 + w * (c + .5) / 3
        l, t = cx - cw / 2, y0 + 72
        o += T(cx + 3, y0 + 48, f'COURT {c + 1}', 22, '#EAF3E4', 700, ls=6)
        my, sv = t + ch / 2, ch * .27
        o += (f'<g fill="none" stroke="#F6F3E6" stroke-width="3.5" opacity=".92"><rect x="{l}" y="{t}" width="{cw}" height="{ch}"/>'
              f'<path d="M{l + 30} {t}V{t + ch}M{l + cw - 30} {t}V{t + ch}M{l + 30} {my - sv}H{l + cw - 30}M{l + 30} {my + sv}H{l + cw - 30}M{cx} {my - sv}V{my + sv}"/></g>'
              f'<path d="M{l - 12} {my}H{l + cw + 12}" stroke="#FFFDF4" stroke-width="7"/>')
        for k, n in enumerate(names[c]):
            hx, hy = cx + (-64 if k % 2 == 0 else 64), (t + 62 if k < 2 else my + 78)
            if n:
                o += label(hx, hy, *n, rot=rnd.uniform(-3.2, 3.2))
            else:
                o += f'<circle cx="{hx}" cy="{hy}" r="46" fill="{LIME}" opacity=".2"/><circle cx="{hx}" cy="{hy}" r="30" fill="{LIME}" opacity=".28"/>' + hook(hx, hy)
    # 板子下沿手刷的一行（不排候场名牌：有人候场，钩子就不会空着）
    o += f'<path d="M{x0 + 30} {y0 + 466}H{x0 + w - 30}" stroke="#F6F3E6" stroke-width="2" opacity=".4"/>'
    o += T(x0 + 42, y0 + 536, 'VISITORS WELCOME', 40, '#F6F3E6', 700, a='start', ls=5, f=SERIF) + T(x0 + 44, y0 + 576, 'SOCIAL DOUBLES · ALL STANDARDS', 18, '#CFE6D6', 600, a='start', ls=4)
    # 托板：一块还没写名字的牌子、一支笔、一颗球
    sy = Y + BH - 14
    o += f'<rect x="{X - 14}" y="{sy + 24}" width="{BW + 28}" height="22" fill="#3A2A12" opacity=".3" filter="url(#s14)"/><rect x="{X - 20}" y="{sy}" width="{BW + 40}" height="26" rx="5" fill="#E6BE86"/><rect x="{X - 20}" y="{sy + 18}" width="{BW + 40}" height="8" rx="4" fill="#B98A50"/>'
    bx = 838
    o += f'<g transform="rotate(-7 {bx} {sy - 36})"><rect x="{bx - 67}" y="{sy - 69}" width="140" height="74" rx="10" fill="#06281B" opacity=".4" filter="url(#s4)"/><rect x="{bx - 70}" y="{sy - 76}" width="140" height="74" rx="10" fill="#FFFBEF"/><circle cx="{bx}" cy="{sy - 62}" r="5.5" fill="#1F7A58"/>' + T(bx, sy - 22, '你', 34, GREEN, 700, f=SERIF) + '</g>'
    o += B(952, sy - 29, 29, -18)
    return '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block}</style>' + wrap(o + head(['名牌板上', '还空着一个钩子'], '有的俱乐部这样排双打：名牌挂上，凑满四个就上场') + foot(''), '#F6EFD9')


# ---------- 324 · Bring a plate ----------
def plate():
    rnd = random.Random(324)
    top = 470
    o = ball_def() + f'<defs>{soft("s5", 5)}{soft("s12", 12)}<clipPath id="tb"><rect y="{top}" width="1080" height="{1440 - top}"/></clipPath></defs>'
    q = 60
    g = f'<rect y="{top}" width="1080" height="970" fill="#FBF8EC"/>'
    g += ''.join(f'<rect x="{i * q * 2}" y="{top}" width="{q}" height="970" fill="#2F8A6E" opacity=".5"/>' for i in range(10))
    g += ''.join(f'<rect y="{top + i * q * 2}" width="1080" height="{q}" fill="#2F8A6E" opacity=".5"/>' for i in range(9))
    o += f'<g clip-path="url(#tb)">{g}</g><path d="M0 {top}H1080" stroke="#176B4D" stroke-width="6"/>'

    def dish(x, y, r=142, rim='#DCE6DD', base='#FFFFFF'):
        return (f'<circle cx="{x + 12}" cy="{y + 20}" r="{r}" fill="#0B3B2A" opacity=".38" filter="url(#s12)"/><circle cx="{x}" cy="{y}" r="{r}" fill="{base}"/>'
                f'<circle cx="{x}" cy="{y}" r="{r - 7}" fill="none" stroke="{rim}" stroke-width="4"/><circle cx="{x}" cy="{y}" r="{r * .7:.0f}" fill="#F4F4EC"/><path d="M{x - r * .7:.0f} {y}A{r * .7:.0f} {r * .7:.0f} 0 0 1 {x} {y - r * .7:.0f}" fill="none" stroke="#D5DAD0" stroke-width="5" stroke-linecap="round"/>')

    def piece(x, y, rot, art):
        return f'<g transform="translate({x:.0f} {y:.0f}) rotate({rot:.0f})">{art}</g>'

    P = [(196, 656), (540, 640), (884, 656), (196, 1014), (540, 1030), (884, 1014)]
    # 1 拉明顿
    x, y = P[0]; o += dish(x, y)
    for dx, dy, a in ((-46, -40, -8), (40, -46, 10), (-42, 46, 6), (46, 40, -12)):
        fl = ''.join(f'<rect x="{rnd.uniform(-33, 30):.0f}" y="{rnd.uniform(-33, 32):.0f}" width="8" height="2.6" rx="1" fill="#FFF8EA" transform="rotate({rnd.randint(0, 180)})"/>' for _ in range(44))
        o += piece(x + dx, y + dy, a, f'<rect x="-34" y="-28" width="76" height="76" rx="8" fill="#0B3B2A" opacity=".25" filter="url(#s5)"/><rect x="-38" y="-38" width="76" height="76" rx="8" fill="#6B3D22"/><rect x="-38" y="-38" width="76" height="68" rx="8" fill="#7E4B2B"/>{fl}')
    # 2 饺子
    x, y = P[1]; o += dish(x, y, rim='#7FB5D6')
    dump = ('<path d="M-44 14C-44 -26 44 -26 44 14C30 30 -30 30 -44 14Z" fill="#0B3B2A" opacity=".22" transform="translate(4 8)" filter="url(#s5)"/>'
            '<path d="M-44 12C-46 -34 46 -34 44 12C30 28 -30 28 -44 12Z" fill="#FFF6E0" stroke="#E2CFA2" stroke-width="2.5"/><path d="M-37 -2Q-31 -7 -28 -13M-20 -6Q-16 -13 -13 -20M0 -8V-23M20 -6Q16 -13 13 -20M37 -2Q31 -7 28 -13" stroke="#D9C28C" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-24 14Q0 22 24 14" stroke="#EAD9B0" stroke-width="4" fill="none" stroke-linecap="round"/>')
    for i in range(7):
        t = math.radians(i * 360 / 7 - 90)
        o += piece(x + 82 * math.cos(t), y + 82 * math.sin(t), i * 360 / 7, dump)
    o += f'<circle cx="{x}" cy="{y}" r="30" fill="#FFFFFF" stroke="#7FB5D6" stroke-width="3"/><circle cx="{x}" cy="{y}" r="23" fill="#4A2A1A"/><path d="M{x - 13} {y - 6}Q{x - 6} {y - 15} {x + 4} {y - 14}" stroke="#A8764E" stroke-width="3" fill="none" stroke-linecap="round"/>'
    # 3 橙子角
    x, y = P[2]; o += dish(x, y)
    wedge = ('<circle r="44" cx="4" cy="8" fill="#0B3B2A" opacity=".22" filter="url(#s5)"/><circle r="44" fill="#F08A24"/><circle r="38" fill="#FFF1D2"/>'
             + ''.join(f'<path d="M0 -4L-11 -33Q0 -38 11 -33Z" fill="#FBAE3C" stroke="#FFC766" stroke-width="1.5" transform="rotate({k * 45})"/>' for k in range(8)))
    for dx, dy in ((-50, -38), (48, -44), (-44, 52), (52, 46)):
        o += piece(x + dx, y + dy, rnd.randint(0, 40), wedge)
    # 4 香肠卷
    x, y = P[3]; o += dish(x, y)
    roll = ('<rect x="-50" y="-16" width="108" height="46" rx="18" fill="#0B3B2A" opacity=".25" filter="url(#s5)"/><rect x="-54" y="-23" width="108" height="46" rx="16" fill="#D9963F"/><rect x="-54" y="-23" width="108" height="30" rx="15" fill="#EDB45C"/>'
            '<path d="M-28 -20L-16 18M-4 -20L8 18M20 -20L32 18" stroke="#B87428" stroke-width="4" stroke-linecap="round"/><ellipse cx="-51" rx="7" ry="16" fill="#9C5636"/><ellipse cx="51" rx="7" ry="16" fill="#9C5636"/>')
    for dx, dy, a in ((-38, -62, -24), (34, -14, -24), (-36, 28, -24), (44, 72, -24)):
        o += piece(x + dx * .82, y + dy, a, roll)
    # 5 只有一颗球的盘子（新来的）
    x, y = P[4]; o += dish(x, y, 150)
    o += f'<circle cx="{x}" cy="{y}" r="143" fill="none" stroke="#C6EA3D" stroke-width="6"/>' + shade(x + 9, y + 26, 44, 26, .34) + B(x, y, 44, -20)
    # 6 仙女面包
    x, y = P[5]; o += dish(x, y)
    for dx, dy, a in ((-4, -58, 0), (-58, 24, -118), (52, 30, 122)):
        dots = ''
        while dots.count('<circle') < 46:
            u, v = rnd.uniform(-50, 50), rnd.uniform(-38, 38)
            if v > -36 + abs(u) * 1.45 - 4 and v < 32 and abs(u) < 46:
                dots += f'<circle cx="{u:.0f}" cy="{v:.0f}" r="3.6" fill="{rnd.choice(("#E8503A", "#F2B134", "#3FA474", "#4C86B8", "#E98BB0"))}"/>'
        o += piece(x + dx, y + dy, a, f'<path d="M0 -50L62 46H-62Z" transform="translate(4 8)" fill="#0B3B2A" opacity=".22" filter="url(#s5)"/><path d="M0 -50L62 46H-62Z" fill="#C98B45" stroke="#C98B45" stroke-width="10" stroke-linejoin="round"/><path d="M0 -44L54 41H-54Z" fill="#FFF3D0" stroke="#FFF3D0" stroke-width="6" stroke-linejoin="round"/>{dots}')
    # 小立牌
    for (x, y), s in zip(P, ('Lamington', '饺子', '橙子', 'Sausage roll', '第一次来的', 'Fairy bread')):
        ww = max(112, 30 + sum(24 if ord(c) > 255 else 13 for c in s))
        hot = s == '第一次来的'
        yy = y + (162 if hot else 154)
        o += f'<rect x="{x - ww / 2 + 3}" y="{yy - 15}" width="{ww}" height="42" rx="5" fill="#0B3B2A" opacity=".35" filter="url(#s5)"/><rect x="{x - ww / 2}" y="{yy - 21}" width="{ww}" height="42" rx="5" fill="{INK if hot else "#FFFDF4"}"/>' + T(x, yy + 8, s, 22, LIME if hot else INK, 600)
    return '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block}</style>' + wrap(o + head(['Bring a plate', '不是带个空盘子'], '是带一份吃的来分。有的俱乐部打完球，大家坐下一起吃') + foot(''), '#F7F2E1')


# ---------- 325 · 拿木拍那位，最难打 ----------
def bat(i, x, y, frame, grip, wood=False, ang=0, string='#FFFFFF', k=.88):
    """倒立靠墙前的球拍：(x, y) = 握把底。大圆头、短拍喉、短握把，总高约 520。"""
    rx, ry, cy = (98, 118, -392) if wood else (112, 138, -374)
    st = ''.join(f'<path d="M{q} {cy - ry}V{cy + ry}"/>' for q in range(-rx + 14, rx, 17)) + ''.join(f'<path d="M{-rx} {cy + k}H{rx}"/>' for k in range(-ry + 14, ry, 17))
    thick = 21 if wood else 17
    s = f'<g transform="translate({x} {y}) rotate({ang}) scale({k})"><clipPath id="bt{i}"><ellipse cy="{cy}" rx="{rx}" ry="{ry}"/></clipPath><g clip-path="url(#bt{i})" fill="none" stroke="{string}" stroke-width="2.4">{st}</g>'
    if wood:
        s += (f'<path d="M-58 {cy + ry - 20}Q-16 {cy + ry + 34} -14 -130H14Q16 {cy + ry + 34} 58 {cy + ry - 20}Q0 {cy + ry + 26} -58 {cy + ry - 20}Z" fill="#A8642E"/>'
              f'<path d="M-4 {cy + ry + 14}V-130M5 {cy + ry + 14}V-130" stroke="#D99B58" stroke-width="3"/>'
              f'<ellipse cy="{cy}" rx="{rx + 8}" ry="{ry + 8}" fill="none" stroke="#B87238" stroke-width="{thick}"/><ellipse cy="{cy}" rx="{rx + 13}" ry="{ry + 13}" fill="none" stroke="#E0A766" stroke-width="3.5"/><ellipse cy="{cy}" rx="{rx + 4}" ry="{ry + 4}" fill="none" stroke="#8A4E20" stroke-width="2.5"/>'
              + ''.join(f'<g transform="translate({(rx + 8) * math.cos(math.radians(a)):.1f} {cy + (ry + 8) * math.sin(math.radians(a)):.1f}) rotate({a + 90})"><rect x="-17" y="-12" width="34" height="24" rx="3" fill="#F4E8CC"/><path d="M-9 -12V12M0 -12V12M9 -12V12" stroke="#CDB98C" stroke-width="2"/></g>' for a in (-38, -142, 38, 142)))
    else:
        b = cy + ry
        s += (f'<path d="M-76 {b - 30}C-54 {b + 24} -15 {b + 40} -13 -128M76 {b - 30}C54 {b + 24} 15 {b + 40} 13 -128" fill="none" stroke="{frame}" stroke-width="16" stroke-linecap="round"/>'
              f'<ellipse cy="{cy}" rx="{rx + 7}" ry="{ry + 7}" fill="none" stroke="{frame}" stroke-width="{thick}"/><path d="M{-rx - 4} {cy - 50}A{rx + 7} {ry + 7} 0 0 1 {-rx * .45:.0f} {cy - ry + 8}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>')
    wr = ''.join(f'<path d="M-17 {k}L17 {k - 15}"/>' for k in range(-112, 0, 19))
    return s + f'<rect x="-18" y="-136" width="36" height="136" rx="8" fill="{grip}"/><g stroke="#000" stroke-opacity=".2" stroke-width="3">{wr}</g><rect x="-21" y="-12" width="42" height="14" rx="5" fill="{grip}"/><rect x="-20" y="-142" width="40" height="10" rx="4" fill="#14231B" opacity=".75"/></g>'


def wood():
    o = ball_def() + f'<defs>{soft("s8", 8)}<linearGradient id="wl" x2="0" y2="1"><stop offset="0" stop-color="#8ED9B0"/><stop offset="1" stop-color="#6CC597"/></linearGradient></defs>'
    top, fl = 470, 1120
    o += f'<rect y="{top}" width="1080" height="{fl - top}" fill="url(#wl)"/>'
    for k in range(top, fl, 65):
        o += f'<path d="M0 {k}H1080" stroke="#3FA474" stroke-width="4" opacity=".75"/><path d="M0 {k + 4}H1080" stroke="#D5F3E0" stroke-width="3" opacity=".8"/>'
    o += f'<rect y="{fl}" width="1080" height="320" fill="#E2B67C"/>' + ''.join(f'<path d="M0 {fl + k}H1080" stroke="#BD8A4E" stroke-width="3" opacity=".7"/>' for k in (52, 116, 196))
    o += f'<rect y="{fl - 26}" width="1080" height="28" fill="#176B4D"/><rect y="{top - 14}" width="1080" height="18" fill="#176B4D"/>'
    R = [(158, '#E8503A', '#FFFFFF', False, -3, '23 岁', '发球很重'), (402, '#2F6490', '#14231B', False, 2, '36 岁', '跑得很快'),
         (660, '', '#8A4A2A', True, -2, '71 岁', '切削，不弹'), (902, '#14231B', '#F2B134', False, 3, '48 岁', '正手漂亮')]
    for i, (x, f, g, w, a, age, say) in enumerate(R):
        b = bat(f's{i}', x + 30, fl + 22, '#14452F', '#14452F', False if not w else False, a, '#14452F')
        o += f'<g opacity=".24" filter="url(#s8)">{b}</g>' + shade(x + 14, fl + 34, 54, 12, .4) + bat(i, x, fl + 32, f, g, w, a)
        # 握把上的小吊牌
        ty = fl - 112
        o += f'<path d="M{x} {ty - 4}L{x + 62} {ty + 26}" stroke="#F7F2E6" stroke-width="3"/>'
        hot = w
        o += f'<g transform="rotate({(4, -3, 3, -4)[i]} {x + 62} {ty + 20})"><rect x="{x + 21}" y="{ty + 27}" width="112" height="76" rx="8" fill="#0B3B2A" opacity=".3" filter="url(#s8)"/><rect x="{x + 16}" y="{ty + 18}" width="112" height="78" rx="8" fill="{INK if hot else "#FFFBEF"}"/><circle cx="{x + 62}" cy="{ty + 28}" r="4" fill="#6CC597"/>'
        o += T(x + 72, ty + 59, age, 23, LIME if hot else INK, 700) + T(x + 72, ty + 83, say, 17, CREAM if hot else '#4E5B52', 500) + '</g>'
    o += shade(560, fl + 92, 34, 9, .4) + B(548, fl + 62, 31, -25)
    return '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block}</style>' + wrap(o + head(['拿木拍那位', '最难打'], '俱乐部 Social：二十岁和七十岁，排在同一片场') + foot(''), '#F7F2E1')


# ---------- 326 · 中间那个球，谁也没接 ----------
def middle():
    rnd = random.Random(326)
    hz = 690
    o = ball_def() + f'<defs>{soft("s6", 6)}<linearGradient id="sk" x2="0" y2="1"><stop offset="0" stop-color="#F7F2E1"/><stop offset=".55" stop-color="#F7F2E1"/><stop offset="1" stop-color="#CBE8E6"/></linearGradient><linearGradient id="cl" x2="0" y2="1"><stop offset="0" stop-color="#E0875A"/><stop offset="1" stop-color="#CB6A40"/></linearGradient></defs>'
    o += f'<rect width="1080" height="{hz}" fill="url(#sk)"/>'
    for c, base, amp, n in (('#8ED9B0', 560, 46, 7), ('#4DB27F', 606, 34, 10)):                      # 远处的树
        o += ''.join(f'<ellipse cx="{(i + .5) * 1080 / n + rnd.uniform(-20, 20):.0f}" cy="{base + rnd.uniform(-12, 12):.0f}" rx="{1080 / n * .72:.0f}" ry="{amp + rnd.uniform(0, 22):.0f}" fill="{c}"/>' for i in range(n)) + f'<rect y="{base}" width="1080" height="{hz - base}" fill="{c}"/>'
    o += f'<rect y="606" width="1080" height="{hz - 606}" fill="#176B4D"/><rect y="600" width="1080" height="8" fill="#0E5139"/>' + ''.join(f'<path d="M{k} 600V{hz}" stroke="#0E5139" stroke-width="5"/>' for k in range(60, 1080, 160))
    o += f'<rect y="{hz}" width="1080" height="{1440 - hz}" fill="url(#cl)"/>'
    # 透视：站在底线后面看自己这半场
    vx, vy = 540, 470
    def pt(u, y): return vx + u * (y - vy), y
    def ln(u0, ya, u1, yb, k=1.0):
        (xa, ya), (xb, yb) = pt(u0, ya), pt(u1, yb); wa, wb = (ya - vy) * .011 * k, (yb - vy) * .011 * k
        return f'<path d="M{xa - wa:.1f} {ya}L{xa + wa:.1f} {ya}L{xb + wb:.1f} {yb}L{xb - wb:.1f} {yb}Z" fill="#FFF8EC"/>'
    net, svc, base = 800, 910, 1216
    for (ya, yb, c) in ((hz + 24, base, .0),):
        for u in (-.72, .72, -.56, .56): o += ln(u, ya, u, yb)
    for y, u, th in ((hz + 24, .72, 4), (svc, .56, 8), (base, .72, 13), (742, .56, 4)):
        o += f'<rect x="{pt(-u, y)[0]:.0f}" y="{y - th / 2}" width="{2 * u * (y - vy):.0f}" height="{th}" fill="#FFF8EC"/>'
    o += ln(0, 742, 0, svc)
    xl, xr = pt(-.84, net)[0], pt(.84, net)[0]
    o += f'<path d="M{xl} {net}H{xr}V{net + 9}H{xl}Z" fill="#8E4526" opacity=".35"/>'
    o += '<g stroke="#14452F" stroke-width="1.5" opacity=".6">' + ''.join(f'<path d="M{xl + k} {net - 88}V{net}"/>' for k in range(0, int(xr - xl), 11)) + ''.join(f'<path d="M{xl} {net - k}H{xr}"/>' for k in range(6, 86, 11)) + '</g>'
    o += f'<rect x="{xl}" y="{net - 94}" width="{xr - xl}" height="10" fill="#FFFDF4"/><rect x="536" y="{net - 86}" width="8" height="86" fill="#FFFDF4"/><rect x="{xl - 6}" y="{net - 100}" width="9" height="104" fill="#0B3B2A"/><rect x="{xr - 3}" y="{net - 100}" width="9" height="104" fill="#0B3B2A"/>'
    for _ in range(420):
        x, y = rnd.uniform(0, 1080), hz + 30 + (rnd.random() ** .7) * 560
        o += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{rnd.uniform(2, 7):.1f}" ry="1.3" fill="{rnd.choice(("#F2A67C", "#B65A34"))}" opacity=".4"/>'
    # 两位搭档，互相请
    gy, s = 1128, 1.0
    for x in (262, 818):
        o += f'<path d="M{x - 20} {gy}L{x + 34} {gy}L{x + 190} {gy + 62}L{x + 130} {gy + 74}Z" fill="#7E3A1E" opacity=".34" filter="url(#s6)"/>'
    o += person(262, gy, s, 'teach', 1, skin=2, hair=3, top='#FFFFFF', bottom='#176B4D', sleeve='short', hairstyle='cap', racket_hand='fh')
    o += person(818, gy, s, 'teach', -1, skin=0, hair=0, top='#F2C94C', bottom='#FFFFFF', shoe='#FFFFFF', skirt=True, sleeve='short', hairstyle='pony', racket_hand='fh')
    # 球从网那边过来，落在正中间
    o += '<path d="M562 730Q554 850 542 1010" fill="none" stroke="#FFF8EC" stroke-width="5" stroke-dasharray="1 17" stroke-linecap="round"/><path d="M541 1066Q537 1020 540 1062" fill="none"/>'
    o += shade(552, 1098, 40, 10, .5) + B(540, 1064, 30, -20)
    for cx, txt, tail, ww in ((270, 'Yours!', 1, 196), (810, '你来你来', -1, 214)):
        y = 636
        tx = cx - 20 * tail
        o += f'<rect x="{cx - ww / 2 + 4}" y="{y - 30}" width="{ww}" height="76" rx="38" fill="#0B3B2A" opacity=".25" filter="url(#s6)"/><path d="M{tx - 16} {y + 30}L{tx + 16} {y + 30}L{tx - 6 * tail} {y + 64}Z" fill="#FFFDF4"/><rect x="{cx - ww / 2}" y="{y - 38}" width="{ww}" height="76" rx="38" fill="#FFFDF4"/>' + T(cx, y + 12, txt, 34, INK, 700)
    return '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block}</style>' + wrap(o + head(['中间那个球', '谁也没接'], '第一次搭档都客气，打两局就开始抢了') + foot(''), '#F7F2E1')
