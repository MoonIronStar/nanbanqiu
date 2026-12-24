// tests/lib/runlock.mjs（复盘 E1，#1346）：有活着的 run_all → 提示；进程已死 / 锁坏了 → 忽略并占锁；CI / --list / 嵌套不管
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn, spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
import { acquire, release, warnIfBusy } from '../lib/runlock.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'runlock-')), f = path.join(d, 'l');
const other = spawn(process.execPath, ['-e', 'setTimeout(()=>{}, 60000)']);
T('没有锁 → 占锁', acquire(f) === null && JSON.parse(fs.readFileSync(f, 'utf8')).pid === process.pid);
fs.writeFileSync(f, JSON.stringify({ pid: other.pid, at: 'x' }));
T('别的活进程持锁 → 返回它、不覆盖', acquire(f)?.pid === other.pid && JSON.parse(fs.readFileSync(f, 'utf8')).pid === other.pid);
const logs = [], w = (env, args = {}) => warnIfBusy({ args, env, file: f, log: m => logs.push(m) });
w({}); T('提示里有进程号', logs.length === 1 && logs[0].includes(String(other.pid)), logs);
w({ CI: 'true' }); w({ NBQ_RUNALL_NESTED: '1' }); w({}, { list: true }); T('CI / 嵌套 / --list 不提示', logs.length === 1, logs);
const env = {}; w(env); T('给子进程打嵌套标记', env.NBQ_RUNALL_NESTED === '1');
release(f); T('不删别人的锁', fs.existsSync(f));
T('死进程的锁 → 忽略并占锁', acquire(f, { isAlive: () => false }) === null && JSON.parse(fs.readFileSync(f, 'utf8')).pid === process.pid);
release(f); T('自己的锁释放掉', !fs.existsSync(f));
fs.writeFileSync(f, 'garbage'); T('锁文件坏了 → 忽略', acquire(f) === null);
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'run_all.mjs'), 'utf8');
T('run_all 开跑时调用（注释掉不算）', /^[^\n\/]*\bwarnIfBusy\(\{ args \}\)/m.test(src));
const gone = spawnSync(process.execPath, ['-e', '']).pid;   // 已退出的真进程：不给 isAlive，验默认判活
fs.writeFileSync(f, JSON.stringify({ pid: gone, at: 'x' })); T('默认判活认得出死进程', acquire(f) === null);
fs.rmSync(f);
const lib = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'runlock.mjs')).href;
const child = spawnSync(process.execPath, ['--input-type=module', '-e', `import { warnIfBusy } from ${JSON.stringify(lib)}; import fs from 'fs'; warnIfBusy({ args: {}, env: {}, file: ${JSON.stringify(f)} }); process.stdout.write(String(fs.existsSync(${JSON.stringify(f)})))`], { encoding: 'utf8' });
T('进程退出时释放自己的锁', child.status === 0 && child.stdout === 'true' && !fs.existsSync(f), [child.status, child.stdout, child.stderr]);
other.kill(); fs.rmSync(d, { recursive: true, force: true });
console.log(`runlock: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
