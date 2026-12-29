// 方案 v3 U9 / §3：打完一场最多主动找两次（赛后卡一次、次日回声一次），「约下次」只在完成赛后卡之后问一次。穷举事件 × 已问过 × 打开时刻。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x === undefined ? '' : ' ' + JSON.stringify(x))) };
const box = { cwDayStart: (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); d.setHours(0, 0, 0, 0); return d }, nbqFF: (k, v) => v, localStorage: { getItem: () => null } }; vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0646-打完编排.js'), 'utf8') + ';this.f=nbqAfterGame', box);
const f = box.f, H = 36e5, end = +new Date(2026, 9, 14, 20, 0), at = h => end + h * H;   // 20:00 打完
const G = o => ({ endAt: end, closed: false, bad: false, gift: false, tx: false, safety: false, ...o });
const ask = (o = {}) => ({ recap: false, next: false, echo: false, ...o });

T('结束不到 1 小时：不打扰', f(G(), ask(), at(0.5)) === null);
T('结束 1 小时后：赛后卡', f(G(), ask(), at(1)) === 'recap');
T('赛后卡出过就不再追', f(G(), ask({ recap: true }), at(3)) === null);
T('完成赛后卡：约下次', f(G({ closed: true }), ask({ recap: true }), at(1.1)) === 'next');
T('约下次只问一次', f(G({ closed: true }), ask({ recap: true, next: true }), at(1.2)) === null);
T('次日 9 点前没有回声', f(G({ closed: true, gift: true }), ask({ recap: true, next: true }), at(12.9)) === null);
T('次日 9 点后：回声', f(G({ closed: true, gift: true }), ask({ recap: true, next: true }), at(13)) === 'echo');
T('没内容就不出回声', f(G({ closed: true }), ask({ recap: true, next: true }), at(20)) === null);
T('先给后要：次日还没填卡，回声排在赛后卡前', f(G({ gift: true }), ask(), at(14)) === 'echo');
T('收到好意优先于约下次', f(G({ closed: true, gift: true }), ask({ recap: true }), at(14)) === 'echo');
T('事务变更最优先', f(G({ tx: true, safety: true, gift: true }), ask(), at(14)) === 'tx');
T('其次安全与申诉', f(G({ safety: true, gift: true }), ask(), at(14)) === 'safety');
T('爽约 / 没打成 / 举报：庆祝与邀约静音', f(G({ bad: true, closed: true, gift: true }), ask({ recap: true }), at(14)) === null);
T('超过 7 天：什么都不出', f(G({ gift: true }), ask(), at(7 * 24 + 1)) === null);

// 穷举：每个时刻打开一次，看到什么记为问过；用户要么填完赛后卡要么划掉
const TIMES = [0.5, 2, 3, 13.5, 14, 40, 7 * 24 + 2];
let n = 0, worst = 0, bad = [];
for (const isBad of [false, true]) for (const gift of [false, true]) for (const complete of [false, true]) for (let mask = 1; mask < 1 << TIMES.length; mask++) {
  const asked = ask(), seen = []; let closed = false;
  TIMES.forEach((t, i) => { if (!(mask >> i & 1)) return;
    for (let k = 0; k < 4; k++) { const c = f(G({ bad: isBad, gift, closed }), asked, at(t)); if (!c) return; seen.push(c); asked[c] = true; if (c === 'recap' && complete) closed = true } });
  n++; const push = seen.filter(c => c === 'recap' || c === 'echo').length; worst = Math.max(worst, push);
  if (push > 2 || new Set(seen).size !== seen.length || (seen.includes('next') && !closed) || (isBad && seen.some(c => c !== 'recap'))) bad.push({ isBad, gift, complete, mask, seen });
}
T(`穷举 ${n} 种：主动打扰 ≤ 2、每种只一次、约下次只在填完后、出事时只留赛后卡`, bad.length === 0 && worst === 2, bad.slice(0, 2));

// 接线（开关 NBQ_AFTERGAME_ON，默认关）：「下周同一时间？」只在这场没出事、且没问过时出
function wired(on, st = {}) {
  const store = st.store || {}, box = { cwDayStart: (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); d.setHours(0, 0, 0, 0); return d },
    nbqFF: (k, v) => v, localStorage: { getItem: k => k === 'nbq_ff_aftergame' ? (on ? '1' : null) : store[k] ?? null, setItem: (k, v) => { store[k] = v } },
    ME: { id: 'me' }, GAMES: [{ id: 'g1', starts_at: new Date(Date.now() - 3 * H).toISOString(), duration_min: 90 }], opened: 0,
    rcOthers: () => ['u2'], coOf: (g, u) => (st.out || {})[u] || null, pv2NsOn: () => !!st.reported, nsConfirmed: (g, u) => (st.confirmed || []).includes(u), nsKey: (g, u) => g + '|' + u, NS_APPEAL: st.appeal ? { 'g1|me': {} } : {} };
  vm.createContext(box); vm.runInContext('function r1Next(){opened++;return true}\n' + fs.readFileSync(path.join(DIR, 'src/shared/script/0646-打完编排.js'), 'utf8') + ';this.next=()=>r1Next("g1")', box);
  return { next: () => box.next(), count: () => box.opened, store };
}
let w = wired(false, { out: { me: 'me' } }); w.next(); w.next();
T('开关关：和原来一样，每次都问', w.count() === 2);
w = wired(true); w.next(); w.next();
T('开关开：正常的一场问一次，重开赛后卡再点完成不再问', w.count() === 1);
T('问过的记在本机，刷新后还认', wired(true, { store: w.store }).next() === false);
for (const [n, st] of [['我说没去', { out: { me: 'me' } }], ['全场没打成', { out: { u2: 'off' } }], ['我反馈过有人没来', { reported: true }], ['有人没来已确认', { confirmed: ['u2'] }], ['我在申诉', { appeal: true }]]) {
  w = wired(true, st); T(n + '：不问下周', w.next() === false && w.count() === 0);
}
w = wired(true, { out: { u2: 'me' } }); T('只是对方说自己没去、没有爽约：照常问', w.next() === true);
console.log(`after_game: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
