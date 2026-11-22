"""一次性生成墨尔本底图 base_melb.json（固定投影范围，提交进仓库；出图时不联网）。
  python3 build_base.py 州郊区边界.geojson
海岸线：来自维州郊区（locality）边界的并集——海岸 = 并集外轮廓；郊区线只作纸面细纹。
雅拉河、CBD 霍德尔格网是按公开地图手工核对的折线。⚠ 11-22 云容器连不上 OpenStreetMap，故海岸先用郊区边界数据；
能联网时 `--osm` 换成 OSM 海岸线 / 主干道（接口不变，只替换 JSON 里的 land / roads）。"""
import json, math, sys
from shapely.geometry import shape, box, LineString, MultiPolygon, Polygon
from shapely.ops import unary_union, linemerge
BOX = (144.60, -38.20, 145.40, -37.60); COS = math.cos(math.radians(37.87))
YARRA = [(144.903,-37.829),(144.915,-37.826),(144.930,-37.8255),(144.944,-37.8235),(144.958,-37.8235),(144.9686,-37.8211),(144.980,-37.8240),(144.990,-37.8272),(144.999,-37.8295),(145.008,-37.8310),(145.016,-37.8300),(145.024,-37.8240),(145.030,-37.8170),(145.034,-37.8090),(145.036,-37.8010),(145.026,-37.7950),(145.012,-37.7915),(145.006,-37.7860),(145.018,-37.7790),(145.040,-37.7770),(145.058,-37.7740),(145.075,-37.7640),(145.098,-37.7600),(145.120,-37.7640),(145.140,-37.7720),(145.165,-37.7730),(145.190,-37.7580),(145.215,-37.7440),(145.25,-37.742)]
# 霍德尔格网：东西向（纬度）从北到南，南北向（经度）从西到东
EW = [-37.8100, -37.8118, -37.8136, -37.8154, -37.8171, -37.8190]
NS = [144.9515, 144.9548, 144.9578, 144.9612, 144.9645, 144.9676, 144.9705, 144.9735]
def pr(g, f): return json.loads(json.dumps(g.__geo_interface__))
def rnd(c): return [round(c[0], 4), round(c[1], 4)]
def rings(g, tol):
    out = []
    for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
        if p.area < 2e-6: continue                       # 太小的岛 / 码头不要
        out.append([rnd(c) for c in p.exterior.simplify(tol).coords])
    return out
def lines(g, tol):
    out = []
    for l in (g.geoms if g.geom_type.startswith('Multi') else [g]):
        if l.geom_type == 'LineString' and l.length > 0.004: out.append([rnd(c) for c in l.simplify(tol).coords])
    return out
if __name__ == '__main__':
    d = json.load(open(sys.argv[1])); win = box(*BOX)
    gs = [shape(f['geometry']).buffer(0) for f in d['features']]; gs = [g for g in gs if g.intersects(win)]
    land = unary_union(gs).intersection(win)
    base = dict(box=BOX, land=rings(land, .0004), yarra=[rnd(p) for p in YARRA], cbd=dict(ew=EW, ns=NS))
    # 郊区边界：只留内陆的线（贴海岸的删掉），简化后当纸面细纹
    inner = unary_union([g.boundary for g in gs if g.intersects(win)]).intersection(land.buffer(-.0012)).intersection(box(144.80, -38.02, 145.34, -37.66))
    base['burbs'] = lines(linemerge(inner) if inner.geom_type.startswith('Multi') else inner, .0006)
    # 海里的「等深线」：把水面向内缩几圈（海图的味道）；在放大 COS 的平面里做，圈才是等距的
    from shapely import affinity
    water = affinity.scale(box(BOX[0] - .3, BOX[1] - .3, BOX[2] + .3, BOX[3] + .3).difference(land), COS, 1, origin=(0, 0))
    base['depth'] = [lines(affinity.scale(water.buffer(-k * .0105).boundary, 1 / COS, 1, origin=(0, 0)), .0008) for k in (1, 2, 3, 4, 5)]
    json.dump(base, open(sys.argv[0].rsplit('/', 1)[0] + '/base_melb.json' if '/' in sys.argv[0] else 'base_melb.json', 'w'), separators=(',', ':'))
