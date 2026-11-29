from lib import *
from poet import vtext, seal, footer, DAI

META = dict(
    id=267, slug='poet-baijuyi-sms', title='古代来的信', lines=['晚来天欲雨', '能打一场无'],
    style=['古风', '诗人', '短信', '生活瞬间'], tone='亮色', demo=True,
    concept='一个傍晚的瞬间：球场长椅上侧躺着一部手机，旁边是敞开的球包、刚拿出来的球和几滴雨。屏幕里白居易发来短信：场地拖好了。／一张照片（刚拖完水的球场，围网、球网、刮水器，长椅上敞开的球包里拿出了球）／晚来天欲雨，能打一场无？你回「来。」又补一句「拍子已经在车上了。」输入框里灰色的提示：别回「看情况」。唐朝人的邀约，和今天约球群里的一模一样。',
    use='雨天约球 / 有人在雨前想起你',
)
GREY = '#8A857A'


def bubble(x, y, w, text, out=False, size=24):
    fill, col = ('#176B4D', '#FFF6DA') if out else ('#E9E5DA', '#2B3A3A')
    h = 54
    tail = (f'<path d="M{x + w - 12} {y + h - 8} q14 8 24 4 q-12 -5 -12 -20Z" fill="{fill}"/>' if out else
            f'<path d="M{x + 12} {y + h - 8} q-14 8 -24 4 q12 -5 12 -20Z" fill="{fill}"/>')
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="27" fill="{fill}"/>{tail}'
            f'<text x="{x + w / 2}" y="{y + 36}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="{size}" fill="{col}">{text}</text>')


def photo(x, y, w=440, h=330):
    r = random.Random(267)
    d = ('<defs><clipPath id="ph267"><rect x="%d" y="%d" width="%d" height="%d" rx="24"/></clipPath>'
         '<linearGradient id="psk267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#587F90"/><stop offset=".7" stop-color="#B4C8BE"/><stop offset="1" stop-color="#EBD7A2"/></linearGradient>'
         '<linearGradient id="pct267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F8A6E"/><stop offset="1" stop-color="#18704F"/></linearGradient>'
         '<linearGradient id="pbg267" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6E8F7C"/><stop offset="1" stop-color="#7FA08B"/></linearGradient>'
         '<linearGradient id="pwd267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C58E55"/><stop offset="1" stop-color="#9B6A3A"/></linearGradient>'
         '<pattern id="pfn267" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0 H9 M0 0 V9" stroke="#2D5A47" stroke-width="1.1" opacity=".55"/></pattern>'
         '<pattern id="pnt267" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 0 H7 M0 0 V7" stroke="#EAF2EC" stroke-width=".8" opacity=".75"/></pattern>'
         '<radialGradient id="plg267"><stop offset="0" stop-color="#FFF1C4" stop-opacity=".9"/><stop offset="1" stop-color="#FFF1C4" stop-opacity="0"/></radialGradient>'
         '<filter id="pm267"><feGaussianBlur stdDeviation="5"/></filter></defs>') % (x, y, w, h)
    X = lambda v: x + v
    Y = lambda v: y + v
    g = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#psk267)"/>',
         f'<ellipse cx="{X(120)}" cy="{Y(40)}" rx="170" ry="26" fill="#3F6C7E" opacity=".85" filter="url(#pm267)"/>',
         f'<ellipse cx="{X(340)}" cy="{Y(70)}" rx="150" ry="22" fill="#4C7889" opacity=".7" filter="url(#pm267)"/>']
    # 围网（防风网）+ 球场灯
    g.append(f'<rect x="{x}" y="{Y(112)}" width="{w}" height="62" fill="url(#pbg267)"/><rect x="{x}" y="{Y(112)}" width="{w}" height="62" fill="url(#pfn267)"/>'
             f'<rect x="{x}" y="{Y(112)}" width="{w}" height="3" fill="#E3EEE6" opacity=".7"/>')
    for lx in (58, 392):
        g.append(f'<path d="M{X(lx)} {Y(60)} V{Y(112)}" stroke="#5C7A6E" stroke-width="3"/><circle cx="{X(lx)}" cy="{Y(58)}" r="32" fill="url(#plg267)"/><rect x="{X(lx) - 9}" y="{Y(54)}" width="18" height="6" rx="2" fill="#FFF6D6"/>')
    # 场地：刚拖过水
    g.append(f'<rect x="{x}" y="{Y(174)}" width="{w}" height="{h - 174}" fill="url(#pct267)"/>')
    lx_ = lambda yy: 130 - 210 * (yy - 186) / 144
    rx_ = lambda yy: 310 + 210 * (yy - 186) / 144
    g.append(f'<g stroke="#EAF4EC" stroke-width="2.2" fill="none" opacity=".85"><path d="M{X(lx_(186))} {Y(186)} H{X(rx_(186))}"/><path d="M{X(lx_(186))} {Y(186)} L{X(lx_(330))} {Y(330)} M{X(rx_(186))} {Y(186)} L{X(rx_(330))} {Y(330)}"/>'
             f'<path d="M{X(lx_(262))} {Y(262)} H{X(rx_(262))}"/><path d="M{X(220)} {Y(230)} V{Y(262)}"/></g>')
    for i in range(7):                                                              # 刮水器拖过的一道道痕
        yy = 250 + i * 12
        g.append(f'<path d="M{X(0)} {Y(yy + 16)} L{X(210)} {Y(yy)}" stroke="#7FD0A6" stroke-width="1.4" opacity=".25"/>')
    g.append(f'<path d="M{X(250)} {Y(292)} q40 -16 90 -8 q40 8 60 22 q-70 14 -150 -14Z" fill="#CFE3E8" opacity=".38"/>')   # 还没拖到的积水
    g.append(f'<path d="M{X(270)} {Y(292)} q30 -8 60 -4" stroke="#FFFFFF" stroke-width="1.6" fill="none" opacity=".6"/>')
    # 球网
    nl, nr = lx_(220) - 8, rx_(220) + 8
    g.append(f'<rect x="{X(nl)}" y="{Y(204)}" width="{nr - nl}" height="24" fill="#1F4538" opacity=".55"/><rect x="{X(nl)}" y="{Y(204)}" width="{nr - nl}" height="24" fill="url(#pnt267)"/>'
             f'<rect x="{X(nl)}" y="{Y(202)}" width="{nr - nl}" height="4.5" fill="#F4F8F0"/>'
             f'<rect x="{X(nl) - 3}" y="{Y(198)}" width="6" height="40" fill="#C9D3CC"/><rect x="{X(nr) - 3}" y="{Y(198)}" width="6" height="40" fill="#C9D3CC"/>'
             f'<path d="M{X(220)} {Y(206)} V{Y(228)}" stroke="#F4F8F0" stroke-width="3"/>')
    # 刮水器靠在网柱上
    g.append(f'<path d="M{X(nl) + 3} {Y(206)} L{X(64)} {Y(300)}" stroke="#7A5A3A" stroke-width="5" stroke-linecap="round"/>'
             f'<rect x="{X(30)}" y="{Y(298)}" width="76" height="8" rx="3" fill="#2E3A36"/><rect x="{X(30)}" y="{Y(305)}" width="76" height="3" fill="#8DA29A"/>')
    # 长椅 + 敞开的球包 + 球
    g.append(f'<rect x="{X(230)}" y="{Y(298)}" width="{w - 230}" height="16" fill="url(#pwd267)"/><rect x="{X(230)}" y="{Y(314)}" width="{w - 230}" height="20" fill="#8A5A30"/><path d="M{X(230)} {Y(306)} H{X(w)}" stroke="#6B4325" stroke-width="1.4" opacity=".6"/>')
    g.append(f'<ellipse cx="{X(330)}" cy="{Y(300)}" rx="84" ry="7" fill="#3A2012" opacity=".35"/>')
    g.append(f'<g transform="translate({X(388)} {Y(268)}) rotate(14)"><path d="M0 40 V4" stroke="#2E211A" stroke-width="7" stroke-linecap="round"/><ellipse cx="0" cy="-30" rx="26" ry="36" fill="none" stroke="#2E211A" stroke-width="5"/>'
             + ''.join(f'<path d="M-24 {yy} H24" stroke="#E8DFC8" stroke-width="1" opacity=".8"/>' for yy in range(-52, -6, 9)) + '</g>')
    g.append(f'<path d="M{X(262)} {Y(300)} Q{X(258)} {Y(262)} {X(284)} {Y(258)} H{X(376)} Q{X(402)} {Y(262)} {X(398)} {Y(300)}Z" fill="#5E8F7A"/>'
             f'<path d="M{X(262)} {Y(300)} Q{X(258)} {Y(262)} {X(284)} {Y(258)} H{X(376)} Q{X(402)} {Y(262)} {X(398)} {Y(300)}Z" fill="none" stroke="#3F6E5B" stroke-width="2"/>'
             f'<path d="M{X(278)} {Y(262)} Q{X(330)} {Y(250)} {X(382)} {Y(262)} L{X(378)} {Y(272)} Q{X(330)} {Y(262)} {X(282)} {Y(272)}Z" fill="#1E3F32"/>'
             f'<path d="M{X(274)} {Y(268)} H{X(386)}" stroke="#D8E6DC" stroke-width="2" stroke-dasharray="3 3" opacity=".8"/>'
             f'<rect x="{X(300)}" y="{Y(280)}" width="46" height="14" rx="3" fill="#F3E6CC" opacity=".9"/>')
    g.append(ball('pb1', X(306), Y(258), 12))
    g.append(ball('pb2', X(332), Y(254), 12))
    g.append(ball('pb3', X(250), Y(292), 11))                                   # 已经拿出来的一颗，滚在长椅边
    rain = ''.join(f'<path d="M{rx:.0f} {ry:.0f} l-5 17"/>' for rx, ry in [(r.uniform(x, x + w), r.uniform(y, y + 200)) for _ in range(22)])
    g.append(f'<g stroke="#FFFFFF" stroke-width="1.2" opacity=".45">{rain}</g>')
    g.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#000" opacity=".04"/>')
    return d + f'<g clip-path="url(#ph267)">{"".join(g)}</g>'


def drop(cx, cy, r):
    return (f'<ellipse cx="{cx}" cy="{cy}" rx="{r}" ry="{r * 1.12}" fill="#DDEAF0" opacity=".35"/><ellipse cx="{cx}" cy="{cy}" rx="{r}" ry="{r * 1.12}" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity=".7"/>'
            f'<ellipse cx="{cx - r * .3}" cy="{cy - r * .35}" rx="{r * .28}" ry="{r * .2}" fill="#FFFFFF" opacity=".9"/>')


def svg():
    r = random.Random(2670)
    PW, PH = 526, 1120
    px, py = 150, 56
    sx, sy, sw, sh = px + 11, py + 11, PW - 22, PH - 22
    p = ['<defs><linearGradient id="wd267" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E4C08A"/><stop offset="1" stop-color="#D8B07A"/></linearGradient>'
         f'<clipPath id="scr267"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="54"/></clipPath>'
         '<linearGradient id="gls267" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient>'
         '<filter id="sh267"><feGaussianBlur stdDeviation="14"/></filter><filter id="sh2267"><feGaussianBlur stdDeviation="5"/></filter></defs>']
    # 长椅木板
    p.append('<rect width="1080" height="1350" fill="url(#wd267)"/>')
    for yy in (330, 700, 1050):
        p.append(f'<path d="M0 {yy} H1080" stroke="#A9773F" stroke-width="5" opacity=".5"/><path d="M0 {yy + 5} H1080" stroke="#F2D9A8" stroke-width="2" opacity=".5"/>')
    for _ in range(60):
        y0 = r.uniform(0, 1190); x0 = r.uniform(-100, 1000); L = r.uniform(120, 420)
        p.append(f'<path d="M{x0:.0f} {y0:.0f} q{L / 2:.0f} {r.uniform(-5, 5):.1f} {L:.0f} {r.uniform(-4, 4):.1f}" stroke="#B88A52" stroke-width="{r.uniform(.8, 1.8):.1f}" fill="none" opacity="{r.uniform(.15, .35):.2f}"/>')
    # 球包一角、球拍把手（右下），和落在木板上的雨点
    p.append('<ellipse cx="900" cy="1090" rx="200" ry="22" fill="#5A3A1E" opacity=".3" filter="url(#sh2267)"/>')
    p.append('<path d="M1080 930 Q860 920 760 1010 Q730 1100 790 1180 H1080Z" fill="#5E8F7A"/><path d="M1080 930 Q860 920 760 1010 Q730 1100 790 1180 H1080Z" fill="none" stroke="#3F6E5B" stroke-width="4"/>'
             '<path d="M780 1040 Q900 1020 1080 1040" stroke="#D8E6DC" stroke-width="3" stroke-dasharray="6 5" opacity=".85" fill="none"/>'
             '<path d="M770 1100 Q760 1060 800 1056 H1080 V1140 H800Z" fill="#4E7F6A" opacity=".6"/>'
             '<rect x="840" y="1070" width="86" height="30" rx="5" fill="#F3E6CC" opacity=".92"/><text x="883" y="1091" text-anchor="middle" font-family="' + SANS + '" font-weight="700" font-size="16" letter-spacing="3" fill="#176B4D">南伴</text>')
    p.append('<path d="M900 936 Q960 860 1030 934" fill="none" stroke="#2F5A49" stroke-width="16" stroke-linecap="round"/><path d="M900 936 Q960 872 1030 934" fill="none" stroke="#6FA38C" stroke-width="5" stroke-linecap="round" opacity=".7"/>'
             '<path d="M790 1010 Q860 990 1080 996" fill="none" stroke="#2F5A49" stroke-width="3" opacity=".8"/>'
             '<rect x="792" y="1062" width="150" height="110" rx="16" fill="#4E7F6A" stroke="#3F6E5B" stroke-width="3"/><path d="M792 1090 H942" stroke="#3F6E5B" stroke-width="2.5"/>'
             '<path d="M800 1004 Q900 984 1060 1002" fill="none" stroke="#1E3F32" stroke-width="7" stroke-linecap="round"/>'
             '<path d="M1000 1000 l16 22" stroke="#D8E6DC" stroke-width="3.5" stroke-linecap="round"/><circle cx="1019" cy="1027" r="5" fill="#D8E6DC"/>')
    p.append(ball('bg267', 760, 1098, 30))
    p.append('<ellipse cx="768" cy="1124" rx="30" ry="6" fill="#5A3A1E" opacity=".35"/>')
    for _ in range(26):
        x0, y0 = r.uniform(30, 1060), r.uniform(20, 1190)
        if px - 20 < x0 < px + PW + 30 and py - 20 < y0 < py + PH + 30: continue
        rr = r.uniform(3, 8)
        p.append(f'<ellipse cx="{x0:.0f}" cy="{y0:.0f}" rx="{rr * 1.2:.1f}" ry="{rr:.1f}" fill="#A9773F" opacity=".38"/><ellipse cx="{x0 - rr * .3:.0f}" cy="{y0 - rr * .3:.0f}" rx="{rr * .35:.1f}" ry="{rr * .2:.1f}" fill="#FFF2D6" opacity=".75"/>')
    # 手机（略斜放）
    cxp, cyp = px + PW / 2, py + PH / 2
    ph = [f'<rect x="{px + 8}" y="{py + 22}" width="{PW}" height="{PH}" rx="72" fill="#4A2E14" opacity=".45" filter="url(#sh267)"/>']
    for yy, hh in ((py + 190, 44), (py + 250, 70), (py + 336, 70)):
        ph.append(f'<rect x="{px - 5}" y="{yy}" width="6" height="{hh}" rx="3" fill="#1A2A22"/>')
    ph.append(f'<rect x="{px + PW - 1}" y="{py + 290}" width="6" height="100" rx="3" fill="#1A2A22"/>')
    ph.append(f'<rect x="{px}" y="{py}" width="{PW}" height="{PH}" rx="66" fill="#1C2D25"/><rect x="{px + 2}" y="{py + 2}" width="{PW - 4}" height="{PH - 4}" rx="64" fill="none" stroke="#3E5A4C" stroke-width="2"/>'
              f'<rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="54" fill="#FBF8F1"/>')
    s = []
    cx = sx + sw / 2
    s.append(f'<text x="{sx + 44}" y="{sy + 50}" font-family="{SANS}" font-weight="700" font-size="22" fill="#2B3A3A">17:47</text>')
    s.append(f'<rect x="{cx - 54}" y="{sy + 16}" width="108" height="32" rx="16" fill="#1C2D25"/>')
    s.append(f'<text x="{sx + sw - 104}" y="{sy + 47}" text-anchor="end" font-family="{SANS}" font-weight="600" font-size="17" fill="#2B3A3A">驿站 5G</text>')
    s.append(f'<rect x="{sx + sw - 92}" y="{sy + 29}" width="40" height="19" rx="5" fill="none" stroke="#2B3A3A" stroke-width="1.8"/><rect x="{sx + sw - 89}" y="{sy + 32}" width="25" height="13" rx="3" fill="#C6EA3D"/><rect x="{sx + sw - 50}" y="{sy + 36}" width="3.5" height="7" rx="1.7" fill="#2B3A3A"/>')
    s.append(f'<text x="{sx + 34}" y="{sy + 128}" font-family="{SANS}" font-weight="300" font-size="50" fill="#176B4D">‹</text>')
    s.append(f'<circle cx="{cx}" cy="{sy + 100}" r="29" fill="#C23A2B"/><text x="{cx}" y="{sy + 113}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="33" fill="#F6EBD3">白</text>')
    s.append(f'<text x="{cx}" y="{sy + 152}" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="20" fill="#2B3A3A">白居易 ›</text>')
    s.append(f'<path d="M{sx} {sy + 176} H{sx + sw}" stroke="#E4DFD2" stroke-width="2"/>')
    s.append(f'<text x="{cx}" y="{sy + 212}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="17" fill="{GREY}">今天 17:47</text>')
    lx = sx + 28
    s.append(bubble(lx, sy + 232, 226, '场地拖好了。'))
    s.append(photo(lx, sy + 306))
    s.append(bubble(lx, sy + 660, 372, '晚来天欲雨，能打一场无？'))
    rx0 = sx + sw - 28
    s.append(bubble(rx0 - 84, sy + 738, 84, '来。', out=True, size=26))
    s.append(bubble(rx0 - 272, sy + 802, 272, '拍子已经在车上了。', out=True))
    s.append(f'<text x="{rx0}" y="{sy + 884}" text-anchor="end" font-family="{SANS}" font-weight="500" font-size="16" fill="{GREY}">已读 17:48</text>')
    s.append(f'<rect x="{lx}" y="{sy + 908}" width="92" height="46" rx="23" fill="#E9E5DA"/>' + ''.join(f'<circle cx="{lx + 28 + i * 18}" cy="{sy + 931}" r="5.6" fill="#A9A396" opacity="{.5 + .25 * i}"/>' for i in range(3)))
    s.append(f'<path d="M{sx} {sy + sh - 98} H{sx + sw}" stroke="#E4DFD2" stroke-width="2"/>')
    s.append(f'<circle cx="{sx + 40}" cy="{sy + sh - 62}" r="18" fill="#E9E5DA"/><path d="M{sx + 40} {sy + sh - 71} V{sy + sh - 53} M{sx + 31} {sy + sh - 62} H{sx + 49}" stroke="#8A857A" stroke-width="2.6" stroke-linecap="round"/>')
    s.append(f'<rect x="{sx + 72}" y="{sy + sh - 88}" width="{sw - 150}" height="50" rx="25" fill="none" stroke="#D6D0C0" stroke-width="2"/>')
    s.append(f'<text x="{sx + 96}" y="{sy + sh - 56}" font-family="{SANS}" font-size="19" fill="#A9A396">别回“看情况”</text>')
    s.append(f'<circle cx="{sx + sw - 44}" cy="{sy + sh - 62}" r="21" fill="#176B4D"/><path d="M{sx + sw - 44} {sy + sh - 52} V{sy + sh - 72} M{sx + sw - 52} {sy + sh - 63} L{sx + sw - 44} {sy + sh - 72} L{sx + sw - 36} {sy + sh - 63}" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    s.append(f'<rect x="{cx - 66}" y="{sy + sh - 18}" width="132" height="5" rx="2.5" fill="#2B3A3A" opacity=".85"/>')
    s.append(f'<rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" fill="url(#gls267)"/>')            # 玻璃反光
    for dx, dy, rr in ((60, 330, 7), (420, 90, 5), (452, 160, 8), (330, 520, 5), (470, 700, 6), (90, 980, 5), (400, 1040, 7)):   # 屏幕上的雨滴
        s.append(drop(sx + dx, sy + dy, rr))
    ph.append(f'<g clip-path="url(#scr267)">{"".join(s)}</g>')
    p.append(f'<g transform="rotate(-2.5 {cxp} {cyp})">{"".join(ph)}</g>')
    # 竖排诗
    p.append(vtext('晚来天欲雨', 960, 150, 78, DAI, 1.12, 700))
    p.append(vtext('能打一场无', 866, 150, 78, DAI, 1.12, 700))
    p.append(seal(913, 700, 44, '南伴'))
    p.append('<rect y="1210" width="1080" height="140" fill="#0B3B2A"/>')
    footer(p, '有人在雨前想起你。', '唐 · 白居易《问刘十九》', '', y=1266)
    p.append(grain(.1, True))
    return page(''.join(p))
