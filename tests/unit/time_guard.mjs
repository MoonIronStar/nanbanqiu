// 时间静态守卫（#997 §6 第 9 项）：src 里按「手机 / 浏览器时区」读写日期的写法，每个文件的处数只许减（基线 tests/spec/time_baseline.json）。
// 为什么：发局时间存错、日历早一天都是直接 getHours / getDay / setHours 把手机时区漏进来的；球局的日历与钟点只用 cwOf / cwAt / cwDayStart，过去的时间只用 nbqAgo。
// 算一处：.get/set(Hours|Day|Date|Month|FullYear|Minutes)(、.toDateString / toTimeString、不带 timeZone 的 toLocale(Date|Time)String 与 DateTimeFormat、new Date(年,月,…)。
// 不算：紧接在 cwOf(…) 后面的读数、getUTC* / setUTC*、带 timeZone 的格式化、注释。
// 看不见（文本扫描的盲区）：['getHours']() 写法、解构 / 别名调用、不带 timeZone 的 toLocaleString（和数字格式化分不开）、server/。
import fs from 'fs'; import path from 'path';
import { findCalls, argsOf, firstArg, srcJsFiles } from '../lib/src_scan.mjs';
const DIR = process.argv.slice(2).find(a => !a.startsWith('--')) || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 900) : '')) };

const GETSET = /\.(?:get|set)(?:Hours|Day|Date|Month|FullYear|Minutes)\s*\(/g, TOSTR = /\.to(?:Date|Time)String\s*\(/g;
const FMT = /\.toLocale(?:Date|Time)String\s*\(|\bDateTimeFormat\s*\(/g, NEWD = /\bnew\s+Date\s*\(/g;
// 接收者是不是恰好一个 cwOf(…) 调用：从 '.' 往回配对括号
const fromCw = (t, at) => { let j = at - 1; while (/\s/.test(t[j] || '')) j--; if (t[j] !== ')') return false;
  for (let d = 0; j >= 0; j--) { if (t[j] === ')') d++; else if (t[j] === '(' && --d === 0) break }
  return /(?<![\w$.])cwOf\s*$/.test(t.slice(0, Math.max(0, j))) };
export function scan(text) {
  const { t, hits } = findCalls(text, [GETSET, TOSTR, FMT, NEWD]);
  return hits.filter(h => { const call = t.slice(h.at, h.end), args = argsOf(t, h.end);
    if (/^new/.test(call)) return firstArg(args).length < args.length;
    if (/toLocale|DateTimeFormat/.test(call)) return !/\btimeZone\b/.test(args);
    return !fromCw(t, h.at) }).map(h => h.ctx) }

// ---- 自测：扫描器会红、也不误伤 ----
const n = s => scan(s).length;
for (const s of ['d.getHours()', 'd?.getDay()', 'd.setHours(0,0,0,0)', 'new Date(g.starts_at).getMonth()', 'x.getFullYear ()', 'd.getDate()', 'd.setMinutes(0)', 'd.toDateString()', 'd.toTimeString()',
  'd.toLocaleDateString("sv-SE")', 'd.toLocaleTimeString()', 'new Intl.DateTimeFormat("en")', 'new Date(2026,9,26)', 'w.getHours()', 'f(cwOf(a),b).getHours()', 'mycwOf(a).getHours()', '(cwOf(a)||b).getHours()'])
  T('自测 红：' + s, n(s) === 1, scan(s));
for (const s of ['cwOf(g.start).getHours()', 'cwOf(f(a),tz).getDay()', 'cwOf(x) .getDate()', 'd.getUTCHours()', 'd.setUTCDate(1)', 'd.getTime()', 'new Date()', 'new Date(NOW)', 'new Date(Date.UTC(2026,1,1))', 'v.toLocaleString("zh-CN")',
  'd.toLocaleTimeString("en-GB",{timeZone:TZ})', 'new Intl.DateTimeFormat("en",{timeZone:tz})', '// d.getHours()', '/* new Date(1,2) */'])
  T('自测 绿：' + s, n(s) === 0, scan(s));

// ---- 真源码 ----
const found = {}; for (const f of srcJsFiles(DIR).sort()) { const r = scan(fs.readFileSync(path.join(DIR, f), 'utf8')); if (r.length) found[f] = r }
if (process.argv.includes('--list')) { console.log(JSON.stringify(Object.fromEntries(Object.entries(found).map(([f, a]) => [f, a.length])), null, 1)); process.exit(0) }
const base = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/time_baseline.json'), 'utf8')).files;
T('扫描器自检：真源码里看得见历史点位（扫描器没瞎）', Object.keys(found).length > 0);
const more = Object.entries(found).filter(([f, a]) => a.length > (base[f] || 0)).map(([f, a]) => ({ file: f, 现在: a.length, 基线: base[f] || 0, 该文件全部点位: a }));
T('没有新增按手机时区读写日期的写法：改用 cwOf(x).getHours() / cwAt / cwDayStart / nbqAgo（#997；该文件点位见右，找新加的那处）', more.length === 0, more);
const less = Object.entries(base).filter(([f, c]) => (found[f]?.length || 0) < c).map(([f, c]) => ({ file: f, 现在: found[f]?.length || 0, 基线: c }));
T('基线只许减：点位变少了就把 tests/spec/time_baseline.json 里的数字改小（为 0 删掉）', less.length === 0, less);
console.log(`\ntime_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
