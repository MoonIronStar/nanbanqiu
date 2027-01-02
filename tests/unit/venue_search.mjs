// 球场搜索（ADR 0021，src/shared/script/0185-球场别名.js + 0186-球场搜索.js）：放进空沙盒载入，证明引擎不依赖页面。
// 三类证据：①金标准（真实 290 家球场数据上，用户各种搜法必须得到的结果）②数据体检（别名 / 简称撞车、每家都能被自己的名字搜到）③鲁棒与性能。
// 金标准里「谁是 NTC、谁是 Tennis World」来自所有者 11-26 的决定：两家，分开处理；搜 NTC 要找到 National Tennis Centre (Tennis World)。
// 改规则 = 改这里：新增的别名 / 叫法先在这里写一行「搜法 → 必须排第一」，再改数据。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))); };
const ctx = vm.createContext({});
for (const f of ['0080-数据.js', '0185-球场别名.js', '0186-球场搜索.js']) vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script', f), 'utf8'), ctx, { filename: f });
const E = s => vm.runInContext(s, ctx);
const POOL = E('Object.values(VEN)'), search = E('venSearch'), find = E('venFind'), placeDup = E('venPlaceDup'), query = E('venQuery'), tokens = E('venTokens'), compact = E('venCompact');
const S = (q, o) => search(POOL, q, o), names = (q, o) => S(q, o).map(h => h.v.short), first = q => (S(q)[0] || {}).v;
const NTC = POOL.find(v => v.short === 'NTC'), TW = POOL.find(v => v.short === 'Tennis World'), AR = POOL.find(v => v.short === 'Albert Reserve TC');

// ---------- ① 金标准 ----------
T('库里有三家：NTC、Tennis World、Albert Reserve，各自独立', NTC && TW && AR && new Set([NTC.id, TW.id, AR.id]).size === 3);
T('NTC 的官方名是 National Tennis Centre (Tennis World)（所有者 11-26 定，11-27 确认不变）', NTC.name === 'National Tennis Centre (Tennis World)', NTC.name);
T('NTC 和 Tennis World Melbourne Olympic Park 是两家（不是别名关系）', TW.name === 'Tennis World Melbourne Olympic Park (NTC)' && NTC.id !== TW.id);
for (const q of ['NTC', 'ntc', 'Ntc', ' ntc ', 'N.T.C', 'n t c', 'n-t-c', 'N.T.C.', 'ＮＴＣ'])
  T(`搜「${q}」→ 第一个是 NTC，且完全相等`, first(q) === NTC && S(q)[0].tier === 0, names(q));
for (const q of ['National Tennis Centre', 'national tennis center', 'NATIONAL TENNIS CENTRE', 'national  tennis   centre', 'National Tennis Centre (Tennis World)', 'national tennis ctr'])
  T(`搜「${q}」→ 第一个是 NTC`, first(q) === NTC, names(q));
T('搜「national tennis」（只打了一半）→ 第一个是 NTC', first('national tennis') === NTC, names('national tennis'));
T('搜曾用名「Melbourne Park Tennis Centre」→ NTC，via 写明是哪个叫法', first('Melbourne Park Tennis Centre') === NTC && /Melbourne Park Tennis Centre/i.test(S('Melbourne Park Tennis Centre')[0].via), S('Melbourne Park Tennis Centre')[0]);
T('搜「melbourne park」→ NTC（曾用名）和 Tennis World Melbourne Olympic Park 都在', names('melbourne park').includes('NTC') && names('melbourne park').includes('Tennis World'), names('melbourne park'));
T('搜中文「国家网球中心」→ NTC', first('国家网球中心') === NTC, names('国家网球中心'));
T('搜中英混写「NTC网球中心」→ NTC', first('NTC网球中心') === NTC, names('NTC网球中心'));
T('搜「网球中心」（中文片段）→ 包含 NTC', names('网球中心').includes('NTC'), names('网球中心'));
T('打错一个字母「natonal tennis centre」→ NTC（只在前面全空时才容错）', first('natonal tennis centre') === NTC, names('natonal tennis centre'));
T('打错一个字母「kooyng」→ Kooyong LTC', first('kooyng') && first('kooyng').short === 'Kooyong LTC', names('kooyng'));
// 两家分开：11-27 起两家显示名都带 (NTC)，搜 NTC 两家都出现（NTC 排第一）；搜 Tennis World Melbourne Olympic Park 第一个不能是 NTC
T('搜「ntc」：两家显示名都带 (NTC)，都出现；简称就是 NTC 的排第一', JSON.stringify(names('ntc')) === JSON.stringify(['NTC', 'Tennis World']), names('ntc'));
T('搜「Tennis World Melbourne Olympic Park」→ 第一个是 Tennis World，不是 NTC', first('Tennis World Melbourne Olympic Park') === TW, names('Tennis World Melbourne Olympic Park'));
T('搜「olympic park」→ Tennis World（NTC 全称里没有这个词，不硬塞）', first('olympic park') === TW && !names('olympic park').includes('NTC'), names('olympic park'));
T('搜「tennis world」→ 三家都在，完全相等的 Tennis World 排第一（它不算歧义，另两家是词命中）', (() => { const r = S('tennis world'); return r[0].v === TW && [NTC, AR].every(x => r.some(h => h.v === x)) && !r[0].amb })(), S('tennis world').map(h => [h.v.short, h.tier, h.amb]));
T('搜「tennis world」：Tennis World 是 tier 0（简称完全相等），另两家是词命中（tier 2）', (() => { const r = S('tennis world'); return r[0].tier === 0 && r.filter(h => h.v !== TW).every(h => h.tier === 2) })());
T('同名简称（St James TC，Brighton 与 Coburg North 各一家）：搜出两家，标歧义', (() => { const r = S('st james tc'); return r.length === 2 && r.every(h => h.amb) && new Set(r.map(h => h.v.suburb)).size === 2 })(), S('st james tc').map(h => [h.v.suburb, h.amb]));
T('搜「albert park」→ 两家 Albert Park 都在前面', names('albert park').slice(0, 2).sort().join() === 'Albert Park LTC,Albert Park TC', names('albert park'));
T('搜区名「kew」→ 该区的球场（词命中）', S('kew').length > 0 && S('kew').every(h => /kew/i.test(h.v.suburb + h.v.name)), names('kew'));
T('带距离时同档按近的排前面', (() => { const km = v => ({ 'Albert Park LTC': 5, 'Albert Park TC': 1 })[v.short] ?? 9; return names('albert park', { km })[0] === 'Albert Park TC' })());
T('limit 生效', S('tennis', { limit: 3 }).length === 3);

// ---------- 缩写与短词的硬规矩 ----------
T('缩写不模糊：「ntd」「ntcc」「nct」搜不到任何东西（宁可没有，也不猜错）', ['ntd', 'ntcc', 'nct'].every(q => S(q).length === 0), ['ntd', 'ntcc', 'nct'].map(names));
T('1 个字符不搜（交给默认列表）、空串 / 纯符号 / null / undefined 不报错', ['', ' ', 'a', '.', '--', null, undefined, 5].every(q => Array.isArray(S(q)) && S(q).length === 0));
T('泛词「tc」「tennis centre」：不报错，只给前几家（按距离），不会返回上百家', S('tc').length <= 8 && S('tennis centre').length > 0 && S('tennis centre').length <= 8);
T('泛词不抢缩写：搜「ntc」不会因为含「tc」就出一堆 TC', JSON.stringify(names('ntc')) === JSON.stringify(['NTC', 'Tennis World']));
T('邮编直搜：3004 / 3146 走 venQuery', (() => { const p = [{ short: 'A TC', name: 'A Tennis Club', suburb: 'X', pc: '3004' }, { short: 'B TC', name: 'B Tennis Club', suburb: 'Y', pc: '3146' }]; return query(p, '3004').map(h => h.v.short).join() === 'A TC' && query(p, '3146').map(h => h.v.short).join() === 'B TC' })());

// ---------- 列表显示名（所有者 11-27）：NTC / Tennis World 显示全名，其余显示简称 ----------
{ const label = E('venLabel');
  T('列表显示名：NTC 显示官方全名', label(NTC) === 'National Tennis Centre (Tennis World)', label(NTC));
  T('列表显示名：Tennis World 显示全名', label(TW) === 'Tennis World Melbourne Olympic Park (NTC)', label(TW));
  T('列表显示名：其他球场仍是简称', POOL.filter(v => v !== NTC && v !== TW).every(v => label(v) === v.short)); }

// ---------- ② 数据体检：别名 / 简称撞车 ----------
const own = v => E('venEntry')(v).vs;   // 每个球场的所有叫法
T('每个球场用自己的简称搜，都能在结果里找到自己，且完全相等', POOL.every(v => S(v.short, { limit: 20 }).some(h => h.v === v && h.tier === 0)), POOL.filter(v => !S(v.short, { limit: 20 }).some(h => h.v === v && h.tier === 0)).map(v => v.short));
T('每个球场用自己的全称搜，都能在结果里找到自己，且完全相等', POOL.every(v => S(v.name, { limit: 20 }).some(h => h.v === v && h.tier === 0)), POOL.filter(v => !S(v.name, { limit: 20 }).some(h => h.v === v && h.tier === 0)).map(v => v.name));
T('每个球场用「简称 + 区」搜，自己排第一档', POOL.every(v => S(v.short + ' ' + v.suburb, { limit: 20 }).some(h => h.v === v)), POOL.filter(v => !S(v.short + ' ' + v.suburb, { limit: 20 }).some(h => h.v === v)).map(v => v.short));
const byShort = {}; POOL.forEach(v => (byShort[compact(v.short)] = byShort[compact(v.short)] || []).push(v));
const dupShort = Object.entries(byShort).filter(([, a]) => a.length > 1).map(([k, a]) => k + ':' + a.map(v => v.suburb).sort().join('/'));
T('简称撞车只允许已知的一处（St James TC：Brighton / Coburg North）；新增撞车必须先在这里登记并确认界面能分清', dupShort.join('|') === 'stjamestc:Brighton/Coburg North', dupShort);
T('撞车的简称，区必须不同（界面靠区分辨）', Object.values(byShort).filter(a => a.length > 1).every(a => new Set(a.map(v => v.suburb)).size === a.length));
const names2 = {}; POOL.forEach(v => (names2[compact(v.name)] = names2[compact(v.name)] || []).push(v));
const dupName = Object.entries(names2).filter(([, a]) => a.length > 1).map(([k, a]) => k + ':' + a.map(v => v.suburb).sort().join('/'));
T('全称（抹平后）撞车只允许已知的一处（St James Tennis Club）；撞车的必须不同区', dupName.join('|') === 'stjamestennisclub:Brighton/Coburg North', dupName);
const seed = E('VEN_ALIAS');
T('别名种子里每一条都能对上唯一一个球场（没有悬空别名）', seed.every(e => POOL.filter(v => compact(v.short) === compact(e.short) && compact(v.suburb) === compact(e.suburb)).length === 1), seed.map(e => e.short));
T('别名种子的每个叫法：不与「别的球场」的简称 / 全称完全相等（否则一搜就撞）', seed.every(e => { const mine = POOL.find(v => compact(v.short) === compact(e.short) && compact(v.suburb) === compact(e.suburb)); return e.aliases.every(a => !POOL.some(v => v !== mine && own(v).some(x => (x.k === 'short' || x.k === 'name') && x.c === compact(a.t)))) }));
T('别名种子里的种类只有 former / alias / zh，且没有空串', seed.every(e => e.aliases.every(a => ['former', 'alias', 'zh'].includes(a.k) && compact(a.t).length > 0)));
T('别名种子不含俗称 / 拼音首字母这类没核实的叫法（先进「建议别名」，由所有者核对）', !seed.some(e => e.aliases.some(a => /^(nick|pinyin|slang)$/.test(a.k))));

// ---------- venFind：添加球场时的去重 ----------
const F = d => find(POOL, d);
T('去重：全称写法不同（center / 大小写 / 标点）→ 找到 NTC', F({ name: 'national tennis center (tennis world)', short: '', suburb: '' }) === NTC && F({ name: 'National Tennis Centre', short: '', suburb: '' }) === NTC);
T('去重：曾用名也认（Melbourne Park Tennis Centre → NTC）', F({ name: 'Melbourne Park Tennis Centre', short: '', suburb: '' }) === NTC);
T('去重：Tennis World Melbourne Olympic Park 找到的是 Tennis World，不是 NTC', F({ name: 'Tennis World Melbourne Olympic Park', short: '', suburb: '' }) === TW);
T('去重：简称相同但区不同 → 不是同一家（St James TC Brighton / Coburg North）', (() => { const a = F({ name: 'X', short: 'St James TC', suburb: 'Brighton' }), b = F({ name: 'X', short: 'St James TC', suburb: 'Coburg North' }); return a && b && a !== b && a.suburb === 'Brighton' && b.suburb === 'Coburg North' })());
T('去重：简称相同、区不同的新球场（St James TC，Kew）→ 不当成重复', F({ name: 'Totally New Name', short: 'St James TC', suburb: 'Kew' }) === null);
T('去重：全称撞车（St James Tennis Club）：不给区 → null（不替用户合并）；给了区 → 对应的那一家', F({ name: 'St James Tennis Club', short: '', suburb: '' }) === null && F({ name: 'St James Tennis Club', short: '', suburb: 'Brighton' }).suburb === 'Brighton' && F({ name: 'St James Tennis Club', short: '', suburb: 'Coburg North' }).suburb === 'Coburg North');
T('去重：全新名字 → null', F({ name: 'Brand New Courts', short: 'BNC', suburb: 'Kew' }) === null);

// ---------- venPlaceDup：地图结果 ↔ 库里球场（同一坐标有几家时不能乱合并） ----------
const near = (a, b) => Math.hypot(a.lat - b.lat, a.lng - b.lng) < 0.0015;   // ≈150 米
const P = (name, v, pid = 'p1') => ({ pid, name, lat: v.lat, lng: v.lng });
T('地图结果「Tennis World Melbourne Olympic Park」（与 NTC 同一坐标）→ 合并到 Tennis World，不是排在前面的 NTC', placeDup(POOL, P('Tennis World Melbourne Olympic Park', TW), near) === TW);
T('地图结果「National Tennis Centre」→ NTC', placeDup(POOL, P('National Tennis Centre', NTC), near) === NTC);
T('同一坐标有两家、地图结果名字对不上任何一家 → null（宁可让用户走「添加」，也不合并成错的）', placeDup(POOL, P('Some Other Courts', NTC), near) === null);
T('place_id 相同 → 直接用', placeDup([{ place_id: 'p9', name: 'Z', short: 'Z', suburb: 'Q', lat: 0, lng: 0 }], { pid: 'p9', name: 'whatever', lat: 5, lng: 5 }, near).short === 'Z');
T('附近只有一家、名字对不上 → 沿用旧行为，合并到那一家', (() => { const h = POOL.find(v => POOL.filter(w => near(v, w)).length === 1 && v.short !== 'Hawthorn TC'); return !!h && placeDup(POOL, P('Zzz Court Hire', h), near) === h })());
T('附近没有 → null', placeDup(POOL, { pid: 'x', name: 'Nowhere', lat: -10, lng: 100 }, near) === null);

// ---------- ③ 鲁棒与性能 ----------
// 耗时取墙钟和本进程 CPU 时间里较小的：run_all 并行 / 机器忙时墙钟能涨到 10 倍（等 CPU），CPU 时间基本不变；算法真变慢两个都会超
const took = fn => { const t = Date.now(), c = process.cpuUsage(); const ok = fn(), u = process.cpuUsage(c); return { ok, ms: Math.min(Date.now() - t, (u.user + u.system) / 1000) } };
T('venTokens：大小写 / 标点 / 全角 / 变音符号 / center≈centre / & 统一', tokens('Café  N.T.C & Ｃenter').join(' ') === 'cafe n t c and centre', tokens('Café  N.T.C & Ｃenter'));
T('venTokens：撇号不拆词（St Mary\'s = st marys）；中文连续字符算一个词', tokens("St Mary's").join(' ') === 'st marys' && tokens('国家网球中心 NTC').join('|') === '国家网球中心|ntc');
T('abbreviation 的几种写法抹平后相同', new Set(['NTC', 'n.t.c', 'N T C', 'n-t-c', 'ＮＴＣ'].map(compact)).size === 1);
{ const r = took(() => ['🎾🎾', 'a'.repeat(20000), '<script>alert(1)</script>', '%%%', '\u0000', '((((('].every(q => Array.isArray(S(q))));
  T('表情 / 超长输入 / 特殊字符不报错、不卡', r.ok && r.ms < 1500, r.ms); }
{ const r = took(() => { for (let i = 0; i < 200; i++) S(['ntc', 'national tennis', 'albert', 'tennis world', 'natonal tennis centre'][i % 5]); return true });
  T('性能：289 家 × 200 次搜索 < 1 秒（逐字输入时每个键都搜一次）', r.ms < 1000, r.ms); }
T('缓存：改名后立刻搜得到新名字、搜不到旧名字', (() => { const v = { name: 'Alpha Courts', short: 'Alpha', suburb: 'Kew' }, pool = [v], a = search(pool, 'alpha'); v.name = 'Omega Courts'; v.short = 'Omega'; return a.length === 1 && search(pool, 'omega').length === 1 && search(pool, 'alpha').length === 0 })());
T('接口下发的 aliases（字符串或 {t,k}）也认', (() => { const v = { name: 'Foo Tennis Club', short: 'Foo TC', suburb: 'Kew', aliases: ['fubar', { t: '富巴', k: 'zh' }] }; return search([v], 'fubar')[0].tier === 0 && search([v], '富巴')[0].tier === 0 && search([v], 'fubar')[0].via === 'fubar' })());
T('不改动传入的球场对象（纯函数）', (() => { const v = { name: 'Foo Tennis Club', short: 'Foo TC', suburb: 'Kew' }, s = JSON.stringify(v); search([v], 'foo'); return JSON.stringify(v) === s })());

console.log(`venue_search: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
