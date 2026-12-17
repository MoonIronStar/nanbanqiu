// 一月看球 M3（#1006，ADR 0028，#23）：约看成员表、threads.kind 加 watch、通知枚举 watch_join。只测库结构与可见性；加入 / 退出接口在 #24，聊天与通知规则在 #25。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261216_watch_member.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const ok = async (sql, p) => pool.query(sql, p).then(() => true, e => e.message);
  const as = (role, uid) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  const mkUser = async n => (await one(`insert into users(nickname, phone_e164, utr, gender) values ($1, $2, 5, 'm') returning id`, [n, '+6140000' + String(Math.random()).slice(2, 6)])).id;
  const A = await mkUser('A'), B = await mkUser('B'), C = await mkUser('C'); const a = as('nbq_user', A), b = as('nbq_user', B), anon = as('nbq_user', null);
  const meetPost = async uid => { const id = (await one(`insert into sb_posts(user_id, city, body, forever, scene) values ($1,'melb','约看',true,'ao27') returning id`, [uid])).id;
    await pool.query(`insert into watch_post(post_id,event_id,session_key,meet_at,meet_place,capacity) values ($1,'ao27','2027-01-17:n','17:30','Rod Laver 入口',4)`, [id]); return id };
  const P = await meetPost(A);

  // threads：旧类型不变，新增 watch
  const g = await one(`insert into games(host_id, venue_id, type, starts_at, duration_min, capacity, utr_min, utr_max) select $1, (select id from venues limit 1), 'singles', now() + interval '1 day', 60, 2, 3, 6 returning id`, [A]).catch(() => null);
  T('dm 线程仍可建', await ok(`insert into threads(kind,user_a,user_b) values ('dm', least($1::uuid,$2::uuid), greatest($1::uuid,$2::uuid))`, [A, B]) === true);
  T('dm 的 user_a 必须小于 user_b', typeof await ok(`insert into threads(kind,user_a,user_b) values ('dm', greatest($1::uuid,$2::uuid), least($1::uuid,$2::uuid))`, [A, B]) === 'string');
  if (g) T('game 线程仍可建', await ok(`insert into threads(kind,game_id) values ('game',$1)`, [g.id]) === true);
  T('game 线程缺球局被拦', typeof await ok(`insert into threads(kind) values ('game')`) === 'string');
  const th = (await one(`insert into threads(kind) values ('watch') returning id`)).id;
  T('watch 线程可建（不挂球局、不挂私信双方）', !!th);
  T('watch 线程不能挂球局', g ? typeof await ok(`insert into threads(kind,game_id) values ('watch',$1)`, [g.id]) === 'string' : true);
  T('watch 线程不能带私信双方', typeof await ok(`insert into threads(kind,user_a,user_b) values ('watch',$1,$2)`, [A, B]) === 'string');
  T('未知类型被拦', typeof await ok(`insert into threads(kind) values ('group')`) === 'string');
  T('一帖一线程：帖子可指向 watch 线程', await ok(`update watch_post set thread_id=$1 where post_id=$2`, [th, P]) === true);
  const P2 = await meetPost(B);
  T('一帖一线程：第二张帖不能指向同一线程', typeof await ok(`update watch_post set thread_id=$1 where post_id=$2`, [th, P2]) === 'string');

  // 通知枚举
  T('notif_kind 有 watch_join', +(await one(`select count(*) n from pg_enum where enumtypid='notif_kind'::regtype and enumlabel='watch_join'`)).n === 1);

  // watch_member
  T('成员：发起人入组', await ok(`insert into watch_member(post_id,user_id,is_host) values ($1,$2,true)`, [P, A]) === true);
  T('成员：普通加入', await ok(`insert into watch_member(post_id,user_id) values ($1,$2)`, [P, B]) === true);
  T('成员：同一人不能重复入同一组', typeof await ok(`insert into watch_member(post_id,user_id) values ($1,$2)`, [P, B]) === 'string');
  T('成员：一张帖只有一个发起人', typeof await ok(`insert into watch_member(post_id,user_id,is_host) values ($1,$2,true)`, [P, C]) === 'string');
  T('成员：被移出必须有退出时间', typeof await ok(`update watch_member set removed=true where post_id=$1 and user_id=$2`, [P, B]) === 'string');
  T('成员：移出 = removed + left_at', await ok(`update watch_member set removed=true, left_at=now() where post_id=$1 and user_id=$2`, [P, B]) === true);
  T('成员：帖子不存在被拦', typeof await ok(`insert into watch_member(post_id,user_id) values (gen_random_uuid(),$1)`, [C]) === 'string');
  T('成员：删帖连带删成员', (await pool.query(`delete from sb_posts where id=$1`, [P2]), true) && +(await one(`select count(*) n from watch_member where post_id=$1`, [P2])).n === 0);
  T('成员：注销用户连带删行', await (async () => { const U = await mkUser('U'); await pool.query(`insert into watch_member(post_id,user_id) values ($1,$2)`, [P, U]); await pool.query(`delete from users where id=$1`, [U]); return +(await one(`select count(*) n from watch_member where user_id=$1`, [U])).n === 0 })());

  // 可见性：前台只读自己的行，不能写；匿名什么都读不到
  T('前台只读到自己的行', (await a(`select user_id from watch_member where post_id=$1`, [P])).rows.map(r => r.user_id).join() === A);
  T('别人的行读不到', (await b(`select 1 from watch_member where user_id=$1`, [A])).rows.length === 0);
  T('匿名读不到', (await anon(`select 1 from watch_member`)).rows.length === 0);
  T('前台不能直接加入（写走接口）', !(await b(`insert into watch_member(post_id,user_id) values ($1,$2)`, [P, B])).ok);
  T('前台不能改自己的行', !(await a(`update watch_member set left_at=now() where user_id=$1`, [A])).ok || +(await one(`select count(*) n from watch_member where user_id=$1 and left_at is not null`, [A])).n === 0);
  T('后台能读', (await as('nbq_admin')(`select 1 from watch_member`)).rows.length >= 2);
  T('watch 线程：在组成员读得到，被移出的读不到（#25）', (await a(`select 1 from threads where id=$1`, [th])).rows.length === 1 && (await b(`select 1 from threads where id=$1`, [th])).rows.length === 0);
} finally { await pool?.end(); c.stop?.() }
console.log(`watch_member: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
