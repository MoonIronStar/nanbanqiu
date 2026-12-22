// run_all 自动发现的影子比对（#1603）：新增测试不用改 tests/run_all.mjs。
//   ① 自动发现 ⊇ 手写清单：tests/{static,unit,pg,frontend,admin} 下每个测试文件都有一项在跑（原来 tests/static/loc_shared_once.mjs 写了没人登记，从没跑过）
//   ② 新加文件（static / admin）不改 run_all 就自动出现
//   ③ 手写 add() 和自动发现的默认完全一样 = 多余，必须删（默认：pg / frontend 输出「<名>: N 通过/passed, 0 失败/failed」或「PASS <名>」、超时 300、无环境变量）
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const dump = (dir, ...a) => JSON.parse(spawnSync('node', [path.join(dir, 'tests', 'run_all.mjs'), '--list=json', ...a], { encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, NBQ_DIR: dir } }).stdout || '[]');
const full = dump(ROOT);
const files = new Set(full.flatMap(t => t.cmd).filter(c => typeof c === 'string').map(c => path.relative(path.join(ROOT, 'tests'), c)));
const PG_HELPERS = ['admin_kit', 'cluster', 'queries'];
const orphan = [['static', '.mjs'], ['unit', '.mjs'], ['pg', '.mjs'], ['frontend', '.js'], ['admin', '.js']].flatMap(([d, e]) => fs.readdirSync(path.join(ROOT, 'tests', d)).filter(f => f.endsWith(e) && !(d === 'pg' && PG_HELPERS.includes(f.slice(0, -e.length))) && !files.has(`${d}/${f}`)).map(f => `${d}/${f}`));
T('① 每个测试文件都有一项在跑（没有孤儿）', full.length > 100 && orphan.length === 0, orphan);
// ② 新加文件不改 run_all 就自动出现（admin/sweep 只在完整档，快速档不该被自动加进来）
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-autodisc2-'));
  try {
    fs.cpSync(path.join(ROOT, 'tests'), path.join(tmp, 'tests'), { recursive: true, filter: s => !/[\\/](reports|node_modules)$/.test(s) });
    fs.writeFileSync(path.join(tmp, 'tests', 'static', 'zz_probe.mjs'), 'console.log("1 passed, 0 failed")\n'); fs.writeFileSync(path.join(tmp, 'tests', 'admin', 'zz_probe.js'), 'console.log("zz_probe: 1 passed, 0 failed")\n');
    const ids = a => dump(tmp, ...a).map(t => t.id), got = ids([]), quick = ids(['--quick']), base = full.map(t => t.id);
    T('② 新加 tests/static、tests/admin 下的文件、不改 run_all → 自动出现', got.includes('static/zz_probe') && got.includes('admin/zz_probe') && got.length === base.length + 2, got.filter(i => !base.includes(i)));
    T('② 快速档不会把只在完整档登记的 admin/sweep 自动加进来', !quick.includes('admin/sweep') && quick.includes('admin/zz_probe'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) } }
// ③ 手写项 = 自动发现默认 → 多余（新增测试不要再往 run_all.mjs 里写）
const KB = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'spec', 'kb_two_arm.json'), 'utf8')), kbIds = new Set([...(KB.aria || []), ...Object.keys(KB.todo || {}), ...Object.keys(KB.js_only || {})]);   // 这些必须显式登记（unit/kb_two_arm）
const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const redundant = full.filter(t => !kbIds.has(t.id) && (() => { const m = /tests\/(pg|frontend)\/([^/]+)\.(mjs|js)$/.exec(String(t.cmd[t.cmd.length - 1])); if (!m || t.id !== `${m[1]}/${m[2]}`) return false; const n = esc(m[2]);
  return t.pass.length === 1 && [`/(^|\\n)${n}: \\d+ (passed, 0 failed|通过, 0 失败)(?!\\w)/`, `/(^|\\n)(${n}: \\d+ (passed, 0 failed|通过, 0 失败)|PASS ${n})(?!\\w)/`].includes(t.pass[0]) === false && t.timeout === 300 && !Object.keys(t.env).length && !t.solo && !t.slow && !t.snapshot && !t.db && t.needsExit0 && !t.cwd
    && [n + ': \\d+ 通过, 0 失败', n + ': \\d+ passed, 0 failed', 'PASS ' + n].includes(t.pass[0].replace(/^\/|\/$/g, '')) })()).map(t => t.id);
T('③ run_all.mjs 里没有和自动发现默认一样的多余 add()（删掉那行，文件放进 tests/ 目录就会自动跑）', redundant.length === 0, redundant);
console.log(`run_all_autodiscover: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
