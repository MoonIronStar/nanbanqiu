// 守卫：测试里记「写请求日志」时必须排除埋点（/api/events）。
// 埋点由 10 秒定时器批量发，什么时候插进来不确定；日志一旦收了它，`S.log.join() === 'POST …'` 这类断言就在机器慢时偶发红。
// 同类：real_write（11-05）→ real_safety / real_after（12-11，#1223）。第二次，按 逃逸缺陷.md 升级规则做成检查。
// 放行三种写法：同一行写了 p !== '/api/events'；前面已经 `if (p === '/api/events') return`；同一行把路径限定成别的具体接口。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };

const PUSH = /\.push\(\s*(?:m|method|\w+(?:\.\w+\(\))*\.method\(\))\s*\+\s*['"`] /;   // x.push(m + ' ' + …)：不认数组名（real_data 叫 api，12-11 差点漏掉）
const EXCLUDE = /!==\s*['"]\/api\/events['"]/;
const EARLY = /^\s*if\s*\(\s*\w+\s*===\s*['"]\/api\/events['"]\s*\)\s*\{?[^\n]*\breturn\b/;
const ONLY = /\bp\s*===\s*['"`]\/api\/(?!events\b)|\bp\.startsWith\(\s*['"`]\/api\/(?!events\b)[a-z]/;
export const offenders = src => { const out = []; let early = false;
  src.split('\n').forEach((l, i) => { if (EARLY.test(l)) early = true;
    const at = l.search(PUSH); if (at < 0) return; const head = l.slice(0, at);
    if (!early && !EXCLUDE.test(head) && !ONLY.test(head)) out.push(i + 1) });
  return out };

// 自测：必须抓到
for (const [n, s] of [['按方法记全部写请求', "if (m !== 'GET') { S.log.push(m + ' ' + p) }"],
  ['无条件记', "S.log.push(m + ' ' + nm);"],
  ['数组换个名字', "api.push(m + ' ' + p);"],
  ['直接取请求方法', "seen.push(r.request().method() + ' ' + p);"],
  ['排除写在记录之后不算', "S.log.push(m + ' ' + p); if (p !== '/api/events') x()"],
  ['提前返回写在记录之后不算', "S.log.push(m + ' ' + p);\nif (p === '/api/events') return J(200, {});"]]) T('抓到：' + n, offenders(s).length === 1, s);
// 自测：必须放行
for (const [n, s] of [['同一行排除', "if (m !== 'GET' && p !== '/api/events') { S.log.push(m + ' ' + p) }"],
  ['前面提前返回', "if (p === '/api/events') return J(200, {});\nif (m !== 'GET') S.log.push(m + ' ' + p);"],
  ['限定到一个接口', "if (p === '/api/reports' && m === 'POST') { S.log.push(m + ' ' + p) }"],
  ['限定到一组接口', "if (p.startsWith('/api/sideline/') && m !== 'GET') { S.log.push(m + ' ' + p) }"],
  ['手写固定条目', "S.log.push('GET /api/sideline/mine')"]]) T('放行：' + n, offenders(s).length === 0, s);

// 已知拦不住：自己拼别的格式（如只记路径）、跨行写法。出现了就补进上面的自测。
// 扫仓库
let scanned = 0;
for (const d of ['tests/frontend', 'tests/lib', 'tests/admin']) { const at = path.join(DIR, d); if (!fs.existsSync(at)) continue;
  for (const f of fs.readdirSync(at).filter(f => /\.m?js$/.test(f)).sort()) { const src = fs.readFileSync(path.join(at, f), 'utf8');
    if (src.split('\n').some(l => PUSH.test(l))) scanned++;
    T(`${d}/${f} 的写请求日志排除了埋点`, offenders(src).length === 0, offenders(src).map(n => `${d}/${f}:${n} 加上 && p !== '/api/events'`)) } }
T('扫到了记写请求日志的测试（正则没失效）', scanned >= 8, scanned);
console.log(`reqlog_events_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
