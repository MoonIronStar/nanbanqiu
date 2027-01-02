// Club Social Night 规则（src/shared/script/0630，方案 §4）：放进空沙盒载入（证明不依赖页面、时钟和手机时区）。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const ctx = vm.createContext({ Map, Array, isFinite, Object, Date, Math, String }); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0630-社交夜_规则.js'), 'utf8') + ';Object.assign(this,{snCan,snAct,snPrices,snSite,snFixBody,snBadText,snPublicHoliday,snDotDay,snHoliday,SN_SCHOOL,SN_AFL,SN_FMT,snListed,snPickRows,snTags,snMin,snGroup,snWalkIn,snWord,snWord2,snEnd,snPhase,snTag,snShow,snPins,snFee,snKm,SN_KIND,SN_ACC,SN_VIS,SN_LEVEL,SN_AUD,SN_INC})', ctx);   // const 不挂到沙盒上，手动露出
const R = ctx, H = s => R.snMin(s), D = '2026-12-22', TM = '2026-12-23';
const it = (no, o) => ({ no, date: D, start: '19:30', end: '21:30', access: 'drop_in', visitors: 'yes', fresh: 'fresh', km: 2, venue: { id: 'v' + no }, ...o });
const M = it(1), P = it(2, { start: '19:00', end: null, km: 6 }), C = it(3, { access: 'booking', km: 22 }), A = it(4, { visitors: 'no', start: '17:30', end: '19:30', km: 18 });
const ALL = [M, P, C, A, it(5, { date: TM, start: '19:00', km: 24 }), it(6, { date: TM, start: '19:30', km: 9 })];
T('分钟：19:30 = 1170，乱写 = null', H('19:30') === 1170 && H('7pm') === null && H(null) === null);
T('分组：直接去 / 要报名 / 只给会员 / 可以先体验算直接去', R.snGroup(M) === 'go' && R.snGroup(C) === 'ask' && R.snGroup(A) === 'no' && R.snGroup(it(9, { visitors: 'trial' })) === 'go' && R.snGroup(it(9, { visitors: 'unknown' })) === 'no');
T('开始前不倒计时（和球友局一样只写时间）', R.snTag(P, H('18:00')) === '' && R.snTag(M, H('18:45')) === '' && R.snTag(M, H('17:30')) === '');
T('结束就消失：21:30 那一刻 Mentone 不列了', !R.snListed(M, D, H('21:30')) && R.snListed(M, D, H('21:29')));
T('没写结束：按开始后 2 小时算（19:00 开始，21:00 消失）', R.snPhase(P, H('20:59')) === 'live' && R.snPhase(P, H('21:00')) === 'over');
T('过午夜的活动：23:00–01:00，23:30 进行中', R.snPhase(it(9, { start: '23:00', end: '01:00' }), H('23:30')) === 'live');
T('过去日子的不列；明天的照列（不看现在几点）', !R.snListed(M, TM, H('18:00')) && R.snListed(it(5, { date: TM, start: '09:00' }), D, H('18:00')));
T('核对太旧（stale）的不列，aging 照列', !R.snListed(it(9, { fresh: 'stale' }), D, H('18:00')) && R.snListed(it(10, { fresh: 'aging' }), D, H('18:00')));
T('只给会员 / 能不能去没写 / 没写开始时间的不列；要报名的列', !R.snListed(A, D, H('12:00')) && !R.snListed(it(9, { visitors: 'unknown' }), D, H('12:00')) && !R.snListed(it(9, { start: null }), D, H('12:00')) && R.snListed(C, D, H('12:00')));
const O = x => ({ x, dist: x.km }), nos = l => l.map(o => o.x.no).join();
const BIG = [O(it(1, { km: 9 })), O(it(2, { km: 1, start: '20:00' })), O(it(3, { km: 2, access: 'booking', start: '18:00' })), O(it(4, { km: 3 })), O(it(5, { km: 4 })), O(it(6, { km: 30 }))];
const at = now => BIG.map(o => ({ ...o, c: { today: D, now: H(now) } }));
T('默认露出 2 场：最近的两场，画出来按时间排', (() => { const p = R.snPickRows(at('12:00')); return p.rows.length === 6 && nos(p.peek) === '3,2' })(), nos(R.snPickRows(at('12:00')).peek));
T('露出的优先没开始的，不够再补已开始的（仍按时间排）', nos(R.snPickRows(at('18:30')).peek) === '4,2' && nos(R.snPickRows(at('19:45')).peek) === '3,2', [nos(R.snPickRows(at('18:30')).peek), nos(R.snPickRows(at('19:45')).peek)]);
T('场次多时默认露最近的 2 场、下一步最近的 6 场，画出来仍按时间排（所有者 12-28：附近场次多像被淹没）', (() => { const big = [9, 1, 8, 7, 6, 5, 4, 3, 2].map((km, i) => O(it(i + 1, { km, start: (10 + i) + ':00', end: null }))), p = R.snPickRows(big);
  return nos(p.peek) === '2,9' && nos(p.near) === '2,5,6,7,8,9' && p.rows.length === 9 })(), R.snPickRows(BIG).peek);
T('只比一步多 1 场时直接露完（不出现「再看 1 场」）', R.snPickRows(BIG).near.length === 6 && R.snPickRows(BIG.concat(O(it(7, { km: 5 })))).near.length === 7);
T('总共不超过 3 场：全露，没有「另外」', R.snPickRows(BIG.slice(0, 3)).peek.length === 3);
T('组里全部按开始时间排；同一家两场各算一场', (() => { const p = R.snPickRows([O(it(7, { venue: { id: 'v1' }, start: '21:00' })), O(M)]); return p.rows.length === 2 && p.rows[1].x.no === 7 })());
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
T('能不能去那一句', R.snCan(M) === '能去，不用报名' && R.snCan(C) === '能去，要先订位' && R.snCan(A) === '只给会员' && R.snCan(it(9, { visitors: 'guest' })) === '要会员带着去' && R.snCan(it(9, { visitors: 'unknown' })) === '能不能去，官网没写');
const all = { join: 'j', site: 's' }, hol = { ...all, call: 't' };
T('主按钮穷举：只给会员 / 没写能不能去 = 不放；公共假期有电话 = 打电话；要订位 = 报名链接 → 官网 → 不放；直接去 = 不放；没有导航（12-23 所有者定）', R.snAct(M, all) === '' && R.snAct(M, hol) === 'call' && R.snAct(C, all) === 'join' && R.snAct(C, hol) === 'call' &&
  R.snAct(C, { site: 's' }) === 'site' && R.snAct(C, { nav: 'n' }) === '' && R.snAct(A, all) === '' && R.snAct(A, hol) === '' && R.snAct(it(9, { visitors: 'unknown' }), hol) === '');
const PP = x => JSON.stringify(R.snPrices(x));
T('价格两栏穷举：都有 / 只有一种 / 都没有 / 0 = 免费', PP({ fee_member: 5, fee_visitor: 10 }) === '[["会员","$5"],["非会员","$10"]]' && PP({ fee_visitor: 0 }) === '[["非会员","免费"]]' && PP({ fee_member: 0 }) === '[["会员","免费"]]' && PP({ fee_member: null, fee_visitor: '' }) === '[]' && PP({}) === '[]');
T('原网页链接：总会首页和短链不算，往后取；http 不算', R.snSite(['https://www.tennis.com.au/', 'https://tennis.com.au/sometc', 'http://a.org', 'https://a.org/x']) === 'https://a.org/x' && R.snSite(['https://www.tennis.com.au/clubs/x']) !== '' && R.snSite([null]) === '');
// 所有者 12-23：只写开始时间；能直接去不打标签、只标例外；费用没写 =「费用待定」；所有场次一个列表
T('开始后只说「已开始」，不写几点结束', R.snTag(M, H('19:45')) === '已开始' && R.snTag(P, H('19:45')) === '已开始');
T('标签只标例外', R.snTags(M).length === 0 && R.snTags(it(9, { visitors: 'trial' })).length === 0 && R.snTags(C).join() === '需预订' && R.snTags(A).join() === '限会员' && R.snTags(it(9, { access: 'weekly_signup' })).join() === '需报名' && R.snTags(it(9, { audience: ['women'] })).join() === '限女士');
// 假期（12-23 所有者：公共假期提醒电话确认）。2027 对 Business Victoria 公布的清单
const Y27 = ['01-01', '01-26', '03-08', '03-26', '03-27', '03-28', '03-29', '04-25', '06-14', '11-02', '12-25', '12-26', '12-27', '12-28'].map(d => '2027-' + d);
const got = []; for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 864e5) { const d = new Date(t).toISOString().slice(0, 10); if (R.snPublicHoliday(d)) got.push(d) }
T('2027 公共假期和官方清单一致（AFL 决赛前周五未公布，不猜）', got.join() === Y27.join());
T('补假：2026 节礼日逢周六 → 12-28；2028 元旦逢周六 → 1-3；国庆日逢周末只算周一', R.snPublicHoliday('2026-12-28') === '节礼日补假' && R.snPublicHoliday('2028-01-03') === '元旦补假' && R.snPublicHoliday('2030-01-28') === '澳洲国庆日' && R.snPublicHoliday('2030-01-26') === '');
T('公共假期撞上学校假期两个都带（所有者 12-27：12-28 节礼日补假那天学校假期提示没了）', R.snHoliday('2026-12-28').pub === '节礼日补假' && R.snHoliday('2026-12-28').school === '2027-01-27');
T('公共假期和学校假期分开带；学校假期首尾两天都算；平常日子没有', R.snHoliday('2026-12-25').pub === '圣诞节' && R.snHoliday('2027-01-27').school === '2027-01-27' && R.snHoliday('2026-12-30').school === '2027-01-27' && R.snHoliday('2027-01-28') === null && R.snHoliday('2027-01-26').pub === '澳洲国庆日' && R.snHoliday('2027-01-28') === null && R.snHoliday('2027-02-10') === null);
T('学校假期数据还够用 90 天以上（不够就照维州教育部学期表补 SN_SCHOOL）', Date.parse(R.SN_SCHOOL[R.SN_SCHOOL.length - 1][1]) > Date.now() + 90 * 864e5);
T('费用：$10 / 首次免费 / 免费 / 费用待定', R.snFee({ fee_visitor: 10 }) === '$10' && R.snFee({ first_free: true, fee_visitor: 10 }) === '首次免费' && R.snFee({ fee_visitor: 0 }) === '免费' && R.snFee({}) === '费用待定');
// 球友纠错：表单状态 → 请求体（方案 §5.3 映射表穷举）
const S = { no: 7, venue: { id: 'v1' }, access: 'booking', visitors: 'yes', fee_member: 5, fee_visitor: 10, times: [{ repeat: 'weekly', dow: [3], start: '19:00', end: '21:00', valid_from: '2026-10-01' }] };
const F0 = { time: null, when: '', place: '', fee_member: '', fee_visitor: '', join: '', stop: '', stopDate: '', note: '', confirmed: false }, B = (f, s = S) => R.snFixBody({ ...F0, ...f }, s), J = JSON.stringify;
T('纠错：没有任何改动 = 不发（含和原值一样的费用、同一类的参加方式、原样的时间）', B({}) === null && B({ fee_visitor: '10' }) === null && B({ join: 'ask' }) === null && B({ time: { dow: 3, start: '19:00', end: '21:00' } }) === null && B({ confirmed: true }) === null);
T('纠错：改费用 = update，只带改了的字段；超出 0–500 不带', J(B({ fee_visitor: '12', fee_member: '' })) === J({ venue_id: 'v1', target: 'session', session_no: 7, op: 'update', changes: { fee_visitor: 12 }, evidence: { kind: 'other' } }) && B({ fee_member: '501' }) === null && B({ fee_member: '0' }).changes.fee_member === 0);
T('纠错：改参加方式；确认过 = club_confirmed；订位等细类型没点就不覆盖', J(B({ join: 'go', confirmed: true }).changes) === J({ access: 'drop_in', visitors: 'yes' }) && B({ join: 'go', confirmed: true }).evidence.kind === 'club_confirmed' && J(B({ join: 'members' }).changes) === J({ access: 'members', visitors: 'no' }) && !('access' in B({ fee_visitor: '12' }).changes));
T('纠错：单条每周规则改时间 = 结构化，原样带 valid_from', J(B({ time: { dow: '4', start: '18:30', end: '' } }).changes.times) === J([{ repeat: 'weekly', dow: [4], start: '18:30', end: null, valid_from: '2026-10-01' }]));
const two = { ...S, times: [...S.times, ...S.times] };
T('纠错：复杂时间、地点、停这一次、补充文字 = flag，拼成一段备注', J(B({ when: '单周周三', place: '后面两片场', stop: 'once', stopDate: '2026-12-30', note: ' 走侧门 ' }, two)) === J({ venue_id: 'v1', target: 'session', session_no: 7, op: 'flag', evidence: { kind: 'other', note: '地点：后面两片场｜时间：单周周三｜停办：停这次 2026-12-30｜补充：走侧门' } }));
T('纠错：改字段又写了字 = update，字进备注；以后都不办 = close 只带补充', B({ fee_visitor: '12', note: '门口贴的' }).evidence.note === '补充：门口贴的' && B({ stop: 'forever', note: '关门了', fee_visitor: '12' }).op === 'close' && !B({ stop: 'forever', fee_visitor: '12' }).changes && B({ stop: 'forever', note: '关门了' }).evidence.note === '关门了');
T('纠错：网址、手机号、邮箱当场提醒', R.snBadText('看 www.a.com') !== '' && R.snBadText('打 0412 345 678') !== '' && R.snBadText('a@b.io') !== '' && R.snBadText('138-0013-8000') !== '' && R.snBadText('周三 19:00–21:00，2026-12-30') === '' && R.snBadText('座机 03 9123 4567') === '');
T('日期条浅点：公共假期当天没确认的场次不点亮，确认改时间 / 加场才算', R.snDotDay([{ x: it(1) }]) && !R.snDotDay([{ x: it(1, { date: '2026-12-25' }) }]) && R.snDotDay([{ x: it(1, { date: '2026-12-25', change: 'extra' }) }]) && !R.snDotDay([]));
// 后台「俱乐部资料该复核」：接口给的每个字段组都有中文名；位置给地图链接（20270309）
{ const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
  const js = rd('src/admin/script/0328-真数据_俱乐部活动核对.js'), part = js.slice(js.indexOf('const SVR_GRP='), js.indexOf('async function svrInfoCheck'));
  const grps = JSON.parse(/!(\['website'[^\]]*\])\.includes\(b\.grp\)/.exec(rd('server/admin/api.mjs'))[1].replace(/'/g, '"'));
  const fields = grps.map(grp => ({ grp, value: grp === 'geo' ? '-37.810000,145.010000' : grp === 'website' ? 'https://a.example/' : '6', checked_at: null }));
  const html = new Function('SVR', 'esc', part + ';return svrInfo(true)')({ health: { info_due: { total: 1, items: [{ venue_id: 'v', name: 'A', fields }] } } }, x => String(x).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`));
  T('资料复核：六个字段组都有名字，位置是地图链接', grps.length === 6 && !html.includes('undefined') && html.includes('位置：<a href="https://www.google.com/maps?q=-37.810000%2C145.010000"') && html.includes('场地数：6'), html); }

console.log(`\nsocial_rules: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
