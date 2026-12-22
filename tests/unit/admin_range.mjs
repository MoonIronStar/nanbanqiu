// 后台时间范围（全站唯一一套）：按墨尔本日历天取窗口，不跟浏览器时区；跨夏令时当天仍从当地 0 点起；默认 30 天、不再有页内第二套按钮。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const read = p => fs.readFileSync(path.join(DIR, 'src/admin/script', p), 'utf8');
const files = fs.readdirSync(path.join(DIR, 'src/admin/script'));
const f290 = files.find(f => f.startsWith('0290')), f345 = files.find(f => f.startsWith('0345')), f350 = files.find(f => f.startsWith('0350')), f375 = files.find(f => f.startsWith('0375'));
const defs = read(f290).split('\n').filter(l => /^(const (ADM_TZ|admYMD|upDate)\b)/.test(l)).join('\n');
const pure = read(f345).split("if(NBQ_MODE==='real')")[0];
for (const tz of ['Australia/Melbourne', 'UTC', 'America/Los_Angeles']) {
  const X = vm.createContext({ Intl, Date }); process.env.TZ = tz;
  vm.runInContext(defs + '\n' + pure + '\n;globalThis.x={admWindow,admWindowTxt}', X);
  const w = (r, now) => X.x.admWindow(r, +new Date(now)), mel = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' }).format(d);
  let a = w(1, '2026-12-22T10:30:00+11:00'); T(tz + '：今天 = 今天 0 点到此刻', mel(a.from) === '2026-12-22, 00:00:00' && +a.to === +new Date('2026-12-22T10:30:00+11:00') && a.days === 1, mel(a.from));
  a = w(30, '2026-12-22T00:05:00+11:00'); T(tz + '：30 天 = 含今天往前 30 个墨尔本日', mel(a.from) === '2026-11-23, 00:00:00', mel(a.from));
  a = w(7, '2026-12-21T20:00:00Z'); T(tz + '：UTC 晚上已是墨尔本次日', mel(a.from) === '2026-12-16, 00:00:00', mel(a.from));
  a = w(3, '2026-10-05T09:00:00+11:00'); T(tz + '：跨夏令时开始（10-04）仍从当地 0 点', mel(a.from) === '2026-10-03, 00:00:00', mel(a.from));
  a = w(2, '2027-04-04T09:00:00+10:00'); T(tz + '：夏令时结束当天 0 点', mel(a.from) === '2027-04-03, 00:00:00', mel(a.from));
  a = w(365, '2026-12-22T10:00:00+11:00'); T(tz + '：1 年不超过服务端 366 天上限', +a.to - +a.from < 366 * 864e5 && a.days === 365, (+a.to - +a.from) / 864e5);
  T(tz + '：文案带墨尔本时间', /墨尔本/.test(X.x.admWindowTxt(w(30, '2026-12-22T10:00:00+11:00'))) && /墨尔本/.test(X.x.admWindowTxt(w(1, '2026-12-22T10:00:00+11:00'))));
}
// 守卫：统计页不许再有自己的范围状态 / 按钮（顶栏是唯一一套）；默认 30 天
const s350 = read(f350), s375 = read(f375), s345 = read(f345);
T('统计页没有自己的 range 状态', !/STX\.range|data-stx="range"/.test(s350));
T('球友统计页没有自己的 range 状态', !/BDS\.range|data-bds="range"/.test(s375));
T('真模式默认 30 天', /S\.range=30/.test(s345));
T('顶栏范围含今天 / 7 / 30 / 90 / 1 年', /\[1,'今天'\],\[7,'7 天'\],\[30,'30 天'\],\[90,'90 天'\],\[365,'1 年'\]/.test(s345));
T('统计请求用 admWindow', /admWindow\(S\.range\)/.test(s350) && /admWindow\(S\.range\)/.test(s375));
console.log(`admin_range: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
