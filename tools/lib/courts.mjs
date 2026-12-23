// 墨尔本免费公共网球场收集：纯函数（方案 handoff/public-courts-collector/方案.md §3–§5）。输入 Overpass `out tags geom` 的 elements，输出候选点。
//   不联网、不读文件，测试 tests/unit/courts_collect.mjs 直接喂假数据。坐标只来自 OpenStreetMap（ODbL）。
export const km = (a, b) => { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371 };
const ringsOf = e => e.type === 'way' ? (e.geometry ? [e.geometry] : []) : (e.members || []).filter(m => m.role !== 'inner' && m.geometry).map(m => m.geometry);
const ptsOf = e => e.type === 'node' ? [{ lat: e.lat, lon: e.lon }] : ringsOf(e).flat();
export const center = e => { const p = ptsOf(e); return p.length ? { lat: p.reduce((s, q) => s + q.lat, 0) / p.length, lng: p.reduce((s, q) => s + q.lon, 0) / p.length } : null };
// 点在多边形内（射线法）；关系只看外圈，够判断「这片场在不在公园 / 学校里」
const inRing = (pt, g) => { let ok = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const a = g[i], b = g[j];
  if ((a.lat > pt.lat) !== (b.lat > pt.lat) && pt.lng < (b.lon - a.lon) * (pt.lat - a.lat) / (b.lat - a.lat) + a.lon) ok = !ok } return ok };
export const inside = (pt, e) => ringsOf(e).some(g => g.length > 3 && inRing(pt, g));
// 离某地物多近（公里）：节点 = 点距；面 = 在里面算 0，否则取到最近一条边的距离（局部平面近似，几百米内够准）
const seg = (pt, a, b) => { const k = Math.cos(pt.lat * Math.PI / 180) * 111.32, ax = (a.lon - pt.lng) * k, ay = (a.lat - pt.lat) * 111.32, bx = (b.lon - pt.lng) * k, by = (b.lat - pt.lat) * 111.32;
  const dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0; return Math.hypot(ax + t * dx, ay + t * dy) };
export const near = (pt, e) => { if (e.type === 'node') return km(pt, { lat: e.lat, lng: e.lon }); if (inside(pt, e)) return 0;
  return Math.min(Infinity, ...ringsOf(e).flatMap(g => g.slice(1).map((q, i) => seg(pt, g[i], q)))) };

const T = e => e.tags || {};
export const isPitch = e => T(e).leisure === 'pitch' && /(^|;)tennis(;|$)/.test(T(e).sport || '');
// 12-22 试跑对照：墨尔本很多区政府的免费场在 leisure=sports_centre 的「Recreation Reserve」里（9 处被误排除）→ 体育中心当公园看；是俱乐部 / 收费中心的靠名字、附近俱乐部、片数排除
const isPark = t => ['park', 'recreation_ground', 'garden', 'common', 'village_green', 'sports_centre'].includes(t.leisure) || t.landuse === 'recreation_ground';
// 排除类：在里面就不算免费公共场（学校、体育中心、俱乐部、私人住宿 / 养老 / 医院）
const EXCL = t => ['school', 'college', 'university', 'kindergarten', 'social_facility', 'hospital', 'prison'].includes(t.amenity) && 'school'
  || ['stadium', 'resort', 'marina'].includes(t.leisure) && 'sports_centre'
  || (t.club === 'sport' || /tennis (club|centre|center|world)|lawn tennis|\btc\b/i.test(t.name || '')) && 'club'
  || ['hotel', 'motel', 'apartment', 'caravan_site', 'camp_site'].includes(t.tourism) && 'private'
  || ['private', 'members', 'customers', 'no'].includes(t.access) && 'private' || '';
const PRIV = ['private', 'members', 'customers', 'no', 'permit'];
const SURF = { asphalt: 'hard', concrete: 'hard', acrylic: 'hard', hard: 'hard', tartan: 'hard', paved: 'hard', artificial_turf: 'syn', synthetic: 'syn', 'synthetic_grass': 'syn', clay: 'clay' };
const cut = s => s && s.replace(/\s+/g, ' ').trim().slice(0, 60).trim();
// 场地自己的名字只在像个名字时用：「#16」「Tennis」「Old Tennis Court」「Court 2」这类不算
const junk = n => !n || n.length < 4 || /^#?\d+$/.test(n) || /^(old |public )?(tennis )?(courts?|tennis)( \d+)?$/i.test(n.trim());
export const MELB = { lat: -37.8136, lng: 144.9631, km: 70 };   // cities.melb 半径 75 公里，留 5 公里余量（超出的 map_import 会整批拒）

// 聚合：同一围合公园（或都不在公园里）且彼此 60 米内的场地 = 一个球场点
export function cluster(pitches, parks) {
  const items = pitches.map(e => ({ e, c: center(e) })).filter(x => x.c), parent = items.map((_, i) => i);
  const root = i => parent[i] === i ? i : (parent[i] = root(parent[i]));
  items.forEach(x => { x.park = parks.find(p => inside(x.c, p)) || null });
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++)
    if (items[i].park === items[j].park && km(items[i].c, items[j].c) < 0.06) parent[root(i)] = root(j);
  const g = new Map(); items.forEach((x, i) => { const r = root(i); (g.get(r) || g.set(r, []).get(r)).push(x) });
  return [...g.values()].map(xs => ({ pitches: xs.map(x => x.e), park: xs[0].park,
    lat: +(xs.reduce((s, x) => s + x.c.lat, 0) / xs.length).toFixed(6), lng: +(xs.reduce((s, x) => s + x.c.lng, 0) / xs.length).toFixed(6) }));
}

// 分档 + 字段映射。ctx：{ areas（公园 / 学校 / 俱乐部等面和点）, venues（291 家 [{name, lat, lng}]）}
export function classify(site, { areas = [], venues = [] } = {}) {
  const pt = { lat: site.lat, lng: site.lng }, ts = site.pitches.map(T), why = [];
  const courts = Math.min(20, ts.reduce((s, t) => s + (/^\d+$/.test(t.courts || '') ? +t.courts : 1), 0));
  const enc = areas.filter(a => a.type !== 'node' && inside(pt, a)), encEx = enc.map(a => EXCL(T(a))).filter(Boolean);
  encEx.forEach(x => why.push('in_' + x));
  if (ts.some(t => PRIV.includes(t.access))) why.push('access_private');
  if (ts.some(t => t.fee === 'yes')) why.push('fee_yes');
  if (ts.some(t => /club/i.test(t.name || ''))) why.push('name_club');
  if (ts.some(t => /\bwall\b|hit.?up/i.test(t.name || ''))) why.push('is_wall');   // 练习墙不是球场（墙在网球墙图层）
  const clubNear = areas.find(a => !enc.includes(a) && EXCL(T(a)) === 'club' && near(pt, a) < 0.08);   // 12-22 对照：150 米误伤 6 处和俱乐部同一个保留地的免费场 → 80 米
  if (clubNear) why.push('club_80m');
  const ven = venues.find(v => km(pt, v) < 0.08); if (ven) why.push('venue_80m');
  const pub = ts.some(t => t.fee === 'no' || ['yes', 'public'].includes(t.access));
  const park = site.park || areas.find(a => isPark(T(a)) && near(pt, a) < 0.02) || null;
  if (!park && !pub) why.push('not_in_park');
  if (courts >= 5 && !pub) why.push('many_courts');
  if (km(pt, MELB) > MELB.km) why.push('out_of_city');
  const tier = why.length ? 'C' : pub ? 'A' : 'B';
  if (!why.length) why.push(pub ? 'osm_public' : 'in_park');
  const attrs = {}, lit = ts.map(t => t.lit).filter(Boolean);
  if (ts.some(t => t.fee === 'no')) attrs.fee = 'free'; else if (ts.some(t => t.fee === 'yes')) attrs.fee = 'paid';
  const rs = ts.map(t => t.reservation).filter(Boolean);
  if (rs.some(r => r === 'required' || r === 'yes')) attrs.book = 'book'; else if (rs.length && rs.every(r => r === 'no')) attrs.book = 'walkin';
  if (lit.includes('yes')) attrs.light = 'yes'; else if (lit.length && lit.every(l => l === 'no')) attrs.light = 'no';
  attrs.courts = courts;
  const sf = ts.map(t => SURF[t.surface]).filter(Boolean); if (sf.length) attrs.surface = [...new Set(sf)].sort((a, b) => sf.filter(x => x === b).length - sf.filter(x => x === a).length)[0];
  const own = cut(ts.map(t => t.name).find(n => !junk(n)));
  const pn = park && cut(T(park).name);
  const name = own || (pn ? cut(/tennis/i.test(pn) ? pn : pn + (courts > 1 ? ' Tennis Courts' : ' Tennis Court')) : null);
  const refs = site.pitches.map(e => 'osm:' + e.type + '/' + e.id).sort();
  return { ref: refs[0], refs, name, lat: site.lat, lng: site.lng, tier, why, attrs, park: pn || null, venue: ven ? ven.name : null };
}

export const build = (els, venues = []) => {
  const pitches = els.filter(isPitch), areas = els.filter(e => !isPitch(e));
  return cluster(pitches, areas.filter(a => a.type !== 'node' && isPark(T(a)))).map(s => classify(s, { areas, venues }))
    .sort((a, b) => a.ref < b.ref ? -1 : 1);
};
