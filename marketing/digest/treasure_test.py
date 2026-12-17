"""寻宝图单测（ADR 0018 PR 4）：纯函数，不需要浏览器。 python3 marketing/digest/treasure_test.py
覆盖：投影（取景把所有钉放进地图框）· 聚合（近的并、远的不并）· 标签避让（随机 0–60 个球场，标签与钉 / 标签 / 禁区两两不重叠）·
离群球场变边缘箭头 · >40 局按区聚合 · 局数 / 空位汇总 · 底图完整 · fixture 字段。"""
import json, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import treasure as T
n = 0
def ok(c, msg):
    global n
    n += 1
    if not c: sys.exit(f'✗ {msg}')
def ven(i, lng, lat, g=1, s=1, sb='X'): return dict(name=f'V{i}', suburb=sb, lng=lng, lat=lat, g=g, s=s)
CORE = [(144.90, -37.93), (145.25, -37.74)]
# 1 投影：取景后所有钉都落在地图框内；东在右、北在上
r = random.Random(1)
for _ in range(30):
    vs = [ven(i, r.uniform(*[c[0] for c in CORE]), r.uniform(CORE[0][1], CORE[1][1])) for i in range(r.randint(1, 40))]
    T.fit([(v['lng'], v['lat']) for v in vs])
    for v in vs:
        x, y = T.P(v['lng'], v['lat']); ok(T.MAP[0] <= x <= T.MAP[2] and T.MAP[1] <= y <= T.MAP[3], f'钉出了地图框 {x:.0f},{y:.0f}')
T.fit([(144.95, -37.8), (145.1, -37.9)]); ok(T.P(145.1, -37.8)[0] > T.P(144.95, -37.8)[0] and T.P(145.0, -37.7)[1] < T.P(145.0, -37.9)[1], '方向反了（东在右、北在上）')
# 2 聚合：相距很近并成一个钉（局数 / 空位相加），远的不并
T.fit([(144.95, -37.8), (145.1, -37.9)]); a = ven(1, 145.0, -37.85, 2, 3); b = ven(2, 145.0002, -37.8501, 1, 1); c = ven(3, 145.08, -37.88, 1, 2)
pins = T.cluster([a, b, c]); ok(len(pins) == 2, f'应并成 2 个钉，得 {len(pins)}'); m = max(pins, key=lambda p: p['g']); ok((m['g'], m['s']) == (3, 4), '合并后局数 / 空位应相加')
# 3 标签避让：随机 0–60 个球场，每个标签矩形与钉、与别的标签、与禁区都不重叠，且不出界
blocked = [(0, 0, 1080, 392), (30, 1150, 320, 1296), (500, 1262, 1050, 1296), (880, 1170, 1080, 1296)]
r = random.Random(7); placed_total = 0
for trial in range(60):
    k = trial; vs = [ven(i, r.uniform(144.9, 145.22), r.uniform(-37.93, -37.76), r.randint(1, 3), r.randint(1, 6)) for i in range(k)]
    T.fit([(v['lng'], v['lat']) for v in vs] or [(145.0, -37.85)]); pins = T.cluster(vs)
    tw = lambda p: 90 + 14 * len(p['names'])
    lab = T.place_labels(pins, tw, blocked); placed_total += len(lab)
    rect = lambda i: (lab[i][0], lab[i][1], lab[i][0] + tw(pins[i]), lab[i][1] + 40)
    for i in lab:
        R = rect(i); ok(30 <= R[0] and R[2] <= 1050 and 400 <= R[1] and R[3] <= 1270, '标签出界')
        for q in blocked: ok(not T.overlap(R, q), '标签压住禁区')
        for j, p in enumerate(pins):
            rd = 14 + min(p['s'], 5) * 2; ok(not T.overlap(R, (p['x'] - rd, p['y'] - rd, p['x'] + rd, p['y'] + rd)), '标签压住钉')
            if j != i and j in lab: ok(not T.overlap(R, rect(j)), '标签互压')
ok(placed_total > 600, f'避让太保守：只放下 {placed_total} 个标签')
# 4 离群：吉朗不参与取景，变成边缘箭头，且箭头朝西南
vs = [ven(i, 145.0 + i * .02, -37.85 + i * .004) for i in range(8)] + [ven(9, 144.36, -38.15, 4, 4, 'Geelong')]
near, far = T.outliers(vs); ok(len(near) == 8 and [v['suburb'] for v in far] == ['Geelong'], '离群判断错')
T.fit([(v['lng'], v['lat']) for v in near]); e = T.edge_arrows(far)[0]; ok(e['arrow'] in '↙←↓' and e['g'] == 4, f'箭头方向 / 局数错：{e}')
ok(T.MAP[0] <= e['x'] <= T.MAP[2] and T.MAP[1] <= e['y'] <= T.MAP[3], '箭头不在地图框内')
ok(T.outliers(vs[:2]) == (vs[:2], []), '不足 3 个球场不判离群')
# 5 >40 局按区聚合：一个区一个钉，局数 / 空位守恒
vs = [ven(1, 145.0, -37.85, 2, 3, 'Malvern'), ven(2, 145.04, -37.86, 1, 1, 'Malvern'), ven(3, 145.1, -37.9, 3, 4, 'Clayton')]
bs = {p['suburb']: p for p in T.by_suburb(vs)}; ok(len(bs) == 2 and (bs['Malvern']['g'], bs['Malvern']['s']) == (3, 4) and bs['Malvern']['n'] == 2, '按区聚合错')
ok(145.0 < bs['Malvern']['lng'] < 145.04, '区的位置应是球场位置的加权平均')
# 6 快照 → 球场：一场地多局相加
g = lambda v, s: dict(venue=v, suburb='S', lat=-37.8, lng=145.0, spots_left=s)
ok([(v['g'], v['s']) for v in T.venues_of([g('A', 2), g('A', 1), g('B', 3)])] == [(2, 3), (1, 3)], '同一球场多局应合并')
# 7 底图：海岸、雅拉河、CBD 格网、等深线都在，坐标在范围内
B = T.BASE; ok(len(B['land']) >= 1 and len(B['yarra']) > 10 and len(B['cbd']['ew']) == 6 and len(B['cbd']['ns']) == 8 and len(B['depth']) == 5, '底图缺层')
x0, y0, x1, y1 = B['box']; ok(all(x0 <= p[0] <= x1 and y0 <= p[1] <= y1 for r_ in B['land'] for p in r_), '海岸线超出底图范围')
# 8 fixture：每局字段齐、空位 < 总人数、坐标在维州墨尔本一带；11 局以上的 fixture 对应寻宝图
FX = os.path.join(HERE, 'fixtures'); big = 0
for f in sorted(os.listdir(FX)):
    d = json.load(open(os.path.join(FX, f)))
    for x in d['games']:
        ok(0 < x['spots_left'] < x['capacity'] and len(x['time']) == 5 and -39 < x['lat'] < -37 and 144 < x['lng'] < 146, f'{f} 的局数据不合理：{x["share_code"]}')
    big += len(d['games']) > 10
ok(os.path.exists(os.path.join(FX, 'many41.json')) and len(json.load(open(os.path.join(FX, 'many41.json')))['games']) == 41, '缺 41 局 fixture')
ok(big >= 2, '至少两个寻宝图 fixture（41 局 + 含吉朗的 12 局）')
# 9 任意数据出图的河不能断（12-16）：瓦片里的河线是碎段，画出来的必须是连续河道。桩掉 shapely / 取瓦片，CI 不用装依赖
import math, tempfile, types
import make_map as MM, treasure_map as TM
keep = {k: sys.modules.get(k) for k in ('osm_base', 'shapely', 'shapely.geometry')}
geo = types.SimpleNamespace(box=lambda *a: None, Polygon=None)
with tempfile.TemporaryDirectory() as tmp:
    sys.modules.update({'osm_base': types.SimpleNamespace(build=lambda: None), 'shapely': types.ModuleType('shapely'), 'shapely.geometry': geo})
    MM.CACHE = tmp; bb = (144.85, -38.06, 145.26, -37.63); T.fit([(144.95, -37.8), (145.1, -37.9)])
    frag = [[[144.9 + i * .02, -37.82], [144.91 + i * .02, -37.82]] for i in range(10)]
    json.dump(dict(ocean=[], river=frag), open(os.path.join(tmp, 'base_12_%.3f_%.3f_%.3f_%.3f.json' % bb), 'w'))
    rivers = MM.basemap(bb)[1]
for k, v in keep.items():
    if v is None: sys.modules.pop(k, None)
    else: sys.modules[k] = v
ok(len(rivers) == 1 and len(rivers[0]) > 100 and max(math.dist(a, b) for a, b in zip(rivers[0], rivers[0][1:])) < .01, '河道断了：应画一条连续主河道，不是瓦片碎段')
# 10 放大的钉：唯一缺位最多才放大，并列时全部一样大
tie = [dict(s=1), dict(s=1)]; TM.mark_top(tie); ok(not any(p.get('top') for p in tie), '并列第一不应放大任何一个')
one = [dict(s=1), dict(s=3)]; TM.mark_top(one); ok([bool(p.get('top')) for p in one] == [False, True], '唯一缺位最多的应放大')
# 11 原始 JSON：已开场的去掉，日期按当地时间算，文案场数跟着变
def gm(at): return dict(venue='A TC', lat=-37.9, lng=145.0, starts_at=at, spots_left=1, game_type='singles', duration_min=90, utr_min=2.0, utr_max=3.0, tags=[])
raw = dict(city='melb', for_date='2026-12-14', games=[gm('2026-12-20T04:00:00+00:00'), gm('2026-12-18T03:30:00+00:00')])
sn, end, _ = MM.from_raw(raw, MM.datetime.datetime(2026, 12, 18, 4, tzinfo=MM.datetime.timezone.utc))
ok((sn['for_date'], end.isoformat(), len(sn['games']), sn['dropped']) == ('2026-12-20', '2026-12-20', 1, 1), '开过场的应去掉、日期应按开场时间')
cap = MM.caption(sn); ok('有 1 场' in cap and '15:00 A TC｜单打 UTR 2–3' in cap and '12/18' not in cap, f'文案不对：{cap}')
print(f'寻宝图单测：{n} 项通过')
