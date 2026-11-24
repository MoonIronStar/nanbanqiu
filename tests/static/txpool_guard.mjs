// #136：事务池（Supavisor 6543，transaction 模式）守卫。事务池下，同一个客户端的两条语句可能落在不同的后端连接上，
//   所以「活得比一个事务长」的状态会静默出错（不报错，只是行为不对，压测里也看不出来）。静态拦这四类：
//   ① 会话级 SET（set / set session；`set local`、`update … set`、`on conflict … do update set` 不算）和 set_config(…, false)
//   ② LISTEN / UNLISTEN（NOTIFY / pg_notify 没问题，只拦收的那头）
//   ③ 会话级 advisory lock（pg_advisory_lock / pg_try_advisory_lock；`pg_advisory_xact_lock` 随事务释放，允许）
//   ④ 命名预处理语句（pg 的 { name, text } 查询配置、SQL 的 prepare / deallocate / execute）
//   范围：server/ 下所有 .mjs（迁移 .sql 经直连执行，不走池，不扫）。正反例自检在前，防止规则本身失效。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// 返回 [{ kind, text }]；kind ∈ set / set_config / listen / advisory / prepared
export function scan(src) {
  const out = [], hit = (kind, m) => out.push({ kind, text: src.slice(Math.max(0, m.index - 20), m.index + 70).replace(/\s+/g, ' ') });
  // ① 会话级 SET：只认「语句开头」的 set（文件头 / 引号 / 反引号 / 分号 / 左括号 / then 之后）；`update t set`、换行后的 `set`、`do update set` 前面是标识符，天然不算
  for (const m of src.matchAll(/(?:^|['"`;(]|\bthen\b)\s*set\s+(?!local\b)(?:session\s+)?[a-z_"]/gi)) {
    if (/^['"]/.test(m[0]) && /\bupdate\s+(?:only\s+)?[\w."]*["']$/i.test(src.slice(Math.max(0, m.index - 120), m.index + 1))) continue; // update "games" set …：引号是标识符的收尾，不是语句开头
    hit('set', m);
  }
  for (const m of src.matchAll(/set_config\s*\([^)]*,\s*(?:false|'f'|'false')\s*\)/gi)) hit('set_config', m);
  // ② LISTEN
  for (const m of src.matchAll(/(?:^|['"`;])\s*(?:un)?listen\s+[a-z_"*]/gim)) hit('listen', m);
  // ③ 会话级 advisory lock（xact 版本不匹配这个正则）
  for (const m of src.matchAll(/pg_(?:try_)?advisory_(?:lock|unlock)(?:_all|_shared)?\s*\(/gi)) hit('advisory', m);
  // ④ 命名预处理语句
  for (const m of src.matchAll(/\bname\s*:\s*['"`][^'"`]+['"`]\s*,\s*(?:text|values)\s*:/g)) hit('prepared', m);
  for (const m of src.matchAll(/\btext\s*:[^{};]*?,\s*name\s*:\s*['"`]/g)) hit('prepared', m);
  for (const m of src.matchAll(/(?:^|['"`;])\s*(?:prepare\s+[a-z_"]+\s*(?:\(|as\b)|deallocate\s+(?:prepare\s+)?[a-z_"]+|execute\s+[a-z_"]+\s*\()/gim)) hit('prepared', m);
  return out;
}

// ---- 规则自检：这些必须被抓到 ----
const BAD = {
  set: ["await c.query('set statement_timeout = 5000')", 'await c.query(`SET search_path TO public`)', "q('set session role nbq_user')", "q(`set time zone 'Australia/Melbourne'`)", "await cl.query('set role nbq_service')", "q('begin; set app.x = 1; commit')"],
  set_config: ["q(`select set_config('nbq.uid', $1, false)`, [u])"],
  listen: ["await c.query('listen nbq_events')", "q(`UNLISTEN *`)"],
  advisory: ["q('select pg_advisory_lock(42)')", "q('select pg_try_advisory_lock($1)', [k])", "q('select pg_advisory_unlock_all()')"],
  prepared: ["await c.query({ name: 'get_user', text: 'select 1', values: [] })", "c.query({ text: 'select 1', name: 'x' })", "q('prepare p as select 1')", "q('deallocate p')", "q('execute p(1)')"],
};
for (const [kind, arr] of Object.entries(BAD)) for (const s of arr) T(`自检·必须抓到 ${kind}：${s.slice(0, 50)}`, scan(s).some(h => h.kind === kind), scan(s));
// ---- 这些必须放行（事务内状态 / 普通 UPDATE）----
for (const s of ["await cl.query('begin'); await cl.query(`set local role ${role}`)", "q(`select set_config('nbq.uid', $1, true)`, [uid])", "q('update users set name = $1 where id = $2')", "q(`update games\n   set status = 'x',\n       at = now()\n where id = $1`)",
  "q(`insert into t(a) values ($1) on conflict (a) do update set b = excluded.b`)", "q('select pg_advisory_xact_lock(42)')", "q('select pg_notify($1, $2)', [c, p])", "q('select 1')", "const row = { name: 'sender', at: 1 }", 'q(`update "games" set a = 1`)', "q(`update t set a=1; update u\n set b=2`)"])
  T(`自检·必须放行：${s.replace(/\s+/g, ' ').slice(0, 56)}`, scan(s).length === 0, scan(s));

// ---- 真扫 server/ ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'migrations' || e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.mjs') ? [path.join(d, e.name)] : []);
const files = walk(path.join(DIR, 'server'));
T(`扫描范围：server/ 下 ${files.length} 个 .mjs（含 api/ 与 admin/ 的数据库入口）`, files.length >= 10 && files.some(f => f.endsWith(path.join('api', 'db.mjs'))) && files.some(f => f.endsWith(path.join('admin', 'auth.mjs'))), files.length);
const found = files.flatMap(f => scan(fs.readFileSync(f, 'utf8')).map(h => ({ file: path.relative(DIR, f), ...h })));
T('server/ 里没有会话级 SET / set_config(…,false) / LISTEN / 会话级 advisory lock / 命名预处理语句（事务池不安全）', found.length === 0, found);
// 事务内状态的唯一入口：db.mjs 用 begin + set local role；后台 auth.mjs 的 set_config 第三参数必须是 true
const db = fs.readFileSync(path.join(DIR, 'server/api/db.mjs'), 'utf8'), au = fs.readFileSync(path.join(DIR, 'server/admin/auth.mjs'), 'utf8');
T('api/db.mjs：每个请求 begin → set local role → commit，结束 end()', /query\('begin'\)/.test(db) && /set local role/.test(db) && /query\('commit'\)/.test(db) && /cl\.end\(\)/.test(db));
T('admin/auth.mjs：set_config 都带 true（事务内有效）', [...au.matchAll(/set_config\([^)]*\)/g)].length > 0 && [...au.matchAll(/set_config\([^)]*\)/g)].every(m => /,\s*true\s*\)$/.test(m[0])));
console.log(`txpool_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
