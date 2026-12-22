// 免费公共网球场 · 自动核验（所有者 12-22「一定要做自动化检验，并且精准，保证正确率」）。纯函数，不联网；联网取数在 server/seed/courts/collect.mjs。
//   ① 用地：州政府 Vicmap 规划分区（CC BY 4.0）。公园 / 保护区用地 = 过；学校、商业、工业、特殊用途（私校、高尔夫、赛马场）= 排除；住宅、新区开发、取不到 = 待人工（不自动导入）
//   ② 范围：只认墨尔本都市区 31 个区政府的规划方案（远郊小镇排除）
//   ③ 准确率：拿答案集（区政府公布的免费场 + 人工逐个核对过的点）量导入名单的准确率和查全率，不到门槛不出导入迁移
const METRO = ['BANYULE', 'BAYSIDE', 'BOROONDARA', 'BRIMBANK', 'CARDINIA', 'CASEY', 'DAREBIN', 'FRANKSTON', 'GLENEIRA', 'GREATERDANDENONG', 'HOBSONSBAY', 'HUME',
  'KINGSTON', 'KNOX', 'MANNINGHAM', 'MARIBYRNONG', 'MAROONDAH', 'MELBOURNE', 'MELTON', 'MERRIBEK', 'MORELAND', 'MONASH', 'MOONEEVALLEY', 'MORNINGTONPENINSULA',
  'NILLUMBIK', 'PORTPHILLIP', 'STONNINGTON', 'WHITEHORSE', 'WHITTLESEA', 'WYNDHAM', 'YARRA', 'YARRARANGES'];
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '');
// 规划方案名（如「Glen Eira」「MERRI-BEK」）是不是都市区；「Melbourne」要整名相等，免得 Greater Bendigo 之类误中
export const isMetro = scheme => { const s = norm(scheme).replace(/PLANNINGSCHEME$/, ''); return METRO.includes(s) };
// 分区代码（PPRZ、PUZ6、GRZ1、C1Z…）→ [结论, 原因]
export function zoneVerdict(code, scheme) {
  const c = String(code || '').toUpperCase().trim();
  if (!c) return ['manual', 'zone_unknown'];
  if (scheme && !isMetro(scheme)) return ['reject', 'out_of_metro'];
  if (/^(PPRZ|PCRZ)$/.test(c) || c === 'PUZ6') return ['pass', 'zone_park'];              // 公园与休闲 / 保护区 / 区政府用地
  if (c === 'PUZ2') return ['reject', 'zone_school'];                                    // 学校
  if (/^(C\dZ|IN\dZ|SUZ\d*|CA)$/.test(c)) return ['reject', 'zone_private_use'];         // 商业、工业、特殊用途（私校、高尔夫、赛马场）、联邦用地
  if (/^(GRZ|NRZ|RGZ|LDRZ|MUZ|TZ|RLZ|HCTZ)\d*$/.test(c)) return ['manual', 'zone_residential'];   // 住宅区里的小公园多半是真的，但小区私家场也在这里 → 人工
  if (/^(UGZ|CDZ|CCZ|PDZ|ACZ|DZ|ERZ|UFZ|PUZ\d)\d*$/.test(c)) return ['manual', 'zone_other_public_or_new'];   // 新区开发（公园还没改分区）、其他公共用地
  return ['manual', 'zone_rural_or_other'];
}
// GeoJSON（经度在前）点在面内：Polygon / MultiPolygon，在外圈里且不在任何洞里（12-22 试跑：道路分区 TRZ 是一张带几千个洞的大网，只看外圈会把公园里的点判成道路）
const inRing = (lng, lat, r) => { let ok = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [x1, y1] = r[i], [x2, y2] = r[j];
  if ((y1 > lat) !== (y2 > lat) && lng < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) ok = !ok } return ok };
const inPoly = (lng, lat, rings) => inRing(lng, lat, rings[0]) && !rings.slice(1).some(h => inRing(lng, lat, h));
export const inGeo = (lat, lng, g) => !!g && (g.type === 'Polygon' ? inPoly(lng, lat, g.coordinates)
  : g.type === 'MultiPolygon' ? g.coordinates.some(p => inPoly(lng, lat, p)) : false);
// WFS 返回的分区要素 → 这个点所在那一块的分区代码和规划方案（字段名按名字找，Vicmap 改大小写也认）
export function zoneOfFeatures(lat, lng, feats) {
  const f = (feats || []).find(x => inGeo(lat, lng, x.geometry)) || (feats || []).length === 1 && feats[0];
  if (!f) return null; const p = f.properties || {}, get = (...res) => { for (const re of res) { const k = Object.keys(p).find(x => re.test(x)); if (k && p[k] != null && p[k] !== '') return p[k] } return null };
  // Vicmap 实际字段（12-22 试跑）：pfi, scheme_code, lga_code（数字）, lga（区政府名）, zone_code, zone_description…；先认 lga 本名，不能先撞上 lga_code
  return { zone: get(/^zone_?code$/i), scheme: get(/^lga$/i, /^lga_?name$/i, /^scheme_?name$/i) };
}
// 准确率：truth = [{lat, lng, ok: true|false}]（ok = 核对过确实是免费公共场）；list = 要导入的点。150 米内算同一处
const km = (a, b) => { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371 };
export function score(list, truth, m = 0.15) {
  const hit = t => list.some(x => km(x, t) < m), judged = list.map(x => truth.find(t => km(x, t) < m)).filter(Boolean);
  const good = judged.filter(t => t.ok).length, pos = truth.filter(t => t.ok);
  return { judged: judged.length, good, precision: judged.length ? good / judged.length : null, positives: pos.length, found: pos.filter(hit).length,
    recall: pos.length ? pos.filter(hit).length / pos.length : null, wrong: judged.filter(t => !t.ok) };
}
export const GATE = { precision: 0.95, judged: 30 };   // 至少核对过 30 个点、准确率 ≥ 95% 才出导入迁移
