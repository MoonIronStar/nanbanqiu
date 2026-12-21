// 墨尔本免费公共网球场收集器（方案 handoff/public-courts-collector/方案.md）：OpenStreetMap → server/seed/courts/candidates.json + report.md
//   node server/seed/courts/collect.mjs              联网拉 Overpass（三个备用服务器），再整理；在 GitHub Actions 里跑（metrics.yml 的 courts 任务）
//   node server/seed/courts/collect.mjs --raw=x.json 不联网，用存下的 Overpass 结果重新整理（调规则用）
// 只写候选和报告，不碰数据库；入库由生成器出迁移、后台审核。坐标只来自 OSM（ODbL，© OpenStreetMap contributors）。
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { build } from '../../../tools/lib/courts.mjs'; import { CANONICAL_ORIGIN } from '../../site_route.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = path.join(ROOT, 'server/seed/courts');   // 和 ao2027/daily_sync 一样放在数据旁边（tools 脚本数有上限）
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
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

const WHY = { in_school: '在学校里', in_sports_centre: '在体育中心里', in_club: '在俱乐部里', in_private: '在私人场所里', access_private: '标了不对外', fee_yes: '标了收费',
  name_club: '名字是俱乐部', club_80m: '80 米内有俱乐部', venue_80m: '80 米内是已收录球场', is_wall: '是练习墙', out_of_city: '离墨尔本市中心超过 70 公里', not_in_park: '不在公园里', many_courts: '5 片以上、没标公开', osm_public: 'OSM 标了免费 / 公开', in_park: '在公园里' };
// HAN 12-21 举的 4 个例子：每次都要在报告里看到它们在哪一档
const EXAMPLES = [['Carlson Reserve', /carlson/i], ['Braybrook Park', /braybrook/i], ['Springlake Village Park', /springlake/i], ['Maidstone', /maidstone/i]];

export function report(list, prev, when) {
  const n = t => list.filter(x => x.tier === t).length, old = new Set(prev.map(x => x.ref)), now = new Set(list.map(x => x.ref));
  const add = list.filter(x => x.tier !== 'C' && !old.has(x.ref)), gone = prev.filter(x => x.tier !== 'C' && !now.has(x.ref));
  const why = {}; list.filter(x => x.tier === 'C').forEach(x => x.why.forEach(w => why[w] = (why[w] || 0) + 1));
  const ex = EXAMPLES.map(([t, re]) => { const h = list.filter(x => re.test(x.name || '') || re.test(x.park || ''));
    return `- ${t}：${h.length ? h.map(x => `${x.tier} 档 · ${x.name || '（无名）'} · ${x.attrs.courts} 片 · ${x.why.map(w => WHY[w] || w).join('、')}`).join('；') : '**没找到**'}` });
  const row = x => `| ${x.tier} | ${x.name || '（无名）'} | ${x.attrs.courts} | ${['fee', 'book', 'light', 'surface'].map(k => x.attrs[k] || '').join(' / ')} | ${x.lat}, ${x.lng} | ${x.ref} |`;
  return [`# 免费公共网球场候选（${when}，OpenStreetMap）`, '', `- 场地聚成 ${list.length} 个点：A 档 ${n('A')}、B 档 ${n('B')}（这两档会导入、进后台待审核），C 档 ${n('C')}（排除，只列原因）`,
    `- 和上次比：新增 ${add.length}、消失 ${gone.length}${gone.length ? '（消失的不会自动删，见下）' : ''}`, '', '## HAN 的 4 个例子', ...ex, '',
    '## C 档排除原因', ...Object.entries(why).sort((a, b) => b[1] - a[1]).map(([w, c]) => `- ${WHY[w] || w}：${c}`), '',
    ...(gone.length ? ['## 来源里消失的（不自动删）', ...gone.map(x => `- ${x.name || '（无名）'} ${x.ref}`), ''] : []),
    '## A / B 档清单', '| 档 | 名字 | 片 | 费用 / 预约 / 灯 / 地面 | 位置 | 来源 |', '|---|---|---|---|---|---|', ...list.filter(x => x.tier !== 'C').map(row), '',
    '位置信息 © OpenStreetMap contributors（ODbL）。'].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // 中文 / 空格路径也认（#1362）
  const raw = arg('raw') ? JSON.parse(fs.readFileSync(arg('raw'), 'utf8')) : await fetchOsm();
  if (arg('save')) fs.writeFileSync(arg('save'), JSON.stringify(raw));
  const list = build(raw.elements, venues()), cf = path.join(OUT, 'candidates.json');
  const prev = fs.existsSync(cf) ? JSON.parse(fs.readFileSync(cf, 'utf8')).items : [];
  const when = new Date().toLocaleDateString('sv', { timeZone: 'Australia/Melbourne' });
  fs.mkdirSync(OUT, { recursive: true });
  // 仓库里只存 A / B 档（会导入的）；C 档几千个只在报告里数原因，全量在 courts-raw/ 分支的原始 OSM 里能重算（--raw）
  fs.writeFileSync(cf, JSON.stringify({ _说明: '免费公共网球场候选 A / B 档（server/seed/courts/collect.mjs 生成，请勿手改）。位置 © OpenStreetMap contributors，ODbL。', osm_base: raw.osm3s?.timestamp_osm_base || null, items: list.filter(x => x.tier !== 'C') }, null, 1) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), report(list, prev, when) + '\n');
  console.log(`完成：${list.length} 个点（A ${list.filter(x => x.tier === 'A').length} · B ${list.filter(x => x.tier === 'B').length}）→ server/seed/courts/`);
}
