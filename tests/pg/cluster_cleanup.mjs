// 临时库的自动清理：测试进程被打断也不能留下 postgres；回收只动主人已经不在的。全程用自己的 TMPDIR，不碰别的会话的库。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn, spawnSync, execFileSync } from 'child_process';
import { pathToFileURL, fileURLToPath } from 'url';

const MOD = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'cluster.mjs')).href;
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'c-')); fs.chmodSync(base, 0o755);
const env = { ...process.env, TMPDIR: base, ...(process.platform === 'darwin' ? { LC_ALL: 'C' } : {}) };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (cond, name) => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name) };
const dirs = () => fs.readdirSync(base).filter(n => n.startsWith('nbq-pg-')).map(n => path.join(base, n));
const pidOf = dir => { try { return Number(fs.readFileSync(path.join(dir, 'data/postmaster.pid'), 'utf8').split('\n')[0]) } catch (_) { return 0 } };
const { alive, pgBin, reapOrphans } = await import(MOD);
const up = pid => pid > 0 && alive(pid);
const until = async f => { for (let i = 0; i < 100 && !f(); i++) await sleep(200); return f() };

// 起一个子进程当「测试」：开库后打印 READY，再按 then 退出或挂着
function child(then) {
  const p = spawn(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(MOD)}); const c = m.startCluster(); console.log('READY ' + c.dir); ${then}`], { env });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  const done = new Promise(r => p.on('close', r));
  const ready = async () => { await until(() => /READY .+\n/.test(out) || p.exitCode !== null); const dir = out.match(/READY (.+)\n/)?.[1]; if (!dir) throw new Error(out.slice(-600)); return { dir, pid: pidOf(dir) } };
  return { p, done, ready };
}
const HANG = 'setInterval(() => {}, 1000);';

try {
  for (const [name, then, sig] of [['正常结束', 'c.stop();'], ['SIGKILL（超时）', HANG, 'SIGKILL'], ['SIGTERM', HANG, 'SIGTERM'], ['SIGINT（Ctrl-C）', HANG, 'SIGINT'],
    ['未捕获异常', "setTimeout(() => { throw new Error('x') }, 1000);"], ['中途 process.exit', 'setTimeout(() => process.exit(1), 1000);']]) {
    const t = child(then), { dir, pid } = await t.ready();
    if (sig) t.p.kill(sig);
    await t.done;
    ok(await until(() => !fs.existsSync(dir) && !up(pid)), name + '后库已停、目录已删');
  }

  const bad = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(MOD)}); m.startCluster({ no_such_setting: 1 })`], { env, encoding: 'utf8' });
  ok(bad.status !== 0 && /no_such_setting/.test(bad.stderr) && dirs().length === 0, '启动失败：报错带日志、不留目录');

  // 看门进程也被杀的情况：下次启动回收；主人还在的、没有归属记录的不动
  const live = child(HANG), a = await live.ready();
  const dead = child(HANG), b = await dead.ready();
  const watchers = execFileSync('ps', ['-ww', '-axo', 'pid=,command=']).toString().split('\n').filter(l => l.includes('--watch') && l.includes(b.dir));
  ok(watchers.length === 1, '每个库有一个看门进程');
  for (const l of watchers) process.kill(Number(l.trim().split(/\s+/)[0]), 'SIGKILL');
  dead.p.kill('SIGKILL'); await dead.done; await sleep(500);
  ok(up(b.pid), '看门进程被杀后实例确实残留');
  const unmarked = path.join(base, 'nbq-pg-unmarked'); fs.mkdirSync(unmarked);
  const next = child('c.stop();'); await next.ready(); await next.done;
  ok(!fs.existsSync(b.dir) && !up(b.pid), '下次启动回收了无主实例');
  ok(up(a.pid) && fs.existsSync(a.dir), '主人还在的实例没被动');
  ok(fs.existsSync(unmarked), '没有归属记录的目录没被动');
  live.p.kill('SIGKILL'); await live.done; await until(() => !fs.existsSync(a.dir));

  // 主人是僵尸（父进程不回收，如云端沙箱的 PID 1）：也算没了。sh 换成 sleep 后没人 wait 它的子进程
  // 子进程必须在 exec 之后才退出（之前退出会被 sh 收掉，造不出僵尸）：等父进程名变成 sleep 再杀
  const holder = spawn('sh', ['-c', 'sleep 30 & echo $!; exec sleep 30']);
  const z = await new Promise(r => holder.stdout.once('data', d => r(Number(d))));
  const col = (pid, c) => spawnSync('ps', ['-o', c + '=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim();
  await until(() => col(holder.pid, 'comm').endsWith('sleep'));
  process.kill(z, 'SIGKILL');
  ok(await until(() => col(z, 'stat').startsWith('Z')), '造出僵尸进程');
  const zdir = path.join(base, 'nbq-pg-zombie'); fs.mkdirSync(zdir);
  fs.writeFileSync(path.join(zdir, 'owner.json'), JSON.stringify({ pid: z }));
  reapOrphans(pgBin(), base);
  ok(!fs.existsSync(zdir), '主人是僵尸的实例被回收');
  holder.kill('SIGKILL');
} catch (e) { fail++; console.log('FAIL 异常', e.stack || e.message) }
finally {
  for (const d of dirs()) if (up(pidOf(d))) try { process.kill(pidOf(d), 'SIGQUIT') } catch (_) { }   // 只清自己 TMPDIR 里的
  await sleep(500); fs.rmSync(base, { recursive: true, force: true });
}
console.log(`cluster_cleanup: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
