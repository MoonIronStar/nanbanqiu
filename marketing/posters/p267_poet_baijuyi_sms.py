from lib import *
from poet import vtext, seal, footer, DAI

META = dict(
    id=267, slug='poet-baijuyi-sms', title='古代来的信', lines=['晚来天欲雨', '能打一场无'],
    style=['古风', '诗人', '短信', '现代版式'], tone='亮色', demo=True,
    concept='手机短信和古人书信长在一起：屏幕就是一张宣纸信笺，有朱丝栏版框；状态栏是笺头（酉时三刻、驿站信号、墨锭电量），摄像头岛是一枚玉；气泡是笺条，照片四角贴着相角，旁边贴一枚「南伴」邮票和邮戳；回的「来。」被盖了朱印「已阅」，「正在输入」是三点未干的墨，发送键是朱印「寄」。白居易发来：刘十九，炉子生好了／窗外落雨的球场与红泥小火炉／晚来天欲雨，能打一场无？',
    use='诗人打球系列 · 白居易（二）；约球邀请 / 有人在雨前想起你',
)

GREY = '#8A857A'


def bubble(x, y, w, text, out=False, size=27):
    fill, col = ('#176B4D', '#FFF6DA') if out else ('#E9E5DA', '#2B3A3A')
    tail = (f'<path d="M{x + w - 14} {y + 44} q16 8 26 4 q-14 -6 -14 -22Z" fill="{fill}"/>' if out else
            f'<path d="M{x + 14} {y + 44} q-16 8 -26 4 q14 -6 14 -22Z" fill="{fill}"/>')
    return (f'<rect x="{x}" y="{y}" width="{w}" height="62" rx="31" fill="{fill}"/>{tail}'
            f'<text x="{x + w / 2}" y="{y + 41}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="{size}" fill="{col}">{text}</text>')


def photo(x, y, w=500, h=290):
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


def seal_sq(cx, cy, s, txt, rot=0, op=.92):
    return (f'<g transform="rotate({rot} {cx} {cy})" opacity="{op}" filter="url(#rough2)"><rect x="{cx - s / 2}" y="{cy - s / 2}" width="{s}" height="{s}" rx="{s * .08}" fill="#C23A2B"/>'
            f'<rect x="{cx - s / 2 + s * .07}" y="{cy - s / 2 + s * .07}" width="{s * .86}" height="{s * .86}" rx="{s * .05}" fill="none" stroke="#F6EBD3" stroke-width="{s * .035}" opacity=".7"/>'
            + ''.join(f'<text x="{cx + dx}" y="{cy + dy}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="{s * (.4 if len(txt) < 3 else .38)}" fill="#F6EBD3">{c}</text>' for c, dx, dy in
                      zip(txt, *(((0, 0), (-s * .02, s * .34)) if len(txt) == 2 else ((s * .2, s * .2, -s * .2, -s * .2), (-s * .06, s * .32, -s * .06, s * .32)))) ) + '</g>')


def svg():
    sx, sy, sw, sh = 130, 66, 660, 1076
    PAPER, RED = '#F7ECD4', '#C23A2B'
    p = ['<defs><linearGradient id="wall267" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1E1BA"/><stop offset="1" stop-color="#DDBF8A"/></linearGradient>'
         f'<clipPath id="scr267"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="52"/></clipPath>'
         '<linearGradient id="jd267" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9E3D2"/><stop offset="1" stop-color="#7FB69A"/></linearGradient>'
         '<filter id="sh267"><feGaussianBlur stdDeviation="16"/></filter></defs>',
         '<rect width="1080" height="1350" fill="url(#wall267)"/>',
         f'<rect x="{sx - 6}" y="{sy + 26}" width="{sw + 12}" height="{sh + 8}" rx="60" fill="#6B4325" opacity=".38" filter="url(#sh267)"/>']
    # 机身侧键：像卷轴的轴头
    for yy, hh in ((sy + 230, 70), (sy + 330, 70), (sy + 180, 36)):
        p.append(f'<rect x="{sx - 24}" y="{yy}" width="10" height="{hh}" rx="4" fill="#B98F5A"/>')
    p.append(f'<rect x="{sx + sw + 14}" y="{sy + 280}" width="10" height="110" rx="4" fill="#B98F5A"/>')
    p.append(f'<rect x="{sx - 14}" y="{sy - 14}" width="{sw + 28}" height="{sh + 28}" rx="64" fill="#B98F5A"/>'
             f'<rect x="{sx - 8}" y="{sy - 8}" width="{sw + 16}" height="{sh + 16}" rx="60" fill="#8A5A3A"/>'
             f'<rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="52" fill="{PAPER}"/>')
    s = []
    # 朱丝栏
    s.append(''.join(f'<path d="M{sx + 38 + i * 56} {sy + 215} V{sy + sh - 110}" stroke="{RED}" stroke-width="1.4" opacity=".16"/>' for i in range(12)))
    # 版框
    s.append(f'<rect x="{sx + 14}" y="{sy + 14}" width="{sw - 28}" height="{sh - 28}" rx="40" fill="none" stroke="{RED}" stroke-width="2.4" opacity=".65"/>'
             f'<rect x="{sx + 22}" y="{sy + 22}" width="{sw - 44}" height="{sh - 44}" rx="34" fill="none" stroke="{RED}" stroke-width="1" opacity=".4"/>')
    # 笺头 = 状态栏
    s.append(f'<text x="{sx + 62}" y="{sy + 66}" font-family="{SERIF}" font-weight="900" font-size="26" fill="#2B3A3A">酉时三刻</text>')
    s.append(f'<rect x="{sx + sw / 2 - 58}" y="{sy + 34}" width="116" height="38" rx="19" fill="url(#jd267)" stroke="#6FA088" stroke-width="2"/><circle cx="{sx + sw / 2 + 34}" cy="{sy + 53}" r="7" fill="#2E5E4A"/>'
             f'<path d="M{sx + sw / 2 - 36} {sy + 44} q14 -4 26 0" stroke="#fff" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>')
    s.append(f'<text x="{sx + sw - 196}" y="{sy + 64}" text-anchor="end" font-family="{SANS}" font-weight="600" font-size="19" fill="#2B3A3A">驿站</text>'
             + ''.join(f'<rect x="{sx + sw - 188 + i * 9}" y="{sy + 64 - 7 - i * 4}" width="5" height="{7 + i * 4}" rx="1.5" fill="#2B3A3A"/>' for i in range(4)))
    s.append(f'<rect x="{sx + sw - 138}" y="{sy + 47}" width="58" height="22" rx="5" fill="#2B2B2B"/><rect x="{sx + sw - 134}" y="{sy + 51}" width="34" height="14" rx="3" fill="#D6A84A"/>'
             f'<text x="{sx + sw - 90}" y="{sy + 64}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="12" fill="#D6A84A">墨</text>')
    # 抬头：朱印 + 手书
    s.append(f'<text x="{sx + 56}" y="{sy + 160}" font-family="{SANS}" font-weight="300" font-size="54" fill="#176B4D">‹</text>')
    s.append(seal_sq(sx + sw / 2 - 118, sy + 128, 58, '乐天', 0))
    s.append(f'<text x="{sx + sw / 2 - 76}" y="{sy + 126}" font-family="{SERIF}" font-weight="900" font-size="34" fill="#2B3A3A">白居易 手书</text>')
    s.append(f'<text x="{sx + sw / 2 - 76}" y="{sy + 156}" font-family="{SANS}" font-weight="500" font-size="18" letter-spacing="3" fill="#8A7A5A">乐天 · 致刘十九</text>')
    s.append(f'<path d="M{sx + 40} {sy + 190} H{sx + sw - 40}" stroke="{RED}" stroke-width="2.4" opacity=".65"/><path d="M{sx + 40} {sy + 197} H{sx + sw - 40}" stroke="{RED}" stroke-width="1" opacity=".45"/>'
             f'<path d="M{sx + sw / 2} {sy + 184} l9 9 l-9 9 l-9 -9Z" fill="{PAPER}" stroke="{RED}" stroke-width="2"/>')
    s.append(f'<text x="{sx + sw / 2}" y="{sy + 232}" text-anchor="middle" font-family="{SERIF}" font-weight="600" font-size="20" letter-spacing="6" fill="#8A7A5A">今日 · 傍晚</text>')
    lx = sx + 44
    def slip(x, y, w, text, size=27):
        return (f'<rect x="{x}" y="{y}" width="{w}" height="62" rx="12" fill="#F1E0BA" stroke="#C9A66B" stroke-width="1.6"/>'
                f'<rect x="{x + 5}" y="{y + 5}" width="{w - 10}" height="52" rx="8" fill="none" stroke="#C9A66B" stroke-width=".8" opacity=".7"/>'
                f'<text x="{x + w / 2}" y="{y + 41}" text-anchor="middle" font-family="{SERIF}" font-weight="600" font-size="{size}" fill="#2B3A3A">{text}</text>')
    s.append(slip(lx, sy + 256, 340, '刘十九，炉子生好了。'))
    py = sy + 346
    s.append(photo(lx, py))
    for cxn, cyn, dx, dy in ((lx, py, 1, 1), (lx + 500, py, -1, 1), (lx, py + 290, 1, -1), (lx + 500, py + 290, -1, -1)):   # 相角
        s.append(f'<path d="M{cxn} {cyn + dy * 34} L{cxn} {cyn} L{cxn + dx * 34} {cyn}Z" fill="#8A5A3A" opacity=".92"/>')
    s.append(f'<text x="{lx + 2}" y="{py + 290 + 30}" font-family="{SERIF}" font-weight="500" font-size="18" letter-spacing="4" fill="#8A7A5A">炉边小景 · 酉初</text>')
    # 邮票 + 邮戳
    stx, sty = lx + 530, py + 26
    s.append(f'<g transform="rotate(5 {stx + 44} {sty + 54})"><rect x="{stx}" y="{sty}" width="88" height="108" fill="#FBF3DF" stroke="#C9A66B" stroke-width="1.5" stroke-dasharray="5 4"/>'
             f'<rect x="{stx + 8}" y="{sty + 8}" width="72" height="80" fill="#176B4D"/>'
             f'<circle cx="{stx + 44}" cy="{sty + 44}" r="19" fill="#C6EA3D"/><path d="M{stx + 28} {sty + 34} q16 10 0 20 M{stx + 60} {sty + 34} q-16 10 0 20" stroke="#fff" stroke-width="2" fill="none" opacity=".9"/>'
             f'<text x="{stx + 44}" y="{sty + 102}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="14" fill="#8A5A3A">南伴 壹局</text></g>')
    pcx, pcy, pr = stx + 6, sty + 118, 44
    s.append(f'<g transform="rotate(-14 {pcx} {pcy})" opacity=".78" fill="none" stroke="#3A4A5A" stroke-width="2.4"><circle cx="{pcx}" cy="{pcy}" r="{pr}"/><circle cx="{pcx}" cy="{pcy}" r="{pr - 7}" stroke-width="1"/>'
             f'<path id="pm267" d="M{pcx - pr + 12} {pcy} A{pr - 12} {pr - 12} 0 1 1 {pcx + pr - 12} {pcy} A{pr - 12} {pr - 12} 0 1 1 {pcx - pr + 12} {pcy}" stroke="none"/>'
             f'<text font-family="{SERIF}" font-weight="900" font-size="13" fill="#3A4A5A" stroke="none" letter-spacing="2"><textPath href="#pm267" startOffset="0">驿 · 长安 · 墨尔本 ·</textPath></text>'
             f'<text x="{pcx}" y="{pcy + 6}" text-anchor="middle" font-family="{SANS}" font-weight="800" font-size="17" fill="#3A4A5A" stroke="none">17:47</text>'
             f"</g>")
    s.append(slip(lx, sy + 706, 420, '晚来天欲雨，能打一场无？'))
    ox = sx + sw - 44 - 100
    s.append(f'<rect x="{ox}" y="{sy + 796}" width="100" height="62" rx="31" fill="#176B4D"/><path d="M{ox + 86} {sy + 840} q18 6 26 -2 q-12 -2 -14 -18Z" fill="#176B4D"/>'
             f'<text x="{ox + 50}" y="{sy + 838}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="32" fill="#FFF6DA">来。</text>')
    s.append(seal_sq(ox + 104, sy + 866, 58, '已阅', rot=-9))       # 朱印盖在回信上
    s.append(f'<text x="{ox + 100}" y="{sy + 916}" text-anchor="end" font-family="{SERIF}" font-weight="500" font-size="18" letter-spacing="3" fill="#8A7A5A">已读 · 酉时三刻</text>')
    # 正在输入：三点未干的墨
    s.append(f'<rect x="{lx}" y="{sy + 910}" width="112" height="56" rx="12" fill="#F1E0BA" stroke="#C9A66B" stroke-width="1.6"/>'
             f'<circle cx="{lx + 30}" cy="{sy + 938}" r="8" fill="#2B2B2B" opacity=".85"/><circle cx="{lx + 58}" cy="{sy + 938}" r="6.5" fill="#2B2B2B" opacity=".6"/>'
             f'<path d="M{lx + 82} {sy + 931} q9 0 9 8 q0 10 -9 10 q-9 0 -9 -10 q0 -8 9 -8Z" fill="#2B2B2B" opacity=".35"/><path d="M{lx + 82} {sy + 949} v10" stroke="#2B2B2B" stroke-width="2.4" opacity=".3" stroke-linecap="round"/>')
    # 回信栏：提笔 + 寄
    s.append(f'<path d="M{sx + 40} {sy + sh - 104} H{sx + sw - 40}" stroke="{RED}" stroke-width="2" opacity=".55"/>')
    s.append(f'<rect x="{sx + 56}" y="{sy + sh - 86}" width="{sw - 170}" height="54" rx="12" fill="none" stroke="#C9A66B" stroke-width="1.8"/>')
    s.append(f'<text x="{sx + 84}" y="{sy + sh - 51}" font-family="{SERIF}" font-weight="500" font-size="22" letter-spacing="3" fill="#B7A98A">提笔回信……</text>')
    s.append(seal_sq(sx + sw - 76, sy + sh - 60, 56, '寄', rot=3).replace('x="{', 'x="'))
    p.append(f'<g clip-path="url(#scr267)">{"".join(s)}</g>')
    p.append(f'<rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="52" fill="none" stroke="#8A5A3A" stroke-width="2" opacity=".5"/>')
    p.append(vtext('晚来天欲雨', 1006, 130, 58, DAI, 1.12, 700))
    p.append(vtext('能打一场无', 926, 130, 58, DAI, 1.12, 700))
    p.append(seal(966, 560, 40, '南伴'))
    p.append('<rect y="1196" width="1080" height="154" fill="#0B3B2A"/>')
    footer(p, '有人在雨前想起你。', '诗人打球 · 拾贰 / 白居易《问刘十九》', 'A LETTER FROM THE TANG DYNASTY, DELIVERED.')
    p.append(grain(.12, True))
    return page(''.join(p))
