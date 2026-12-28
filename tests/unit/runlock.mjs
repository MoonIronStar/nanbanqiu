// tests/lib/runlock.mjs（复盘 E1，#1346）：有活着的 run_all → 提示；进程已死 / 锁坏了 → 忽略并占锁；CI / --list / 嵌套不管
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn, spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
import { acquire, release, waitTurn } from '../lib/runlock.mjs';
import { alive } from '../lib/alive.mjs';
import { syncBuiltinESMExports } from 'module'; import { writeStamp } from '../lib/stamp.mjs'; import { cleanGitEnv } from '../lib/git_env.mjs'; import { envIn } from '../lib/env_error.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'runlock-')), f = path.join(d, 'l');
const other = spawn(process.execPath, ['-e', 'setTimeout(()=>{}, 60000)']);
T('没有锁 → 占锁', acquire(f) === null && JSON.parse(fs.readFileSync(f, 'utf8')).pid === process.pid);
fs.writeFileSync(f, JSON.stringify({ pid: other.pid, at: 'x' }));
T('别的活进程持锁 → 返回它、不覆盖', acquire(f)?.pid === other.pid && JSON.parse(fs.readFileSync(f, 'utf8')).pid === other.pid);
const logs = [], browser = Array.from({ length: 8 }, () => ({ suite: 'frontend' }));
const w = (env, o = {}) => waitTurn({ args: {}, list: browser, env, file: f, pollMs: 20, log: m => logs.push(m), ...o });
T('小批 → 只提示、不排队', await w({}, { list: [{ suite: 'unit' }] }) === true && logs[0].includes(String(other.pid)), logs);
const n = logs.length; await w({ CI: 'true' }); await w({ NBQ_RUNALL_NESTED: '1' }); await w({}, { args: { list: true } }); T('CI / 嵌套 / --list 不管', logs.length === n, logs);
T('整批排队超时 → false（按环境问题退出）', await w({ NBQ_QUEUE_MAX_SEC: '0.1' }) === false && logs.some(m => m.includes('排队超过')), logs);
const env = {}; setTimeout(() => fs.rmSync(f), 150); const t0 = Date.now();
T('整批排队 → 前一个放锁后接着跑并占锁', await w(env) === true && Date.now() - t0 >= 100 && JSON.parse(fs.readFileSync(f, 'utf8')).pid === process.pid);
T('给子进程打嵌套标记', env.NBQ_RUNALL_NESTED === '1');
fs.writeFileSync(f, JSON.stringify({ pid: other.pid, at: 'x' })); const old = new Date(Date.now() - 16 * 60e3); fs.utimesSync(f, old, old);
T('进程号还在但 15 分钟没续锁（号被重用 / 卡死）→ 作废', acquire(f) === null);
fs.writeFileSync(f, JSON.stringify({ pid: other.pid, at: 'x' }));
release(f); T('不删别人的锁', fs.existsSync(f));
T('死进程的锁 → 忽略并占锁', acquire(f, { isAlive: () => false }) === null && JSON.parse(fs.readFileSync(f, 'utf8')).pid === process.pid);
release(f); T('自己的锁释放掉', !fs.existsSync(f));
fs.writeFileSync(f, 'garbage'); T('锁文件坏了 → 忽略', acquire(f) === null);
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'run_all.mjs'), 'utf8');
T('run_all 开跑前排队（注释掉不算）', /^[^\n\/]*\bawait waitTurn\(\{ args, list: LIST \}\)/m.test(src));
const gone = spawnSync(process.execPath, ['-e', '']).pid;   // 已退出的真进程：不给 isAlive，验默认判活
fs.writeFileSync(f, JSON.stringify({ pid: gone, at: 'x' })); T('默认判活认得出死进程', acquire(f) === null);
fs.rmSync(f);
const holder = spawn('sh', ['-c', 'sleep 0.5 & echo $!; exec sleep 30']);   // 子进程要在父进程换成 sleep 之后才退出（sleep 0 会被 sh 提前回收，偶发造不出僵尸）→ 没人 wait → 僵尸
const z = await new Promise(r => holder.stdout.once('data', x => r(Number(x))));
for (let i = 0; i < 50 && !spawnSync('ps', ['-o', 'stat=', '-p', String(z)], { encoding: 'utf8' }).stdout.trim().startsWith('Z'); i++) await new Promise(r => setTimeout(r, 100));
const stat = spawnSync('ps', ['-o', 'stat=', '-p', String(z)], { encoding: 'utf8' }).stdout.trim();
T('子进程确实成了僵尸（状态 Z）', stat.startsWith('Z'), [z, stat]);
fs.writeFileSync(f, JSON.stringify({ pid: z, at: 'x' })); T('持锁进程成了僵尸 → 作废', acquire(f) === null);
// 判活的两条「宁可当活着」（tests/lib/alive.mjs）。拿僵尸验 ps：查得到时判已退出，查不到才会判活
const PATH0 = process.env.PATH; process.env.PATH = path.join(d, 'no-bin');
try { T('ps 起不来 → 按活着算', alive(z) === true) } finally { process.env.PATH = PATH0 }
const kill0 = process.kill; process.kill = () => { throw Object.assign(new Error('eperm'), { code: 'EPERM' }) };
try { T('kill 报 EPERM（别的用户的进程）→ 按活着算', alive(other.pid) === true) } finally { process.kill = kill0 }
holder.kill(); fs.rmSync(f);
const lib = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'runlock.mjs')).href;
const child = spawnSync(process.execPath, ['--input-type=module', '-e', `import { waitTurn } from ${JSON.stringify(lib)}; import fs from 'fs'; await waitTurn({ args: {}, env: {}, file: ${JSON.stringify(f)} }); process.stdout.write(String(fs.existsSync(${JSON.stringify(f)})))`], { encoding: 'utf8' });
T('进程退出时释放自己的锁', child.status === 0 && child.stdout === 'true' && !fs.existsSync(f), [child.status, child.stdout, child.stderr]);
// 复核 1：拿锁时报资源耗尽 → 不能当成「没人持锁」，也不能删别人的锁
fs.writeFileSync(f, JSON.stringify({ pid: other.pid, at: 'x' }));
const flaky = (name, test) => { const real = fs[name]; fs[name] = (p, ...a) => { if (test(String(p))) throw Object.assign(new Error('boom'), { code: 'ENFILE' }); return real(p, ...a) }; syncBuiltinESMExports(); try { return acquire(f) } finally { fs[name] = real; syncBuiltinESMExports() } };
const held = () => JSON.parse(fs.readFileSync(f, 'utf8')).pid === other.pid;
T('写临时文件 ENFILE → 当作仍有人在跑', !!flaky('writeFileSync', p => p.startsWith(f + '.')) && held());
T('读锁 ENFILE → 不删活人的锁', !!flaky('readFileSync', p => p === f) && held());
T('接链接 ENOSPC 之类 → 同样当作仍有人在跑', !!flaky('linkSync', () => true) && held());
fs.rmSync(f);
// 复核 2：排队期间又提交了 → 测的不是这个内容，不盖戳
const repo = path.join(d, 'repo'); fs.mkdirSync(repo);
const g = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8', env: { ...cleanGitEnv(), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).stdout.trim();
g('init', '-q'); g('commit', '-qm', 'a', '--allow-empty'); const tree = g('rev-parse', 'HEAD^{tree}');
T('开跑时的树没变 → 盖戳', writeStamp(repo, 'nbq_changed_ok', tree) === true);
fs.writeFileSync(path.join(repo, 'x'), '1'); g('add', 'x'); g('commit', '-qm', 'b');
T('开跑后又提交过 → 不盖戳', writeStamp(repo, 'nbq_changed_ok', tree) === false);
T('run_all 盖戳带开跑时的树', (src.match(/writeStamp\(DIR, '[\w]+', START_TREE\)/g) || []).length === 2 && src.indexOf('const START_TREE') < src.indexOf("'build.mjs'"));
// 复核 3、4
T('只认报错行里的资源耗尽，断言名里的不算', envIn('FAIL ENFILE → 退出 2\nPASS EMFILE') === '' && envIn("x\nError: ENFILE: file table overflow") === 'ENFILE');
T('spawn 没给出 stdout（资源耗尽）→ 走 error 事件，不抛 TypeError', /if \(!p\.stdout\) return p\.once\('error'/.test(src));
// 资源耗尽 = 环境问题（退出 2），别的崩溃照旧 1
const lib2 = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'env_error.mjs')).href;
const crash = code => spawnSync(process.execPath, ['--input-type=module', '-e', `import { guardEnv } from ${JSON.stringify(lib2)}; guardEnv(); await new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('boom'), { code: ${JSON.stringify(code)} })), 5))`], { encoding: 'utf8' });
const c1 = crash('ENFILE'), c2 = crash('EOTHER');
T('ENFILE 崩溃 → 退出 2、说是环境问题', c1.status === 2 && /环境不满足/.test(c1.stderr), [c1.status, c1.stderr]);
T('别的崩溃 → 退出 1、保留原报错', c2.status === 1 && /boom/.test(c2.stderr), [c2.status, c2.stderr]);
T('run_all 装了环境守卫', /^guardEnv\(\);/m.test(src));
other.kill(); fs.rmSync(d, { recursive: true, force: true });
console.log(`runlock: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
