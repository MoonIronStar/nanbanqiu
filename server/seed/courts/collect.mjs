// 墨尔本免费公共网球场收集器（方案 handoff/public-courts-collector/方案.md）：OpenStreetMap → server/seed/courts/candidates.json + report.md
//   node server/seed/courts/collect.mjs              联网拉 Overpass（三个备用服务器），再整理；在 GitHub Actions 里跑（metrics.yml 的 courts 任务）
//   node server/seed/courts/collect.mjs --raw=x.json 用存下的 Overpass 结果重新整理（调规则用）；加 --no-net 连区政府页面和州政府分区也不查（全部不导入）
// 只写候选和报告，不碰数据库；入库由生成器出迁移、后台审核。坐标只来自 OSM（ODbL，© OpenStreetMap contributors）。
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { build, km, MELB } from '../../../tools/lib/courts.mjs'; import { zoneOfFeatures, score, GATE, judgedNeed, councilMatch, hits, pageText, crossCheck } from '../../../tools/lib/courts_verify.mjs'; import { CANONICAL_ORIGIN } from '../../site_route.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = path.join(ROOT, 'server/seed/courts');   // 和 ao2027/daily_sync 一样放在数据旁边（tools 脚本数有上限）
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3), flag = k => process.argv.includes('--' + k);
const BB = [-38.55, 144.4, -37.4, 145.9];
const ENC = ['["leisure"~"^(park|recreation_ground|garden|common|village_green|sports_centre|stadium|resort|marina)$"]', '["landuse"="recreation_ground"]',
  '["amenity"~"^(school|college|university|kindergarten|social_facility|hospital|prison)$"]', '["tourism"]', '["club"]', '["access"~"^(private|members|customers|no)$"]'];
export const query = bb => `[out:json][timeout:300];nwr["leisure"="pitch"]["sport"~"tennis"](${bb.join(',')})->.p;(node(w.p);node.p;)->.n;.n is_in->.a;`
  + `(${ENC.map(f => `way(pivot.a)${f};rel(pivot.a)${f};`).join('')})->.enc;`
  + `(nwr(around.p:150)["club"="sport"];nwr(around.p:150)["name"~"tennis club|lawn tennis",i];nwr(around.p:20)["leisure"~"^(park|recreation_ground)$"];)->.nb;`
  + `(.p;.enc;.nb;);out body geom qt;`;   // geom 要配 body（tags 档不带几何）
// 整个墨尔本一次查太重（12-21 试跑：一台 5 分钟没回、一台直接拒）→ 切成 4×4 小块逐块查，每块轮流试几台服务器、失败歇一会儿再来；按 type/id 去重合并
export const tiles = (n = 4) => { const out = [], dl = (BB[2] - BB[0]) / n, dg = (BB[3] - BB[1]) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push([BB[0] + i * dl, BB[1] + j * dg, BB[0] + (i + 1) * dl, BB[1] + (j + 1) * dg].map(x => +x.toFixed(4))); return out };
// 12-21 第三次试跑：kumi 自己的库坏了，overpass-api.de 和 mail.ru 时不时满载 → 只留这两台；一块连着两轮失败就切成 4 小块再查（最多切两层），最后一层再多等几轮
const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const split = bb => { const [a, b, c, d] = bb, m = +((a + c) / 2).toFixed(5), n = +((b + d) / 2).toFixed(5); return [[a, b, m, n], [a, n, m, d], [m, b, c, n], [m, n, c, d]] };
async function ask(h, q) {
  const r = await fetch(h, { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(280000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': `nanbanqiu-courts/1.0 (+${CANONICAL_ORIGIN})` } });
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch (_) { }
  if (r.ok && j && Array.isArray(j.elements) && !/error/i.test(j.remark || '')) return j;   // 空块（海里）也算成功
  throw new Error('HTTP ' + r.status + ' ' + (j ? j.remark || '' : t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)));
}
async function tile(bb, name, depth = 0) {
  const rounds = depth < 2 ? 2 : 5;
  for (let round = 0; round < rounds; round++) for (const h of HOSTS) {
    try { const j = await ask(h, query(bb)); console.log(`${name} ${h.split('/')[2]}：${j.elements.length} 条`); return [j] }
    catch (e) { console.log(`${name} ${h.split('/')[2]} 失败：${e.message.slice(0, 120)}`); await sleep(Math.min(240000, 20000 * 2 ** round)) }
  }
  if (depth >= 2) throw new Error(`${name} 切到最小还是没成功`);
  const out = []; for (const [i, s] of split(bb).entries()) out.push(...await tile(s, `${name}.${i + 1}`, depth + 1)); return out;
}
async function fetchOsm() {
  const seen = new Map(); let base = null;
  for (const [k, bb] of tiles().entries()) {
    for (const got of await tile(bb, `块 ${k + 1}/16`)) { got.elements.forEach(e => seen.set(e.type + '/' + e.id, e)); base = base || got.osm3s?.timestamp_osm_base }
    await sleep(2000);
  }
  return { osm3s: { timestamp_osm_base: base }, elements: [...seen.values()] };
}
// 291 家球场（俱乐部 / 收费中心）：80 米内有就不算免费公共场
const venues = () => { const ctx = vm.createContext({ Set, Object, Math, Array, Map });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/shared/script/0080-数据.js'), 'utf8') + '\n;globalThis.__v=VEN', ctx);
  return Object.values(ctx.__v).map(v => ({ name: v.name, lat: v.lat, lng: v.lng })) };

// 用地核验：Vicmap 规划分区（州政府开放数据，CC BY 4.0，© State of Victoria）。每个 A / B 档点查一次所在分区；取不到 = 待人工，不当作过
const WFS = 'https://opendata.maps.vic.gov.au/geoserver/wfs'; let ZTYPE = null, ZKEYS = null;
async function zoneType() {
  if (ZTYPE) return ZTYPE; const t = await (await fetch(WFS + '?service=WFS&version=1.1.0&request=GetCapabilities', { signal: AbortSignal.timeout(60000) })).text();
  const names = [...t.matchAll(/<Name>([^<]*plan_zone[^<]*)<\/Name>/gi)].map(x => x[1]); ZTYPE = names.find(n => /plan_zone$/i.test(n)) || names[0];
  if (!ZTYPE) throw new Error('Vicmap 服务里没找到规划分区图层'); console.log('Vicmap 分区图层：', ZTYPE); return ZTYPE;
}
export async function zoneAt(lat, lng) {
  try { await zoneType() } catch (e) { console.log('  分区服务打不开：', e.message); return null }   // 查不到分区 = 对不上区政府 = 不导入
  const d = 0.0003, u = `${WFS}?service=WFS&version=1.0.0&request=GetFeature&typeName=${encodeURIComponent(await zoneType())}&outputFormat=application/json&srsName=EPSG:4326&bbox=${lng - d},${lat - d},${lng + d},${lat + d},EPSG:4326`;
  for (let i = 0; i < 3; i++) {
    try { const j = await (await fetch(u, { signal: AbortSignal.timeout(60000) })).json(); if (!ZKEYS && j.features?.[0]) console.log('分区字段：', ZKEYS = Object.keys(j.features[0].properties || {}).join(','));
      return zoneOfFeatures(lat, lng, j.features || []) } catch (e) { console.log('  分区查询失败，重试：', e.message); await sleep(5000 * (i + 1)) }
  }
  return null;
}
// 区政府页面：取文字（失败 = null，那个区的球场这次不导入）
export async function pageAt(url) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': `nanbanqiu-courts/1.0 (+${CANONICAL_ORIGIN})`, Accept: 'text/html' } });
      if (r.ok) return pageText(await r.text()); console.log('  页面', r.status, url) } catch (e) { console.log('  页面打不开，重试：', url, e.message) }
    await sleep(5000 * (i + 1));
  }
  return null;
}
// 二期：Vicmap Features of Interest 网球场面（州政府，CC BY 4.0，和规划分区同一服务）——OSM 里没找到区政府写明免费的球场时，按公园名再找一次（方案_二期.md §3）
//   字段 name / parent_name（公园名）；没有免费、片数字段。同一公园 60 米内的几块面并成一处。坐标轴序两种都认（纬度是负数）
export function foiItems(feats) {
  const pts = (feats || []).map(f => { const g = f.geometry, ring = g?.type === 'Polygon' ? g.coordinates[0] : g?.type === 'MultiPolygon' ? g.coordinates[0]?.[0] : null;
    if (!ring?.length) return null; const a = ring.reduce((t, c) => t + c[0], 0) / ring.length, b = ring.reduce((t, c) => t + c[1], 0) / ring.length, p = f.properties || {};
    return { id: String(p.ufi ?? p.pfi ?? f.id), name: p.name || null, park: p.parent_name || null, lat: a < 0 ? a : b, lng: a < 0 ? b : a } }).filter(x => x && km(x, MELB) <= MELB.km);
  const used = new Set(), out = [];
  for (const x of pts) { if (used.has(x)) continue; const g = pts.filter(y => !used.has(y) && (y.park || '') === (x.park || '') && km(x, y) < 0.06); g.forEach(y => used.add(y));
    const refs = g.map(y => 'vicmap:foi/' + y.id).sort(), names = g.map(y => y.name || '').join(' ');
    out.push({ ref: refs[0], refs, name: g.find(y => y.name)?.name || null, park: x.park, lat: +(g.reduce((t, y) => t + y.lat, 0) / g.length).toFixed(6),
      lng: +(g.reduce((t, y) => t + y.lng, 0) / g.length).toFixed(6), tier: 'B', why: /club/i.test(names) ? ['name_club'] : ['vicmap'], attrs: { courts: g.length } }) }
  return out;
}
async function foiTennis() {
  const u = `${WFS}?service=WFS&version=1.0.0&request=GetFeature&typeName=open-data-platform:foi_polygon&outputFormat=application/json&srsName=EPSG:4326&CQL_FILTER=${encodeURIComponent("feature_subtype='tennis court'")}`;
  for (let i = 0; i < 3; i++) { try { const j = await (await fetch(u, { signal: AbortSignal.timeout(120000) })).json(); const it = foiItems(j.features); console.log(`Vicmap 网球场面：${(j.features || []).length} 块 → 墨尔本 ${it.length} 处`); return it }
    catch (e) { console.log('  Vicmap 网球场面取不到，重试：', e.message); await sleep(5000 * (i + 1)) } }
  return [];   // 取不到 = 只用 OSM（OSM 里没有的这次不导入）
}
const WHY = { in_school: '在学校里', in_sports_centre: '在体育中心里', in_club: '在俱乐部里', in_private: '在私人场所里', access_private: '标了不对外', fee_yes: '标了收费',
  name_club: '名字是俱乐部', club_80m: '80 米内有俱乐部', venue_80m: '80 米内是已收录球场', is_wall: '是练习墙', zone_park: '州政府分区是公园用地', zone_school: '州政府分区是学校', zone_private_use: '州政府分区是商业 / 工业 / 特殊用途', zone_residential: '州政府分区是住宅区（待人工）', zone_other_public_or_new: '州政府分区是新区或其他公共用地（待人工）', zone_rural_or_other: '州政府分区是乡村或其他（待人工）', zone_unknown: '没查到州政府分区（待人工）', out_of_metro: '不在墨尔本都市区 31 个区政府里', out_of_city: '离墨尔本市中心超过 70 公里', not_in_park: '不在公园里', many_courts: '5 片以上、没标公开', osm_public: 'OSM 标了免费 / 公开', in_park: '在公园里', council_free: '区政府官网写明免费 / 公共使用', osm_lead: 'OSM 线索（区政府没写明免费，不导入）', vicmap: 'Vicmap 网球场面', council_closed: '区政府写明已拆 / 停用 / 收费（排除名单）', council_public: '区政府写明公共球场（没写免费，费用留空）' };
// HAN 12-21 举的 4 个例子：每次都要在报告里看到它们在哪一档
const EXAMPLES = [['Carlson Reserve', /carlson/i], ['Braybrook Park', /braybrook/i], ['Springlake Village Park', /springlake/i], ['Maidstone', /maidstone/i]];

const ST = { page_down: '区政府页面打不开', page_no_free: '页面上找不到免费字样了', gone_from_page: '名字不在页面上了', not_in_osm: 'OSM 和 Vicmap 里都没找到（要人工补位置）',
  osm_excluded: 'OSM 里找到的是俱乐部 / 私人 / 收费 / 已收录的', zone_reject: '州政府分区是学校 / 商业', ambiguous: '同一区里对上不止一处，不猜', hold: '要人工', count_mismatch: '片数和区政府写的对不上（旁边是俱乐部场，不猜）', manual_stale: '人工证据超过 180 天没复核（重新核对原话后改 checked）' };
export function report(list, prev, when, sc = null, cm = []) {
  const IMP = x => x.tier === 'A' || x.tier === 'B', n = t => list.filter(x => x.tier === t).length, old = new Set(prev.filter(IMP).map(x => x.ref)), now = new Set(list.filter(IMP).map(x => x.ref));
  const add = list.filter(x => IMP(x) && !old.has(x.ref)), gone = prev.filter(x => IMP(x) && !now.has(x.ref));
  const tally = t => { const w = {}; list.filter(x => x.tier === t).forEach(x => x.why.forEach(k => w[k] = (w[k] || 0) + 1)); return Object.entries(w).sort((a, b) => b[1] - a[1]).map(([k, c]) => `- ${WHY[k] || k}：${c}`) };
  const pct = v => v == null ? '—' : (v * 100).toFixed(1) + '%', need = judgedNeed(n('A') + n('B'));
  const gate = !sc ? ['- 还没有答案集（server/seed/courts/truth.json），**不出导入迁移**'] : [`- 答案集里核对过的导入点 ${sc.judged} 个，其中真是免费公共场 ${sc.good} 个：**准确率 ${pct(sc.precision)}**（门槛 ${GATE.precision * 100}%、至少核对 ${need} 个）`,
    `- 答案集里的免费公共场 ${sc.positives} 处，导入名单找到 ${sc.found} 处：查全率 ${pct(sc.recall)}`, `- 结论：${need > 0 && sc.judged >= need && sc.precision >= GATE.precision ? '**过门槛，可以出导入迁移**' : '**没过门槛，不出导入迁移**'}`,
    ...sc.wrong.map(t => `- 判错：${t.name || ''}（${t.lat}, ${t.lng}）${t.note || ''}`)];
  const ex = EXAMPLES.map(([t, re]) => { const h = list.filter(x => re.test(x.name || '') || re.test(x.park || ''));
    return `- ${t}：${h.length ? h.map(x => `${x.tier} 档 · ${x.name || '（无名）'} · ${x.attrs.courts} 片 · ${x.why.map(w => WHY[w] || w).join('、')}`).join('；') : '**没找到**'}` });
  const byRef = new Map(list.map(x => [x.ref, x])), row = x => `| ${x.tier} | ${x.name || '（无名）'} | ${x.attrs.courts} | ${['fee', 'book', 'light', 'surface'].map(k => x.attrs[k] || '').join(' / ')} | ${x.lat}, ${x.lng} | ${x.ref} |`;
  const okRow = m => { const x = byRef.get(m.ref); return `| ${m.council} | ${m.name} | ${x.name || '（无名）'} | ${x.attrs.courts} | ${x.attrs.book === 'book' ? '要在区政府系统免费预约' : '不用约'} | ${x.lat}, ${x.lng} | ${m.url} |` };
  const miss = cm.filter(m => m.status !== 'match');
  return [`# 免费公共网球场（${when}：区政府官方名单 × OpenStreetMap 位置）`, '',
    `- 区政府官网写明免费的球场 ${cm.length} 处，对上 OSM 位置的 ${n('A')} 处（A 档，会导入、进后台待审核）；没对上 ${miss.length} 处（不导入，见下）`,
    ...(n('B') ? [`- 另有区政府只写「公共球场」的 ${n('B')} 处（B 档，导入、费用留空）`] : []),
    `- OSM 里另有 ${n('L')} 处像公共场、但区政府没写明免费（线索，不导入）；${n('C')} 处排除`,
    `- 和上次比：导入名单新增 ${add.length}、消失 ${gone.length}${gone.length ? '（消失的不会自动删，见下）' : ''}`, '', '## HAN 的 4 个例子', ...ex, '',
    '## 准确率（自动核验）', ...gate, '', '## 会导入：区政府确认 + OSM 位置', '| 区 | 官方名字 | OSM 名字 | 片 | 预约 | 位置 | 区政府页面 |', '|---|---|---|---|---|---|---|', ...cm.filter(m => m.status === 'match').map(okRow), '',
    '## 交叉验证（每处几个独立来源对得上）', '高 = 区政府 + OSM + Vicmap 三个来源都在 80 米内、州政府分区是公园；中 = 区政府 + 一个位置来源；卫星图审核时人工看', '| 区 | 名字 | 档 | OSM | Vicmap | 分区 | 把握 |', '|---|---|---|---|---|---|---|',
    ...list.filter(x => x.check).map(x => `| ${x.council} | ${x.name || '（无名）'} | ${x.tier} | ${x.check.osm ? '✓' : '—'} | ${x.check.vicmap ? '✓' : '—'} | ${{ pass: '公园', manual: '待人工', reject: '✗' }[x.check.zone] || '—'} | ${{ high: '高', mid: '中', low: '低', conflict: '冲突' }[x.check.level]} |`), '',
    '## 区政府有、这次没导入', ...miss.map(m => `- ${m.council} · ${m.name}：${ST[m.status] || m.status}${m.note ? '（' + m.note + '）' : ''}`), '',
    ...(gone.length ? ['## 导入名单里消失的（不自动删）', ...gone.map(x => `- ${x.name || '（无名）'} ${x.ref}`), ''] : []),
    '## C 档排除原因', ...tally('C'), '', '## OSM 线索（不导入，以后区政府确认了再说）', '| 档 | 名字 | 片 | 费用 / 预约 / 灯 / 地面 | 位置 | 来源 |', '|---|---|---|---|---|---|', ...list.filter(x => x.tier === 'L').map(row), '',
    '位置信息 © OpenStreetMap contributors（ODbL）、Vicmap Features of Interest © State of Victoria（CC BY 4.0）；规划分区 © State of Victoria（CC BY 4.0）；免费与否以各区政府官网为准。'].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // 中文 / 空格路径也认（#1362）
  const raw = arg('raw') ? JSON.parse(fs.readFileSync(arg('raw'), 'utf8')) : await fetchOsm();
  if (arg('save')) fs.writeFileSync(arg('save'), JSON.stringify(raw));
  const list = build(raw.elements, venues()), cf = path.join(OUT, 'candidates.json'), tf = path.join(OUT, 'truth.json');
  // 区政府官方名单：抓页面 → 名字和免费字样还在 → 在同一区（州政府分区的区政府名）里对上唯一一处 OSM 点 → A 档导入；其余像公共场的 → L（线索，不导入）
  const src = JSON.parse(fs.readFileSync(path.join(OUT, 'council_sources.json'), 'utf8')).sources, pages = {}, zones = new Map();
  for (const u of [...new Set(src.filter(s => s.verify !== 'manual').map(s => s.url))]) pages[u] = flag('no-net') ? null : await pageAt(u);   // 人工证据不抓（PDF / Actions 打不开）
  const alt = flag('no-net') ? [] : await foiTennis(), all = [...list, ...alt];
  for (const x of new Set(src.flatMap(s => s.courts.flatMap(ct => hits(all, ct))))) zones.set(x.ref, flag('no-net') ? null : await zoneAt(x.lat, x.lng));
  const today = new Date().toLocaleDateString('sv', { timeZone: 'Australia/Melbourne' });
  const cm = councilMatch(list, src, pages, x => zones.get(x.ref), { alt, today }), byRef = new Map(all.map(x => [x.ref, x]));
  // 排除名单（区政府写明已拆 / 停用 / 收费）：OSM 线索里也划掉
  for (const ex of JSON.parse(fs.readFileSync(path.join(OUT, 'council_sources.json'), 'utf8')).exclude || []) for (const x of hits(list, ex)) { x.tier = 'C'; x.why = [...x.why, 'council_closed'] }
  for (const x of list) if (x.tier !== 'C') { x.tier = 'L'; x.why = [...x.why, 'osm_lead'] }
  for (const m of cm.filter(m => m.status === 'match')) { const x = byRef.get(m.ref), n = m.courts || x.attrs.courts;
    if (m.from === 'vicmap') { x.name = (m.name + (/tennis/i.test(m.name) ? '' : n > 1 ? ' Tennis Courts' : ' Tennis Court')).slice(0, 60); list.push(x) }   // Vicmap 名字是全大写公园名，用区政府的名字
    if (m.free_courts) x.name = `${m.name}（${m.free_courts} 号场免费）`.slice(0, 60);   // 和俱乐部共用：名字写明哪几号场，到场认场号
    const ck = crossCheck(x, list.filter(y => y.ref.startsWith('osm:')), alt, zones.get(x.ref));   // 交叉验证：几个独立来源对得上
    Object.assign(x, { tier: m.tier, why: [m.tier === 'B' ? 'council_public' : 'council_free', m.url, ...(m.manual ? ['manual:' + m.manual] : []), 'check:' + ck.level], zone: zones.get(x.ref) || null, council: m.council, official: m.name, check: ck });
    const { fee: _f, ...rest } = x.attrs; x.attrs = { ...rest, ...(m.tier === 'A' ? { fee: 'free' } : {}), book: m.book, ...(m.courts ? { courts: m.courts } : {}), ...(m.light ? { light: m.light } : {}) } }
  const truth = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')).items : null, sc = truth && score(list.filter(x => x.tier === 'A' || x.tier === 'B'), truth);
  const prev = fs.existsSync(cf) ? JSON.parse(fs.readFileSync(cf, 'utf8')).items : [];
  const when = new Date().toLocaleDateString('sv', { timeZone: 'Australia/Melbourne' });
  fs.mkdirSync(OUT, { recursive: true });
  // 仓库里只存 A（导入）和 L（线索）；C 档几千个只在报告里数原因，全量在 courts-raw/ 分支的原始 OSM 里能重算（--raw）
  fs.writeFileSync(cf, JSON.stringify({ _说明: '免费公共网球场：A = 区政府官网写明免费、对上 OSM 位置（导入）；L = OSM 线索（不导入）（server/seed/courts/collect.mjs 生成，请勿手改）。位置 © OpenStreetMap contributors，ODbL。', osm_base: raw.osm3s?.timestamp_osm_base || null, items: list.filter(x => x.tier !== 'C') }, null, 1) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), report(list, prev, when, sc, cm) + '\n');
  console.log(`完成：${list.length} 个点（区政府确认导入 ${list.filter(x => x.tier === 'A').length}/${cm.length} · 线索 ${list.filter(x => x.tier === 'L').length}）${sc ? ` 准确率 ${sc.precision == null ? "—" : (sc.precision * 100).toFixed(1) + "%"}（核对过 ${sc.judged} 个）` : ''} → server/seed/courts/`);
}
