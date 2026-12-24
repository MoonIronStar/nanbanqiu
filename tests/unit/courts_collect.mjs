// 免费公共网球场收集器（tools/lib/courts.mjs + server/seed/courts/collect.mjs 的报告）：聚合、分档、字段映射、名字、报告。全是假数据，不联网。
import { build, cluster, classify, inside, km } from '../../tools/lib/courts.mjs';
import { report, query, tiles, split, foiItems } from '../../server/seed/courts/collect.mjs';
import { sqlOf } from '../../server/seed/courts/seed.mjs'; import fs from 'fs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
let id = 1;
// 以 (lat, lng) 为中心、半边长 d 度的方块（闭合）
const box = (lat, lng, d, tags, type = 'way') => { const g = [[-d, -d], [-d, d], [d, d], [d, -d], [-d, -d]].map(([a, b]) => ({ lat: lat + a, lon: lng + b }));
  return type === 'way' ? { type, id: id++, tags, geometry: g } : { type, id: id++, tags, members: [{ role: 'outer', geometry: g }, { role: 'inner', geometry: g }] } };
const P = (lat, lng, t = {}) => box(lat, lng, 0.0001, { leisure: 'pitch', sport: 'tennis', ...t });
const L = -37.8, G = 145.0;

// 点在多边形内 / 距离
T('点在方块内', inside({ lat: L, lng: G }, box(L, G, 0.001, {})));
T('点在方块外', !inside({ lat: L + 0.01, lng: G }, box(L, G, 0.001, {})));
T('关系只看外圈（内圈不挖洞）', inside({ lat: L, lng: G }, box(L, G, 0.001, {}, 'relation')));
T('1 度纬度 ≈ 111 公里', Math.abs(km({ lat: L, lng: G }, { lat: L + 1, lng: G }) - 111.2) < 0.5);

// 聚合：同一公园里 60 米内并排的 2 片 = 1 点 2 片；同公园 300 米外另一片 = 另一个点；公园外紧挨着的一片不并进来
const park = box(L, G, 0.005, { leisure: 'park', name: 'Carlson Reserve' });
const a1 = P(L, G), a2 = P(L, G + 0.0003), far = P(L + 0.003, G), out = P(L, G + 0.0052);
const cs = cluster([a1, a2, far, out], [park]);
T('聚成 3 个点', cs.length === 3, cs.length);
T('并排两片合一点', cs.some(c => c.pitches.length === 2 && c.park === park));
T('公园外那片单独成点', cs.some(c => c.pitches[0] === out && c.park === null));

// 分档
const one = (pitches, ctx = {}, parks = [park]) => classify(cluster(pitches, parks)[0], { areas: [...parks], ...ctx });
const b = one([P(L, G), P(L, G + 0.0003)]);
T('公园里 2 片、没有排除 → B 档', b.tier === 'B' && b.why[0] === 'in_park', b);
T('名字取公园名 + Tennis Courts', b.name === 'Carlson Reserve Tennis Courts', b.name);
T('片数 2', b.attrs.courts === 2);
T('没有依据的项留空（不写 fee / book / light / surface）', !('fee' in b.attrs) && !('book' in b.attrs) && !('light' in b.attrs) && !('surface' in b.attrs), b.attrs);
const a = one([P(L, G, { fee: 'no', lit: 'yes', surface: 'artificial_turf', reservation: 'no', name: 'Maidstone Free Public Tennis Court' })]);
T('标了 fee=no → A 档', a.tier === 'A' && a.why[0] === 'osm_public', a);
T('字段映射：免费 / 不用约 / 有灯 / 人造草', a.attrs.fee === 'free' && a.attrs.book === 'walkin' && a.attrs.light === 'yes' && a.attrs.surface === 'syn', a.attrs);
T('场地自己有名字就用自己的', a.name === 'Maidstone Free Public Tennis Court');
for (const j of ['Tennis Court 2', '#16', 'Tennis', 'Old Tennis Court', 'Courts']) T(`场地名「${j}」不当名字，用公园名`, one([P(L, G, { name: j })]).name === 'Carlson Reserve Tennis Court');
T('公园名里已有 Tennis Courts 就不再接', one([P(L, G)], {}, [box(L, G, 0.005, { leisure: 'park', name: 'Sandhurst Tennis Courts' })]).name === 'Sandhurst Tennis Courts');
T('地面取多数：2 硬地 1 红土 → hard', one([P(L, G, { surface: 'asphalt' }), P(L, G + 0.0003, { surface: 'concrete' }), P(L, G + 0.0006, { surface: 'clay' })]).attrs.surface === 'hard');
T('courts 标签按数算、封顶 20', one([P(L, G, { courts: '30', access: 'yes' })]).attrs.courts === 20);
T('名字超 60 字截断', one([P(L, G, { name: 'X'.repeat(80), access: 'public' })]).name.length === 60);
T('截断后不留空格', !/ $/.test(one([P(L, G)], {}, [box(L, G, 0.005, { leisure: 'park', name: 'Keilor Park Recreational Reserve and Botanic Gardens Tennis X' })]).name));
T('没公园、没名字 → 名字为空，不编', one([P(L, G, { access: 'yes' })], {}, []).name === null);
// 每种排除各一条
const C = (n, pitches, ctx, parks) => { const r = one(pitches, ctx, parks); T('C 档：' + n, r.tier === 'C' && r.why.length > 0, r) };
C('在学校里', [P(L, G)], { areas: [park, box(L, G, 0.001, { amenity: 'school' })] });
C('在体育馆（stadium）里', [P(L, G)], { areas: [park, box(L, G, 0.001, { leisure: 'stadium' })] });
C('在名叫 Tennis Centre 的体育中心里（收费中心）', [P(L, G)], { areas: [park, box(L, G, 0.001, { leisure: 'sports_centre', name: 'Clayton Tennis Centre' })] });
C('名字是练习墙（Hitup Wall）', [P(L, G, { name: 'Hitup Wall' })]);
C('离市中心超过 70 公里（Phillip Island 一带）', [P(-38.49, 145.27)], {}, [box(-38.49, 145.27, 0.005, { leisure: 'park' })]);

T('在没名字的体育中心（区政府 Recreation Reserve 常这么标）里 = 当公园、B 档', one([P(L, G)], { areas: [box(L, G, 0.001, { leisure: 'sports_centre' })] }, []).tier === 'B');
C('在俱乐部面里', [P(L, G)], { areas: [park, box(L, G, 0.001, { club: 'sport', name: 'Clayton Tennis Club' })] });
C('在酒店里', [P(L, G)], { areas: [park, box(L, G, 0.001, { tourism: 'hotel' })] });
C('场地 access=private', [P(L, G, { access: 'private' })]);
C('场地 access=members', [P(L, G, { access: 'members' })]);
C('标了收费 fee=yes', [P(L, G, { fee: 'yes' })]);
C('场地名字是俱乐部', [P(L, G, { name: 'Clayton Tennis Club' })]);
C('80 米内有俱乐部（点）', [P(L, G)], { areas: [park, { type: 'node', id: id++, lat: L + 0.0005, lon: G, tags: { club: 'sport', name: 'Clayton Lawn Tennis' } }] });
C('80 米内是 291 家里的球场', [P(L, G)], { venues: [{ name: 'Clayton TC', lat: L + 0.0005, lng: G }] });
C('不在公园里、也没标公开', [P(L, G)], {}, []);
C('5 片以上、没标公开（多半是俱乐部）', [0, 1, 2, 3, 4].map(i => P(L, G + i * 0.0003)));
T('俱乐部在 80 米外（这里 220 米）不受影响', one([P(L, G)], { areas: [park, { type: 'node', id: id++, lat: L + 0.002, lon: G, tags: { club: 'sport' } }] }).tier === 'B');
T('公园边上 20 米内也算在公园', one([P(L, G + 0.00515)], { areas: [park] }, []).tier === 'B');

// build：排序稳定、ref 取最小编号、只认 sport 含 tennis 的 pitch
const els = [park, P(L, G), P(L, G + 0.0003), P(L, G + 0.002, { sport: 'tennis;basketball' }), box(L, G + 0.0004, 0.0001, { leisure: 'pitch', sport: 'basketball' })];
const r1 = build(els), r2 = build([...els].reverse());
T('build 两次结果一样（顺序无关）', JSON.stringify(r1) === JSON.stringify(r2));
T('篮球场不算、tennis;basketball 算', r1.length === 2, r1.length);
T('ref = 成员里最小的编号，refs 全列', r1.every(x => x.ref === x.refs[0] && x.refs.every(f => /^osm:way\/\d+$/.test(f))));

// 报告
// 报告（12-22 起：A = 区政府确认导入，L = OSM 线索不导入）
const URL1 = 'https://www.monash.vic.gov.au/x';
const ca = { ...b, tier: 'A', why: ['council_free', URL1], attrs: { ...b.attrs, fee: 'free', book: 'walkin' } }, ma = { ...a, ref: 'osm:way/5', tier: 'L', why: ['osm_public', 'osm_lead'] };
const cm = [{ council: 'MONASH', url: URL1, name: 'Carlson Reserve', status: 'match', ref: ca.ref }, { council: 'KNOX', url: URL1, name: 'Boronia Park', status: 'not_in_osm' }];
const rep = report([ca, ma, { ...b, ref: 'osm:way/1', tier: 'C', why: ['in_school'] }], [{ ref: 'osm:way/999', tier: 'A', name: 'Old' }], '2026-12-22', null, cm);
T('报告：官方几处、导入几处、线索几处', /官方网写明免费的球场 2 处，对上 OSM 位置的 1 处/.test(rep.replace('官网', '官方网')) && /另有 1 处像公共场/.test(rep), rep.split('\n').slice(0, 5));
T('报告：4 个例子逐个列出，找不到写「没找到」', /Carlson Reserve：.*A 档/.test(rep) && /Maidstone：L 档/.test(rep) && /Braybrook Park：\*\*没找到\*\*/.test(rep));
T('报告：导入的每行带区政府页面', rep.includes(`| MONASH | Carlson Reserve | Carlson Reserve Tennis Courts | 2 | 不用约 |`) && rep.includes(URL1));
T('报告：没导入的官方球场写明原因（OSM 和 Vicmap 都没有）', /KNOX · Boronia Park：OSM 和 Vicmap 里都没找到/.test(rep));
T('报告：消失的列出来、不自动删', /导入名单里消失的/.test(rep) && /Old osm:way\/999/.test(rep));
T('报告：C 档原因用中文', /在学校里：1/.test(rep));
T('报告：没有答案集写明不出迁移', /还没有答案集.*不出导入迁移/.test(rep));
T('报告：注明 OSM 署名', /© OpenStreetMap contributors/.test(rep));
T('地图页署名：导入点里有 Vicmap 来源时，地图右下角要写 Vicmap（CC BY 4.0）', (() => { const c = JSON.parse(fs.readFileSync(new URL('../../server/seed/courts/candidates.json', import.meta.url), 'utf8'));
  const v = c.items.some(x => ['A', 'B'].includes(x.tier) && (x.refs || []).some(r => r.startsWith('vicmap:')));
  return !v || /addAttribution\('[^']*Vicmap © State of Victoria/.test(fs.readFileSync(new URL('../../src/shared/script/0620-地图_页面.js', import.meta.url), 'utf8')) })());
T('查询：按块的范围、带几何', /\(-38\.55,144\.4,-38\.2625,144\.775\)/.test(query(tiles()[0])) && /out body geom/.test(query(tiles()[0])), query(tiles()[0]).slice(0, 120));
T('失败的块切成 4 小块、正好盖满原块', JSON.stringify(split([0, 0, 2, 4])) === '[[0,0,1,2],[0,2,1,4],[1,0,2,2],[1,2,2,4]]', split([0, 0, 2, 4]));
T('切 16 块、拼起来正好盖满墨尔本范围', tiles().length === 16 && tiles()[15].join() === '-37.6875,145.525,-37.4,145.9', tiles()[15]);

// 仓库里的候选和导入迁移一致（生成器 --check 同款）：改了 candidates.json 忘了重新生成迁移 → 红；没过准确率门槛时没有迁移
{ const cf = new URL('../../server/seed/courts/candidates.json', import.meta.url), md = new URL('../../server/migrations/', import.meta.url);
  if (fs.existsSync(cf)) { const cand = JSON.parse(fs.readFileSync(cf, 'utf8')), day = cand.osm_base.slice(0, 10).replace(/-/g, ''), f = fs.readdirSync(md).find(x => x.endsWith(`_courts_council_${day}.sql`));
    T('候选里只有 A（区政府写明免费、导入）、B（区政府写明公共、费用留空、导入）和 L（OSM 线索）', cand.items.every(x => ['A', 'B', 'L'].includes(x.tier)) && cand.items.filter(x => x.tier === 'B').every(x => !x.attrs.fee));
    T('A 档每处都带区政府页面网址、标免费', cand.items.filter(x => x.tier === 'A').every(x => x.why[0] === 'council_free' && /^https:\/\/[a-z0-9.-]+\.vic\.gov\.au\//.test(x.why[1]) && x.attrs.fee === 'free'));
    // 12-22 起有准确率门槛：没过门槛就没有迁移（合法）；有迁移就必须和候选一致
    T('这份候选若有导入迁移，内容和候选一致', !f || fs.readFileSync(new URL(f, md), 'utf8') === sqlOf(cand, f.slice(0, 8)).sql, f) } }

// 二期：Vicmap 网球场面 → 候选（同一公园 60 米内并成一处、两种坐标轴序都认、俱乐部名字标出来、墨尔本 70 公里外不要）
{ const sqf = (x, y, p, ll = false) => ({ id: 'foi_polygon.' + p.ufi, properties: p, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + 0.0002, y], [x + 0.0002, y + 0.0002], [x, y + 0.0002], [x, y]].map(c => ll ? [c[1], c[0]] : c)] } });
  const fi = foiItems([sqf(144.7486, -37.8969, { ufi: 1, parent_name: 'JAMIESON WAY RESERVE' }), sqf(144.7489, -37.8969, { ufi: 2, parent_name: 'JAMIESON WAY RESERVE' }, true),
    sqf(145.03, -37.59, { ufi: 3, name: 'X TENNIS CLUB', parent_name: 'Y RESERVE' }), sqf(146.5, -38.2, { ufi: 4, parent_name: 'FAR RESERVE' })]);
  const j = fi.find(x => x.park === 'JAMIESON WAY RESERVE');
  T('Vicmap：同一公园两块并成一处、片数 2、坐标轴序反的也认', fi.length === 2 && j && j.attrs.courts === 2 && j.refs.join() === 'vicmap:foi/1,vicmap:foi/2' && Math.abs(j.lat + 37.8968) < 0.001, fi);
  T('Vicmap：名字带俱乐部 → 标 name_club（区政府匹配时排除）', fi.find(x => x.park === 'Y RESERVE').why[0] === 'name_club');
  T('Vicmap：墨尔本 70 公里外的不要', !fi.some(x => x.park === 'FAR RESERVE'));
  T('Vicmap：空 / 坏数据不抛错', foiItems(null).length === 0 && foiItems([{ geometry: null }]).length === 0) }

console.log(`\ncourts_collect: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
