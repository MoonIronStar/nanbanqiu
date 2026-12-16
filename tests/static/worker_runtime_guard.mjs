// #1398 整类防线（#1395 复盘）：跑在 Cloudflare Workers / Pages Functions 里的代码不能用 Node 专属写法。
//   从入口（functions/**、worker/index.mjs、发送程序 worker/notify.mjs）顺着相对路径 import 走一遍，凡是会被打进 Worker 的模块逐行扫：
//   import.meta.url / dirname / filename、__dirname、__filename、createRequire、fs / child_process / worker_threads、process.argv。
//   这些在打包后不存在或为空：Worker 一启动就崩，而 Node 里的单测照样全绿（#1384 一行 createRequire(import.meta.url) 让正式站停在旧版约 5 小时）。
//   例外：行内写 `workers-ok:原因` 并且在下面 ALLOW 登记（文件 + 次数）；Node-only 脚本放 server/ops 等不在入口依赖图里的目录。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 800) : '')) };

const BAN = [
  [/import\.meta\.(url|dirname|filename)\b/, 'import.meta.url / dirname / filename'],
  [/\b__dirname\b|\b__filename\b/, '__dirname / __filename'],
  [/\bcreateRequire\b/, 'createRequire'],
  [/(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"](?:node:)?(?:fs|fs\/promises|child_process|worker_threads|cluster)['"]/, 'fs / child_process / worker_threads'],
  [/\bprocess\.argv\b/, 'process.argv'],
];
const ALLOW = { 'server/api/photo_jpeg.mjs': 2 };   // #1397：typeof require === 'function' 时走打包器的 require，createRequire(import.meta.url) 只在 Node 测试里执行

// 去行尾注释：字符串里的 //（'https://…'）和转义（正则里的 \/）原样保留；带 workers-ok: 的注释留着
const stripComment = line => line.replace(/('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\\.)|\/\/.*$/g, (m, keep) => keep || (m.includes('workers-ok:') ? m : ''));

// 相对路径依赖：from / import() / 无 from 的 import，引号前有没有空格都算（import'./x'、export * from'./x'）
const relImports = s => [...s.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map(m => m[1]);

const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const entries = [...walk(path.join(DIR, 'functions')).filter(f => /\.(m?js)$/.test(f)), path.join(DIR, 'worker/index.mjs'), path.join(DIR, 'worker/notify.mjs')].filter(f => fs.existsSync(f));
const seen = new Set(), queue = [...entries];
while (queue.length) {
  const f = queue.pop(); if (seen.has(f)) continue; seen.add(f);
  const s = fs.readFileSync(f, 'utf8');
  for (const spec of relImports(s)) {
    const p = path.resolve(path.dirname(f), spec);
    if (/\.(m?js)$/.test(p) && fs.existsSync(p)) queue.push(p);
  }
}
T('找到入口和依赖图（functions/ + worker/*.mjs 经 server/ 的 import）', ['worker/index.mjs', 'worker/notify.mjs', 'server/notify/run.mjs'].every(f => seen.has(path.join(DIR, f))) && seen.size >= 10, { entries: entries.length, modules: seen.size });

const hits = [], allowUsed = {};
for (const f of seen) {
  const rel = path.relative(DIR, f);
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const code = stripComment(line);
    const found = BAN.filter(([re]) => re.test(code)).map(b => b[1]);
    if (!found.length || /^\s*(\/\/|\*)/.test(line)) return;
    if (/workers-ok:/.test(line)) allowUsed[rel] = (allowUsed[rel] || 0) + 1;
    else hits.push(`${rel}:${i + 1} ${found.join(' + ')}`);
  });
}
T('入口依赖图里没有 Node 专属写法（打包后会让 Worker 启动即崩）', !hits.length, hits);
T('workers-ok 例外只出现在登记的文件、次数不超登记', Object.entries(allowUsed).every(([f, n]) => (ALLOW[f] || 0) >= n), allowUsed);
T('登记的例外都真实存在（用不到就删登记）', Object.keys(ALLOW).every(f => seen.has(path.join(DIR, f)) && allowUsed[f] > 0), allowUsed);

// 守卫自测：这些写法必须被认出来
const bad = ["const r = createRequire(import.meta.url)('x')", "import fs from 'node:fs'", "const d = __dirname", "await import('fs/promises')", "const a = process.argv[2]", "import 'node:fs'", "const u = 'https://x.test'; const r = createRequire(u)", "x.replace(/^https?:\\/\\//, ''); const d = __dirname"];
T('守卫能认出已知坏写法', bad.every(l => BAN.some(([re]) => re.test(stripComment(l)))), bad.filter(l => !BAN.some(([re]) => re.test(stripComment(l)))));
T('行尾注释里提到的写法不算', !BAN.some(([re]) => re.test(stripComment("const u = 'https://x.test'; // 不要用 createRequire"))));
const forms = ["import x from './a.mjs'", "import'./a.mjs'", "export * from'./a.mjs'", "await import('./a.mjs')", "import './a.mjs'"];
T('依赖图认得各种相对 import 写法', forms.every(l => relImports(l)[0] === './a.mjs'), forms.filter(l => relImports(l)[0] !== './a.mjs'));
console.log(`worker_runtime_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
