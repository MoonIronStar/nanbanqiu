// 方案 v3 U9 / §3：打完一场最多主动找两次（赛后卡一次、次日回声一次），「约下次」只在完成赛后卡之后问一次。穷举事件 × 已问过 × 打开时刻。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x === undefined ? '' : ' ' + JSON.stringify(x))) };
const box = { cwDayStart: (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); d.setHours(0, 0, 0, 0); return d } }; vm.createContext(box);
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
console.log(`after_game: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
