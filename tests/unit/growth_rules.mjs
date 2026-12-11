// 我的网球手帐规则（#992，ADR 0025 D9，src/shared/script/0505-手帐_规则.js）：放进空沙盒载入（证明不依赖页面），含跨年、空、一条、5000 条性能。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const ctx = vm.createContext({ Date, String, Math, Object, Set, Array, JSON }); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0505-手帐_规则.js'), 'utf8') + ';this.R={grScoreRes,grAutoSkill,grBestStreak,grCurStreak,grDaysAgo,grGreetHour,grGreetLine,grFixDue,grPickCard,grPending,grMoments,grFriends,grTopFriends,grFirstMeet,grYearReview,grYears,grInRange,grHours,grTopOf,grAssessPair,grSkillNotes,grPlaces,grDefYear}', ctx);
const R = ctx.R; let seq = 0;
const L = (played_on, x = {}) => ({ id: 'L' + String(++seq).padStart(5, '0'), played_on, kind: 'play', fmt: 'single', place: null, partners: [], opponents: [], notes: [], dur_h: null, ...x });
const N = (kind, body, x = {}) => ({ id: 'N' + (++seq), kind, skill: null, body, asked_on: null, insights: [], ...x });
const TODAY = '2026-12-09';

// —— 比分 → 输赢
T('比分：盘多者赢', R.grScoreRes('6:4 3:6 10:8') === 'win' && R.grScoreRes('4-6 2-6') === 'lose' && R.grScoreRes('6：3') === 'win');
T('比分：平 / 看不出 → null', R.grScoreRes('6:4 4:6') === null && R.grScoreRes('打得不错') === null && R.grScoreRes('') === null && R.grScoreRes(null) === null);
// —— 自动标分项：最先出现的技能词
T('自动标分项：取最先出现的技能词', R.grAutoSkill('今天反手好，正手一般') === 'backhand' && R.grAutoSkill('发球抛球偏后') === 'serve' && R.grAutoSkill('脚步慢') === 'footwork' && R.grAutoSkill('心态稳') === 'mental');
T('自动标分项：没有技能词 → 空', R.grAutoSkill('早点到场热身') === '' && R.grAutoSkill('') === '');
// —— 日期运算不吃手机时区（字符串 + UTC）
T('几天前：跨月跨年', R.grDaysAgo('2026-11-30', '2026-12-01') === 1 && R.grDaysAgo('2025-12-31', '2026-01-01') === 1 && R.grDaysAgo(TODAY, TODAY) === 0);
// —— 连续在打
const wk = ['2026-11-16', '2026-11-24', '2026-12-01', '2026-12-08'].map(d => L(d));   // 连续 4 周（周一起算）
T('最长连续周数', R.grBestStreak(wk) === 4 && R.grBestStreak([]) === 0 && R.grBestStreak([L('2026-01-01')]) === 1);
T('当前连续：本周有 → 算到本周', R.grCurStreak(wk, TODAY) === 4);
T('当前连续：本周没打从上周算；断了一周 → 0', R.grCurStreak(wk.slice(0, 3), TODAY) === 3 && R.grCurStreak(wk.slice(0, 2), TODAY) === 0);
T('跨年连续周', R.grBestStreak([L('2025-12-29'), L('2026-01-05')]) === 2);
// —— 问候：不带数字
T('问候：空 / 今天 / 昨天 / 平常', R.grGreetLine([], TODAY).k === 'empty' && R.grGreetLine([L(TODAY)], TODAY).k === 'today' && R.grGreetLine([L('2026-12-08')], TODAY).k === 'yday' && R.grGreetLine([L('2026-12-01')], TODAY).k === 'day');
T('问候不带数字', ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'].every(d => !/\d/.test(R.grGreetLine([L('2026-11-01')], d).t)) && !/\d/.test(R.grGreetLine([], TODAY).t));
T('时段问候', R.grGreetHour(3) === '夜深了' && R.grGreetHour(8) === '早上好' && R.grGreetHour(12) === '中午好' && R.grGreetHour(15) === '下午好' && R.grGreetHour(20) === '晚上好');
// —— 回访与顶部卡
const f30 = L('2026-11-09', { notes: [N('fix', '抛球偏后'), N('good', '正手稳')] }), f60 = L('2026-10-10', { notes: [N('fix', '上网慢')] }), f10 = L('2026-11-29', { notes: [N('fix', '太近不问')] }), f200 = L('2026-05-01', { notes: [N('fix', '太久不问')] });
T('回访：只问 21–120 天的想改进，旧的在前', JSON.stringify(R.grFixDue([f30, f60, f10, f200], TODAY).map(n => n.body)) === '["上网慢","抛球偏后"]');
const asked = L('2026-11-09', { notes: [N('fix', '刚问过', { asked_on: '2026-12-01' })] }), askedOld = L('2026-11-09', { notes: [N('fix', '问过很久', { asked_on: '2026-11-10' })] });
T('回访：asked_on 不到 21 天不再问，≥ 21 天又问', R.grFixDue([asked, askedOld], TODAY).map(n => n.body).join() === '问过很久');
T('打完没写：自动带入、本人没动过的记录不算记过', (g => R.grPending([g], [{ game_id: 'a', auto: true }], [], TODAY) === g && R.grPending([g], [{ game_id: 'a', auto: false }], [], TODAY) === null && R.grPending([g], [{ game_id: 'a', auto: true }], ['a'], TODAY) === null)({ id: 'a', on: TODAY, ended: true }));
T('顶部卡：打完没写优先', R.grPickCard({ logs: [f30, f60], today: TODAY, pending: { id: 'g1' } }).n === 'pending');
T('顶部卡：回访一件 / 几件（最多 3）', R.grPickCard({ logs: [f30], today: TODAY }).n === 'check1' && R.grPickCard({ logs: [f30, f60], today: TODAY }).n === 'checkN'
  && R.grPickCard({ logs: [1, 2, 3, 4].map(i => L('2026-11-0' + i, { notes: [N('fix', 'x' + i)] })), today: TODAY }).notes.length === 3);
T('顶部卡：一条没记过 → 还没记过；点过以后再说 → 无', R.grPickCard({ logs: [], today: TODAY }).n === 'first' && R.grPickCard({ logs: [], today: TODAY, firstSeen: true }) === null);
T('顶部卡：有记录又没什么可问 → 无（一次一张、只出成立的）', R.grPickCard({ logs: [f10], today: TODAY }) === null);
// —— 打完没写：已结束、没取消、7 天内、没记过、没先不写，取最近一场
const G = (id, on, x = {}) => ({ id, on, ended: true, cancelled: false, ...x });
T('打完没写：取最近一场', R.grPending([G('a', '2026-12-05'), G('b', '2026-12-08'), G('c', '2026-12-01')], [], [], TODAY).id === 'b');
T('打完没写：没结束 / 取消 / 超过 7 天 / 记过 / 先不写 都不算', R.grPending([G('a', TODAY, { ended: false }), G('b', '2026-12-08', { cancelled: true }), G('c', '2026-12-01'), G('d', '2026-12-07'), G('e', '2026-12-06')], [L('2026-12-07', { game_id: 'd' })], ['e'], TODAY) === null
  && R.grPending([G('c', '2026-12-02')], [], [], TODAY).id === 'c' && R.grPending([], null, null, TODAY) === null);
// —— 一些日子
const hist = [L('2026-01-03', { partners: [], opponents: ['Ken'], place: 'Royal Park' }), L('2026-02-01', { fmt: 'double', partners: ['Emma'], opponents: ['Ken', 'Leo'], place: 'Albert Park' }),
  L('2026-03-01', { kind: 'lesson', fmt: null, coach: 'Tom', fee: 80, place: 'Kooyong' }), ...Array.from({ length: 8 }, (_, i) => L('2026-04-' + String(i + 1).padStart(2, '0'), { place: 'Royal Park', opponents: ['Ken'], notes: i ? [] : [N('good', '反手斜线'), N('idea', '早点到')] }))];
const M = R.grMoments(hist), mt = M.map(m => m.t);
T('一些日子：第 1 场、第一次双打、第一节课、第 3 个球场、第 10 场', ['第 1 场球', '第一次双打', '第一节教练课', '第 3 个球场', '第 10 场球'].every(t => mt.includes(t)) && !mt.includes('第 25 场球'), mt);
T('一些日子：第一次和 X（第一场里的人不算）、新的在前', mt.includes('第一次和 Emma 打') && !mt.includes('第一次和 Ken 打') && M[0].d >= M[M.length - 1].d, mt);
T('一些日子：空 → 空', R.grMoments([]).length === 0);
// —— 球友
T('球友时间线：按场数排序、一场一点', R.grFriends(hist)[0][0] === 'Ken' && R.grFriends(hist)[0][1].length === 10 && R.grFriends([]).length === 0);
T('球场条形：按次数多到少、没写地点的不算', JSON.stringify(R.grPlaces(hist)) === '[["Royal Park",9],["Albert Park",1],["Kooyong",1]]' && R.grPlaces([L(TODAY)]).length === 0, R.grPlaces(hist));
T('常一起的球友最多 5 人', R.grTopFriends(Array.from({ length: 7 }, (_, i) => L(TODAY, { opponents: ['p' + i] }))).length === 5);
// —— 年度回顾：只出有数据的帧
const Y = R.grYearReview(hist, 2026), ks = Y.frames.map(f => f.k);
T('年度回顾：总数、地点、球友、课、笔记、好球、结尾', ks.join() === 'total,dots,place,buddy,lessons,notes,good,bye' && Y.frames[0].n === 11 && Y.frames[0].lesson === 1, ks);
T('年度回顾：课费合计、第一次一起的人', Y.frames.find(f => f.k === 'lessons').fee === 80 && Y.frames.find(f => f.k === 'buddy').news.map(x => x.name).join() === 'Emma,Leo', Y.frames);
T('年度回顾：每月场次 12 个月', Y.frames[1].months.length === 12 && Y.frames[1].months[3] === 8);
const Y2 = R.grYearReview([L('2025-06-01')], 2025);
T('年度回顾：没球友 / 没地点 / 没课 / 没笔记的帧不出', Y2.frames.map(f => f.k).join() === 'total,dots,bye', Y2.frames);
T('年度回顾：这年没记录 → null', R.grYearReview(hist, 2024) === null);
// —— 年份
T('年份筛选与有记录的年份（跨年）', R.grInRange([...hist, L('2025-12-31')], 2025).length === 1 && R.grInRange(hist, 'all').length === hist.length && R.grYears([...hist, L('2025-12-31')]).join() === '2026,2025');
// —— 成长（P1c）：自评现在 vs 约半年前那次；某一项的笔记
const A = (d, v) => ({ assessed_on: d, serve: v, forehand: v, backhand: null, volley: v, footwork: v, mental: v });
const ap = R.grAssessPair([A('2026-01-10', 2), A('2026-05-01', 3), A('2026-07-01', 3), A('2026-12-01', 4)], TODAY);
T('自评：现在 = 最新一次；对比 = ≥ 150 天前里最近的那次，几个月前', ap.cur.assessed_on === '2026-12-01' && ap.old.assessed_on === '2026-07-01' && ap.months === 5, ap);
T('自评：都不到 150 天 → 取最早那次；只有一次 → 不对比；没有 → null', R.grAssessPair([A('2026-11-01', 2), A('2026-12-01', 3)], TODAY).old.assessed_on === '2026-11-01'
  && R.grAssessPair([A('2026-12-01', 3)], TODAY).old === null && R.grAssessPair([], TODAY) === null && R.grAssessPair(null, TODAY) === null);
T('自评：乱序也按日期', R.grAssessPair([A('2026-12-01', 4), A('2026-01-10', 2)], TODAY).cur.assessed_on === '2026-12-01');
const sn = R.grSkillNotes([L('2026-11-01', { notes: [N('good', '正手稳', { skill: 'forehand' }), N('fix', '发球', { skill: 'serve' })] }), L('2026-12-01', { notes: [N('fix', '正手晚', { skill: 'forehand' })] })], 'forehand');
T('某一项的笔记：只这一项、新的在前', sn.map(n => n.body).join() === '正手晚,正手稳', sn.map(n => n.body));
// —— 默认年份（#1288 第 3 项，ADR 0025 D11）
const yl = (d, k) => Array.from({ length: k }, () => L(d));
T('默认年份：今年满 5 条看今年', R.grDefYear(yl('2026-03-01', 5), '2026-12-11') === 2026);
T('默认年份：今年少于 5 条看「全部」（跨年那天旧记录不消失）', R.grDefYear(yl('2026-12-30', 20), '2027-01-01') === 'all' && R.grDefYear([...yl('2027-01-02', 4), ...yl('2026-05-01', 9)], '2027-01-03') === 'all');
// —— 5000 条性能
const big = Array.from({ length: 5000 }, (_, i) => L(`20${16 + (i % 10)}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, { opponents: ['p' + (i % 40)], place: 'c' + (i % 9), notes: [N(i % 3 ? 'good' : 'fix', 'x')] }));
const t0 = Date.now(); R.grMoments(big); R.grFriends(big); R.grPlaces(big); R.grYearReview(big, 2020); R.grPickCard({ logs: big, today: TODAY }); R.grBestStreak(big); R.grCurStreak(big, TODAY);
const ms = Date.now() - t0; T('5000 条：全套规则 < 800ms', ms < 800, ms);
console.log(`growth_rules: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
