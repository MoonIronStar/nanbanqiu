// 同机排队（#1346 起只提示；12-25 改成排队）：两个整批测试并跑，浏览器项超时假红，打开文件数耗尽（ENFILE）时写日志直接崩。
//   锁在固定位置（各工作区、各会话共用同一把；不放 os.tmpdir()，会话沙箱的 TMPDIR 可能不同）。持锁者每 30 秒续一次；进程没了或 15 分钟没续 = 作废。
//   要浏览器 / 数据库的项 ≥ NBQ_QUEUE_MIN（默认 8）才排队，小批照旧只提示。NBQ_QUEUE=0 不排；NBQ_QUEUE_MAX_SEC 默认 5400。CI、--list、嵌套的 run_all 不管。
import fs from 'fs'; import os from 'os'; import path from 'path';
export const LOCK = path.join(os.homedir(), '.cache', 'nbq-tests', 'run_all.lock');
const STALE_MS = 15 * 60e3, LIGHT = ['static', 'unit', 'schema'];
const alive = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } };
// 返回正在跑的另一个进程 { pid, at }（没有 = null），并在没人时占锁。
//   资源耗尽时看不清锁的状态 → 按「还有人在跑」返回（继续排队），绝不删锁、绝不当成拿到了（复核 3b87ba9）。
const UNSURE = { pid: '?', at: '?' };
export function acquire(file = LOCK, { pid = process.pid, now = Date.now(), isAlive = alive } = {}) {
  const tmp = `${file}.${pid}`, short = e => /^(ENFILE|EMFILE|ENOSPC)$/.test(e.code);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify({ pid, at: new Date(now).toISOString() }));
    for (let i = 0; i < 3; i++) {
      try { fs.linkSync(tmp, file); return null } catch (e) { if (e.code !== 'EEXIST') throw e }
      let o = null, age = 0;
      try { const text = fs.readFileSync(file, 'utf8'); age = now - fs.statSync(file).mtimeMs; try { o = JSON.parse(text) } catch { /* 锁坏了 */ } }
      catch (e) { if (e.code === 'ENOENT') continue; return UNSURE }
      if (o?.pid === pid) return null;
      if (o?.pid > 0 && isAlive(o.pid) && age < STALE_MS) return o;
      fs.rmSync(file, { force: true });
    }
    return UNSURE;
  } catch (e) { return short(e) ? UNSURE : null /* 这台机器写不了锁 → 不挡测试 */ } finally { try { fs.rmSync(tmp, { force: true }) } catch { } }
}
export function release(file = LOCK, pid = process.pid) { try { if (JSON.parse(fs.readFileSync(file, 'utf8')).pid === pid) fs.rmSync(file) } catch { } }
function hold(file) {
  setInterval(() => { try { const t = new Date(); if (JSON.parse(fs.readFileSync(file, 'utf8')).pid === process.pid) fs.utimesSync(file, t, t) } catch { } }, 30e3).unref();
  process.on('exit', () => release(file));
}
// true = 可以开跑；false = 排队超时（调用方按环境问题退出 2）
export async function waitTurn({ args, list = [], env = process.env, log = console.log, file = env.NBQ_RUNLOCK || LOCK, pollMs = 5000, isAlive = alive }) {
  if (env.CI || args.list || env.NBQ_RUNALL_NESTED) return true;
  env.NBQ_RUNALL_NESTED = '1';
  let other = acquire(file, { isAlive });
  const heavy = list.filter(t => !LIGHT.includes(t.suite)).length >= (+env.NBQ_QUEUE_MIN || 8);
  if (!other) { hold(file); return true }
  if (!heavy || env.NBQ_QUEUE === '0') { log(`⚠️ 本机还有另一个 run_all 在跑（进程 ${other.pid}，${other.at} 起）：并跑会让浏览器测试超时假红`); return true }
  const max = (+env.NBQ_QUEUE_MAX_SEC || 5400) * 1000, t0 = Date.now(); let said = 0;
  while (other) {
    if (Date.now() - t0 >= max) { log(`环境不满足：排队超过 ${Math.round(max / 1000)} 秒，进程 ${other.pid}（${other.at} 起）还在跑测试`); return false }
    if (!said || Date.now() - said >= 300e3) { said = Date.now(); log(`⏳ 排队：本机另一个整批测试在跑（进程 ${other.pid}，${other.at} 起），跑完自动接着跑（NBQ_QUEUE=0 不排）`) }
    await new Promise(r => setTimeout(r, pollMs));
    other = acquire(file, { isAlive });
  }
  hold(file); return true;
}
