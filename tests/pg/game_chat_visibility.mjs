// 球局聊天可见范围（迁移 20270101_game_chat_visibility；技能 nanbanqiu-game-chat-visibility）：Han / Lauren / Tim 场景
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  for (const k of [1, 2]) { const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270101_game_chat_visibility.sql')); T(`迁移第 ${k} 次重跑无错误`, !again.length, again.slice(0, 3)) }
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const as = (uid) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query('set local role nbq_user'); await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  let un = 0; const mk = async (nick) => (await one(`insert into users(nickname, phone_e164, utr, gender, created_at) values ($1, $2, 5, 'm', now() - interval '3 days') returning id`, [nick, '+6140002' + String(1000 + ++un)])).id;
  const Han = await mk('Han'), Lauren = await mk('Lauren'), Tim = await mk('Tim');
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ('V','V','T', st_setsrid(st_makepoint(145.1,-37.8),4326)::geography, '{hard}','active','melb') returning id`)).id;
  const G = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, join_mode, city) values ('cv', $1, $2, now() + interval '2 days', 90, 'singles', 3, 1, 16, 'public', 'approve', 'melb') returning id`, [Han, V])).id;
  const han = as(Han), lauren = as(Lauren), tim = as(Tim);
  const join = (uid, g = G) => q(`insert into game_participants(game_id, user_id, role, status, via, approved_at, decided_at) values ($1, $2, 'player', 'approved', 'instant', now(), now()) on conflict (game_id, user_id) do update set status='approved', approved_at=now(), decided_at=now(), left_at=null`, [g, uid]);
  const msgs = async (who, t) => (await who(`select kind, body from messages where thread_id=$1 order by id`, [t])).rows;
  // 聊天室在 Lauren 加入前就存在（Han 先建），之后 Lauren 通过、Han 发话
  const Th = (await one(`insert into threads(kind, game_id) values ('game', $1) returning id`, [G])).id;
  await q(`insert into messages(thread_id, sender_id, body, created_at) values ($1, $2, '更早的一句', now() - interval '1 hour')`, [Th, Han]);
  await join(Lauren);
  await q(`insert into messages(thread_id, sender_id, body) values ($1, $2, '上午的消息')`, [Th, Han]);
  T('Lauren 通过后：看不到通过之前的消息，看得到之后的', JSON.stringify((await msgs(lauren, Th)).map(m => m.body)) === JSON.stringify(['Lauren 加入了球局', '上午的消息']), await msgs(lauren, Th));
  await q(`update game_participants set status='left', left_at=now() where game_id=$1 and user_id=$2`, [G, Lauren]);
  T('Lauren 退出后聊天不可见', (await msgs(lauren, Th)).length === 0);
  await new Promise(r => setTimeout(r, 30));
  await join(Tim);
  const th = await msgs(tim, Th);
  T('Tim 通过后：看不到上午的消息，也看不到 Lauren 的进出，第一行是自己加入', JSON.stringify(th.map(m => m.body)) === JSON.stringify(['Tim 加入了球局']), th);
  const hh = await msgs(han, Th);
  T('发起人看全部：更早、上午、Lauren 进、Lauren 退、Tim 进', hh.map(m => m.kind + ':' + m.body).join('|') === 'user:更早的一句|join:Lauren 加入了球局|user:上午的消息|leave:Lauren 退出了球局|join:Tim 加入了球局', hh);
  await new Promise(r => setTimeout(r, 30));
  await join(Lauren);   // 退出再加入：从最近一次通过起算
  const lb = await msgs(lauren, Th);
  T('Lauren 再加入：只看到自己再加入之后的行', lb.length === 1 && lb[0].body === 'Lauren 加入了球局', lb);
  T('Tim 看得到 Lauren 再加入', (await msgs(tim, Th)).map(m => m.body).join() === 'Tim 加入了球局,Lauren 加入了球局');
  // 系统行不进「最后一条」之外：用户不能伪造系统行
  const f = await tim(`insert into messages(thread_id, kind, subject_id, body) values ($1, 'join', $2, '伪造')`, [Th, Tim]); T('前台不能写系统行', !f.ok, f);
  const f2 = await tim(`insert into messages(thread_id, sender_id, body) values ($1, $2, 'Tim 的话')`, [Th, Tim]); T('成员照常发消息', f2.ok, f2);
  // 没有聊天室时不写系统行
  const G2 = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, join_mode, city) values ('cv2', $1, $2, now() + interval '2 days', 90, 'singles', 3, 1, 16, 'public', 'approve', 'melb') returning id`, [Han, V])).id;
  await join(Tim, G2); T('聊天室还没建时加入不写系统行', (await one(`select count(*)::int n from messages m join threads t on t.id = m.thread_id where t.game_id = $1`, [G2])).n === 0);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { if (pool) await pool.end(); c.stop() }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
