from lib import *
from poet import scholar, vtext, seal, footer, DAI

META = dict(
    id=266, slug='poet-baijuyi', title='晚来天欲雨，能打一场无', lines=['晚来天欲雨', '能打一场无'],
    style=['古风', '诗人', '雨', '现代版式'], tone='亮色', demo=False,
    concept='白居易《问刘十九》改一个字：能饮一杯无 → 能打一场无。窗内窗外两重光：窗外是暮色里刚落雨的南伴绿球场，远处一个小人举着拍子往这边走；窗内暖光里，红泥小火炉上煨着一罐热汤，青瓷酒盏里卧着一颗新球（绿蚁新醅），盏边立一张回笺，只写一个「来」。别人问一句，你已经在路上了。',
    use='诗人打球系列 · 白居易；雨天约球 / 有人叫你的那一刻',
)


def svg():
    r = random.Random(266)
    p = ['<defs>'
         '<linearGradient id="wall266" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EFDDB4"/><stop offset="1" stop-color="#DDBF8A"/></linearGradient>'
         '<linearGradient id="sky266" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A7A8C"/><stop offset=".6" stop-color="#9FBCB4"/><stop offset="1" stop-color="#F0D9A0"/></linearGradient>'
         '<linearGradient id="ct266" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F8A6E"/><stop offset="1" stop-color="#176B4D"/></linearGradient>'
         '<linearGradient id="tb266" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B27843"/><stop offset="1" stop-color="#8A5530"/></linearGradient>'
         '<linearGradient id="ap266" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A4A2A"/><stop offset="1" stop-color="#5E3820"/></linearGradient>'
         '<linearGradient id="st266" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9B3524"/><stop offset=".45" stop-color="#C9503A"/><stop offset="1" stop-color="#8A2D1E"/></linearGradient>'
         '<radialGradient id="gl266"><stop offset="0" stop-color="#FFD98A" stop-opacity=".85"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="lp266"><stop offset="0" stop-color="#FFE7A8" stop-opacity=".9"/><stop offset="1" stop-color="#FFE7A8" stop-opacity="0"/></radialGradient>'
         '<clipPath id="win266"><rect x="90" y="130" width="640" height="870" rx="44"/></clipPath>'
         '<clipPath id="rk266"><ellipse cx="0" cy="-172" rx="36" ry="50"/></clipPath>'
         '<filter id="mist266"><feGaussianBlur stdDeviation="9"/></filter></defs>',
         '<rect width="1080" height="1350" fill="url(#wall266)"/>']
    # ── 窗外 ──
    w = ['<rect x="90" y="130" width="640" height="770" fill="url(#sky266)"/>']
    for cx, cy, rx, ry, c, op in [(250, 300, 300, 60, '#3F6C7E', .85), (560, 250, 320, 55, '#4A7788', .8), (420, 420, 380, 50, '#6F9697', .65), (110, 470, 220, 36, '#86A9A3', .6)]:
        w.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{c}" opacity="{op}" filter="url(#mist266)"/>')
    w.append('<path d="M80 600 L210 530 L330 585 L470 520 L610 580 L740 540 V620 H80Z" fill="#7FA894" opacity=".75" filter="url(#mist266)"/>')
    w.append('<rect x="80" y="585" width="670" height="430" fill="url(#ct266)"/>')
    lx = lambda y: 300 - 360 * (y - 600) / 260
    rx_ = lambda y: 520 + 360 * (y - 600) / 260
    ln = (f'<path d="M{lx(590):.0f} 590 H{rx_(590):.0f}"/><path d="M{lx(730):.0f} 730 H{rx_(730):.0f}"/>'
          f'<path d="M{lx(590):.0f} 590 L{lx(1000):.0f} 1000 M{rx_(590):.0f} 590 L{rx_(1000):.0f} 1000"/><path d="M410 640 V730"/>')
    w.append(f'<g stroke="#E8F4EC" stroke-width="3.5" fill="none" opacity=".8">{ln}</g>')
    w.append(f'<path d="M{lx(640) - 10:.0f} 640 H{rx_(640) + 10:.0f}" stroke="#F4F8F0" stroke-width="9" opacity=".75"/>')   # 球网
    w.append(f'<path d="M{lx(640) - 10:.0f} 646 H{rx_(640) + 10:.0f}" stroke="#0E5139" stroke-width="3" stroke-dasharray="3 5" opacity=".5"/>')
    for x in (150, 690):                                                                  # 暮色里先亮起来的球场灯
        w.append(f'<circle cx="{x}" cy="555" r="40" fill="url(#lp266)"/><path d="M{x} 555 V610" stroke="#5E7E72" stroke-width="3"/><circle cx="{x}" cy="553" r="4" fill="#FFF1C4"/>')
    for _ in range(14):                                                                   # 地上的雨点涟漪
        x, y = r.uniform(120, 700), r.uniform(700, 980)
        k = (y - 560) / 320
        w.append(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{14 * k:.0f}" ry="{4 * k:.0f}" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity=".4"/>')
    w.append(f'<ellipse cx="330" cy="905" rx="52" ry="8" fill="#0B3B2A" opacity=".3"/>')
    w.append(scholar(330, 903, 1.2, robe='#F3EEE0', sash='#C23A2B', flip=-1, arm='up', wind=.4, hat='douli'))   # 远处赶来的人
    rain = ''.join(f'<path d="M{x:.0f} {y:.0f} l-9 30"/>' for x, y in [(r.uniform(60, 780), r.uniform(100, 980)) for _ in range(80)])
    w.append(f'<g stroke="#FFFFFF" stroke-width="1.5" opacity=".55">{rain}</g>')
    p.append(f'<g clip-path="url(#win266)">{"".join(w)}</g>')
    p.append('<rect x="90" y="130" width="640" height="870" rx="44" fill="none" stroke="#6B4325" stroke-width="22"/>'
             '<rect x="90" y="130" width="640" height="870" rx="44" fill="none" stroke="#A8743F" stroke-width="3" opacity=".7"/>')
    # 暖光洒在墙上
    p.append('<circle cx="250" cy="1000" r="360" fill="url(#gl266)" opacity=".6"/>')
    # ── 桌 ──
    p.append('<rect x="0" y="1005" width="1080" height="46" fill="url(#tb266)"/><rect x="0" y="1005" width="1080" height="3" fill="#D9A06A" opacity=".7"/>'
             '<rect x="0" y="1051" width="1080" height="300" fill="url(#ap266)"/>')
    p.append('<g stroke="#5A3520" stroke-width="1.4" opacity=".35"><path d="M0 1025 H1080"/><path d="M0 1036 H1080"/></g>')
    p.append('<g transform="translate(0 100)">')
    # 小火炉
    p.append('<ellipse cx="236" cy="946" rx="92" ry="12" fill="#3A2012" opacity=".4"/>')
    p.append('<path d="M172 942 Q170 880 190 852 H282 Q302 880 300 942Z" fill="url(#st266)"/>'
             '<ellipse cx="236" cy="852" rx="48" ry="9" fill="#7A2A1C"/><ellipse cx="236" cy="852" rx="40" ry="6" fill="#2A1008"/>'
             '<path d="M214 942 Q214 898 236 892 Q258 898 258 942Z" fill="#2A1008"/><path d="M222 942 Q222 908 236 904 Q250 908 250 942Z" fill="#FF8A3D"/><path d="M230 942 Q230 920 236 916 Q242 920 242 942Z" fill="#FFD98A"/>'
             '<g fill="#6E2216"><circle cx="196" cy="882" r="4"/><circle cx="276" cy="882" r="4"/><circle cx="188" cy="906" r="3.5"/><circle cx="284" cy="906" r="3.5"/></g>'
             '<path d="M172 928 H300" stroke="#7A2A1C" stroke-width="3" opacity=".6"/>')
    p.append('<path d="M196 846 Q194 800 236 796 Q278 800 276 846Z" fill="#8A5A3A"/><ellipse cx="236" cy="798" rx="42" ry="8" fill="#6E4428"/>'
             '<path d="M226 790 Q236 774 246 790Z" fill="#6E4428"/><path d="M276 826 q30 -6 34 -30" stroke="#6E4428" stroke-width="7" fill="none" stroke-linecap="round"/>')
    for dx, h, o in ((-14, 120, .55), (4, 150, .45), (22, 110, .4)):                     # 热气
        p.append(f'<path d="M{236 + dx} 782 q-14 -{h * .25:.0f} 0 -{h * .5:.0f} t0 -{h * .5:.0f}" stroke="#FFFFFF" stroke-width="5" fill="none" stroke-linecap="round" opacity="{o}"/>')
    # 青瓷盏 + 新球（绿蚁新醅酒）
    p.append('<ellipse cx="420" cy="946" rx="62" ry="8" fill="#3A2012" opacity=".4"/>')
    p.append('<ellipse cx="420" cy="905" rx="52" ry="11" fill="#7FA89A"/>')
    p.append(ball('b266', 420, 898, 27))
    p.append('<path d="M368 905 Q368 944 420 944 Q472 944 472 905 Q420 918 368 905Z" fill="#CFE2D4"/>'
             '<path d="M368 905 Q420 918 472 905" fill="none" stroke="#EAF3EA" stroke-width="3"/>'
             '<path d="M384 922 Q420 936 456 922" fill="none" stroke="#9FC4B0" stroke-width="2"/>'
             '<rect x="398" y="940" width="44" height="10" rx="3" fill="#B7D2C0"/>')
    # 回笺：一个「来」
    p.append(f'<g transform="rotate(-5 530 940)"><ellipse cx="534" cy="948" rx="34" ry="5" fill="#3A2012" opacity=".35"/>'
             f'<rect x="504" y="840" width="62" height="102" rx="3" fill="#F7EBD6"/><rect x="504" y="840" width="62" height="9" fill="#C23A2B"/>'
             f'<text x="535" y="906" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="46" fill="{DAI}">来</text>'
             f'<circle cx="548" cy="928" r="5" fill="#C23A2B"/></g>')
    # 球拍靠在窗边
    rk = ''.join(f'<path d="M-40 {y} H40" /><path d="M{x} -230 V-120"/>' for y in range(-210, -130, 12) for x in ())
    rk = ''.join(f'<path d="M-40 {y} H40"/>' for y in range(-218, -126, 11)) + ''.join(f'<path d="M{x} -230 V-118"/>' for x in range(-30, 34, 11))
    p.append(f'<g transform="translate(672 946) rotate(8) scale(.88)"><path d="M0 0 V-96" stroke="#2E211A" stroke-width="9" stroke-linecap="round"/>'
             f'<path d="M0 -96 L-14 -128 M0 -96 L14 -128" stroke="#2E211A" stroke-width="4" fill="none"/>'
             f'<g clip-path="url(#rk266)" stroke="#E8DFC8" stroke-width="1.3" opacity=".8">{rk}</g>'
             f'<ellipse cx="0" cy="-172" rx="36" ry="50" fill="none" stroke="#2E211A" stroke-width="6"/></g>')
    p.append('</g>')
    # 暖光叠加
    p.append('<circle cx="300" cy="980" r="300" fill="url(#gl266)" opacity=".5"/>')
    # ── 字 ──
    p.append(vtext('晚来天欲雨', 990, 170, 72, DAI, 1.12, 700))
    p.append(vtext('能打一场无', 900, 170, 72, DAI, 1.12, 700))
    p.append(vtext('绿蚁新醅酒', 820, 190, 26, '#6B5636', 1.5, 500))
    p.append(vtext('红泥小火炉', 786, 190, 26, '#6B5636', 1.5, 500))
    p.append(seal(945, 600, 40, '南伴'))
    footer(p, '你问一句，我就来了。', '诗人打球 · 拾壹 / 白居易《问刘十九》', 'YOU ASK. I AM ALREADY ON MY WAY.')
    p.append(grain(.1, True))
    return page(''.join(p))
