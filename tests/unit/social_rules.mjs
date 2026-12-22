// Club Social Night 规则（src/shared/script/0630，方案 §4）：放进空沙盒载入（证明不依赖页面、时钟和手机时区）。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const ctx = vm.createContext({ Map, Array, isFinite, Object, Date, Math, String }); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0630-社交夜_规则.js'), 'utf8') + ';Object.assign(this,{snCleanMine,snGone,snAsk,snFixed,snDays,snTags,snMin,snGroup,snWalkIn,snClubs,snWord,snWord2,snEnd,snPhase,snTag,snLeft,snShow,snSplit,snEntry,snNext,snPins,snFee,snKm,SN_KIND,SN_ACC,SN_VIS,SN_LEVEL,SN_AUD,SN_INC})', ctx);   // const 不挂到沙盒上，手动露出
const R = ctx, H = s => R.snMin(s), D = '2026-12-22', TM = '2026-12-23';
const it = (no, o) => ({ no, date: D, start: '19:30', end: '21:30', access: 'drop_in', visitors: 'yes', fresh: 'fresh', km: 2, venue: { id: 'v' + no }, ...o });
const M = it(1), P = it(2, { start: '19:00', end: null, km: 6 }), C = it(3, { access: 'booking', km: 22 }), A = it(4, { visitors: 'no', start: '17:30', end: '19:30', km: 18 });
const ALL = [M, P, C, A, it(5, { date: TM, start: '19:00', km: 24 }), it(6, { date: TM, start: '19:30', km: 9 })];
T('分钟：19:30 = 1170，乱写 = null', H('19:30') === 1170 && H('7pm') === null && H(null) === null);
T('分组：直接去 / 要报名 / 只给会员 / 可以先体验算直接去', R.snGroup(M) === 'go' && R.snGroup(C) === 'ask' && R.snGroup(A) === 'no' && R.snGroup(it(9, { visitors: 'trial' })) === 'go' && R.snGroup(it(9, { visitors: 'unknown' })) === 'no');
T('傍晚 6 点：两家能直接去，19:00 的排前面', JSON.stringify(R.snSplit(ALL, D, H('18:00')).go.map(x => x.no)) === '[2,1]');
T('傍晚 6 点：要报名 / 只给会员的另列，按开始时间排', JSON.stringify(R.snSplit(ALL, D, H('18:00')).rest.map(x => x.no)) === '[4,3]');
T('标签：差 60 分钟 = 1 小时，差 90 = 1.5 小时，差 45 = 45 分钟，差 2 小时不标',
  R.snTag(P, H('18:00')) === '1 小时后开始' && R.snTag(M, H('18:00')) === '1.5 小时后开始' && R.snTag(M, H('18:45')) === '45 分钟后开始' && R.snTag(M, H('17:30')) === '');
T('结束就消失：21:30 那一刻 Mentone 不列了', !R.snSplit(ALL, D, H('21:30')).go.some(x => x.no === 1) && R.snSplit(ALL, D, H('21:29')).go.some(x => x.no === 1));
T('没写结束：按开始后 2 小时算（19:00 开始，21:00 消失）', R.snPhase(P, H('20:59')) === 'live' && R.snPhase(P, H('21:00')) === 'over');
T('过午夜的活动：23:00–01:00，23:30 进行中', R.snPhase(it(9, { start: '23:00', end: '01:00' }), H('23:30')) === 'live');
T('不是今天的不列（明天的、昨天的）', R.snSplit(ALL, D, H('18:00')).go.every(x => x.date === D) && R.snSplit(ALL, TM, H('18:00')).go.length === 2);
T('核对太旧（stale）的不列，aging 照列', R.snSplit([it(9, { fresh: 'stale' }), it(10, { fresh: 'aging' })], D, H('18:00')).go.map(x => x.no).join() === '10');
T('同一时间按距离排', R.snSplit([it(9, { km: 9 }), it(10, { km: 1 }), it(11, { km: null })], D, H('18:00')).go.map(x => x.no).join() === '10,9,11');
T('入口：傍晚 6 点 = 「今晚 19:00 起」', JSON.stringify(R.snEntry(ALL, D, H('18:00'))) === JSON.stringify({ n: 2, sessions: 2, text: '今晚 19:00 起' }));
T('入口：有一家开始了 = 「已开始」', R.snEntry(ALL, D, H('19:45')).text === '今晚 · 已开始');
T('入口：今晚都结束了 / 只有要报名的 / 没数据 → 不出', R.snEntry(ALL, D, H('22:30')) === null && R.snEntry([C, A], D, H('18:00')) === null && R.snEntry(null, D, 0) === null);
T('入口和页面同数：每个时刻 n = 页面能直接去的家数', ['17:00', '18:00', '19:15', '20:00', '21:10'].every(t => { const e = R.snEntry(ALL, D, H(t)), g = R.snSplit(ALL, D, H(t)).go; return g.length ? e.n === R.snClubs(g) && e.sessions === g.length : e === null; }));
T('同一家同一晚两场算一家', R.snEntry([M, it(8, { venue: { id: 'v1' }, start: '21:00', end: '22:00' })], D, H('18:00')).text === '今晚 19:30 起');
T('有下午 5 点前开始的说「今天」，都在晚上说「今晚」', R.snWord([it(9, { start: '09:00' })]) === '今天' && R.snWord([M, P]) === '今晚' && R.snEntry([it(9, { start: '09:00', end: '11:00' })], D, H('07:30')).text === '今天 09:00 起');
T('下一场：明天能直接去的前两家，按时间', R.snNext(ALL, TM).map(x => x.no).join() === '5,6' && R.snNext([], TM).length === 0);
const pins = R.snPins([M, it(7, { venue: { id: 'v1' }, start: '21:00' }), C]);
T('图钉：同一家两场合成一个，写最早时间；有能直接去的就是绿色', pins.length === 2 && pins[0].xs.length === 2 && pins[0].start === '19:30' && pins[0].go === true && pins[1].go === false);
T('没写开始时间：说「今天 / 明天」，不说晚上；空列表仍是今晚', R.snWord([it(8, { start: null })]) === '今天' && R.snWord2([it(8, { start: null })]) === '明天' && R.snWord([]) === '今晚' && R.snWord([M, it(8, { start: null })]) === '今晚');
T('明天 / 明晚：下午 5 点前开始写明天', R.snWord2([it(1, { start: '09:00' })]) === '明天' && R.snWord2([M]) === '明晚');
T('图钉：能直接去但没写开始时间的不算绿（和列表「能直接去」同一条规则）', R.snPins([it(8, { start: null })])[0].go === false);
// 词表对库：venue_sessions 每个检查约束里的值，前台都有一句话（库里加值、前台没跟上 → 红）
const sch0 = fs.readFileSync(path.join(DIR, 'server/migrations/20261229_venue_social.sql'), 'utf8'), sch = sch0.slice(sch0.search(/create table[^\n]*venue_sessions\b/));
const vals = col => { const m = new RegExp('\\n\\s*' + col + '\\s[^\\n]*check \\(' + col + ' (?:in|<@ array)\\s*[\\[(]([^\\])]*)').exec(sch); return m ? [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : null; };
for (const [col, map] of [['kind', R.SN_KIND], ['access', R.SN_ACC], ['visitors', R.SN_VIS], ['level_band', R.SN_LEVEL], ['audience', R.SN_AUD], ['includes', R.SN_INC]]) {
  const v = vals(col); T('词表齐全：' + col, v && v.length > 1 && v.every(k => k in map), { col, v, have: Object.keys(map) });
}
T('距离：0.4 → 1 公里内，2.14 → 2.1 公里，24.6 → 25 公里，没有 → 空', R.snKm(0.4) === '1 公里内' && R.snKm(2.14) === '2.1 公里' && R.snKm(24.6) === '25 公里' && R.snKm(null) === '');
const Mi = o => ({ name: 'A', start: '19:30', end: '21:30', wd: '周二', go: D, fixed: false, ...o });
T('本机记录：坏形状、坏键、空记录丢掉', JSON.stringify(Object.keys(R.snCleanMine({ 1: Mi(), x: Mi(), 2: null, 3: Mi({ go: 'x' }), 4: Mi({ go: null, fixed: true }) }))) === '["1","4"]' && JSON.stringify(R.snCleanMine('x')) === '{}');
T('问一句：今天那场结束了才问；没写开始时间的第二天再问', R.snAsk({ 1: Mi() }, D, H('21:29')) === null && R.snAsk({ 1: Mi() }, D, H('21:30')).no === 1 && R.snAsk({ 1: Mi({ start: null, end: null }) }, D, H('23:59')) === null && R.snAsk({ 1: Mi({ start: null }) }, TM, 0).no === 1);
T('问一句：固定场不问、超过 14 天不问、最早的先问', R.snAsk({ 1: Mi({ fixed: true }) }, TM, 0) === null && R.snAsk({ 1: Mi({ go: '2026-12-01' }) }, D, 0) === null && R.snAsk({ 2: Mi({ go: '2026-12-21' }), 1: Mi({ go: '2026-12-20' }) }, D, 0).no === 1);
T('固定场：配上最近一场，今晚结束了跳到下一场，列表没有 = null', (() => { const xs = [it(1), it(1, { date: '2026-12-29' })], m = { 1: Mi({ fixed: true, go: null }), 9: Mi({ fixed: true, go: null }) };
  const a = R.snFixed(m, xs, D, H('18:00')), b = R.snFixed(m, xs, D, H('22:00')); return a[0].next.date === D && b[0].next.date === '2026-12-29' && a[1].no === 9 && a[1].next === null; })());
// 所有者 12-23：只写开始时间；能直接去不打标签、只标例外；费用没写 =「费用待定」；所有场次一个列表
T('详情倒计时：几小时几分都说，开始后「已开始」', R.snLeft(M, H('18:00')) === '还有 1 小时 30 分钟开始' && R.snLeft(M, H('19:00')) === '还有 30 分钟开始' && R.snLeft(M, H('17:30')) === '还有 2 小时开始' && R.snLeft(M, H('19:45')) === '已开始');
T('开始后只说「已开始」，不写几点结束', R.snTag(M, H('19:45')) === '已开始' && R.snTag(P, H('19:45')) === '已开始');
T('没写开始时间：不计入口、列表里不出现', R.snEntry([it(9, { start: null })], D, H('20:30')) === null && R.snDays([it(9, { start: null })], D, H('18:00')).length === 0);
T('标签只标例外', R.snTags(M).length === 0 && R.snTags(it(9, { visitors: 'trial' })).length === 0 && R.snTags(C).join() === '需预订' && R.snTags(A).join() === '限会员' && R.snTags(it(9, { access: 'weekly_signup' })).join() === '需报名' && R.snTags(it(9, { audience: ['women'] })).join() === '限女士');
T('费用：$10 / 首次免费 / 免费 / 费用待定', R.snFee({ fee_visitor: 10 }) === '$10' && R.snFee({ first_free: true, fee_visitor: 10 }) === '首次免费' && R.snFee({ fee_visitor: 0 }) === '免费' && R.snFee({}) === '费用待定');
T('一个列表按天分组：要报名、只给会员的也在里面，结束的不在', JSON.stringify(R.snDays(ALL, D, H('21:00')).map(d => [d.date, d.xs.map(x => x.no)])) === JSON.stringify([[D, [1, 3]], [TM, [5, 6]]]));
T('只给会员的排当天最后', R.snDays(ALL, D, H('18:00'))[0].xs.map(x => x.no).join() === '2,1,3,4');
console.log(`\nsocial_rules: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
