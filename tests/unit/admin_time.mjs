// 后台时间（#997 第 8 项）：相对时间与前台 nbqAgo 同一张用例表对照；日期钟点按城市时区，不跟浏览器时区、不切 UTC 字符串。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
process.env.TZ = 'America/Los_Angeles';   // 故意让浏览器时区远离墨尔本
const read = p => fs.readFileSync(path.join(DIR, p), 'utf8');
const defs = read('src/admin/script/0290-真登录与真模式.js').split('\n').filter(l => /^(const (ADM_TZ|admYMD|upDate|admStamp)\b|function rpAgo\b|  if\(s<6e4\)|  ?const a=admYMD|  return n<=1)/.test(l)).join('\n');
const clock = { now: 0 }; class FDate extends Date { static now() { return clock.now } }
const A = vm.createContext({ Date: FDate, Intl });
vm.runInContext(defs + '\n;globalThis.x={rpAgo,upDate,admStamp:typeof admStamp==="function"?admStamp:()=>null}', A);
const F = vm.createContext({ CITY: { tz: 'Australia/Melbourne' } });
vm.runInContext(read('src/shared/script/0040-工具.js') + '\n;globalThis.x=nbqAgo', F);
const at = s => +new Date(s), NOW = at('2026-12-03T16:17:00+11:00'), H = 36e5, D = 24 * H;
const cases = [[NOW], [NOW + 3e5], [NOW - 59e3], [NOW - 6e4], [NOW - H + 1e3], [NOW - H], [NOW - D + 6e4], [NOW - D], [NOW - 70 * H],
  [at('2026-12-01T23:00:00+11:00')], [at('2026-11-27T00:01:00+11:00')], [at('2026-11-26T23:59:00+11:00')], [at('2025-12-20T10:00:00+11:00')],
  [at('2026-12-31T10:00:00+11:00'), at('2027-01-02T11:00:00+11:00')], [at('2026-10-03T12:00:00+10:00'), at('2026-10-05T12:00:00+11:00')],
  [at('2027-04-04T00:00:00+11:00'), at('2027-04-04T23:30:00+10:00')], [null], [''], ['abc'], [undefined]];
for (const [t, now = NOW] of cases) { clock.now = now; const got = A.x.rpAgo(t), want = F.x(t, now); T('与前台一致 ' + String(t), got === want, { got, want }) }
// 墨尔本 12/04 00:30 = UTC 12/03 13:30 = 洛杉矶 12/03
const t = '2026-12-03T13:30:00Z';
T('日期按墨尔本', A.x.upDate(t) === '2026/12/04', A.x.upDate(t));
T('钟点按墨尔本', A.x.admStamp(t) === '2026/12/04 00:30', A.x.admStamp(t));
T('缺失显示 —', A.x.upDate(null) === '—' && A.x.admStamp('') === '—' && A.x.admStamp('abc') === '—');
// 守卫：真数据页面不许切时间字符串，也不许不带时区地格式化时间
const dir = 'src/admin/script';
const bad = fs.readdirSync(path.join(DIR, dir)).filter(f => f >= '0290').flatMap(f => read(`${dir}/${f}`).split('\n')
  .map((l, i) => [`${f}:${i + 1}`, l]).filter(([, l]) => /_at\)\.slice\(|new Date\([^)]*\)\.toLocale(Date|Time)?String\((?![^)]*timeZone)/.test(l)).map(([w]) => w));
T('没有绕过时区的写法', bad.length === 0, bad);
console.log(`admin_time: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
