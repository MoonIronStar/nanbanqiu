// 进程还活着吗（run_all 排队锁、临时 PostgreSQL 回收共用）。僵尸（Z）算已退出：父进程不回收时（云端沙箱的 PID 1），kill(pid, 0) 仍然成功。
//   查不到状态（ps 起不来）按还活着算：宁可多等，不误删别人的锁和库。
import { execFileSync } from 'child_process';

export const alive = pid => {
  try { process.kill(pid, 0) } catch (e) { if (e.code !== 'EPERM') return false }
  try { return !execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().startsWith('Z') } catch (_) { return true }
};
