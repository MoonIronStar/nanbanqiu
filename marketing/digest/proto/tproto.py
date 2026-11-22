"""明日寻宝图（ADR 0018 PR 4）：真实墨尔本底图（base_melb.json，build_base.py 生成）+ 球场钉 + 标签避让。
三套皮肤：treasure:paper 纸本手绘 · treasure:night 深绿夜图 · treasure:court 球场地（整座城是一块硬地场）。
投影 / 聚合 / 避让是纯函数（treasure_test.py 单测，不需要浏览器）；DIGEST_SNAPSHOT 有真快照就用，否则演示数据。"""
from common import *
import math, json, os, random
BASE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'base_melb.json')))
COS = math.cos(math.radians(37.87))
MAP = (0, 396, 1080, 1296)                      # 地图画在这个框里（上有标题、下有落款）
CBD = (144.9645, -37.8150)
FIT = None

# ---------- 投影 ----------
def fit(pts, box=MAP, pad=.10, keep=(CBD, (144.905, -37.925), (144.93, -37.775))):
    """按钉子（加 CBD）自动取景；等距矩形 + 纬度修正。返回 (lng0, lat0, k, ox, oy)。"""
    global FIT
    ps = list(pts) + list(keep)
    xs, ys = [p[0] for p in ps], [p[1] for p in ps]
    w, h = max(max(xs) - min(xs), .12), max(max(ys) - min(ys), .09)
    lng0, lat0 = (min(xs) + max(xs)) / 2 - w * (.5 + pad), (min(ys) + max(ys)) / 2 + h * (.5 + pad)
    w *= 1 + 2 * pad; h *= 1 + 2 * pad
    bw, bh = box[2] - box[0], box[3] - box[1]
    k = min(bw / w, bh / (h / COS))
    FIT = (lng0, lat0, k, box[0] + (bw - w * k) / 2, box[1] + (bh - h / COS * k) / 2)
    return FIT
def P(lng, lat):
    lng0, lat0, k, ox, oy = FIT
    return ox + (lng - lng0) * k, oy + (lat0 - lat) * k / COS

# ---------- 聚合 ----------
def outliers(venues, far=.30):
    """离大多数球场太远的（如吉朗）不参与取景，改成边缘箭头。返回 (近处, 远处)。"""
    if len(venues) < 3: return venues, []
    xs = sorted(v['lng'] for v in venues); ys = sorted(v['lat'] for v in venues); mx, my = xs[len(xs)//2], ys[len(ys)//2]
    near = [v for v in venues if abs(v['lng'] - mx) < far and abs(v['lat'] - my) < far]
    return near, [v for v in venues if v not in near]
def venues_of(games):
    """games（快照格式）→ 球场列表，一个球场一项：局数 g、空位 s、码。"""
    d = {}
    for x in games:
        v = d.setdefault((x['venue'], round(x['lat'], 4), round(x['lng'], 4)), dict(name=x['venue'], suburb=x['suburb'], lat=x['lat'], lng=x['lng'], g=0, s=0))
        v['g'] += 1; v['s'] += x['spots_left']
    return list(d.values())
def by_suburb(venues):
    """> 40 局：一个区一个钉（经纬度取各球场的局数加权平均）。"""
    d = {}
    for v in venues: d.setdefault(v['suburb'], []).append(v)
    out = []
    for sb, vs in d.items():
        g = sum(v['g'] for v in vs); out.append(dict(name=sb, suburb=sb, lat=sum(v['lat'] * v['g'] for v in vs) / g, lng=sum(v['lng'] * v['g'] for v in vs) / g, g=g, s=sum(v['s'] for v in vs), n=len(vs)))
    return out
def cluster(venues, mind=34):
    """按像素距离把太近的球场并成一个钉；返回 [dict(x,y,g,s,names)]，空位多的先占位。"""
    pins = []
    for v in sorted(venues, key=lambda v: -v['s']):
        x, y = P(v['lng'], v['lat']); hit = next((p for p in pins if math.hypot(p['x'] - x, p['y'] - y) < mind), None)
        if hit: hit['g'] += v['g']; hit['s'] += v['s']; hit['names'].append(v['name'])
        else: pins.append(dict(x=x, y=y, g=v['g'], s=v['s'], names=[v['name']]))
    return pins

def edge_arrows(far, box=(60, 430, 1020, 1240)):
    """画布外的球场（取景范围外）→ 贴边箭头 [dict(name,g,x,y,anc,arrow)]；同一区合并，方位取自画布中心。"""
    cx, cy = (MAP[0] + MAP[2]) / 2, (MAP[1] + MAP[3]) / 2; d = {}
    for v in far:
        k = d.setdefault(v['suburb'], dict(name=v['suburb'], g=0, lng=v['lng'], lat=v['lat'])); k['g'] += v['g']
    out = []
    for k in d.values():
        x, y = P(k['lng'], k['lat']); dx, dy = x - cx, y - cy; t = max(abs(dx) / ((box[2] - box[0]) / 2), abs(dy) / ((box[3] - box[1]) / 2), 1e-6)
        ex, ey = cx + dx / t, cy + dy / t; a = math.degrees(math.atan2(dy, dx)) % 360
        arrow = '→↘↓↙←↖↑↗'[int((a + 22.5) // 45) % 8]
        out.append(dict(name=k['name'], g=k['g'], x=ex, y=ey, anc='end' if ex > cx + 100 else 'start' if ex < cx - 100 else 'middle', arrow=arrow))
    return out
# ---------- 标签避让 ----------
def overlap(a, b): return not (a[2] <= b[0] or a[0] >= b[2] or a[3] <= b[1] or a[1] >= b[3])
def place_labels(pins, tw, blocked, bounds=(30, 400, 1050, 1270), rad=lambda p: 14 + min(p['s'], 5) * 2, h=40):
    """给每个钉选一个不压别的标签 / 钉 / 禁区的位置（8 向）。tw(p) = 标签宽。返回 {下标: (x0, y0, 锚点, 锚x)}，放不下的不在里面（只留钉）。
    先放空位多的钉。blocked = 禁区矩形列表（标题、角标、罗盘）。"""
    boxes = [(p['x'] - rad(p) - 4, p['y'] - rad(p) - 4, p['x'] + rad(p) + 4, p['y'] + rad(p) + 4) for p in pins] + list(blocked)
    out = {}
    for i in sorted(range(len(pins)), key=lambda i: -pins[i]['s']):
        p = pins[i]; r = rad(p); w = tw(p)
        for dx, dy, anc in ((r + 8, -r * .2, 's'), (-r - 8, -r * .2, 'e'), (0, r + 8, 'm'), (0, -r - 8 - h, 'm'), (r + 4, r + 4, 's'), (-r - 4, r + 4, 'e'), (r + 4, -r - 4 - h, 's'), (-r - 4, -r - 4 - h, 'e')):
            lx, ly = p['x'] + dx, p['y'] + dy
            x0 = lx if anc == 's' else lx - w if anc == 'e' else lx - w / 2
            rect = (x0, ly - 4, x0 + w, ly - 4 + h)
            if rect[0] >= bounds[0] and rect[2] <= bounds[2] and rect[1] >= bounds[1] and rect[3] <= bounds[3] and not any(overlap(rect, b) for b in boxes):
                boxes.append(rect); out[i] = (x0, ly - 4, anc, lx); break
    return out

# ---------- 数据 ----------
DEMO = [('Kooyong LTC', 'Kooyong', 145.0300, -37.8385, 3, 5), ('Fawkner Park', 'South Yarra', 144.9794, -37.8380, 2, 3), ('Melbourne Park', 'Melbourne', 144.9848, -37.8236, 3, 4), ('Albert Park LTC', 'Albert Park', 144.9534, -37.8395, 1, 1),
        ('Caulfield Park', 'Caulfield North', 145.0288, -37.8726, 2, 3), ('Box Hill TC', 'Box Hill', 145.1197, -37.8374, 2, 2), ('Glen Waverley TC', 'Glen Waverley', 145.1923, -37.8889, 2, 4), ('Doncaster TC', 'Doncaster', 145.1393, -37.7875, 1, 2),
        ('Hawthorn TC', 'Hawthorn', 145.0363, -37.8252, 1, 1), ('Chadstone TC', 'Chadstone', 145.0814, -37.8820, 1, 2), ('Burwood TC', 'Burwood', 145.0946, -37.8538, 1, 1), ('Kew TC', 'Kew', 145.0485, -37.8025, 2, 2),
        ('Royal South Yarra', 'South Yarra', 145.0062, -37.8355, 1, 1), ('Syndal TC', 'Syndal', 145.1467, -37.8678, 1, 1), ('North Balwyn TC', 'Balwyn North', 145.0782, -37.7993, 1, 2), ('Blackburn TC', 'Blackburn', 145.1540, -37.8208, 1, 1), ('Wheelers Hill TC', 'Wheelers Hill', 145.1878, -37.8987, 1, 1)]
def data():
    if SNAP: return venues_of(SNAP['games']), len(SNAP['games'])
    return [dict(name=n, suburb=sb, lng=lng, lat=lat, g=g, s=s) for n, sb, lng, lat, g, s in DEMO], sum(d[4] for d in DEMO)
SUBURBS = [('CBD', 144.963, -37.812), ('RICHMOND', 145.003, -37.822), ('ST KILDA', 144.985, -37.868), ('BRIGHTON', 145.000, -37.915), ('KEW', 145.040, -37.792), ('BOX HILL', 145.120, -37.819), ('MALVERN', 145.030, -37.860), ('MOORABBIN', 145.060, -37.945),
           ('CLAYTON', 145.120, -37.925), ('FOOTSCRAY', 144.900, -37.800), ('NORTHCOTE', 144.998, -37.770), ('GLEN WAVERLEY', 145.165, -37.882)]
SKINS = {
    'paper': dict(bg='#F6EBD3', sea='#CFE0D2', land='#F6EBD3', ink=C['deep'], line='#7E9B8B', river='#8DB5A5', accent=CLAY, name=C['deep'], info=CLAY, halo='#F6EBD3', gop=.26, light=True, foot=C['deep'], head=(C['deep'], CLAY)),
    'night': dict(bg='#0A3426', sea='#072A1E', land='#12503B', ink='#E9F4D8', line='#2E7A5C', river='#4FA27F', accent=C['lime'], name='#F7EBD6', info=C['lime'], halo='#0A3426', gop=.20, light=False, foot='#05241A', head=('#F7EBD6', C['lime'])),
    'court': dict(bg='#1D6F8E', sea='#17607C', land='#2F8F6A', ink='#FFFFFF', line='#FFFFFF', river='#A9D8E4', accent=C['lime'], name='#FFFFFF', info=C['lime'], halo='#256F52', gop=.16, light=False, foot='#0B3B2A', head=('#FFFFFF', C['lime'])),
    'chart': dict(mode='chart', bg='#EBD8AE', sea='#E5CE9B', land='#F2E3BC', ink='#4A2F1B', line='#9C7B4F', river='#7E9A8E', accent='#B3261E', name='#3B2412', info='#B3261E', halo='#F2E3BC', gop=.34, light=True, foot='#0B3B2A', head=('#3B2412', '#B3261E')),
    'topo': dict(mode='topo', bg='#08301F', sea='#062619', land='#0D3D2C', ink='#E9F4D8', line='#2A7456', river='#3E9570', accent=C['lime'], name='#F7EBD6', info=C['lime'], halo='#08301F', gop=.18, light=False, foot='#05241A', head=('#F7EBD6', C['lime'])),
    'cut': dict(mode='cut', bg='#F4EAD2', sea='#8FBFB0', land='#F4EAD2', ink='#0B3B2A', line='#0B3B2A', river='#6FA896', accent=CLAY, name='#0B3B2A', info=CLAY, halo='#F4EAD2', gop=.22, light=True, foot='#0B3B2A', head=('#0B3B2A', CLAY)),
    'dots': dict(mode='dots', bg='#0B3B2A', sea='#082E21', land='#0B3B2A', ink='#E9F4D8', line='#3E9570', river='#C6EA3D', accent=C['lime'], name='#F7EBD6', info=C['lime'], halo='#0B3B2A', gop=.16, light=False, foot='#05241A', head=('#F7EBD6', C['lime'])),
}
def sm(pts, close=False):
    """折线 → 平滑贝塞尔（手绘感）；点已是像素。"""
    q = pts; d = f'M{q[0][0]:.1f} {q[0][1]:.1f}'
    for i in range(len(q) - 1):
        p0, p1, p2, p3 = q[max(i - 1, 0)], q[i], q[i + 1], q[min(i + 2, len(q) - 1)]
        d += f' C{p1[0] + (p2[0] - p0[0]) / 6:.1f} {p1[1] + (p2[1] - p0[1]) / 6:.1f} {p2[0] - (p3[0] - p1[0]) / 6:.1f} {p2[1] - (p3[1] - p1[1]) / 6:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return d + (' Z' if close else '')
def pl(pts): return [P(*p) for p in pts]
def clipped(pts, pad=60):
    """只留画布附近的点（底图比画布大，不画看不见的）。"""
    return [p for p in pts if -pad <= P(*p)[0] <= W + pad and -pad <= P(*p)[1] <= H + pad]


from shapely.geometry import Polygon, MultiPolygon, box as sbox
from shapely.ops import unary_union
def gpath(g):
    out = ''
    for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
        if p.is_empty or p.geom_type != 'Polygon': continue
        for r in [p.exterior] + list(p.interiors): out += sm([tuple(c) for c in r.simplify(1.2).coords], True) + ' '
    return out
def landpoly(): return unary_union([Polygon([P(*c) for c in r]).buffer(0) for r in BASE['land']])
def waterpoly(): return sbox(-80, MAP[1] - 120, W + 80, MAP[3] + 120).difference(landpoly())
def base_mode(S, mode, skin):
    L = landpoly(); Wt = waterpoly(); ink = S['ink']; b = f'<rect width="{W}" height="{H}" fill="{S["sea"]}"/>'
    river = sm(pl(clipped(BASE['yarra'], 400)))
    g = BASE['cbd']; x0, x1 = P(g['ns'][0], 0)[0], P(g['ns'][-1], 0)[0]; y0, y1 = P(0, g['ew'][0])[1], P(0, g['ew'][-1])[1]
    grid = ''.join(f'M{x0:.1f} {P(0, la)[1]:.1f}H{x1:.1f}' for la in g['ew']) + ''.join(f'M{P(lo, 0)[0]:.1f} {y0:.1f}V{y1:.1f}' for lo in g['ns'])
    burbs = ''.join(f'<path d="{sm(pl(l))}" fill="none"/>' for l in BASE['burbs'] if len(l) > 2)
    if mode == 'cut':
        b += '<defs><filter id="ds" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#052018" flood-opacity=".38"/></filter></defs>'
        for k, col in enumerate(['#A4CDBF', '#82B7A7', '#5F9E8E', '#3F8374', '#2A6858']):
            b += f'<path d="{gpath(Wt.buffer(-k * 26))}" fill="{col}" fill-rule="evenodd" filter="url(#ds)"/>'
        b += f'<path d="{gpath(L)}" fill="#F4EAD2" fill-rule="evenodd" filter="url(#ds)"/>'
        for k, col in enumerate(['#EFE2C4', '#E8D9B3']):
            b += f'<path d="{gpath(L.buffer(-(k + 1) * 34))}" fill="{col}" fill-rule="evenodd" filter="url(#ds)"/>'
        b += f'<g stroke="{S["line"]}" stroke-opacity=".28" stroke-width="1.1" fill="none">{burbs}</g>'
        b += f'<path d="{river}" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="12" stroke-linecap="round"/><path d="{river}" fill="none" stroke="{S["river"]}" stroke-width="8" stroke-linecap="round" filter="url(#ds)"/>'
        b += f'<path d="{grid}" stroke="{ink}" stroke-opacity=".5" stroke-width="1.3" fill="none"/>'
    elif mode == 'dots':
        from shapely.prepared import prep
        pl_ = prep(L); dots = ''
        for j, y in enumerate(range(MAP[1] - 40, MAP[3] + 40, 14)):
            for x in range(-20 + (7 if j % 2 else 0), W + 20, 14):
                from shapely.geometry import Point
                if pl_.contains(Point(x, y)): dots += f'M{x} {y}h.01'
        b += f'<path d="{dots}" stroke="{S["line"]}" stroke-width="6" stroke-linecap="round" fill="none"/>'
        b += f'<path d="{river}" fill="none" stroke="{S["sea"]}" stroke-width="15" stroke-linecap="round"/><path d="{river}" fill="none" stroke="{S["river"]}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="1 7"/>'
        b += f'<path d="{grid}" stroke="{S["accent"]}" stroke-opacity=".6" stroke-width="1.6" fill="none"/>'
        b += ''.join(f'<path d="{sm(pl(r), True)}" fill="none" stroke="{S["line"]}" stroke-opacity=".55" stroke-width="1.4" stroke-dasharray="2 6" stroke-linecap="round"/>' for r in BASE['land'])
    elif mode == 'topo':
        b += ''.join(f'<path d="{sm(pl(l))}" fill="none" stroke="{ink}" stroke-opacity="{.20 - i * .03:.2f}" stroke-width="1.2"/>' for i, ls in enumerate(BASE['depth']) for l in ls if len(l) > 3)
        b += ''.join(f'<path d="{sm(pl(r), True)}" fill="{S["land"]}" stroke="{ink}" stroke-opacity=".7" stroke-width="2"/>' for r in BASE['land'])
        b += f'<g stroke="{S["line"]}" stroke-opacity=".55" stroke-width="1.1" fill="none">{burbs}</g>'
        b += f'<path d="{river}" fill="none" stroke="{S["river"]}" stroke-width="8" stroke-linecap="round"/><path d="{grid}" stroke="{S["accent"]}" stroke-opacity=".5" stroke-width="1.3" fill="none"/>'
    elif mode == 'chart':
        b += f'<defs><radialGradient id="vg" cx="50%" cy="52%" r="75%"><stop offset=".55" stop-color="#8A5A2B" stop-opacity="0"/><stop offset="1" stop-color="#6B3F17" stop-opacity=".42"/></radialGradient></defs>'
        b += f'<g filter="url(#rough2)">' + ''.join(f'<path d="{sm(pl(l))}" fill="none" stroke="{ink}" stroke-opacity="{.34 - i * .05:.2f}" stroke-width="1.5"/>' for i, ls in enumerate(BASE['depth']) for l in ls if len(l) > 3)
        b += ''.join(f'<path d="{sm(pl(r), True)}" fill="{S["land"]}" stroke="{ink}" stroke-width="3" stroke-linejoin="round"/>' for r in BASE['land'])
        b += f'<g stroke="{S["line"]}" stroke-opacity=".45" stroke-width="1.1" fill="none">{burbs}</g>'
        b += f'<path d="{river}" fill="none" stroke="{S["river"]}" stroke-width="7" stroke-linecap="round"/><path d="{river}" fill="none" stroke="{ink}" stroke-opacity=".45" stroke-width="1.1"/><path d="{grid}" stroke="{ink}" stroke-opacity=".5" stroke-width="1.3" fill="none"/></g>'
        b += f'<rect x="22" y="{MAP[1] + 6}" width="{W - 44}" height="{MAP[3] - MAP[1] - 12}" fill="none" stroke="{ink}" stroke-opacity=".55" stroke-width="2.5"/><rect x="30" y="{MAP[1] + 14}" width="{W - 60}" height="{MAP[3] - MAP[1] - 28}" fill="none" stroke="{ink}" stroke-opacity=".4" stroke-width="1"/>'
    return b
def over(S, mode, pins):
    if mode == 'topo':
        out = ''; base = [Point_(p) for p in pins]
        for k, f in enumerate([1.0, .72, .5, .3]):
            u = unary_union([bp.buffer((22 + 11 * p['s'] ** .75) * (.55 + f * .9)) for bp, p in zip(base, pins)])
            out += f'<path d="{gpath(u)}" fill="{C["lime"]}" fill-opacity="{.05 + (1 - f) * .07:.3f}" stroke="{C["lime"]}" stroke-opacity="{.30 + (1 - f) * .35:.2f}" stroke-width="{1.3 + (1 - f):.1f}" fill-rule="evenodd"/>'
        return out
    if mode == 'chart':   # 寻宝路线：从最西的钉按最近邻一路走，虚线小点
        rest = sorted(pins, key=lambda p: p['x']); cur = rest.pop(0); path = [cur]
        while rest: cur = min(rest, key=lambda p: math.hypot(p['x'] - cur['x'], p['y'] - cur['y'])); rest.remove(cur); path.append(cur)
        d = sm([(p['x'], p['y']) for p in path])
        return f'<path d="{d}" fill="none" stroke="{S["accent"]}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="1 10" opacity=".85"/>'
    return ''
def Point_(p):
    from shapely.geometry import Point
    return Point(p['x'], p['y'])

def svg(skin='paper'):
    skin = skin or 'paper'; S = SKINS[skin]; random.seed(9)
    vs, total_games = data(); near, far = outliers(vs)
    if total_games > 40: near = by_suburb(near)
    fit([(v['lng'], v['lat']) for v in near]); KX = FIT[2]
    spots = sum(v['s'] for v in vs); ink = S['ink']
    # —— 底图 ——
    land = ''.join(f'<path d="{sm(pl(r), True)}" fill="{S["land"]}"/>' for r in BASE['land'])
    coast = ''.join(f'<path d="{sm(pl(r), True)}" fill="none" stroke="{ink}" stroke-width="{2.6 if skin == "paper" else 2.2}" stroke-linejoin="round" stroke-opacity="{1 if skin == "paper" else .8}"/>' for r in BASE['land'])
    depth = ''.join(f'<path d="{sm(pl(l))}" fill="none" stroke="{ink}" stroke-opacity="{.30 - i * .045:.2f}" stroke-width="1.4"/>' for i, ls in enumerate(BASE['depth']) for l in ls if len(l) > 3)
    burbs = ''.join(f'<path d="{sm(pl(l))}" fill="none"/>' for l in BASE['burbs'] if len(l) > 2)
    river = sm(pl(clipped(BASE['yarra'], 400)))
    g = BASE['cbd']; x0, x1 = P(g['ns'][0], 0)[0], P(g['ns'][-1], 0)[0]; y0, y1 = P(0, g['ew'][0])[1], P(0, g['ew'][-1])[1]
    grid = ''.join(f'M{x0:.1f} {P(0, la)[1]:.1f}H{x1:.1f}' for la in g['ew']) + ''.join(f'M{P(lo, 0)[0]:.1f} {y0:.1f}V{y1:.1f}' for lo in g['ns'])
    waves = ''.join(f'<path d="M{x} {y} q8 -6 16 0 t16 0" fill="none" stroke="{ink}" stroke-opacity=".18" stroke-width="1.5"/>' for x, y in [(random.randint(30, 560), random.randint(900, 1280)) for _ in range(34)] if y > P(144.90, -37.855)[1] + 60 + (x - 30) * 1.2) if skin != 'court' else ''
    if S.get('mode'): b = base_mode(S, S['mode'], skin)
    else:
        b = f'<rect width="{W}" height="{H}" fill="{S["sea"] if skin != "paper" else S["bg"]}"/>'
        if skin == 'paper': b += f'<rect y="{MAP[1] - 60}" width="{W}" height="{MAP[3] - MAP[1] + 120}" fill="{S["sea"]}"/>'
        b += f'<g filter="url(#rough2)">{depth}{waves}{land}'
        b += f'<g stroke="{S["line"]}" stroke-opacity="{.5 if skin == "paper" else .55}" stroke-width="{1.1 if skin != "court" else 1.5}" fill="none" stroke-dasharray="{"" if skin != "court" else "none"}">{burbs}</g>'
        b += f'<path d="{river}" fill="none" stroke="{S["river"]}" stroke-width="{9 if skin != "court" else 7}" stroke-linecap="round" stroke-linejoin="round"/>'
        if skin == 'paper': b += f'<path d="{river}" fill="none" stroke="{ink}" stroke-opacity=".3" stroke-width="1.1"/>'
        b += f'<path d="{grid}" stroke="{ink if skin == "paper" else S["accent"]}" stroke-opacity=".45" stroke-width="1.3" fill="none"/>{coast}</g>'
    if skin == 'court':   # 球场线：双打边线 + 发球线，把整座城市罩成一块场地
        b += f'<g fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"><rect x="24" y="{MAP[1] + 14}" width="{W - 48}" height="{MAP[3] - MAP[1] - 28}"/><path d="M24 {(MAP[1] + MAP[3]) / 2:.0f}H{W - 24}" stroke-opacity=".28"/></g>'
    # —— 钉子 / 标签 ——
    pins = cluster(near)
    if S.get('mode'): b += over(S, S['mode'], pins)
    def info(p): return f'{p["g"]} 局 · 缺 {p["s"]} 位'
    def name(p): return short(p['names'][0], 16, 220, True) + (f' 等 {len(p["names"])} 处' if len(p['names']) > 1 else '')
    tw = lambda p: max(text_w(name(p), 16, True), text_w(info(p), 14)) + 8
    sx, sy = 70, MAP[3] - 70
    blocked = [(0, 0, W, 392), (30, 1150, 320, 1296), (500, 1262, 1050, 1296), (W - 200, 1170, W, 1296)]
    top = max(pins, key=lambda p: p['s']); top['top'] = True
    lab = place_labels(pins, tw, blocked, rad=lambda p: 46 if p.get('top') else 14 + min(p['s'], 5) * 2)
    paper_ = S['halo']
    for i, p in enumerate(pins):
        r = 14 + min(p['s'], 5) * 2
        b += f'<ellipse cx="{p["x"] + 4:.0f}" cy="{p["y"] + r * .85:.0f}" rx="{r * .9:.0f}" ry="{r * .28:.0f}" fill="#000" opacity=".28" filter="url(#bl6)"/>'
        if skin == 'night': b += f'<circle cx="{p["x"]:.0f}" cy="{p["y"]:.0f}" r="{r * 2.2:.0f}" fill="{C["lime"]}" opacity=".16" filter="url(#bl14)"/>'
        b += ball(f'p{i}', round(p['x']), round(p['y']), r)
        if p['g'] > 1:
            bx, by = p['x'] + r * .8, p['y'] - r * .8
            b += f'<circle cx="{bx:.0f}" cy="{by:.0f}" r="12" fill="{S["foot"] if skin != "night" else C["lime"]}"/><text x="{bx:.0f}" y="{by + 5:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="14" fill="{C["lime"] if skin != "night" else C["deep"]}">{p["g"]}</text>'
        if i in lab:
            x0, y0, anc, lx = lab[i]; ta = {'s': 'start', 'e': 'end', 'm': 'middle'}[anc]
            st = f'paint-order="stroke" stroke="{paper_}" stroke-width="5" stroke-linejoin="round"'
            b += f'<text x="{lx:.0f}" y="{y0 + 17:.0f}" text-anchor="{ta}" font-family="{SANS}" font-weight="700" font-size="16" fill="{S["name"]}" {st}>{esc(name(p))}</text><text x="{lx:.0f}" y="{y0 + 37:.0f}" text-anchor="{ta}" font-family="{SANS}" font-size="14" fill="{S["info"]}" {st}>{info(p)}</text>'
    # 远处的（吉朗等）：沿方位角贴到地图边缘，写「↙ Geelong 4 局」
    for e in edge_arrows(far):
        b += f'<text x="{e["x"]:.0f}" y="{e["y"]:.0f}" text-anchor="{e["anc"]}" font-family="{SANS}" font-weight="700" font-size="17" fill="{S["info"]}" paint-order="stroke" stroke="{S["sea"] if e["y"] > 900 else S["bg"]}" stroke-width="5">{e["arrow"]} {esc(e["name"])} {e["g"]} 局</text>'
    for n, lng, lat in SUBURBS:    # 区名小字（只放不压东西的）
        x, y = P(lng, lat); w = len(n) * 11.5 + 8; r = (x - w / 2, y - 14, x + w / 2, y + 4)
        if 40 < r[0] and r[2] < W - 40 and 410 < r[1] and r[3] < 1250 and not any(overlap(r, q) for q in blocked) and not any(overlap(r, (p['x'] - 60, p['y'] - 50, p['x'] + 60, p['y'] + 50)) for p in pins) and (skin != 'paper' or True):
            b += f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle" font-family="{SANS}" font-size="13" letter-spacing="4" fill="{ink}" opacity=".42">{n}</text>'
    # ✕：空位最多的地方
    tx, ty = top['x'], top['y']; nx, ny = 64, 600
    b += f'<g filter="url(#rough)" fill="none" stroke="{S["accent"]}" stroke-width="3.2" stroke-linecap="round" opacity=".9"><path d="M{tx + 42:.0f} {ty - 6:.0f} C {tx + 44:.0f} {ty - 46:.0f}, {tx - 38:.0f} {ty - 50:.0f}, {tx - 44:.0f} {ty - 4:.0f} S {tx + 8:.0f} {ty + 48:.0f}, {tx + 40:.0f} {ty + 10:.0f} L {tx + 32:.0f} {ty - 22:.0f}"/></g>'
    b += f'<path d="M{nx + 160} {ny + 14} C {nx + 230} {ny + 30}, {tx - 120:.0f} {ty - 110:.0f}, {tx - 38:.0f} {ty - 40:.0f}" fill="none" stroke="{S["accent"]}" stroke-width="2" stroke-dasharray="5 6" opacity=".8"/><text x="{nx}" y="{ny}" font-family="{SERIF}" font-weight="700" font-size="24" fill="{S["accent"]}">这里明天最热闹。</text>'
    # 罗盘 + 比例尺 + 海名
    km5 = 5 / (111.32 * COS) * KX
    b += f'<g transform="translate(96 1172)" opacity=".75"><circle r="34" fill="none" stroke="{ink}" stroke-width="1.5"/><path d="M0 -46 L8 0 L0 46 L-8 0Z" fill="{ink}" opacity=".8"/><path d="M-46 0 L0 6 L46 0 L0 -6Z" fill="{ink}" opacity=".35"/><text y="-54" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="18" fill="{ink}">N</text></g>'
    b += f'<g opacity=".65"><path d="M{sx + 520} {sy + 40} v-8 M{sx + 520} {sy + 40} h{km5:.0f} v-8" stroke="{ink}" stroke-width="2" fill="none"/><text x="{sx + 530 + km5:.0f}" y="{sy + 40}" font-family="{SANS}" font-size="15" fill="{ink}">5 km</text></g>'
    b += f'<text x="170" y="1240" font-family="{SERIF}" font-style="italic" font-size="17" letter-spacing="6" fill="{ink}" opacity=".5">PORT PHILLIP BAY</text>'
    # 顶部压住地图上沿 + 标题
    dk = skin != 'paper'; fadec = S['bg'] if skin == 'paper' else S['sea']
    b += f'<defs><linearGradient id="fadeT" x1="0" y1="0" x2="0" y2="1"><stop offset=".6" stop-color="{S["bg"]}"/><stop offset="1" stop-color="{S["bg"]}" stop-opacity="0"/></linearGradient></defs><rect width="{W}" height="410" fill="url(#fadeT)"/>'
    b += f'''{tag(f'TREASURE MAP · NO.{ISSUE}', y=104, color=ink, rule=S['accent'])}{demo_badge(ink=ink)}
{headline(['明天，墨尔本', f'有 <tspan id="hn">{spots}</tspan> 个空位。'], y=222, size=68, lh=86, colors=S['head'])}
{sub(f'{DATE_ZH}　·　{total_games} 局在找人　·　{len(vs)} 个球场' + (f'　·　{WEATHER}' if not SNAP else ''), y=358, size=22, color=ink, op=.75, ls=2)}
<text x="1040" y="1284" text-anchor="end" font-family="{SANS}" font-size="12" fill="{ink}" opacity=".5">底图：维州郊区边界（CC BY）· 球场位置 © OpenStreetMap contributors</text>
<path d="M0 1306 Q 270 1292 540 1304 T 1080 1300 V{H} H0Z" fill="{S['foot']}"/>
<text x="84" y="1368" font-family="{SANS}" font-weight="700" font-size="21" fill="{C['cream']}">几点、什么水平、球局码</text>
<text x="84" y="1398" font-family="{SANS}" font-size="17" fill="{C['cream']}" opacity=".6">往后翻，看时刻表 →</text>
{wordmark(1358, '#fff')}
<text x="996" y="1368" text-anchor="end" font-family="{SANS}" font-weight="700" font-size="21" fill="{C['lime']}">搜索「南伴球」</text>
<text x="996" y="1398" text-anchor="end" font-family="{SANS}" font-size="17" fill="{C['cream']}" opacity=".6">nanbanqiu.app</text>
{grain(S['gop'], light=S['light'])}'''
    return page(b, bg=S['bg'], size='3:4')

html = svg                                      # render.py 按 html(皮肤) 调用
def EXPECT():
    vs, n = data(); return [f'{sum(v["s"] for v in vs)}个空位', f'{n}局在找人']
def HEADLINE():
    vs, n = data(); return (str(sum(v['s'] for v in vs)), '#hn')
