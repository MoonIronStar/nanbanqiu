// 后台时间范围（全站唯一一套）：按墨尔本日历天取窗口，不跟浏览器时区；跨夏令时当天仍从当地 0 点起；「24 小时」= 滚动 24 小时；每次打开默认 24 小时（12-30 用户要求）、不记上次选的、不再有页内第二套按钮。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const read = p => fs.readFileSync(path.join(DIR, 'src/admin/script', p), 'utf8');
const files = fs.readdirSync(path.join(DIR, 'src/admin/script'));
const f290 = files.find(f => f.startsWith('0290')), f345 = files.find(f => f.startsWith('0345')), f350 = files.find(f => f.startsWith('0350')), f375 = files.find(f => f.startsWith('0375'));
const defs = read(f290).split('\n').filter(l => /^(const (ADM_TZ|admYMD|upDate|admStamp)\b)/.test(l)).join('\n');
const pure = read(f345).split("if(NBQ_MODE==='real')")[0];
for (const tz of ['Australia/Melbourne', 'UTC', 'America/Los_Angeles']) {
  const X = vm.createContext({ Intl, Date }); process.env.TZ = tz;
  vm.runInContext(defs + '\n' + pure + '\n;globalThis.x={admWindow,admWindowTxt,admPrevWindow}', X);
  const w = (r, now) => X.x.admWindow(r, +new Date(now)), mel = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' }).format(d);
  let a = w(1, '2026-12-22T10:30:00+11:00'); T(tz + '：今天 = 今天 0 点到此刻', mel(a.from) === '2026-12-22, 00:00:00' && +a.to === +new Date('2026-12-22T10:30:00+11:00') && a.days === 1, mel(a.from));
  a = w(30, '2026-12-22T00:05:00+11:00'); T(tz + '：30 天 = 含今天往前 30 个墨尔本日', mel(a.from) === '2026-11-23, 00:00:00', mel(a.from));
  a = w(7, '2026-12-21T20:00:00Z'); T(tz + '：UTC 晚上已是墨尔本次日', mel(a.from) === '2026-12-16, 00:00:00', mel(a.from));
  a = w(3, '2026-10-05T09:00:00+11:00'); T(tz + '：跨夏令时开始（10-04）仍从当地 0 点', mel(a.from) === '2026-10-03, 00:00:00', mel(a.from));
  a = w(2, '2027-04-04T09:00:00+10:00'); T(tz + '：夏令时结束当天 0 点', mel(a.from) === '2027-04-03, 00:00:00', mel(a.from));
  a = w(365, '2026-12-22T10:00:00+11:00'); T(tz + '：1 年不超过服务端 366 天上限', +a.to - +a.from < 366 * 864e5 && a.days === 365, (+a.to - +a.from) / 864e5);
  // 对比用的上一段：同样长，往前挪 N 个墨尔本日；「今天」对比昨天同一时刻之前
  let pv = X.x.admPrevWindow(1, +new Date('2026-12-22T10:30:00+11:00')); T(tz + '：今天 ↔ 昨天 0 点到同一时刻', mel(pv.from) === '2026-12-21, 00:00:00' && mel(pv.to) === '2026-12-21, 10:30:00', [mel(pv.from), mel(pv.to)]);
  a = w(7, '2026-12-22T10:30:00+11:00'); pv = X.x.admPrevWindow(7, +new Date('2026-12-22T10:30:00+11:00')); T(tz + '：7 天 ↔ 再往前 7 天里同样长的一段（同长、紧挨着往前挪 7 天）', mel(pv.from) === '2026-12-09, 00:00:00' && Math.abs((+pv.to - +pv.from) - (+a.to - +a.from)) < 1, [mel(pv.from), mel(pv.to)]);
  // 24 小时：此刻往前滚动 24 小时（跨墨尔本 0 点也一样）；对比上一段 = 再往前 24 小时
  const n24 = '2026-12-30T01:15:00+11:00';
  a = w(0, n24); T(tz + '：24 小时 = 此刻往前 24 小时', +a.to === +new Date(n24) && +a.to - +a.from === 864e5 && a.hours === 24 && a.days === 1, [mel(a.from), mel(a.to)]);
  a = w('0', n24); T(tz + '：24 小时（按钮传来的字符串 0 也认）', a.hours === 24 && +a.to - +a.from === 864e5);
  a = w(null, n24); T(tz + '：没传范围仍按 30 天（不被当成 24 小时）', !a.hours && a.days === 30, a);
  pv = X.x.admPrevWindow(0, +new Date(n24)); T(tz + '：24 小时 ↔ 再往前 24 小时', mel(pv.from) === '2026-12-28, 01:15:00' && mel(pv.to) === '2026-12-29, 01:15:00', [mel(pv.from), mel(pv.to)]);
  T(tz + '：24 小时文案带起点时刻和墨尔本时间', /^近 24 小时：2026\/12\/29 01:15 – 现在（墨尔本时间）$/.test(X.x.admWindowTxt(w(0, n24))), X.x.admWindowTxt(w(0, n24)));
  T(tz + '：文案带墨尔本时间', /墨尔本/.test(X.x.admWindowTxt(w(30, '2026-12-22T10:00:00+11:00'))) && /墨尔本/.test(X.x.admWindowTxt(w(1, '2026-12-22T10:00:00+11:00'))));
}
// 守卫：统计页不许再有自己的范围状态 / 按钮（顶栏是唯一一套）；每次打开默认 24 小时、不记上次选的
const s350 = read(f350), s375 = read(f375), s345 = read(f345);
T('统计页没有自己的 range 状态', !/STX\.range|data-stx="range"/.test(s350));
T('球友统计页没有自己的 range 状态', !/BDS\.range|data-bds="range"/.test(s375));
T('真模式每次打开默认 24 小时', /S\.range=ADM_H24;/.test(s345) && /const ADM_H24=0;/.test(s345));
T('范围不存进本地（刷新 / 重开都回到 24 小时）', !/localStorage|sessionStorage|document\.cookie/.test(s345));
T('顶栏范围含 24 小时 / 今天 / 7 / 30 / 90 / 1 年', /\[ADM_H24,'24 小时'\],\[1,'今天'\],\[7,'7 天'\],\[30,'30 天'\],\[90,'90 天'\],\[365,'1 年'\]/.test(s345));
T('统计请求用 admWindow', /admWindow\(S\.range\)/.test(s350) && /admWindow\(S\.range\)/.test(s375));
// 对比文案（0350 stxCmp）：百分比 / 百分点 / 上一段为 0 / 两段都 0 不写 / 不是数字不写
{ const lines = s350.split('\n').filter(l => /^const STX_PCT=|^function stxCmp\b|^  if\(STX_PCT|^  if\(pv===0\)/.test(l)).join('\n'); const C = vm.createContext({}); vm.runInContext(lines + '\n;globalThis.c=stxCmp', C); const c = C.c;
  T('对比：+20%', c('users', 12, 10) === '较上一段 ▲ 20%', c('users', 12, 10)); T('对比：-50%', c('users', 5, 10) === '较上一段 ▼ 50%');
  T('对比：持平', c('users', 10, 10) === '与上一段持平'); T('对比：上一段为 0', c('users', 3, 0) === '上一段为 0'); T('对比：两段都 0 不写', c('users', 0, 0) === '');
  T('对比：占比用百分点（0.62 → 0.70 = ▲ 8 个百分点）', c('rate', 0.7, 0.62) === '较上一段 ▲ 8 个百分点', c('rate', 0.7, 0.62)); T('对比：不是数字不写', c('users', null, 3) === '' && c('users', 3, undefined) === ''); }
console.log(`admin_range: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
