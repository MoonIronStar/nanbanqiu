// 一月看球 #1006（方案 §4.5）：投票清理任务 job_watch_cleanup。2027-03-31（墨尔本）之后只删 ao27 的投票；关注 / 我要去 / 别的活动不动；可重复跑；只有 nbq_service 能执行。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261220_watch_cleanup.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0], cnt = async (t, w = 'true') => +(await one(`select count(*) n from ${t} where ${w}`)).n;
  const as = async (role, sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  const job = async at => { const r = await as('nbq_service', `select job_watch_cleanup($1::timestamptz) n`, [at]); if (!r.ok) throw new Error(r.err); return +r.rows[0].n };
  const U = []; for (let i = 0; i < 3; i++) U.push((await one(`insert into users(nickname, phone_e164, utr, gender) values ($1,$2,5,'m') returning id`, ['U' + i, '+614000000' + i])).id);
  for (const u of U) {
    await q(`insert into watch_vote(user_id, event_id, poll_id, choice) values ($1,'ao27','champ',1), ($1,'ao27','mvp',0), ($1,'wimb27','champ',2)`, [u]);
    await q(`insert into watch_follow(user_id, event_id, player_key) values ($1,'ao27','sinner')`, [u]);
    await q(`insert into watch_attend(user_id, event_id, session_key) values ($1,'ao27','2027-01-20:n')`, [u]);
  }
  const jobRows = async () => cnt('job_runs', `job='watch_cleanup'`);

  T('3-31 墨尔本当天 23:59 之前不删', await job('2027-03-31 23:59+11') === 0 && await cnt('watch_vote') === 9);
  T('任务运行也记 job_runs', await jobRows() === 1);
  T('墨尔本 4-1 00:00 起算之后', await job('2027-04-01 00:00+11') === 6, await cnt('watch_vote'));
  T('只删了 ao27 的投票，别的活动的投票还在', await cnt('watch_vote', `event_id='ao27'`) === 0 && await cnt('watch_vote', `event_id='wimb27'`) === 3);
  T('关注 / 我要去不动', await cnt('watch_follow') === 3 && await cnt('watch_attend') === 3);
  T('重跑幂等（返回 0，数据不变）', await job('2027-05-01 00:00Z') === 0 && await cnt('watch_vote') === 3 && await cnt('watch_follow') === 3);
  T('每次运行记 job_runs', await jobRows() === 3);
  const r = await as('nbq_user', `select job_watch_cleanup(now())`); T('前台角色 nbq_user 不能执行', !r.ok, r);
  const v = await as('nbq_viewer', `select job_watch_cleanup(now())`); T('只读角色不能执行', !v.ok, v);
  const a = await as('nbq_admin', `select job_watch_cleanup(now())`); T('后台角色不能执行', !a.ok, a);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e)) } finally { await pool?.end().catch(() => { }); c.stop?.() }
console.log(`watch_cleanup: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
