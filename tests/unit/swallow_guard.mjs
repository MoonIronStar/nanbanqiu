// 吞超时静态守卫（#997 收尾，经验见 #1046）：「等条件超时了也当没事、接着往下断言」的写法，每个文件的处数只许减（基线 tests/spec/swallow_baseline.json）。
// 为什么：real_invite 读入超时后拿没读到的数据继续断言，偶发红且看不出是超时（#1044）。
// 算一处（结果被丢掉）：
//   ① waitForFunction / Selector / Response / Request / URL / LoadState / Event / Navigation(…).catch(…)，而且返回值没人接；
//   ② 单独成句的 await x.until(…)（pg.until 到时只返回 false、不抛错）。
// 不算：返回值被接住（x = …、return …、=> …、当参数）、catch 里 throw 或记失败（T(）、注释。
// 新代码怎么写：去掉 .catch 让超时直接抛；或接住结果再断言，如 T('读到了', await pg.until(…))。
// 看不见（文本扫描的盲区）：try { await …waitFor… } catch、.then(a, b)、先存 promise 再 .catch、自定义的裸 until()。
// 用法：node tests/unit/swallow_guard.mjs [仓库根目录] [--list]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { findCalls, argsOf, norm } from '../lib/src_scan.mjs';
const DIR = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 900) : '')) };

const WAIT = /\.waitFor(?:Function|Selector|Response|Request|URL|LoadState|Event|Navigation)\s*\(/g, UNTIL = /\.until\s*\(/g;
// 调用的接收者（pg / s.pg / page.frames()[0] 这类）往前剥掉后，前面是什么决定返回值有没有人接
const before = (t, at) => t.slice(Math.max(0, at - 200), at).replace(/(?:[\w$\]]|\?\.|\.|\[\d+)+$/, '').trimEnd();
const dropped = (t, at) => { const b = before(t, at).replace(/\bawait$/, '').trimEnd(); return b === '' || /(?:[;{}\[)]|\belse)$/.test(b) };
export function scan(text) {
  const { t, hits } = findCalls(text, [WAIT, UNTIL]);
  return hits.filter(h => {
    const args = argsOf(t, h.end, 4000); let i = h.end + args.length + 1;   // 右括号之后
    if (/^\.until/.test(t.slice(h.at, h.end))) return /\bawait$/.test(before(t, h.at)) && dropped(t, h.at);
    const c = /^\s*\.catch\s*\(/.exec(t.slice(i, i + 40)); if (!c) return false;
    return dropped(t, h.at) && !/\bthrow\b|\bT\(/.test(argsOf(t, i + c[0].length, 600)) }).map(h => norm(t.slice(Math.max(0, h.at - 20), h.at + 90))) }

// ---- 自测：扫描器会红、也不误伤 ----
const n = s => scan(s).length;
for (const s of ['await pg.waitForFunction(() => !!ME, null, { timeout: 10000 }).catch(() => { }); await pg.settle(1);', 'x(); await s.pg.waitForSelector("#a").catch(()=>{})',
  'await pg.waitForFunction(() => a(")"), null)\n  .catch(() => null);', 'if (m) await w.waitForResponse(r => r.ok()).catch(() => {})', 'await Promise.all([pg.waitForNavigation().catch(() => {}), go()])',
  'await pg.until(() => ok(), 8000);', '{ await s.until(async () => !!(await s.chip())); }', 'else await pg.until(f)', 'await pg.until(f).catch(() => {})'])
  T('自测 红：' + s, n(s) === 1, scan(s));
for (const s of ['await pg.waitForFunction(() => !!ME);', 'const f = pg.waitForEvent("download").catch(() => null);', 'ok = await pg.waitForSelector(sel).then(() => true).catch(() => false);',
  'ok = await pg.waitForSelector(sel).catch(() => null);', 'return pg.waitForURL(u).catch(() => null)', 'await pg.waitForSelector(s).catch(e => { throw new Error("没等到") })', 'await pg.waitForSelector(s).catch(() => T("没出现", false))',
  'const ok = await pg.until(f);', "T('到了', await pg.until(f))", 'if (!(await pg.until(f))) throw 1', 'return await pg.until(f)', '// await pg.until(f)', 'await pg.evaluate(f).catch(() => {})'])
  T('自测 绿：' + s, n(s) === 0, scan(s));

// ---- 真测试代码 ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name === 'reports' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const found = {}; for (const f of walk(path.join(DIR, 'tests')).filter(f => /\.[mc]?js$/.test(f) && !f.endsWith('swallow_guard.mjs')).sort()) { const r = scan(fs.readFileSync(f, 'utf8')); if (r.length) found[path.relative(DIR, f).split(path.sep).join('/')] = r }
if (process.argv.includes('--list')) { console.log(JSON.stringify(process.argv.includes('--ctx') ? found : Object.fromEntries(Object.entries(found).map(([f, a]) => [f, a.length])), null, 1)); process.exit(0) }
const base = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/swallow_baseline.json'), 'utf8')).files;
T('扫描器自检：真测试代码里看得见历史点位（扫描器没瞎）', Object.keys(found).length > 0);
const more = Object.entries(found).filter(([f, a]) => a.length > (base[f] || 0)).map(([f, a]) => ({ file: f, 现在: a.length, 基线: base[f] || 0, 该文件全部点位: a }));
T('没有新增吞超时的等待：去掉 .catch 让超时抛错，或接住结果再断言（该文件点位见右，找新加的那处）', more.length === 0, more);
const less = Object.entries(base).filter(([f, c]) => (found[f]?.length || 0) < c).map(([f, c]) => ({ file: f, 现在: found[f]?.length || 0, 基线: c }));
T('基线只许减：点位变少了就把 tests/spec/swallow_baseline.json 里的数字改小（为 0 删掉）', less.length === 0, less);
console.log(`\nswallow_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
