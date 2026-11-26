"""真实墨尔本底图：OpenFreeMap 矢量瓦片（OSM 数据，© OpenStreetMap contributors，ODbL）→ digest/osm_melb.json。
一次性生成、提交进仓库，出图时不联网。  python3 marketing/osm_base.py  （需放行 tiles.openfreemap.org，pip install mapbox-vector-tile shapely）
图层：ocean / water（面）· river（线）· park / grass / wood（面）· pitch（网球等场地，面）· roads 分 6 级（线）· rail · places（郊区名）。"""
import gzip, json, math, os, subprocess, sys
import mapbox_vector_tile as mvt
from shapely.geometry import shape, box, mapping
from shapely.ops import unary_union, linemerge

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'digest', 'osm_melb.json')
CACHE = os.environ.get('OSM_TILE_CACHE', '/tmp/osm/tiles')
TJ = 'https://tiles.openfreemap.org/planet'
Z = 12
BB = (144.80, -37.98, 145.34, -37.70)            # 下载范围
KEEP = box(144.84, -37.96, 145.30, -37.72)       # 保留范围（海报只会用到这里）
ROADS = {'motorway': 'm', 'trunk': 't', 'primary': 'p', 'secondary': 's', 'tertiary': 'r', 'minor': 'n'}

def tiles():
    n = 2 ** Z
    tx = lambda lng: int((lng + 180) / 360 * n)
    ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return [(x, y) for x in range(tx(BB[0]), tx(BB[2]) + 1) for y in range(ty(BB[3]), ty(BB[1]) + 1)]
def fetch(x, y):
    p = os.path.join(CACHE, f'{Z}_{x}_{y}.pbf')
    if not os.path.exists(p):
        os.makedirs(CACHE, exist_ok=True)
        ver = json.loads(subprocess.check_output(['curl', '-s', '-m', '40', '-A', 'nbq-poster/1.0', TJ]))['tiles'][0]
        subprocess.check_call(['curl', '-s', '-m', '60', '-A', 'nbq-poster/1.0', '-o', p, ver.format(z=Z, x=x, y=y)])
    b = open(p, 'rb').read()
    return gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
def lnglat(x, y, cx, cy):
    n = 2 ** Z; fx = (x + cx / 4096) / n; fy = (y + cy / 4096) / n
    return fx * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * fy))))
def conv(g, x, y):
    def f(c):
        if isinstance(c[0], (int, float)): return lnglat(x, y, c[0], c[1])
        return [f(i) for i in c]
    g = dict(g); g['coordinates'] = f(g['coordinates']); return shape(g)

def rnd(c): return [round(c[0], 5), round(c[1], 5)]
def polys(g, tol, minarea=0):
    out = []
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        if p.geom_type != 'Polygon' or p.area < minarea: continue
        s = p.simplify(tol)
        if s.is_empty: continue
        for pp in (s.geoms if hasattr(s, 'geoms') else [s]):
            out.append([[rnd(c) for c in pp.exterior.coords]] + [[rnd(c) for c in r.coords] for r in pp.interiors if abs(r.length) > tol * 10])
    return out
def lines(g, tol, minlen=0):
    out = []
    for l in (g.geoms if hasattr(g, 'geoms') else [g]):
        if l.geom_type != 'LineString' or l.length < minlen: continue
        s = l.simplify(tol)
        if s.length > 0: out.append([rnd(c) for c in s.coords])
    return out

def build():
    acc = {k: [] for k in ('ocean', 'water', 'river', 'park', 'grass', 'wood', 'pitch', 'rail', 'places') + tuple(ROADS.values())}
    for x, y in tiles():
        d = mvt.decode(fetch(x, y), y_coord_down=True)
        for ft in d.get('water', {}).get('features', []):
            g = conv(ft['geometry'], x, y); c = ft['properties'].get('class')
            acc['ocean' if c == 'ocean' else 'water'].append(g) if c in ('ocean', 'lake', 'river', 'dock', 'pond') else None
        for ft in d.get('waterway', {}).get('features', []):
            if ft['properties'].get('class') in ('river', 'canal'): acc['river'].append(conv(ft['geometry'], x, y))
        for ft in d.get('landcover', {}).get('features', []):
            c = ft['properties'].get('class')
            if c in ('grass', 'wood', 'wetland', 'farmland'): acc['wood' if c == 'wood' else 'grass'].append(conv(ft['geometry'], x, y))
        for ft in d.get('park', {}).get('features', []): acc['park'].append(conv(ft['geometry'], x, y))
        for ft in d.get('landuse', {}).get('features', []):
            if ft['properties'].get('class') == 'pitch': acc['pitch'].append(conv(ft['geometry'], x, y))
        for ft in d.get('transportation', {}).get('features', []):
            c = ft['properties'].get('class'); g = conv(ft['geometry'], x, y)
            if c in ROADS: acc[ROADS[c]].append(g)
            elif c == 'rail': acc['rail'].append(g)
        for ft in d.get('place', {}).get('features', []):
            p = ft['properties']
            if p.get('class') in ('suburb', 'city', 'town') and p.get('name'):
                g = conv(ft['geometry'], x, y); acc['places'].append((p.get('name:latin') or p['name'], p['class'], p.get('rank', 99), g.x, g.y))
    out = {}
    clip = lambda gs: unary_union([g.buffer(0) for g in gs]).intersection(KEEP)
    for k in ('ocean', 'water', 'park', 'grass', 'wood', 'pitch'):
        if acc[k]:
            u = clip(acc[k]); out[k] = polys(u, .00006 if k != 'pitch' else .00001, 2e-9 if k in ('water', 'pitch') else 4e-8)
    for k in ['river', 'rail'] + list(ROADS.values()):
        if not acc[k]: continue
        u = unary_union(acc[k]).intersection(KEEP)
        try: u = linemerge(u) if u.geom_type.startswith('Multi') else u
        except Exception: pass
        out[k] = lines(u, .00005 if k in 'mtp' else .00008, 0 if k in 'mtpsr' else .0007)
    seen, pl = [], []
    for nm, cl, rk, lng, lat in sorted(acc['places'], key=lambda p: (p[1] != 'city', p[2])):
        if KEEP.contains(box(lng, lat, lng, lat)) and not any(math.hypot(lng - a, lat - b) < .02 for a, b in seen):
            seen.append((lng, lat)); pl.append([nm, cl, round(lng, 5), round(lat, 5)])
    out['places'] = pl
    out['_'] = '© OpenStreetMap contributors (ODbL) via OpenFreeMap'
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
    print({k: (len(v) if isinstance(v, list) else v) for k, v in out.items()}, os.path.getsize(OUT) // 1024, 'KB')
if __name__ == '__main__': build()
