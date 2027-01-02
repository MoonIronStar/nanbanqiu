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
export const GATE = { precision: 0.95, judged: 30 };   // 准确率 ≥ 95%，核对过的至少 min(30, 导入数) 个才出导入迁移（judgedNeed）
export const judgedNeed = n => Math.min(GATE.judged, n);
// ④ 区政府官方名单（12-22 抽查 45 个：只靠 OSM 准确率约 45%，错在俱乐部场和收费场）→ 只导入区政府官网写明免费 / 公共使用的球场，OSM 只管位置和片数。
//   每处官方球场的结论 status：match（导入）/ page_down（页面打不开）/ page_no_free（页面上找不到核对过的免费原话了）/ gone_from_page（名字不在页面上了）
//   / hold（写了免费但要人工，原因见 council_sources.json）/ not_in_osm（OSM 里没找到）/ osm_excluded（OSM 里找到的都是俱乐部 / 私人 / 收费 / 已收录）/ zone_reject（州政府分区是学校 / 商业）/ ambiguous（同一区里对上不止一处，不猜）
export const pageText = html => String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#8217;|&rsquo;/g, "'").replace(/\s+/g, ' ').toLowerCase();
const HARD = ['in_school', 'in_club', 'in_private', 'in_sports_centre', 'access_private', 'fee_yes', 'name_club', 'is_wall', 'venue_80m'];
const sameLga = (a, b) => { const x = norm(a).replace(/^MORELAND$/, 'MERRIBEK'), y = norm(b).replace(/^MORELAND$/, 'MERRIBEK'); return !!x && x === y };
// OSM 点的名字 / 所在公园名里 match 的词都在、not 的词都不在
export const hits = (list, ct) => list.filter(x => { const t = ((x.name || '') + ' ' + (x.park || '')).toLowerCase();
  return ct.match.every(w => t.includes(w)) && !(ct.not || []).some(w => t.includes(w)) });
// sources：council_sources.json 的 sources；pages：{ 网址: 页面文字 | null }；zoneOf(x) → { zone, scheme } | null（州政府分区，scheme = 区政府名）
// 二期（方案_二期.md §3–§4）：opt.alt = Vicmap 网球场面（OSM 里没找到才用）；opt.today = 今天（人工证据超过 180 天没复核就不导入）
//   区政府条目新键：verify:'manual' + checked（PDF / Actions 打不开的页面，人工逐字核对过，不抓）；free_courts（和俱乐部共用、区政府写明哪几号场免费，俱乐部类排除原因放行）；
//   exact（OSM 片数必须等于区政府写的 courts，用来在俱乐部旁边认出公共那几片）；light（区政府写的灯）
//   来源 tier:'B'（所有者 12-23「导入，费用留空」）：区政府只写「公共球场」没写免费——原话要有 public，导入但费用留空；
//   12-29 所有者「放宽规则一起补」：原话同时写明社区使用（community use）和无需预约（no bookings）的也算 B 档（Sheahans 漏收）
export const MANUAL_DAYS = 180;
export const quoteOk = (tier, q) => tier === 'B' ? /\bpublic\b/.test(q) || (/\bcommunity use\b/.test(q) && /\bno bookings?\b/.test(q)) : /\bfree\b/.test(q);
export const stale = (checked, today) => !checked || !today || !(Date.parse(today) - Date.parse(checked) <= MANUAL_DAYS * 864e5);
export function councilMatch(list, sources, pages, zoneOf, { alt = [], today = null } = {}) {
  const out = [];
  for (const s of sources) for (const ct of s.courts) {
    const man = s.verify === 'manual', text = pages[s.url];
    const r = { council: s.council, url: s.url, name: ct.name, book: ct.book, ...(ct.courts ? { courts: ct.courts } : {}), ...(ct.light ? { light: ct.light } : {}),
      ...(ct.free_courts ? { free_courts: ct.free_courts } : {}), ...(man ? { manual: s.checked } : {}), tier: s.tier === 'B' ? 'B' : 'A' };
    if (man) { if (stale(s.checked, today) || !s.quote || !quoteOk(s.tier, s.quote)) { out.push({ ...r, status: 'manual_stale' }); continue } }
    else {
      if (text == null) { out.push({ ...r, status: 'page_down' }); continue }
      if (!s.quote || !quoteOk(s.tier, s.quote) || !text.includes(s.quote)) { out.push({ ...r, status: 'page_no_free' }); continue }   // 逐字核对过的免费原话还在页面上（12-22：页面别处的 free 不算，如 free barbecues）
      if (!ct.match.every(w => text.includes(w))) { out.push({ ...r, status: 'gone_from_page' }); continue }
    }
    if (ct.hold) { out.push({ ...r, status: 'hold', note: ct.hold }); continue }   // 区政府写了免费，但有不自动导入的原因
    const hard = ct.free_courts ? HARD.filter(w => !/club|venue/.test(w)) : HARD;   // 区政府写明和俱乐部共用的几号场：俱乐部 / 已收录球场不算排除
    const pick = L => { const h = hits(L, ct).filter(x => sameLga(zoneOf(x)?.scheme, s.council)), ok = h.filter(x => !x.why.some(w => hard.includes(w)));
      const z = ok.filter(x => zoneVerdict(zoneOf(x)?.zone, zoneOf(x)?.scheme)[0] !== 'reject');
      return { h, ok, z, n: ct.exact ? z.filter(x => +x.attrs.courts === +ct.courts) : z } };
    let p = pick(list), from = 'osm'; if (!p.h.length && alt.length) { p = pick(alt); from = 'vicmap' }
    if (!p.h.length) out.push({ ...r, status: 'not_in_osm' });
    else if (!p.ok.length) out.push({ ...r, status: 'osm_excluded', refs: p.h.map(x => x.ref) });
    else if (!p.z.length) out.push({ ...r, status: 'zone_reject', refs: p.ok.map(x => x.ref) });
    else if (!p.n.length) out.push({ ...r, status: 'count_mismatch', refs: p.z.map(x => x.ref) });
    else if (p.n.length > 1) out.push({ ...r, status: 'ambiguous', refs: p.n.map(x => x.ref) });
    else out.push({ ...r, status: 'match', ref: p.n[0].ref, from });
  }
  const twice = out.filter(m => m.status === 'match' && out.filter(n => n.status === 'match' && n.ref === m.ref).length > 1);   // 同一处对上两个官方名字 → 都不认
  twice.forEach(m => { m.status = 'ambiguous'; m.refs = [m.ref]; delete m.ref });
  return out;
}

// ⑤ 交叉验证（所有者 12-23「有没有办法 double check…交叉验证」）：每处导入点数一数有几个独立来源对得上
//   区政府页面（已核）+ OSM 球场 + Vicmap 网球场面（80 米内）+ 州政府分区是公园。高 = 区政府 + 两个位置来源 + 公园分区；中 = 区政府 + 一个位置来源；分区判成学校 / 商业 = 冲突
export function crossCheck(x, osm, alt, zone) {
  const near = L => (L || []).some(y => y.ref !== x.ref && km(y, x) < 0.08), src = String(x.ref || '');
  const c = { osm: src.startsWith('osm:') || near(osm), vicmap: src.startsWith('vicmap:') || near(alt), zone: zoneVerdict(zone?.zone, zone?.scheme)[0] };
  const n = (c.osm ? 1 : 0) + (c.vicmap ? 1 : 0);
  return { ...c, level: c.zone === 'reject' ? 'conflict' : n >= 2 && c.zone === 'pass' ? 'high' : n >= 1 ? 'mid' : 'low' };
}
