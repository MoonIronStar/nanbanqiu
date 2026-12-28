// 在临时目录起一个真实的 PostgreSQL（+ PostGIS），跑完自动关掉。第四批 4c（同时操作）、4d（正式数据库）共用。
// 测试进程被打断（超时 SIGKILL、Ctrl-C、未捕获异常、process.exit）时走不到 c.stop()，pg_ctl 起的库又自成进程组、收不到信号，所以：
//   ① 每个库配一个看门进程，靠管道发现主人退出后立刻停库删目录；② 看门进程也没了的，下次 startCluster 按 owner.json 回收。
//   判断无主只看 owner.json 里记的进程（号 + 启动时间）；没有 owner.json 的目录一律不动（可能是旧代码的会话正在用）。
// 需要本机装有 PostgreSQL 15/16 和 PostGIS（Ubuntu：apt install postgresql postgresql-16-postgis-3）；NBQ_PGBIN 可指定 bin 目录。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execSync, execFileSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { alive } from '../lib/alive.mjs';
import { readSchema, schemaParts } from '../lib/schema.mjs';
export { alive };

const SELF = fileURLToPath(import.meta.url), PREFIX = 'nbq-pg-';
const root = () => process.getuid && process.getuid() === 0;   // initdb 不能用 root 跑：容器里换成 postgres 用户
const sh = cmd => execSync(root() ? `su postgres -s /bin/sh -c ${JSON.stringify(cmd)}` : cmd, { stdio: 'pipe' }).toString();
// TZ / LC_ALL 固定：不同会话的时区不一样时，同一个进程的启动时间也要读出同一个字符串
const ps = (pid, col) => { try { return execFileSync('ps', ['-ww', '-o', col + '=', '-p', String(pid)], { env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' }, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch (_) { return '' } };
// 进程号被别人复用（启动时间对不上）也算主人没了；查不到启动时间就当还在
const ownerGone = o => { if (!alive(o.pid)) return true; const now = ps(o.pid, 'lstart'); return !!(now && o.started && now !== o.started) };
// postmaster.pid 可能是残留的、进程号已被别的程序占用：命令行里带着这个目录才算本库的服务还在
function serverUp(dir) {
  let pid; try { pid = Number(fs.readFileSync(path.join(dir, 'data', 'postmaster.pid'), 'utf8').split('\n')[0]) } catch (_) { return false }
  if (!(pid > 0) || !alive(pid)) return false;
  const cmd = ps(pid, 'command'); return cmd ? cmd.includes(path.join(dir, 'data')) : true;
}
// 停库并删目录；停不掉就留着（owner.json 是下次回收的依据）
function stopDir(bin, dir) {
  if (serverUp(dir)) try { sh(`"${bin}/pg_ctl" -D "${dir}/data" -m immediate stop`) } catch (_) { }
  if (serverUp(dir)) return false;
  try { fs.rmSync(dir, { recursive: true, force: true }) } catch (_) { }
  return !fs.existsSync(dir);
}

export function reapOrphans(bin, tmp = os.tmpdir()) {
  const reaped = [];
  let names = []; try { names = fs.readdirSync(tmp).filter(n => n.startsWith(PREFIX)) } catch (_) { }
  for (const n of names) {
    const dir = path.join(tmp, n);
    let o; try { o = JSON.parse(fs.readFileSync(path.join(dir, 'owner.json'), 'utf8')) } catch (_) { continue }
    if (o.pid > 0 && ownerGone(o) && stopDir(bin, dir)) reaped.push(dir);
  }
  return reaped;
}

// 看门进程：detached（杀测试进程组时不连带）；stdin 管道在主人以任何方式退出时都会 EOF
function watch(bin, dir) {
  const w = spawn(process.execPath, [SELF, '--watch', bin, dir], { detached: true, stdio: ['pipe', 'ignore', 'ignore'] });
  w.on('error', () => { }); w.stdin?.on('error', () => { }); w.stdin?.unref(); w.unref();
}
if (process.argv[1] === SELF && process.argv[2] === '--watch') {
  const [bin, dir] = process.argv.slice(3);
  process.stdin.on('error', () => { }).on('close', async () => {
    // 主人可能死在 initdb / pg_ctl start 中途，子进程还在写：隔一秒再看，直到目录没了
    for (let i = 0; i < 30 && fs.existsSync(dir); i++) { stopDir(bin, dir); await new Promise(r => setTimeout(r, 1000)) }
  }).resume();
}

export function pgBin() {
  if (process.env.NBQ_PGBIN) return process.env.NBQ_PGBIN;
  const base = '/usr/lib/postgresql';
  if (!fs.existsSync(base)) return null;
  const v = fs.readdirSync(base).filter(x => fs.existsSync(path.join(base, x, 'bin', 'initdb'))).sort((a, b) => b - a)[0];
  return v ? path.join(base, v, 'bin') : null;
}

export function startCluster(settings = {}) {
  const bin = pgBin(); if (!bin) throw new Error('找不到 PostgreSQL（initdb）。安装：apt install postgresql postgresql-16-postgis-3，或设置 NBQ_PGBIN');
  reapOrphans(bin);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), PREFIX)), port = 55000 + Math.floor(Math.random() * 4000);
  fs.writeFileSync(path.join(dir, 'owner.json'), JSON.stringify({ pid: process.pid, started: ps(process.pid, 'lstart') }));
  fs.chmodSync(dir, 0o777);
  watch(bin, dir);
  try {
    sh(`"${bin}/initdb" -D "${dir}/data" -U postgres -A trust -E UTF8 --locale=${process.platform === 'darwin' ? 'C' : 'C.UTF-8'}`);   // macOS 没有 C.UTF-8 这个 locale，用 C（同为按字节排序）
    sh(`"${bin}/pg_ctl" -D "${dir}/data" -l "${dir}/log.txt" -w -o "-p ${port} -k ${dir} -c listen_addresses='' -c max_connections=60 -c deadlock_timeout=200ms${Object.entries(settings).map(([k, v]) => ` -c ${k}=${v}`).join('')}" start`);
  } catch (e) {
    try { e.message += '\n' + fs.readFileSync(path.join(dir, 'log.txt'), 'utf8').slice(-2000) } catch (_) { }
    stopDir(bin, dir); throw e;
  }
  const env = { ...process.env, PGHOST: dir, PGPORT: String(port), PGUSER: 'postgres' };
  const psql = (db, args) => execSync(`"${bin}/psql" -X -d ${db} ${args}`, { env, stdio: 'pipe', maxBuffer: 64 << 20 }).toString();
  return {
    bin, dir, port, host: dir, env, psql,
    version: () => psql('postgres', `-tAc "select version()"`).trim(),
    createdb: name => execSync(`"${bin}/createdb" ${name}`, { env, stdio: 'pipe' }),
    stop: () => { stopDir(bin, dir) },
  };
}

// 执行 SQL 文件，返回出错的语句（ON_ERROR_STOP=0，逐条报告）。建整库（schema.sql）时同目录的 schema.d/ 一起按序执行（tests/lib/schema.mjs）
export function loadSchema(c, db, file) {
  if (path.basename(file) === 'schema.sql' && schemaParts(path.dirname(file)).length) {
    const full = path.join(c.dir, 'schema_full.sql'); fs.writeFileSync(full, readSchema(path.dirname(file))); file = full;
  }
  let out = '';
  try { out = execSync(`"${c.bin}/psql" -X -q -d ${db} -v ON_ERROR_STOP=0 -f "${file}" 2>&1`, { env: c.env, stdio: 'pipe', maxBuffer: 64 << 20 }).toString() }
  catch (e) { out = (e.stdout || '') + (e.stderr || '') }
  return out.split('\n').filter(l => /ERROR:/.test(l));
}

// 场边配置从「设计稿第 1 版」起算的测试用：网球墙地图迁移（20261227_map_layers）加了话题 walls（未上线）并存成配置第 2 版，
//   这里拿掉那一层（地图层、话题 walls、版本 2 及以后），版本序号回到 1。迁移本身的行为在 pg/sb_config 开头单独断言。
export const SB_CONFIG_V1_RESET = `delete from map_place_posts; delete from map_places; delete from map_layers; delete from sb_topics where id in ('walls', 'courts');
  delete from sb_config_versions where version > 1; select setval('sb_config_versions_version_seq', 1)`;
