// 本机没有 PostgreSQL + PostGIS（Mac 常见）：本地 --changed 把要数据库的项记为「跳过（CI 跑）」，其余照跑、照盖戳（#1040）。
// CI 里、或点名跑（--only / --grep / 不带 --changed）不跳：让 run_all 照旧报错或失败。
import fs from 'node:fs'; import path from 'node:path';
export function pgReady(env = process.env) {
  if (env.NBQ_PGBIN) return true;
  const has = (base, ...f) => fs.existsSync(base) && fs.readdirSync(base).some(v => fs.existsSync(path.join(base, v, ...f)));
  return has('/usr/lib/postgresql', 'bin', 'initdb') && has('/usr/share/postgresql', 'extension', 'postgis.control');
}
export const needsDb = t => t.suite === 'pg' || !!t.db;
export function splitNoDb(list, { args, ci, ready }) {
  if (ready || ci || !args.changed || args.only || args.grep) return { run: list, skipped: [] };
  return { run: list.filter(t => !needsDb(t)), skipped: list.filter(needsDb).map(t => t.id) };
}
