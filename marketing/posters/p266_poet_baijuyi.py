from lib import *
from poet import scholar, vtext, seal, footer, DAI

META = dict(
    id=266, slug='poet-baijuyi', title='晚来天欲雨，能打一场无', lines=['晚来天欲雨', '能打一场无'],
    style=['古风', '诗人', '雨', '现代版式'], tone='亮色', demo=False,
    concept='白居易《问刘十九》改一个字：能饮一杯无 → 能打一场无。暮色压低的云边透出缃色的光，下半截是一块南伴绿球场，场边红泥小火炉烧着，炉上挂一盏暖灯笼；一个袍子小人举拍回头相邀，天上刚落下第一批雨点。红泥小火炉对上红土，一句就是邀约。',
    use='诗人打球系列 · 白居易；约球邀请 / 雨前抢一场',
)


def svg():
    r = random.Random(266)
    p = ['<defs><linearGradient id="sky266" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E8A96"/><stop offset=".55" stop-color="#B9CDBE"/><stop offset="1" stop-color="#F2DCA8"/></linearGradient>'
         '<linearGradient id="ct266" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3FA474"/><stop offset="1" stop-color="#176B4D"/></linearGradient>'
         '<radialGradient id="gl266"><stop offset="0" stop-color="#FFD98A" stop-opacity=".8"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient>'
         '<filter id="mist266"><feGaussianBlur stdDeviation="8"/></filter></defs>',
         '<rect width="1080" height="1350" fill="url(#sky266)"/>']
    # 压低的云
    for cx, cy, w, c, op in [(300, 560, 520, '#45707E', .8), (800, 500, 560, '#4F7B87', .75), (560, 650, 700, '#7FA3A5', .6), (120, 700, 420, '#8FB0AA', .6)]:
        p.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{w / 2}" ry="{w / 7}" fill="{c}" opacity="{op}" filter="url(#mist266)"/>')
    p.append('<path d="M0 800 L200 720 L380 790 L600 700 L820 780 L1080 720 V900 H0Z" fill="#7FA894" opacity=".7" filter="url(#mist266)"/>')
    # 球场
    p.append('<path d="M0 860 H1080 V1350 H0Z" fill="url(#ct266)"/>')
    p.append('<g stroke="#E8F4EC" stroke-width="5" fill="none" opacity=".85"><path d="M0 930 H1080"/><path d="M0 1210 H1080" stroke-width="7"/><path d="M540 930 V1210"/></g>')
    p.append('<path d="M0 860 H1080" stroke="#CFE8D8" stroke-width="3" opacity=".6"/>')
    # 红泥小火炉 + 灯笼
    p.append('<circle cx="230" cy="1010" r="190" fill="url(#gl266)"/>')
    p.append('<path d="M138 700 V1100" stroke="#6B4A2A" stroke-width="10" stroke-linecap="round"/><path d="M138 1100 H110" stroke="#6B4A2A" stroke-width="0"/>')
    p.append('<path d="M230 700 V820" stroke="#6B4A2A" stroke-width="4"/><path d="M130 700 H330" stroke="#6B4A2A" stroke-width="8" stroke-linecap="round"/>'
             '<path d="M230 700 V760" stroke="#6B4A2A" stroke-width="3"/>'
             '<ellipse cx="230" cy="800" rx="46" ry="56" fill="#C23A2B"/><rect x="204" y="748" width="52" height="8" rx="3" fill="#7A2218"/><rect x="204" y="846" width="52" height="8" rx="3" fill="#7A2218"/>'
             '<ellipse cx="230" cy="800" rx="30" ry="44" fill="#FFB347" opacity=".55"/>')
    p.append('<path d="M180 1000 L190 1090 H270 L280 1000Z" fill="#B0582F"/><rect x="172" y="990" width="116" height="16" rx="6" fill="#8E4423"/>'
             '<path d="M200 986 Q230 940 260 986Z" fill="#FF8A3D"/><path d="M215 986 Q232 958 248 986Z" fill="#FFD98A"/>')
    p.append('<path d="M0 1090 H460" stroke="#0E5139" stroke-width="0"/>')
    # 球落在炉边
    p.append(ball('b266', 330, 1060, 30))
    # 人
    p.append('<ellipse cx="700" cy="1112" rx="120" ry="12" fill="#0B3B2A" opacity=".35"/>')
    p.append(scholar(700, 1110, 1.55, robe='#F3EEE0', sash='#C23A2B', flip=-1, arm='up', wind=.5))
    # 雨点
    rain = ''.join(f'<path d="M{x:.0f} {y:.0f} l-8 26"/>' for x, y in [(r.uniform(0, 1120), r.uniform(0, 780)) for _ in range(46)])
    p.append(f'<g stroke="#FFFFFF" stroke-width="1.6" opacity=".6">{rain}</g>')
    # 字
    p.append(vtext('晚来天欲雨', 860, 170, 92, DAI, 1.12, 700))
    p.append(vtext('能打一场无', 744, 170, 92, DAI, 1.12, 700))
    p.append(vtext('绿蚁新醅酒', 660, 196, 30, '#3E5E58', 1.5, 500))
    p.append(vtext('红泥小火炉', 616, 196, 30, '#3E5E58', 1.5, 500))
    p.append(seal(638, 560, 40, '南伴'))
    footer(p, '快下雨了，来吗。', '诗人打球 · 拾壹 / 白居易《问刘十九》', 'RAIN IS COMING. A GAME?')
    return page(''.join(p))
