// Club Social Night 规则（src/shared/script/0630，方案 §4）：放进空沙盒载入（证明不依赖页面、时钟和手机时区）。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const ctx = vm.createContext({ Map, Array, isFinite, Object, Date, Math, String }); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0630-社交夜_规则.js'), 'utf8') + ';Object.assign(this,{snCleanMine,snCan,snAct,SN_FMT,snListed,snPick,snTags,snMin,snGroup,snWalkIn,snWord,snWord2,snEnd,snPhase,snTag,snLeft,snShow,snPins,snFee,snKm,SN_KIND,SN_ACC,SN_VIS,SN_LEVEL,SN_AUD,SN_INC})', ctx);   // const 不挂到沙盒上，手动露出
const R = ctx, H = s => R.snMin(s), D = '2026-12-22', TM = '2026-12-23';
const it = (no, o) => ({ no, date: D, start: '19:30', end: '21:30', access: 'drop_in', visitors: 'yes', fresh: 'fresh', km: 2, venue: { id: 'v' + no }, ...o });
const M = it(1), P = it(2, { start: '19:00', end: null, km: 6 }), C = it(3, { access: 'booking', km: 22 }), A = it(4, { visitors: 'no', start: '17:30', end: '19:30', km: 18 });
const ALL = [M, P, C, A, it(5, { date: TM, start: '19:00', km: 24 }), it(6, { date: TM, start: '19:30', km: 9 })];
T('分钟：19:30 = 1170，乱写 = null', H('19:30') === 1170 && H('7pm') === null && H(null) === null);
T('分组：直接去 / 要报名 / 只给会员 / 可以先体验算直接去', R.snGroup(M) === 'go' && R.snGroup(C) === 'ask' && R.snGroup(A) === 'no' && R.snGroup(it(9, { visitors: 'trial' })) === 'go' && R.snGroup(it(9, { visitors: 'unknown' })) === 'no');
T('标签：差 60 分钟 = 1 小时，差 90 = 1.5 小时，差 45 = 45 分钟，差 2 小时不标',
  R.snTag(P, H('18:00')) === '1 小时后开始' && R.snTag(M, H('18:00')) === '1.5 小时后开始' && R.snTag(M, H('18:45')) === '45 分钟后开始' && R.snTag(M, H('17:30')) === '');
T('结束就消失：21:30 那一刻 Mentone 不列了', !R.snListed(M, D, H('21:30')) && R.snListed(M, D, H('21:29')));
T('没写结束：按开始后 2 小时算（19:00 开始，21:00 消失）', R.snPhase(P, H('20:59')) === 'live' && R.snPhase(P, H('21:00')) === 'over');
T('过午夜的活动：23:00–01:00，23:30 进行中', R.snPhase(it(9, { start: '23:00', end: '01:00' }), H('23:30')) === 'live');
T('过去日子的不列；明天的照列（不看现在几点）', !R.snListed(M, TM, H('18:00')) && R.snListed(it(5, { date: TM, start: '09:00' }), D, H('18:00')));
T('核对太旧（stale）的不列，aging 照列', !R.snListed(it(9, { fresh: 'stale' }), D, H('18:00')) && R.snListed(it(10, { fresh: 'aging' }), D, H('18:00')));
T('只给会员 / 能不能去没写 / 没写开始时间的不列；要报名的列', !R.snListed(A, D, H('12:00')) && !R.snListed(it(9, { visitors: 'unknown' }), D, H('12:00')) && !R.snListed(it(9, { start: null }), D, H('12:00')) && R.snListed(C, D, H('12:00')));
const O = (x, fav = false) => ({ x, fav, dist: x.km }), nos = l => l.map(o => o.x.no).join();
const BIG = [O(it(1, { km: 9 })), O(it(2, { km: 1, start: '20:00' })), O(it(3, { km: 2, access: 'booking', start: '18:00' })), O(it(4, { km: 3 })), O(it(5, { km: 4 })), O(it(6, { km: 30 }), true)];
T('一个时段：收藏的排最前；能直接去、近的先露 3 家（按时间排），其余折叠', (() => { const p = R.snPick(BIG, false); return nos(p.top) === '6' && nos(p.show) === '4,5,2' && nos(p.rest) === '3,1' && p.more === 2 })(), R.snPick(BIG, false));
T('开着球局筛选：俱乐部全折叠（收藏的仍露出）', (() => { const p = R.snPick(BIG, true); return nos(p.top) === '6' && p.show.length === 0 && p.more === 5 })());
T('同一家两场算一家', (() => { const p = R.snPick([O(M), O(it(7, { venue: { id: 'v1' }, start: '21:00' }))], false); return p.show.length === 2 && p.more === 0 })());
T('有下午 5 点前开始的说「今天」，都在晚上说「今晚」', R.snWord([it(9, { start: '09:00' })]) === '今天' && R.snWord([M, P]) === '今晚');
const pins = R.snPins([M, it(7, { venue: { id: 'v1' }, start: '21:00' }), C]);
T('图钉：同一家两场合成一个，写最早时间；有能直接去的就是绿色', pins.length === 2 && pins[0].xs.length === 2 && pins[0].start === '19:30' && pins[0].go === true && pins[1].go === false);
T('没写开始时间：说「今天 / 明天」，不说晚上；空列表仍是今晚', R.snWord([it(8, { start: null })]) === '今天' && R.snWord2([it(8, { start: null })]) === '明天' && R.snWord([]) === '今晚' && R.snWord([M, it(8, { start: null })]) === '今晚');
T('明天 / 明晚：下午 5 点前开始写明天', R.snWord2([it(1, { start: '09:00' })]) === '明天' && R.snWord2([M]) === '明晚');
T('图钉：能直接去但没写开始时间的不算绿（和列表「能直接去」同一条规则）', R.snPins([it(8, { start: null })])[0].go === false);
// 词表对库：venue_sessions 每个检查约束里的值，前台都有一句话（库里加值、前台没跟上 → 红）
const sch0 = fs.readFileSync(path.join(DIR, 'server/migrations/20261229_venue_social.sql'), 'utf8'), sch = sch0.slice(sch0.search(/create table[^\n]*venue_sessions\b/));
const vals = col => { const m = new RegExp('\\n\\s*' + col + '\\s[^\\n]*check \\(' + col + ' (?:in|<@ array)\\s*[\\[(]([^\\])]*)').exec(sch); return m ? [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : null; };
for (const [col, map] of [['kind', R.SN_KIND], ['access', R.SN_ACC], ['visitors', R.SN_VIS], ['level_band', R.SN_LEVEL], ['audience', R.SN_AUD], ['includes', R.SN_INC], ['format', R.SN_FMT]]) {
  const v = vals(col); T('词表齐全：' + col, v && v.length > 1 && v.every(k => k in map), { col, v, have: Object.keys(map) });
}
T('距离：0.4 → 1 公里内，2.14 → 2.1 公里，24.6 → 25 公里，没有 → 空', R.snKm(0.4) === '1 公里内' && R.snKm(2.14) === '2.1 公里' && R.snKm(24.6) === '25 公里' && R.snKm(null) === '');
const Mi = o => ({ name: 'A', start: '19:30', end: '21:30', wd: '周二', fixed: true, ...o });
T('本机记录：坏形状、坏键、没收藏的丢掉', JSON.stringify(Object.keys(R.snCleanMine({ 1: Mi(), x: Mi(), 2: null, 3: Mi({ fixed: false }), 4: Mi({ start: 'x' }) }))) === '["1","4"]' && JSON.stringify(R.snCleanMine('x')) === '{}');
T('能不能去那一句', R.snCan(M) === '能去，不用报名' && R.snCan(C) === '能去，要先订位' && R.snCan(A) === '只给会员' && R.snCan(it(9, { visitors: 'guest' })) === '要会员带着去' && R.snCan(it(9, { visitors: 'unknown' })) === '能不能去，官网没写');
const all = { nav: 'n', join: 'j', site: 's' };
T('主按钮：能直接去 = 导航；要先订位 = 报名链接 → 官网 → 导航；只给会员 = 官网 → 不放；不发邮件（12-23 所有者定）', R.snAct(M, all) === 'nav' && R.snAct(C, all) === 'join' && R.snAct(C, { ...all, join: '' }) === 'site' &&
  R.snAct(C, { nav: 'n' }) === 'nav' && R.snAct(A, all) === 'site' && R.snAct(A, { nav: 'n', join: 'j' }) === '' && R.snAct(C, { mail: 'm', nav: 'n' }) === 'nav');
// 所有者 12-23：只写开始时间；能直接去不打标签、只标例外；费用没写 =「费用待定」；所有场次一个列表
T('详情倒计时：几小时几分都说，开始后「已开始」', R.snLeft(M, H('18:00')) === '还有 1 小时 30 分钟开始' && R.snLeft(M, H('19:00')) === '还有 30 分钟开始' && R.snLeft(M, H('17:30')) === '还有 2 小时开始' && R.snLeft(M, H('19:45')) === '已开始');
T('开始后只说「已开始」，不写几点结束', R.snTag(M, H('19:45')) === '已开始' && R.snTag(P, H('19:45')) === '已开始');
T('标签只标例外', R.snTags(M).length === 0 && R.snTags(it(9, { visitors: 'trial' })).length === 0 && R.snTags(C).join() === '需预订' && R.snTags(A).join() === '限会员' && R.snTags(it(9, { access: 'weekly_signup' })).join() === '需报名' && R.snTags(it(9, { audience: ['women'] })).join() === '限女士');
T('费用：$10 / 首次免费 / 免费 / 费用待定', R.snFee({ fee_visitor: 10 }) === '$10' && R.snFee({ first_free: true, fee_visitor: 10 }) === '首次免费' && R.snFee({ fee_visitor: 0 }) === '免费' && R.snFee({}) === '费用待定');
console.log(`\nsocial_rules: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
