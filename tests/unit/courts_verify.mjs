// 免费公共网球场 · 自动核验（tools/lib/courts_verify.mjs + 生成器门槛 server/seed/courts/seed.mjs gate）：分区结论、都市区、点在面内、准确率、门槛。不联网。
import { zoneVerdict, isMetro, inGeo, zoneOfFeatures, score, GATE, quoteOk, councilMatch, pageText, judgedNeed, crossCheck } from '../../tools/lib/courts_verify.mjs';
import { gate } from '../../server/seed/courts/seed.mjs'; import fs from 'fs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const V = (code, scheme, want, why) => { const r = zoneVerdict(code, scheme); T(`${code || '（空）'} @ ${scheme} → ${want}${why ? ' / ' + why : ''}`, r[0] === want && (!why || r[1] === why), r) };
V('PPRZ', 'Wyndham', 'pass', 'zone_park'); V('PCRZ', 'Glen Eira', 'pass'); V('PUZ6', 'MERRI-BEK', 'pass');
V('PUZ2', 'Monash', 'reject', 'zone_school'); V('SUZ3', 'Kingston', 'reject', 'zone_private_use'); V('C1Z', 'Yarra', 'reject'); V('IN1Z', 'Brimbank', 'reject'); V('CA', 'Melbourne', 'reject');
V('GRZ1', 'Casey', 'manual', 'zone_residential'); V('NRZ2', 'Boroondara', 'manual'); V('UGZ1', 'Wyndham', 'manual', 'zone_other_public_or_new'); V('CDZ3', 'Melton', 'manual'); V('PUZ3', 'Knox', 'manual');
V('GWZ', 'Nillumbik', 'manual', 'zone_rural_or_other'); V('', 'Casey', 'manual', 'zone_unknown'); V(null, null, 'manual', 'zone_unknown');
V('PPRZ', 'Bass Coast', 'reject', 'out_of_metro'); V('PPRZ', 'Greater Geelong', 'reject', 'out_of_metro'); V('PPRZ', 'Macedon Ranges', 'reject', 'out_of_metro');
T('都市区认大小写、连字符、后缀', isMetro('GLEN EIRA') && isMetro('Merri-bek') && isMetro('Moreland') && isMetro('Mornington Peninsula Planning Scheme') && isMetro('MELBOURNE'));
T('Greater Bendigo / Greater Shepparton 不算都市区（不能因为含 Melbourne 之类的词误中）', !isMetro('Greater Bendigo') && !isMetro('Greater Shepparton') && !isMetro('Melbourne Airport'));
const sq = (x, y, d) => ({ type: 'Polygon', coordinates: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });
T('GeoJSON 点在面内（经度在前）', inGeo(-37.8, 145, sq(145, -37.8, 0.01)) && !inGeo(-37.8, 145.05, sq(145, -37.8, 0.01)));
T('点在洞里不算在面内（道路分区那种带洞的大网）', !inGeo(-37.8, 145, { type: 'Polygon', coordinates: [sq(145, -37.8, 0.05).coordinates[0], sq(145, -37.8, 0.01).coordinates[0]] }) && inGeo(-37.8, 145.03, { type: 'Polygon', coordinates: [sq(145, -37.8, 0.05).coordinates[0], sq(145, -37.8, 0.01).coordinates[0]] }));
T('带洞的道路网 + 公园两块要素：挑公园', zoneOfFeatures(-37.8, 145, [{ geometry: { type: 'Polygon', coordinates: [sq(145, -37.8, 0.05).coordinates[0], sq(145, -37.8, 0.01).coordinates[0]] }, properties: { zone_code: 'TRZ2', lga: 'CASEY' } }, { geometry: sq(145, -37.8, 0.01), properties: { zone_code: 'PPRZ', lga: 'CASEY' } }]).zone === 'PPRZ');
T('MultiPolygon 任一块包含就算', inGeo(-37.9, 145.1, { type: 'MultiPolygon', coordinates: [sq(145, -37.8, 0.01).coordinates, sq(145.1, -37.9, 0.01).coordinates] }));
const feats = [{ geometry: sq(145.002, -37.8, 0.001), properties: { ZONE_CODE: 'GRZ1', LGA: 'Casey' } }, { geometry: sq(145, -37.8, 0.001), properties: { zone_code: 'PPRZ', scheme_name: 'Casey' } }];
T('分区要素：挑点所在那一块（边界旁两块时不拿错）', JSON.stringify(zoneOfFeatures(-37.8, 145, feats)) === '{"zone":"PPRZ","scheme":"Casey"}', zoneOfFeatures(-37.8, 145, feats));
T('分区要素：字段名大写也认', zoneOfFeatures(-37.8, 145.002, feats).zone === 'GRZ1' && zoneOfFeatures(-37.8, 145.002, feats).scheme === 'Casey');
T('分区要素：Vicmap 真实字段（lga_code 是数字、lga 才是区政府名）', JSON.stringify(zoneOfFeatures(-37.8, 145, [{ geometry: sq(145, -37.8, 0.001), properties: { pfi: 1, scheme_code: 'wyndham', lga_code: '359', lga: 'WYNDHAM', zone_num: 1, zone_code: 'PPRZ', zone_description: 'PUBLIC PARK AND RECREATION ZONE' } }])) === '{"zone":"PPRZ","scheme":"WYNDHAM"}');
T('分区要素：一块都不包含、又不止一块 → null（不猜）', zoneOfFeatures(-37.9, 145.5, feats) === null);
// 准确率：150 米内算同一处
const truth = [{ lat: -37.8, lng: 145, ok: true }, { lat: -37.81, lng: 145, ok: true }, { lat: -37.82, lng: 145, ok: false, name: 'Private' }, { lat: -37.9, lng: 145, ok: true }];
const sc = score([{ lat: -37.8005, lng: 145 }, { lat: -37.81, lng: 145.001 }, { lat: -37.82, lng: 145 }, { lat: -37.7, lng: 145 }], truth);
T('准确率 = 核对过的导入点里真对的比例（没核对过的不算）', sc.judged === 3 && sc.good === 2 && Math.abs(sc.precision - 2 / 3) < 1e-9, sc);
T('查全率 = 答案集里的免费场找到几处', sc.positives === 3 && sc.found === 2 && Math.abs(sc.recall - 2 / 3) < 1e-9);
T('判错的点列出来', sc.wrong.length === 1 && sc.wrong[0].name === 'Private');
T('门槛：至少 30 个、≥ 95%', GATE.judged === 30 && GATE.precision === 0.95);
// ④ 区政府官方名单 × OSM
const site = (ref, name, why = ['in_park'], park = null) => ({ ref, name, park, why, tier: 'B', lat: -37.9, lng: 145.1, attrs: { courts: 1 } });
const SRC = [{ council: 'MONASH', url: 'u1', quote: 'free to use', courts: [{ name: 'Carlson Reserve', match: ['carlson'], book: 'walkin' }] }];
const MZ = { zone: 'PPRZ', scheme: 'MONASH' }, cmOne = (list, page = 'carlson reserve is free to use', zone = () => MZ, src = SRC) => councilMatch(list, src, { u1: page }, zone)[0];
T('页面写明免费、名字在、同一区里唯一一处 → 导入', cmOne([site('w1', 'Carlson Avenue Reserve Tennis Court')]).status === 'match' && cmOne([site('w1', 'Carlson Avenue Reserve Tennis Court')]).ref === 'w1');
T('名字不在 OSM 名字里、在所在公园名里也认', cmOne([site('w1', null, ['in_park'], 'Carlson Reserve')]).status === 'match');
T('页面打不开 → 不导入', cmOne([site('w1', 'Carlson')], null).status === 'page_down');
T('页面上没有免费 / 公共使用字样了 → 不导入', cmOne([site('w1', 'Carlson')], 'carlson reserve tennis hire $20 per hour').status === 'page_no_free');
T('页面上没这个名字了 → 不导入', cmOne([site('w1', 'Carlson')], 'other reserves are free to use').status === 'gone_from_page');
T('OSM 里只有别的区的同名点 → 不导入', cmOne([site('w1', 'Carlson Park')], undefined, () => ({ zone: 'PPRZ', scheme: 'BAYSIDE' })).status === 'not_in_osm');
T('查不到分区（不知道哪个区）→ 不导入', cmOne([site('w1', 'Carlson Park')], undefined, () => null).status === 'not_in_osm');
T('OSM 里对上的是俱乐部 / 私人 / 收费 / 已收录 → 不导入', ['name_club', 'access_private', 'fee_yes', 'venue_80m', 'in_school'].every(w => cmOne([site('w1', 'Carlson Club', [w])]).status === 'osm_excluded'));
T('只差在「80 米内有俱乐部」「5 片以上」→ 区政府写明了就认', cmOne([site('w1', 'Carlson', ['club_80m', 'many_courts'])]).status === 'match');
T('分区是学校 → 不导入', cmOne([site('w1', 'Carlson')], undefined, () => ({ zone: 'PUZ2', scheme: 'MONASH' })).status === 'zone_reject');
T('同一区里对上两处 → 不猜、不导入', cmOne([site('w1', 'Carlson A'), site('w2', 'Carlson B')]).status === 'ambiguous');
T('俱乐部那处去掉后只剩一处 → 导入那一处', cmOne([site('w1', 'Carlson Tennis Club', ['name_club']), site('w2', 'Carlson Reserve')]).ref === 'w2');
T('not 词排除同名的别处（West Melton ≠ Melton）', cmOne([site('w1', 'Melton Recreation Reserve'), site('w2', 'West Melton Recreation Reserve')], 'melton recreation reserve: free public use', () => ({ zone: 'PPRZ', scheme: 'MELTON' }),
  [{ council: 'MELTON', url: 'u1', quote: 'free public use', courts: [{ name: 'Melton Recreation Reserve', match: ['melton recreation'], not: ['west melton'], book: 'walkin' }] }]).ref === 'w1');
T('Moreland（旧名）= MERRI-BEK', cmOne([site('w1', 'Gowanbrae')], 'gowanbrae: open to the community, free', () => ({ zone: 'PPRZ', scheme: 'Moreland' }),
  [{ council: 'MERRI-BEK', url: 'u1', quote: 'free', courts: [{ name: 'Gowanbrae', match: ['gowanbrae'], book: 'walkin' }] }]).status === 'match');
T('同一处 OSM 点对上两个官方名字 → 都不认', councilMatch([site('w1', 'Carlson Liberty')], [{ council: 'MONASH', url: 'u1', quote: 'free', courts: [{ name: 'A', match: ['carlson'] }, { name: 'B', match: ['liberty'] }] }], { u1: 'carlson liberty free' }, () => MZ).every(m => m.status === 'ambiguous'));
T('页面只写 available for public use、没写 free → 不导入', cmOne([site('w1', 'Carlson')], 'carlson reserve: available for public use, no booking required').status === 'page_no_free');
T('页面别处有 free（如免费烧烤）、核对过的原话不在 → 不导入', cmOne([site('w1', 'Carlson')], 'carlson reserve tennis courts, first come first serve. free barbecues!').status === 'page_no_free');
T('名单里没写原话 / 原话里没有 free → 不导入', cmOne([site('w1', 'Carlson')], undefined, () => MZ, [{ ...SRC[0], quote: undefined }]).status === 'page_no_free' && cmOne([site('w1', 'Carlson')], 'carlson open to the public', () => MZ, [{ ...SRC[0], quote: 'open to the public' }]).status === 'page_no_free');
T('写了免费但标了 hold（和俱乐部共用）→ 不导入、带原因', (r => r.status === 'hold' && r.note === '俱乐部')(cmOne([site('w1', 'Carlson')], undefined, () => MZ, [{ council: 'MONASH', url: 'u1', quote: 'free to use', courts: [{ name: 'Carlson', match: ['carlson'], book: 'book', hold: '俱乐部' }] }])));
T('区政府写明片数时带上（OSM 把别的场也算进去时）', cmOne([site('w1', 'Carlson')], undefined, () => MZ, [{ council: 'MONASH', url: 'u1', quote: 'free to use', courts: [{ name: 'Carlson', match: ['carlson'], book: 'walkin', courts: 2 }] }]).courts === 2);
T('页面文字：去标签、脚本、转义，转小写', pageText('<p>H.V. Jones&nbsp;Reserve &amp; <b>FREE</b></p><script>x="carlson"</script>') === ' h.v. jones reserve & free ');
{ const S = JSON.parse(fs.readFileSync(new URL('../../server/seed/courts/council_sources.json', import.meta.url), 'utf8')).sources;
  T('官方名单：网址都是维州区政府域名（*.vic.gov.au，https）', S.every(s => /^https:\/\/[a-z0-9.-]+\.vic\.gov\.au\//.test(s.url)), S.map(s => s.url));
  T('官方名单：每页有免费原话（小写、含 free；B 档含 public，或社区使用 + 无需预约），每处有名字、关键词（小写）、预约方式', S.every(s => isMetro(s.council) && quoteOk(s.tier, s.quote) && s.quote === s.quote.toLowerCase() && s.courts.every(c => c.name && c.match.length && c.match.every(w => w === w.toLowerCase()) && ['walkin', 'book'].includes(c.book))), S.filter(s => !isMetro(s.council)).map(s => s.council))
  T('官方名单：人工证据都写了核对日期和说明（不抓页面，超过 180 天要复核）', S.filter(s => s.verify === 'manual').every(s => /^\d{4}-\d{2}-\d{2}$/.test(s.checked) && s.note))
  T('官方名单：同一处区政府名字不会在两个来源里重复（重复会互相判成对上两处）', (() => { const k = S.flatMap(s => s.courts.map(c => s.council + '|' + c.name)); return k.length === new Set(k).size })()) }
T('核对门槛：导入 12 处时核对 12 处就够、40 处时要 30 处', judgedNeed(12) === 12 && judgedNeed(40) === 30);
const mk = (n, bad) => { const items = [], t = []; for (let i = 0; i < n; i++) { const p = { lat: -37.8 - i * 0.01, lng: 145, tier: 'A' }; items.push(p); t.push({ ...p, ok: i >= bad }) } return [{ items }, { items: t }] };
const thr = (f) => { try { f(); return null } catch (e) { return e.message } };
T('生成器门槛：没有答案集 → 不出迁移', /没有答案集/.test(thr(() => gate({ items: [] }, null))));
T('生成器门槛：导入 40 处、核对过不到 30 处 → 不出迁移', /准确率没过门槛/.test(thr(() => { const [c, t] = mk(40, 0); t.items = t.items.slice(0, 29); return gate(c, t) })));
T('生成器门槛：一处都没对上 → 不出迁移', /没有要导入的点/.test(thr(() => gate({ items: [] }, { items: [] }))));
// 二期（方案_二期.md §3–§4）：人工证据、Vicmap 后备、和俱乐部共用的场号、片数对上才认
{ const W = { zone: 'PPRZ', scheme: 'WYNDHAM' }, cm2 = (list, ct, o = {}, extra = {}) => councilMatch(list, [{ council: 'WYNDHAM', url: 'u2', quote: 'free courts', ...extra, courts: [ct] }], { u2: o.page === undefined ? 'alcock road reserve: 2 free courts' : o.page }, () => W, o)[0];
  const AL = { name: 'Alcock Road Reserve', match: ['alcock'], book: 'book' }, M = { verify: 'manual', checked: '2026-12-23', quote: 'public (free) courts' };
  T('人工证据：不抓页面也认（页面打不开）', cm2([site('w1', 'Alcock Park')], AL, { page: null, today: '2027-01-10' }, M).status === 'match');
  T('人工证据超过 180 天没复核 → 不导入', cm2([site('w1', 'Alcock Park')], AL, { page: null, today: '2027-07-01' }, M).status === 'manual_stale' && cm2([site('w1', 'Alcock Park')], AL, { page: null }, M).status === 'manual_stale');
  T('人工证据没写 checked → 不导入', cm2([site('w1', 'Alcock Park')], AL, { page: null, today: '2027-01-10' }, { verify: 'manual', quote: 'x' }).status === 'manual_stale');
  T('和俱乐部共用、没写场号：俱乐部那处排除', cm2([site('w1', 'Alcock Road Reserve', ['in_club'])], AL).status === 'osm_excluded');
  const fc = cm2([site('w1', 'Alcock Road Reserve', ['in_club', 'venue_80m'])], { ...AL, free_courts: '5、6', courts: 2 });
  T('区政府写明哪几号场免费：俱乐部 / 已收录球场放行、带上场号和片数', fc.status === 'match' && fc.free_courts === '5、6' && fc.courts === 2, fc);
  T('写了场号也不放行私人 / 收费 / 学校', ['access_private', 'fee_yes', 'in_school'].every(w => cm2([site('w1', 'Alcock Road Reserve', [w])], { ...AL, free_courts: '5、6' }).status === 'osm_excluded'));
  const six = { ...site('w1', 'Alcock Road Reserve Tennis Courts'), attrs: { courts: 6 } }, two = { ...site('w2', 'Alcock Road Reserve Tennis Courts'), attrs: { courts: 2 } };
  T('exact：俱乐部 6 片旁边的公共 2 片——只认片数对上的那处', cm2([six, two], { ...AL, courts: 2, exact: true }).ref === 'w2');
  T('exact：片数都对不上 → 不猜', cm2([six], { ...AL, courts: 2, exact: true }).status === 'count_mismatch');
  T('不写 exact：两处照旧算对上不止一处', cm2([six, two], AL).status === 'ambiguous');
  const vm = cm2([], AL, { alt: [{ ...site('vicmap:foi/9', null, ['vicmap'], 'ALCOCK ROAD RESERVE') }] });
  T('OSM 里没有 → 用 Vicmap 网球场面按公园名找，标明来源', vm.status === 'match' && vm.ref === 'vicmap:foi/9' && vm.from === 'vicmap', vm);
  T('OSM 里有就不看 Vicmap', cm2([site('w1', 'Alcock')], AL, { alt: [site('vicmap:foi/9', null, ['vicmap'], 'ALCOCK ROAD RESERVE')] }).ref === 'w1');
  T('Vicmap 里名字带俱乐部的不认', cm2([], AL, { alt: [site('vicmap:foi/9', 'ALCOCK TENNIS CLUB', ['name_club'])] }).status === 'osm_excluded') }
// B 档（所有者 12-23「导入，费用留空」）与交叉验证
{ const B = [{ council: 'MELTON', url: 'u3', tier: 'B', quote: 'public tennis courts', courts: [{ name: 'Banchory Green', match: ['banchory'], book: 'walkin' }] }], MZ2 = () => ({ zone: 'PPRZ', scheme: 'MELTON' });
  const b = councilMatch([site('w1', 'Banchory Green Tennis Court')], B, { u3: 'public tennis courts: banchory green' }, MZ2)[0];
  T('B 档：区政府写「public」也认，标 B', b.status === 'match' && b.tier === 'B', b);
  T('B 档：原话里没 public → 不认', councilMatch([site('w1', 'Banchory')], [{ ...B[0], quote: 'tennis courts' }], { u3: 'tennis courts: banchory' }, MZ2)[0].status === 'page_no_free');
  T('A 档：原话只有 public 没有 free → 不认（没写 tier 就按 A）', councilMatch([site('w1', 'Banchory')], [{ ...B[0], tier: undefined }], { u3: 'public tennis courts: banchory' }, MZ2)[0].status === 'page_no_free');
  // 12-29 放宽：社区使用 + 无需预约 = B 档；两个缺一个都不算；A 档仍然只认 free
  T('B 档：原话写社区使用且无需预约 → 认', quoteOk('B', 'available for community use and no bookings are required'));
  T('B 档：只写社区使用 / 只写无需预约 → 不认', !quoteOk('B', 'available for community use') && !quoteOk('B', 'no bookings are required'));
  T('A 档：社区使用 + 无需预约但没写 free → 不认', !quoteOk('A', 'available for community use and no bookings are required'));
  const P = { ref: 'osm:way/1', lat: -37.8, lng: 145 }, V = { ref: 'vicmap:foi/1', lat: -37.8003, lng: 145.0002 }, far = { ref: 'vicmap:foi/2', lat: -37.81, lng: 145 }, park = { zone: 'PPRZ', scheme: 'KNOX' };
  T('交叉验证：OSM + Vicmap 80 米内 + 公园分区 → 高', crossCheck(P, [P], [V], park).level === 'high');
  T('交叉验证：只有 OSM（Vicmap 远）→ 中', crossCheck(P, [P], [far], park).level === 'mid' && !crossCheck(P, [P], [far], park).vicmap);
  T('交叉验证：两个位置来源但分区待人工 → 中', crossCheck(P, [P], [V], { zone: 'GRZ1', scheme: 'KNOX' }).level === 'mid');
  T('交叉验证：分区是学校 → 冲突', crossCheck(P, [P], [V], { zone: 'PUZ2', scheme: 'KNOX' }).level === 'conflict');
  T('交叉验证：Vicmap 来的点，80 米内有 OSM 球场也算一个来源', crossCheck(V, [P], [V], park).osm === true && crossCheck(V, [], [V], park).level === 'mid') }
T('生成器门槛：导入 12 处全核对、全对 → 放行', thr(() => gate(...mk(12, 0))) === null);
T('生成器门槛：40 个错 3 个（92.5%）→ 不出迁移', /准确率没过门槛/.test(thr(() => gate(...mk(40, 3)))));
T('生成器门槛：40 个错 2 个（95%）→ 放行', thr(() => gate(...mk(40, 2))) === null);
T('生成器门槛：OSM 线索（L）不算进导入名单', (() => { const [c, t] = mk(40, 0); c.items.push({ lat: -36, lng: 145, tier: 'L' }); t.items.push({ lat: -36, lng: 145, ok: false }); return thr(() => gate(c, t)) === null })());
// ⑥ 查全：答案集里核对过是免费公共场的点，不能悄悄漏掉（12-29 漏收 5 处：查全率写在报告里但没人处理）。
//    要么在收集器导入名单（A / B），要么在某个导入迁移里，要么在答案集条目上写 skip 原因。20270107 那批 12-22 已整批撤回，不算。
{ const read = f => JSON.parse(fs.readFileSync(new URL('../../server/seed/courts/' + f, import.meta.url), 'utf8')).items;
  const dir = new URL('../../server/migrations/', import.meta.url), listed = read('candidates.json').filter(x => x.tier === 'A' || x.tier === 'B');
  for (const f of fs.readdirSync(dir)) if (/_courts_/.test(f) && !f.startsWith('20270107_'))
    for (const m of fs.readFileSync(new URL(f, dir), 'utf8').matchAll(/"lat":(-?[\d.]+),"lng":(-?[\d.]+)/g)) listed.push({ lat: +m[1], lng: +m[2] });
  const lost = read('truth.json').filter(t => t.ok && !t.skip && !score(listed, [t]).found).map(t => t.name);
  T('查全：答案集里的免费公共场都已导入或写了 skip 原因', lost.length === 0, lost) }
console.log(`\ncourts_verify: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
