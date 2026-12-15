// 一月看球 M2（#1006，ADR 0028）：scene 列、看球帖扩展行、关注 / 场次 / 投票表。只测库结构与可见性；接口在 #12 #13。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261215_watch_social.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const as = (role, uid) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  const mkUser = async n => (await one(`insert into users(nickname, phone_e164, utr, gender) values ($1, $2, 5, 'm') returning id`, [n, '+6140000' + String(Math.random()).slice(2, 6)])).id;
  const A = await mkUser('A'), B = await mkUser('B'); const a = as('nbq_user', A), b = as('nbq_user', B), anon = as('nbq_user', null);
  const post = async (uid, scene) => (await one(`insert into sb_posts(user_id, city, body, forever, scene) values ($1,'melb','看球帖',true,$2) returning id`, [uid, scene])).id;

  const p0 = await post(A, null), p1 = await post(A, 'ao27');
  T('旧帖 scene 为空', (await one(`select scene from sb_posts where id=$1`, [p0])).scene === null);
  T('scene 格式不对被拦', !(await pool.query(`insert into sb_posts(user_id, city, body, scene) values ($1,'melb','x','AO 27')`, [A]).then(() => ({ ok: true }), () => ({ ok: false }))).ok);
  T('前台能读 scene 列', (await anon(`select scene from sb_posts where id=$1`, [p1])).rows[0]?.scene === 'ao27');

  const ok = async (sql, p) => pool.query(sql, p).then(() => true, e => e.message);
  T('扩展行：普通看球帖', await ok(`insert into watch_post(post_id,event_id,player_key,session_key) values ($1,'ao27','sinner','2027-01-17:d')`, [p1]) === true);
  const p2 = await post(A, 'ao27'), p3 = await post(A, 'ao27'), p4 = await post(A, 'ao27');
  T('扩展行：约看帖（时间 + 地点 + 场次 + 名额）', await ok(`insert into watch_post(post_id,event_id,session_key,meet_at,meet_place,capacity) values ($1,'ao27','2027-01-17:n','17:30','Rod Laver 入口',4)`, [p2]) === true);
  T('约看缺地点被拦', typeof await ok(`insert into watch_post(post_id,event_id,session_key,meet_at) values ($1,'ao27','2027-01-17:n','17:30')`, [p3]) === 'string');
  T('约看缺场次被拦', typeof await ok(`insert into watch_post(post_id,event_id,meet_at,meet_place) values ($1,'ao27','17:30','x')`, [p3]) === 'string');
  T('名额只能 2/4/6', typeof await ok(`insert into watch_post(post_id,event_id,session_key,meet_at,meet_place,capacity) values ($1,'ao27','2027-01-17:n','17:30','x',5)`, [p3]) === 'string');
  T('场次键格式', typeof await ok(`insert into watch_post(post_id,event_id,session_key) values ($1,'ao27','2027-01-17')`, [p3]) === 'string');
  T('没有约看时不能带名额', typeof await ok(`insert into watch_post(post_id,event_id,capacity) values ($1,'ao27',4)`, [p3]) === 'string');
  T('删帖连带删扩展行', (await pool.query(`delete from sb_posts where id=$1`, [p2]), +(await one(`select count(*) n from watch_post where post_id=$1`, [p2])).n === 0));

  T('扩展行跟随帖子可见：匿名能读公开帖的扩展行', (await anon(`select 1 from watch_post where post_id=$1`, [p1])).rows.length === 1);
  await pool.query(`update sb_posts set status='hidden' where id=$1`, [p1]);
  T('后台隐藏后匿名读不到扩展行', (await anon(`select 1 from watch_post where post_id=$1`, [p1])).rows.length === 0);
  T('隐藏后作者本人仍能读', (await a(`select 1 from watch_post where post_id=$1`, [p1])).rows.length === 1);

  await pool.query(`insert into watch_follow(user_id,event_id,player_key) values ($1,'ao27','sinner'),($2,'ao27','sinner')`, [A, B]);
  await pool.query(`insert into watch_attend(user_id,event_id,session_key) values ($1,'ao27','2027-01-17:d'),($2,'ao27','2027-01-17:d')`, [A, B]);
  await pool.query(`insert into watch_vote(user_id,event_id,poll_id,choice) values ($1,'ao27','champ',3),($2,'ao27','champ',1)`, [A, B]);
  for (const t of ['watch_follow', 'watch_attend', 'watch_vote']) {
    T(`${t}：本人只看到自己的行`, (await a(`select user_id from ${t}`)).rows.length === 1 && (await a(`select user_id from ${t}`)).rows[0].user_id === A);
    T(`${t}：匿名什么都看不到`, (await anon(`select 1 from ${t}`)).rows.length === 0);
    T(`${t}：前台不能直接写（增删改都拦）`, !(await a(`delete from ${t}`)).ok && !(await a(`update ${t} set user_id = user_id`)).ok && !(await a(`insert into ${t} select * from ${t}`)).ok);
  }
  T('投票选项范围', typeof await ok(`insert into watch_vote(user_id,event_id,poll_id,choice) values ($1,'ao27','p2',99)`, [A]) === 'string');
  T('同一人同一球员只能关注一次', typeof await ok(`insert into watch_follow(user_id,event_id,player_key) values ($1,'ao27','sinner')`, [A]) === 'string');
  T('注销用户连带删三张表的行', (await pool.query(`delete from users where id=$1`, [B]), (+(await one(`select count(*) n from watch_follow where user_id=$1`, [B])).n + +(await one(`select count(*) n from watch_attend where user_id=$1`, [B])).n + +(await one(`select count(*) n from watch_vote where user_id=$1`, [B])).n) === 0));
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await pool?.end() } catch (_) { } c.stop();
console.log(`watch_social: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
