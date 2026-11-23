"""大胆版寻宝图原型：lime 反转 / 球即地图 / 剪贴拼贴 / 等距沙盘 / 巨字。"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tproto as T
from tproto import *
from shapely.geometry import Point
CREAM = '#F7EBD6'; DEEP = C['deep']; LIME = C['lime']
def chrome(ink, accent, head, foot, spots, total, nv, sub_op=.8, grain_=(.2, False), tagc=None, hn_size=68):
    return f'''<defs><clipPath id="none"/></defs>{tag(f'TREASURE MAP · NO.{ISSUE}', y=104, color=tagc or ink, rule=accent)}{demo_badge(ink=ink)}
{headline(['明天，墨尔本', f'有 <tspan id="hn">{spots}</tspan> 个空位。'], y=222, size=hn_size, lh=86, colors=head)}
{sub(f'{DATE_ZH}　·　{total} 局在找人　·　{nv} 个球场　·　{WEATHER}', y=358, size=22, color=ink, op=sub_op, ls=2)}
<path d="M0 1306 Q 270 1292 540 1304 T 1080 1300 V{H} H0Z" fill="{foot}"/>
<text x="84" y="1368" font-family="{SANS}" font-weight="700" font-size="21" fill="{CREAM}">几点、什么水平、球局码</text>
<text x="84" y="1398" font-family="{SANS}" font-size="17" fill="{CREAM}" opacity=".6">往后翻，看时刻表 →</text>
{wordmark(1358, '#fff')}
<text x="996" y="1368" text-anchor="end" font-family="{SANS}" font-weight="700" font-size="21" fill="{LIME}">搜索「南伴球」</text>
<text x="996" y="1398" text-anchor="end" font-family="{SANS}" font-size="17" fill="{CREAM}" opacity=".6">nanbanqiu.app</text>
{grain(grain_[0], light=grain_[1])}'''
def setup(box=MAP, pad=.10):
    vs, total = data(); near, far = outliers(vs)
    if total > 40: near = by_suburb(near)
    fit([(v['lng'], v['lat']) for v in near], box=box, pad=pad)
    return vs, total, near
def info(p): return f'{p["g"]} 局 · 缺 {p["s"]} 位'
def nm(p): return short(p['names'][0], 16, 200, True) + (f' 等 {len(p["names"])} 处' if len(p['names']) > 1 else '')
def tw(p): return max(text_w(nm(p), 16, True), text_w(info(p), 14)) + 16
def pins_chips(pins, blocked, bounds, chipfill=CREAM, chipink=DEEP, infocol=CLAY, ring=None, rad=None, lift=0, extra_pin=None):
    rad = rad or (lambda p: 14 + min(p['s'], 5) * 2)
    lab = place_labels(pins, tw, blocked, bounds=bounds, rad=rad); b = ''
    for i, p in enumerate(pins):
        r = 14 + min(p['s'], 5) * 2; x, y = p['x'], p['y'] - lift
        if extra_pin: b += extra_pin(p, r)
        b += f'<ellipse cx="{x + 4:.0f}" cy="{p["y"] + r * .85:.0f}" rx="{r * .9:.0f}" ry="{r * .28:.0f}" fill="#000" opacity=".3" filter="url(#bl6)"/>'
        if ring: b += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r + 4}" fill="{ring}"/>'
        b += ball(f'q{i}', round(x), round(y), r)
        if p['g'] > 1:
            bx, by = x + r * .8, y - r * .8
            b += f'<circle cx="{bx:.0f}" cy="{by:.0f}" r="12" fill="{DEEP}" stroke="{CREAM}" stroke-width="1.5"/><text x="{bx:.0f}" y="{by + 5:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="14" fill="{LIME}">{p["g"]}</text>'
        if i in lab:
            x0, y0, anc, lx = lab[i]; w = tw(p)
            b += f'<rect x="{x0:.0f}" y="{y0:.0f}" width="{w:.0f}" height="38" rx="9" fill="{chipfill}" stroke="{chipink}" stroke-opacity=".25"/><text x="{x0 + 8:.0f}" y="{y0 + 16:.0f}" font-family="{SANS}" font-weight="700" font-size="16" fill="{chipink}">{esc(nm(p))}</text><text x="{x0 + 8:.0f}" y="{y0 + 33:.0f}" font-family="{SANS}" font-size="13" fill="{infocol}">{info(p)}</text>'
    return b
BL = [(0, 0, W, 392), (0, 1290, W, 1440)]
def common_layers():
    L = landpoly(); river = sm(pl(clipped(BASE['yarra'], 400)))
    g = BASE['cbd']; x0, x1 = P(g['ns'][0], 0)[0], P(g['ns'][-1], 0)[0]; y0, y1 = P(0, g['ew'][0])[1], P(0, g['ew'][-1])[1]
    grid = ''.join(f'M{x0:.1f} {P(0, la)[1]:.1f}H{x1:.1f}' for la in g['ew']) + ''.join(f'M{P(lo, 0)[0]:.1f} {y0:.1f}V{y1:.1f}' for lo in g['ns'])
    burbs = ''.join(f'<path d="{sm(pl(l))}" fill="none"/>' for l in BASE['burbs'] if len(l) > 2)
    return L, river, grid, burbs
def xmark(top, color, label_xy=(64, 600)):
    tx, ty = top['x'], top['y']; nx, ny = label_xy
    return f'<g filter="url(#rough)" fill="none" stroke="{color}" stroke-width="3.4" stroke-linecap="round"><path d="M{tx + 42:.0f} {ty - 6:.0f} C {tx + 44:.0f} {ty - 46:.0f}, {tx - 38:.0f} {ty - 50:.0f}, {tx - 44:.0f} {ty - 4:.0f} S {tx + 8:.0f} {ty + 48:.0f}, {tx + 40:.0f} {ty + 10:.0f} L {tx + 32:.0f} {ty - 22:.0f}"/></g><path d="M{nx + 160} {ny + 14} C {nx + 230} {ny + 30}, {tx - 120:.0f} {ty - 110:.0f}, {tx - 38:.0f} {ty - 40:.0f}" fill="none" stroke="{color}" stroke-width="2" stroke-dasharray="5 6"/><text x="{nx}" y="{ny}" font-family="{SERIF}" font-weight="700" font-size="24" fill="{color}">这里明天最热闹。</text>'
def spots_of(vs): return sum(v['s'] for v in vs)
# ---------- A：荧光满版反转 ----------
def A():
    vs, total, near = setup(); L, river, grid, burbs = common_layers(); random.seed(3)
    b = f'<rect width="{W}" height="{H}" fill="{DEEP}"/>'
    b += ''.join(f'<path d="{sm(pl(l))}" fill="none" stroke="{LIME}" stroke-opacity="{.32 - i * .05:.2f}" stroke-width="1.6"/>' for i, ls in enumerate(BASE['depth']) for l in ls if len(l) > 3)
    b += f'<path d="{gpath(L)}" fill="{LIME}" fill-rule="evenodd" stroke="{DEEP}" stroke-width="6" stroke-linejoin="round"/>'
    b += f'<g stroke="{DEEP}" stroke-opacity=".30" stroke-width="1.2" fill="none">{burbs}</g>'
    b += f'<path d="{river}" fill="none" stroke="{DEEP}" stroke-width="7" stroke-linecap="round"/><path d="{grid}" stroke="{DEEP}" stroke-opacity=".75" stroke-width="1.5" fill="none"/>'
    pins = cluster(near); top = max(pins, key=lambda p: p['s'])
    b += pins_chips(pins, BL + [(0, 1100, 330, 1300)], (30, 400, 1050, 1280), ring=DEEP)
    b += f'<g filter="url(#rough)" fill="none" stroke="{DEEP}" stroke-width="3.6" stroke-linecap="round"><circle cx="{top["x"]:.0f}" cy="{top["y"]:.0f}" r="46"/></g>'
    b += f'<text x="190" y="1250" font-family="{SERIF}" font-style="italic" font-size="17" letter-spacing="6" fill="{LIME}" opacity=".7">PORT PHILLIP BAY</text>'
    # 顶部是满版荧光黄绿带，标题压在上面（整张的第一眼是黄绿）
    b = f'<rect width="{W}" height="{H}" fill="{LIME}"/>' + b.replace(f'<rect width="{W}" height="{H}" fill="{DEEP}"/>', f'<rect y="392" width="{W}" height="{H}" fill="{DEEP}"/>', 1)
    b += chrome(DEEP, DEEP, (DEEP, DEEP), DEEP, spots_of(vs), total, len(vs), grain_=(.16, True))
    return page(b, bg=LIME, size='3:4')
# ---------- B：球即地图 ----------
def B():
    vs, total, near = setup(box=(150, 480, 930, 1190), pad=.06); L, river, grid, burbs = common_layers()
    cx, cy, R = 540, 840, 440; CL = '#D4552B'
    b = f'<rect width="{W}" height="{H}" fill="{CL}"/><ellipse cx="{cx + 10}" cy="{cy + R + 20}" rx="{R * .9}" ry="34" fill="#4A1405" opacity=".45" filter="url(#bl28)"/>'
    b += f'<defs><clipPath id="ballc"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath><radialGradient id="sh" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2E3A00" stop-opacity=".45"/></radialGradient></defs>'
    b += f'<g clip-path="url(#ballc)"><rect x="{cx - R}" y="{cy - R}" width="{2 * R}" height="{2 * R}" fill="#A9CC2E"/>'
    b += ''.join(f'<path d="{sm(pl(l))}" fill="none" stroke="#6E8F12" stroke-opacity="{.35 - i * .05:.2f}" stroke-width="1.5"/>' for i, ls in enumerate(BASE['depth']) for l in ls if len(l) > 3)
    b += f'<path d="{gpath(L)}" fill="{LIME}" fill-rule="evenodd" stroke="{DEEP}" stroke-width="2.4"/>'
    b += f'<g stroke="{DEEP}" stroke-opacity=".22" stroke-width="1.1" fill="none">{burbs}</g><path d="{river}" fill="none" stroke="#58A98B" stroke-width="7" stroke-linecap="round"/><path d="{grid}" stroke="{DEEP}" stroke-opacity=".6" stroke-width="1.3" fill="none"/>'
    # 球缝：两道对称弧，压在地图上
    b += f'<g fill="none" stroke="{CREAM}" stroke-width="15" stroke-linecap="round" opacity=".92"><path d="M{cx - R - 20} {cy - 260} C {cx - 120} {cy - 200}, {cx - 120} {cy + 200}, {cx - R - 20} {cy + 260}"/><path d="M{cx + R + 20} {cy - 260} C {cx + 120} {cy - 200}, {cx + 120} {cy + 200}, {cx + R + 20} {cy + 260}"/></g>'
    b += f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#sh)"/></g><circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#2E3A00" stroke-opacity=".35" stroke-width="2"/>'
    pins = cluster(near); top = max(pins, key=lambda p: p['s'])
    b += pins_chips(pins, [(0, 0, W, 392), (0, 1280, W, 1440)], (170, 480, 910, 1190), ring=DEEP)
    b += f'<g filter="url(#rough)" fill="none" stroke="{CREAM}" stroke-width="3.4" stroke-linecap="round"><circle cx="{top["x"]:.0f}" cy="{top["y"]:.0f}" r="44"/></g>'
    b += chrome(CREAM, LIME, (CREAM, LIME), DEEP, spots_of(vs), total, len(vs), grain_=(.2, True))
    return page(b, bg=CL, size='3:4')
# ---------- C：剪贴拼贴 ----------
def C_():
    vs, total, near = setup(box=(70, 430, 1010, 1250), pad=.08); L, river, grid, burbs = common_layers(); random.seed(5)
    b = f'<rect width="{W}" height="{H}" fill="#C9A877"/><rect width="{W}" height="{H}" fill="#8A6234" opacity=".25" filter="url(#bl60)"/>'
    b += '<defs><filter id="torn" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="16"/></filter><filter id="pds"><feDropShadow dx="3" dy="6" stdDeviation="5" flood-color="#3A2610" flood-opacity=".4"/></filter></defs>'
    b += f'<g transform="rotate(-1.2 540 840)"><rect x="46" y="410" width="988" height="860" fill="#F4EAD2" filter="url(#torn)" style="filter:url(#torn) drop-shadow(4px 7px 6px rgba(58,38,16,.45))"/>'
    b += f'<clipPath id="pc"><rect x="62" y="426" width="956" height="828"/></clipPath><g clip-path="url(#pc)"><rect x="46" y="410" width="988" height="860" fill="#D6E6D8"/>'
    b += f'<path d="{gpath(L)}" fill="#F4EAD2" fill-rule="evenodd" stroke="{DEEP}" stroke-width="2.6"/>' + f'<g stroke="{DEEP}" stroke-opacity=".28" stroke-width="1.1" fill="none">{burbs}</g>'
    b += f'<path d="{river}" fill="none" stroke="#8DB5A5" stroke-width="8" stroke-linecap="round"/><path d="{grid}" stroke="{DEEP}" stroke-opacity=".5" stroke-width="1.3" fill="none"/></g>'
    pins = cluster(near); top = max(pins, key=lambda p: p['s'])
    st = lambda p, r: f'<circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="{r + 6}" fill="#fff" filter="url(#pds)"/>'
    b += pins_chips(pins, [(0, 0, W, 392), (0, 1290, W, 1440)], (70, 440, 1010, 1240), extra_pin=st, chipfill='#FFFDF6')
    b += f'<g filter="url(#rough)" fill="none" stroke="#C8261C" stroke-width="4.5" stroke-linecap="round"><path d="M{top["x"] + 40:.0f} {top["y"] - 8:.0f} C {top["x"] + 48:.0f} {top["y"] - 52:.0f}, {top["x"] - 40:.0f} {top["y"] - 56:.0f}, {top["x"] - 48:.0f} {top["y"] - 4:.0f} S {top["x"] + 8:.0f} {top["y"] + 52:.0f}, {top["x"] + 44:.0f} {top["y"] + 10:.0f}"/></g>'
    b += f'<text x="64" y="640" font-family="{SERIF}" font-weight="700" font-size="25" fill="#C8261C" transform="rotate(-4 64 640)">这里明天最热闹。</text></g>'
    for x, y, rot in ((64, 420, -35), (960, 410, 32), (80, 1250, 28), (975, 1240, -30)):
        b += f'<rect x="{x - 58}" y="{y - 17}" width="116" height="34" fill="#F2D13A" opacity=".78" transform="rotate({rot} {x} {y})" filter="url(#rough2)"/>'
    b += chrome(DEEP, '#C8261C', (DEEP, '#C8261C'), DEEP, spots_of(vs), total, len(vs), grain_=(.3, True))
    return page(b, bg='#C9A877', size='3:4')
# ---------- D：等距沙盘 ----------
def D():
    vs, total, near = setup(box=(70, 420, 1010, 1250), pad=.06); L, river, grid, burbs = common_layers()
    mx, my = 540, 840; sy = .56; sh = -.34
    M = lambda x, y: (x + (y - my) * sh, my + (y - my) * sy)
    mat = f'matrix(1 0 {sh} {sy} {-my * sh:.1f} {my - my * sy:.1f})'
    BG = '#E6D2B0'; X0, X1, Y0, Y1 = 60, 1020, 420, 1260
    b = f'<rect width="{W}" height="{H}" fill="{BG}"/><defs><clipPath id="tile"><rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}"/></clipPath></defs>'
    b += f'<g transform="{mat}">'
    for k in range(30, 0, -1): b += f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="{"#0B3B2A" if k > 2 else "#0E4A35"}" transform="translate(0 {k * 2.2:.1f})"/>'
    b += f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="#9CCFC0"/><g clip-path="url(#tile)">'
    b += ''.join(f'<path d="{sm(pl(l))}" fill="none" stroke="#fff" stroke-opacity="{.55 - i * .09:.2f}" stroke-width="2"/>' for i, ls in enumerate(BASE['depth']) for l in ls if len(l) > 3)
    for k in range(7, 0, -1): b += f'<path d="{gpath(L)}" fill="#7C6A44" fill-rule="evenodd" transform="translate(0 {k * 1.5:.1f})"/>'
    b += f'<path d="{gpath(L)}" fill="#F6EBD3" fill-rule="evenodd" stroke="{DEEP}" stroke-width="2"/><g stroke="{DEEP}" stroke-opacity=".25" stroke-width="1.2" fill="none">{burbs}</g>'
    b += f'<path d="{river}" fill="none" stroke="#7FB8A6" stroke-width="9" stroke-linecap="round"/><path d="{grid}" stroke="{DEEP}" stroke-opacity=".55" stroke-width="1.4" fill="none"/></g></g>'
    pins = cluster(near)
    for p in pins: p['x'], p['y'] = M(p['x'], p['y'])
    LIFT = 34
    pl2 = [dict(p, y=p['y'] - LIFT) for p in pins]
    lab = place_labels(pl2, tw, [(0, 0, W, 392), (0, 1290, W, 1440)], bounds=(30, 400, 1050, 1280))
    for i, p in enumerate(pins):
        r = 14 + min(p['s'], 5) * 2; x, y = p['x'], p['y'] - LIFT
        b += f'<ellipse cx="{p["x"] + 3:.0f}" cy="{p["y"] + 2:.0f}" rx="{r * .8:.0f}" ry="{r * .26:.0f}" fill="#000" opacity=".3" filter="url(#bl6)"/><path d="M{p["x"]:.0f} {p["y"]:.0f} V{y:.0f}" stroke="{DEEP}" stroke-width="2.6"/><circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="5" fill="{DEEP}"/>' + ball(f'q{i}', round(x), round(y), r)
        if p['g'] > 1: b += f'<circle cx="{x + r * .8:.0f}" cy="{y - r * .8:.0f}" r="12" fill="{DEEP}"/><text x="{x + r * .8:.0f}" y="{y - r * .8 + 5:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="14" fill="{LIME}">{p["g"]}</text>'
        if i in lab:
            x0, y0, anc, lx = lab[i]; w = tw(p)
            b += f'<rect x="{x0:.0f}" y="{y0:.0f}" width="{w:.0f}" height="38" rx="9" fill="#fff" stroke="{DEEP}" stroke-opacity=".2"/><text x="{x0 + 8:.0f}" y="{y0 + 16:.0f}" font-family="{SANS}" font-weight="700" font-size="16" fill="{DEEP}">{esc(nm(p))}</text><text x="{x0 + 8:.0f}" y="{y0 + 33:.0f}" font-family="{SANS}" font-size="13" fill="{CLAY}">{info(p)}</text>'
    b += chrome(DEEP, CLAY, (DEEP, CLAY), DEEP, spots_of(vs), total, len(vs), grain_=(.2, True))
    return page(b, bg=BG, size='3:4')
# ---------- F：巨字 ----------
def F():
    vs, total, near = setup(); L, river, grid, burbs = common_layers(); sp = spots_of(vs)
    BGc = DEEP
    b = f'<rect width="{W}" height="{H}" fill="{BGc}"/>'
    layer = lambda land, sea, line, rv, o: (f'<g opacity="{o}"><rect x="-40" y="{MAP[1] - 100}" width="{W + 80}" height="{MAP[3] - MAP[1] + 200}" fill="{sea}"/><path d="{gpath(L)}" fill="{land}" fill-rule="evenodd"/><g stroke="{line}" stroke-opacity=".5" stroke-width="1.1" fill="none">{burbs}</g><path d="{river}" fill="none" stroke="{rv}" stroke-width="7" stroke-linecap="round"/></g>')
    # 巨字：数字区域里地图是满亮度的（荧光黄绿 + 深绿线），数字外只有一层淡淡的底
    b += layer('#12503B', BGc, '#3E9570', '#3E9570', 1)
    b += f'<defs><clipPath id="dg"><text x="540" y="1262" text-anchor="middle" font-family="{NUM}" font-weight="900" font-size="800" letter-spacing="-30">{sp}</text></clipPath></defs>'
    b += f'<g clip-path="url(#dg)">' + layer(LIME, '#9FC21F', DEEP, '#5BA88B', 1) + f'<path d="{grid}" stroke="{DEEP}" stroke-opacity=".7" stroke-width="1.5" fill="none"/></g>'
    pins = cluster(near); top = max(pins, key=lambda p: p['s'])
    b += pins_chips(pins, BL, (30, 400, 1050, 1280), ring=DEEP)
    b += f'<g filter="url(#rough)" fill="none" stroke="{CREAM}" stroke-width="3.2" stroke-linecap="round" opacity=".9"><circle cx="{top["x"]:.0f}" cy="{top["y"]:.0f}" r="44"/></g>'
    # 标题里不再重复数字：改为说明句
    b += f'<defs/>' + chrome(CREAM, LIME, (CREAM, LIME), '#05241A', sp, total, len(vs), grain_=(.2, False)).replace(f'有 <tspan id="hn">{sp}</tspan> 个空位。', f'有 <tspan id="hn">{sp}</tspan> 个空位。')
    return page(b, bg=BGc, size='3:4')
EXPECT = lambda: T.EXPECT(); HEADLINE = lambda: T.HEADLINE()
def html(k): return globals()[{'a': 'A', 'b': 'B', 'c': 'C_', 'd': 'D', 'f': 'F'}[k]]()
