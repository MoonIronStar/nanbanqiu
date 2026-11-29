from lib import *
from poet import vtext, seal, footer, DAI

META = dict(
    id=267, slug='poet-baijuyi-sms', title='古代来的信', lines=['晚来天欲雨', '能打一场无'],
    style=['古风', '诗人', '短信', '现代版式'], tone='亮色', demo=True,
    concept='白居易《问刘十九》做成一条手机短信：发信人「白居易」，运营商「驿站」，时间「酉时三刻」。三条气泡：刘十九，炉子生好了。／一张照片（窗外落雨的球场，窗内红泥小火炉、盏里一颗新球）／晚来天欲雨，能打一场无？你回一个「来。」，已读；对方的输入中三个点又亮起来了。古人的邀约，和今天的约球一模一样。',
    use='诗人打球系列 · 白居易（二）；约球邀请 / 有人在雨前想起你',
)

GREY = '#8A857A'


def bubble(x, y, w, text, out=False, size=27):
    fill, col = ('#176B4D', '#FFF6DA') if out else ('#E9E5DA', '#2B3A3A')
    tail = (f'<path d="M{x + w - 14} {y + 44} q16 8 26 4 q-14 -6 -14 -22Z" fill="{fill}"/>' if out else
            f'<path d="M{x + 14} {y + 44} q-16 8 -26 4 q14 -6 14 -22Z" fill="{fill}"/>')
    return (f'<rect x="{x}" y="{y}" width="{w}" height="62" rx="31" fill="{fill}"/>{tail}'
            f'<text x="{x + w / 2}" y="{y + 41}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="{size}" fill="{col}">{text}</text>')


def photo(x, y, w=500, h=322):
    r = random.Random(267)
    o = [f'<defs><clipPath id="ph267"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="28"/></clipPath>'
         '<linearGradient id="psk267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A7A8C"/><stop offset=".6" stop-color="#9FBCB4"/><stop offset="1" stop-color="#F0D9A0"/></linearGradient>'
         '<linearGradient id="pct267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F8A6E"/><stop offset="1" stop-color="#176B4D"/></linearGradient>'
         '<linearGradient id="ptb267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B27843"/><stop offset="1" stop-color="#7A4A2A"/></linearGradient>'
         '<linearGradient id="pst267" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9B3524"/><stop offset=".5" stop-color="#C9503A"/><stop offset="1" stop-color="#8A2D1E"/></linearGradient>'
         '<radialGradient id="pgl267"><stop offset="0" stop-color="#FFD98A" stop-opacity=".8"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient>'
         '<filter id="pm267"><feGaussianBlur stdDeviation="6"/></filter></defs>']
    g = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#psk267)"/>',
         f'<ellipse cx="{x + 150}" cy="{y + 60}" rx="190" ry="34" fill="#3F6C7E" opacity=".85" filter="url(#pm267)"/>',
         f'<ellipse cx="{x + 370}" cy="{y + 90}" rx="170" ry="28" fill="#4A7788" opacity=".75" filter="url(#pm267)"/>',
         f'<rect x="{x}" y="{y + 150}" width="{w}" height="{h - 150}" fill="url(#pct267)"/>',
         f'<g stroke="#E8F4EC" stroke-width="2.5" fill="none" opacity=".8"><path d="M{x + 190} {y + 150} H{x + 330}"/><path d="M{x + 190} {y + 150} L{x + 40} {y + 260} M{x + 330} {y + 150} L{x + 480} {y + 260}"/><path d="M{x + 250} {y + 170} V{y + 232}"/></g>',
         f'<path d="M{x + 180} {y + 176} H{x + 340}" stroke="#F4F8F0" stroke-width="6" opacity=".75"/>']
    for gx in (x + 60, x + 440):
        g.append(f'<circle cx="{gx}" cy="{y + 128}" r="22" fill="url(#pgl267)"/><circle cx="{gx}" cy="{y + 128}" r="2.5" fill="#FFF1C4"/>')
    g.append(f'<rect x="{x}" y="{y + h - 88}" width="{w}" height="{h - 262}" fill="url(#ptb267)"/><rect x="{x}" y="{y + h - 88}" width="{w}" height="2.5" fill="#D9A06A" opacity=".7"/>')
    # 小火炉 + 罐
    sx, sy = x + 120, y + h - 20
    g.append(f'<circle cx="{sx}" cy="{sy - 30}" r="120" fill="url(#pgl267)"/>'
             f'<path d="M{sx - 36} {sy} Q{sx - 38} {sy - 44} {sx - 22} {sy - 66} H{sx + 22} Q{sx + 38} {sy - 44} {sx + 36} {sy}Z" fill="url(#pst267)"/>'
             f'<ellipse cx="{sx}" cy="{sy - 66}" rx="25" ry="5" fill="#2A1008"/>'
             f'<path d="M{sx - 11} {sy} Q{sx - 11} {sy - 30} {sx} {sy - 34} Q{sx + 11} {sy - 30} {sx + 11} {sy}Z" fill="#FF8A3D"/>'
             f'<path d="M{sx - 24} {sy - 70} Q{sx - 25} {sy - 98} {sx} {sy - 101} Q{sx + 25} {sy - 98} {sx + 24} {sy - 70}Z" fill="#8A5A3A"/>'
             f'<ellipse cx="{sx}" cy="{sy - 100}" rx="22" ry="5" fill="#6E4428"/>')
    for dx, op in ((-8, .55), (6, .45)):
        g.append(f'<path d="M{sx + dx} {sy - 106} q-9 -14 0 -28 t0 -28" stroke="#FFFFFF" stroke-width="3.5" fill="none" stroke-linecap="round" opacity="{op}"/>')
    # 盏 + 球
    cx, cy = x + 250, y + h - 28
    g.append(f'<ellipse cx="{cx}" cy="{cy}" rx="34" ry="7" fill="#7FA89A"/>')
    g.append(ball('p267', cx, cy - 6, 17))
    g.append(f'<path d="M{cx - 34} {cy} Q{cx - 34} {cy + 24} {cx} {cy + 24} Q{cx + 34} {cy + 24} {cx + 34} {cy} Q{cx} {cy + 10} {cx - 34} {cy}Z" fill="#CFE2D4"/>')
    rain = ''.join(f'<path d="M{rx:.0f} {ry:.0f} l-6 20"/>' for rx, ry in [(r.uniform(x, x + w), r.uniform(y, y + 250)) for _ in range(40)])
    g.append(f'<g stroke="#FFFFFF" stroke-width="1.3" opacity=".5">{rain}</g>')
    o.append(f'<g clip-path="url(#ph267)">{"".join(g)}</g>')
    return ''.join(o)


def svg():
    sx, sy, sw, sh = 130, 70, 660, 1070          # 屏幕
    p = ['<defs><linearGradient id="wall267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1E1BA"/><stop offset="1" stop-color="#DDBF8A"/></linearGradient>'
         f'<clipPath id="scr267"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="52"/></clipPath>'
         '<filter id="sh267"><feGaussianBlur stdDeviation="16"/></filter></defs>',
         '<rect width="1080" height="1350" fill="url(#wall267)"/>',
         f'<rect x="{sx - 10}" y="{sy + 24}" width="{sw + 20}" height="{sh + 10}" rx="66" fill="#6B4325" opacity=".35" filter="url(#sh267)"/>',
         f'<rect x="{sx - 18}" y="{sy - 18}" width="{sw + 36}" height="{sh + 36}" rx="70" fill="#23402F"/>',
         f'<rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="52" fill="#FBF8F1"/>']
    s = []
    # 状态栏
    s.append(f'<text x="{sx + 52}" y="{sy + 52}" font-family="{SANS}" font-weight="700" font-size="25" fill="#2B3A3A">17:47</text>')
    s.append(f'<rect x="{sx + sw / 2 - 62}" y="{sy + 18}" width="124" height="38" rx="19" fill="#23402F"/>')
    s.append(f'<text x="{sx + sw - 128}" y="{sy + 50}" text-anchor="end" font-family="{SANS}" font-weight="600" font-size="20" fill="#2B3A3A">驿站 5G</text>')
    s.append(f'<rect x="{sx + sw - 112}" y="{sy + 33}" width="46" height="22" rx="6" fill="none" stroke="#2B3A3A" stroke-width="2"/><rect x="{sx + sw - 109}" y="{sy + 36}" width="30" height="16" rx="3" fill="#C6EA3D" stroke="#9BBE1E" stroke-width="1"/><rect x="{sx + sw - 64}" y="{sy + 40}" width="4" height="8" rx="2" fill="#2B3A3A"/>')
    # 抬头
    s.append(f'<text x="{sx + 40}" y="{sy + 128}" font-family="{SANS}" font-weight="300" font-size="58" fill="#176B4D">‹</text>')
    s.append(f'<circle cx="{sx + sw / 2}" cy="{sy + 112}" r="34" fill="#C23A2B"/><text x="{sx + sw / 2}" y="{sy + 126}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="38" fill="#F6EBD3">白</text>')
    s.append(f'<text x="{sx + sw / 2}" y="{sy + 178}" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="23" fill="#2B3A3A">白居易 · 乐天 ›</text>')
    s.append(f'<path d="M{sx} {sy + 200} H{sx + sw}" stroke="#E4DFD2" stroke-width="2"/>')
    # 消息
    s.append(f'<text x="{sx + sw / 2}" y="{sy + 244}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="20" fill="{GREY}">今天 酉时三刻</text>')
    lx = sx + 36
    s.append(bubble(lx, sy + 270, 330, '刘十九，炉子生好了。'))
    s.append(photo(lx, sy + 356))
    s.append(bubble(lx, sy + 702, 400, '晚来天欲雨，能打一场无？'))
    s.append(bubble(sx + sw - 36 - 96, sy + 792, 96, '来。', out=True, size=30))
    s.append(f'<text x="{sx + sw - 36}" y="{sy + 884}" text-anchor="end" font-family="{SANS}" font-weight="500" font-size="19" fill="{GREY}">已读 酉时三刻</text>')
    s.append(f'<rect x="{lx}" y="{sy + 906}" width="104" height="58" rx="29" fill="#E9E5DA"/>'
             + ''.join(f'<circle cx="{lx + 32 + i * 20}" cy="{sy + 935}" r="6.5" fill="#A9A396" opacity="{.5 + .25 * i}"/>' for i in range(3)))
    # 输入栏
    s.append(f'<path d="M{sx} {sy + sh - 100} H{sx + sw}" stroke="#E4DFD2" stroke-width="2"/>')
    s.append(f'<rect x="{sx + 80}" y="{sy + sh - 82}" width="{sw - 170}" height="56" rx="28" fill="none" stroke="#D6D0C0" stroke-width="2"/>')
    s.append(f'<text x="{sx + 110}" y="{sy + sh - 45}" font-family="{SANS}" font-size="22" fill="#A9A396">短信 · 驿站</text>')
    s.append(f'<circle cx="{sx + 44}" cy="{sy + sh - 54}" r="20" fill="#E9E5DA"/><path d="M{sx + 44} {sy + sh - 64} V{sy + sh - 44} M{sx + 34} {sy + sh - 54} H{sx + 54}" stroke="#8A857A" stroke-width="3" stroke-linecap="round"/>')
    s.append(f'<circle cx="{sx + sw - 54}" cy="{sy + sh - 54}" r="24" fill="#176B4D"/><path d="M{sx + sw - 54} {sy + sh - 44} V{sy + sh - 64} M{sx + sw - 63} {sy + sh - 55} L{sx + sw - 54} {sy + sh - 64} L{sx + sw - 45} {sy + sh - 55}" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    p.append(f'<g clip-path="url(#scr267)">{"".join(s)}</g>')
    # 右侧竖排
    p.append(vtext('晚来天欲雨', 1006, 130, 58, DAI, 1.12, 700))
    p.append(vtext('能打一场无', 926, 130, 58, DAI, 1.12, 700))
    p.append(seal(966, 560, 40, '南伴'))
    # 落款带
    p.append('<rect y="1196" width="1080" height="154" fill="#0B3B2A"/>')
    footer(p, '有人在雨前想起你。', '诗人打球 · 拾贰 / 白居易《问刘十九》', 'A LETTER FROM THE TANG DYNASTY, DELIVERED.')
    p.append(grain(.1, True))
    return page(''.join(p))
