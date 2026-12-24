// 同机并跑提示（#1346）：两个会话在一台机器上同时跑整批测试，浏览器项会超时成假红。这里只提示、不拦、不排队。
//   锁文件里记进程号；进程不在了就当没有。CI、--list、测试里再起的 run_all（NBQ_RUNALL_NESTED）不管。
import fs from 'fs'; import os from 'os'; import path from 'path';
export const LOCK = path.join(os.tmpdir(), 'nbq_run_all.lock');
const alive = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } };
// 返回正在跑的另一个进程 { pid, at }（没有 = null），并在没人时占锁
export function acquire(file = LOCK, { pid = process.pid, now = Date.now(), isAlive = alive } = {}) {
  let other = null;
  try { const o = JSON.parse(fs.readFileSync(file, 'utf8')); if (o.pid > 0 && o.pid !== pid && isAlive(o.pid)) other = o } catch { /* 没有锁 / 锁坏了 */ }
  if (!other) try { fs.writeFileSync(file, JSON.stringify({ pid, at: new Date(now).toISOString() })) } catch { /* 写不了不影响测试 */ }
  return other;
}
export function release(file = LOCK, pid = process.pid) { try { if (JSON.parse(fs.readFileSync(file, 'utf8')).pid === pid) fs.rmSync(file) } catch { } }
export function warnIfBusy({ args, env = process.env, log = console.log, file = LOCK }) {
  if (env.CI || args.list || env.NBQ_RUNALL_NESTED) return null;
  env.NBQ_RUNALL_NESTED = '1';
  const other = acquire(file);
  if (other) log(`⚠️ 本机还有另一个 run_all 在跑（进程 ${other.pid}，${other.at} 起）：并跑会让浏览器测试超时假红。建议等它跑完，或加 --jobs=1`);
  else process.on('exit', () => release(file));
  return other;
}
