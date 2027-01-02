// 不再碰面 N1b（方案 docs/design/球友偏好方案.md §15.4–15.5，ADR 0031 补充 1，迁移 20270117_no_meet_dm + 修订 20270118_no_meet_dm_fix）：
//   约、私信、加球友对「被设的人」不再报 blocked，落到普通状态；设的人自己照常报 blocked。
//   A 对 B 设了不再碰面（blocks A→B）。以前台球友身份按 API 的写法调用。
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };

const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const call = async (uid, sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query('set local role nbq_user'); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, v: r.rows[0] && Object.values(r.rows[0])[0], rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  const is = (r, code) => !r.ok && r.err === code;
  const id = n => '00000000-0000-0000-0000-0000000000' + String(n).padStart(2, '0');
  const U = { A: 1, B: 2, C: 3 }; for (const k in U) U[k] = id(U[k]);
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  for (const k in U) await q(`insert into users(id,phone_e164,nickname,utr,gender,pact_accepted_at,created_at) values ($1,$2,$3,5,'m',now(),now() - interval '30 days')`, [U[k], '+614000000' + U[k].slice(-2), k]);
  const V = id(90); await q(`insert into venues(id,name,short_name,suburb,postcode,location,surfaces,status) values ($1,'Brighton TC','Brighton TC','Brighton','3186','POINT(145 -37.9)','{hard}','active')`, [V]);
  const slot = async (off, hm) => (await q(`select ((mel_today() + $1::int)::timestamp + $2::time) at time zone 'Australia/Melbourne' as t`, [off, hm])).rows[0].t.toISOString();
  const t18 = await slot(1, '18:00'), t19 = await slot(1, '19:00');
  const IV = to => JSON.stringify({ to_user: to, starts_at: t18, ends_at: new Date(+new Date(t18) + 90 * 6e4).toISOString(), venue_id: V, game_type: 'singles' });
  const notifs = async (u, kind) => +(await one(`select count(*) from notifications where user_id = $1 and kind = $2`, [u, kind])).count;
  const setBlock = () => q(`insert into blocks(blocker_id, blocked_id) values ($1,$2) on conflict do nothing`, [U.A, U.B]);
  const unBlock = () => q(`delete from blocks`);
  let r;

  // ---------- 约 ----------
  // 设之前 A 约了 B（待回复）
  r = await call(U.A, `select api_invite($1)`, [IV(U.B)]); const inv0 = r.v; T('基线：A 约 B 成功', r.ok, r);
  await setBlock();
  r = await call(U.B, `select api_invite($1)`, [IV(U.A)]); const viaBlock = r;
  await unBlock(); await q(`update users set invite_from = 'none' where id = $1`, [U.A]);
  r = await call(U.B, `select api_invite($1)`, [IV(U.A)]); const viaClosed = r;
  await q(`update users set invite_from = 'all' where id = $1`, [U.A]); await setBlock();
  T('B 约 A → invite_closed', is(viaBlock, 'invite_closed'), viaBlock);
  T('与 A 关闭邀约时 B 看到的完全一样', JSON.stringify(viaBlock) === JSON.stringify(viaClosed), [viaBlock, viaClosed]);
  r = await call(U.A, `select api_invite($1)`, [IV(U.C)]); T('A 约第三人不受影响', r.ok, r);
  r = await call(U.B, `select api_invite_accept($1)`, [inv0]); T('B 接受设之前 A 发的邀约 → invite_ended（普通「已结束」）', is(r, 'invite_ended'), r);
  T('邀约没有成局', (await one(`select status::text from invites where id = $1`, [inv0])).status === 'pending');
  r = await call(U.B, `select api_invite_counter($1, $2)`, [inv0, JSON.stringify({ starts_at: t19, ends_at: new Date(+new Date(t19) + 90 * 6e4).toISOString() })]);
  T('B 对旧邀约回改时间 → invite_ended（与接受一致）', is(r, 'invite_ended'), r);
  T('A 没收到回改提醒', await notifs(U.A, 'invite_counter') === 0);
  r = await call(U.B, `select api_invite_decline($1, 'week', null)`, [inv0]); T('B 婉拒旧邀约：照常成功', r.ok, r);
  T('A 没收到婉拒提醒', await notifs(U.A, 'invite_declined') === 0);
  T('A 没收到任何来自 B 的邀约提醒', await notifs(U.A, 'invite') === 0 && await notifs(U.A, 'invite_accepted') === 0);
  await unBlock(); r = await call(U.B, `select api_invite($1)`, [IV(U.C)]); await setBlock();
  r = await call(U.C, `select api_invite_accept($1)`, [r.v]); T('第三人之间照常成局', r.ok, r);

  // ---------- 私信 ----------
  r = await call(U.B, `select api_thread_dm($1)`, [U.A]); const dm = r.v; T('B 打开和 A 的私信：照常（不露出）', r.ok && !!dm, r);
  r = await call(U.A, `select api_thread_dm($1)`, [U.B]); T('A（设的人）打开 → blocked', is(r, 'blocked'), r);
  r = await call(U.B, `select api_message_send($1, '周六打吗')`, [dm]); T('B 发消息：照常返回已发出', r.ok && r.v > 0, r);
  r = await call(U.B, `select count(*) from messages where thread_id = $1`, [dm]); T('B 自己看得到这条', +r.v === 1, r);
  r = await call(U.A, `select count(*) from messages where thread_id = $1`, [dm]); T('A 看不到', +r.v === 0, r);
  T('A 没收到聊天提醒', await notifs(U.A, 'chat') === 0);
  r = await call(U.A, `select api_message_send($1, '嗯')`, [dm]); T('A 在这个对话发消息 → blocked', is(r, 'blocked'), r);
  r = await call(U.B, `select api_message_send($1, 'https://x.com')`, [dm]); T('B 发链接照常被拦（检查不变）', is(r, 'message_link'), r);
  await unBlock();
  r = await call(U.B, `select api_message_send($1, '在吗')`, [dm]); T('取消后 B 再发：A 看得到新消息', r.ok && +(await call(U.A, `select count(*) from messages where thread_id = $1`, [dm])).v === 1, r);
  T('取消后新消息照常提醒 A', await notifs(U.A, 'chat') === 1);
  r = await call(U.A, `select count(*) from messages where thread_id = $1 and body = '周六打吗'`, [dm]); T('设期间那条仍然不给 A 看（不补送）', +r.v === 0, r);
  await setBlock();

  // ---------- 加球友 ----------
  const ask = (u, to) => call(u, `select api_buddy_request($1, 'qr')`, [to]);
  r = await ask(U.B, U.A); const b1 = r.v;
  T('B 扫 A → 看起来「已发出」', r.ok && b1.status === 'pending' && !!b1.id, r);
  T('那条记成已忽略、A 没收到提醒', (await one(`select status from buddy_requests where id = $1`, [b1.id])).status === 'ignored' && await notifs(U.A, 'buddy_request') === 0);
  r = await ask(U.B, U.A); T('B 再扫：返回原来那条（和被忽略时一样）', r.ok && r.v.status === 'pending' && r.v.id === b1.id, r);
  r = await call(U.B, `select api_buddies() v`); T('B 的「我发出的」里照常有这条（和普通被忽略一样）', r.ok && r.v.outgoing.some(o => o.id === b1.id), r);
  r = await call(U.A, `select api_buddies() v`); T('A 收到的申请里没有这条', r.ok && !r.v.incoming.length, r);
  await q(`update buddy_requests set expires_at = now() - interval '1 minute' where id = $1`, [b1.id]);
  r = await ask(U.B, U.A); T('过期后再扫：第二条，仍是「已发出」', r.ok && r.v.status === 'pending' && r.v.id !== b1.id, r);
  await q(`update buddy_requests set expires_at = now() - interval '1 minute' where id = $1`, [r.v.id]);
  r = await ask(U.B, U.A); T('30 天内被忽略 2 次后第 3 次 → buddy_limit（与普通路径相同）', is(r, 'buddy_limit'), r);
  r = await ask(U.A, U.B); T('A 扫 B → blocked', is(r, 'blocked'), r);
  await unBlock(); await q(`delete from buddy_requests`);
  r = await ask(U.A, U.B); T('设之前 A 扫过 B（待确认）', r.ok && r.v.status === 'pending', r);
  await setBlock();
  r = await ask(U.B, U.A); T('之后 B 扫 A：不会互扫成球友', r.ok && r.v.status === 'pending', r);
  T('没有成为球友', +(await one(`select count(*) from buddies`)).count === 0);
  await q(`insert into buddies(user_a, user_b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid))`, [U.A, U.B]);
  r = await call(U.B, `select api_buddies() v`); T('已是球友：B 的球友列表里 A 还在（看不出来）', r.ok && r.v.buddies.some(b => b.user_id === U.A), r);
  r = await call(U.A, `select api_buddies() v`); T('A 那边不显示 B', r.ok && !r.v.buddies.some(b => b.user_id === U.B), r);

  // ---------- 迁移可重复执行，函数与 schema.sql 一致 ----------
  const fns = ['nbq_i_blocked', 'api_invite', 'api_invite_accept', 'api_thread_dm', 'api_message_send', 'api_buddy_request', 'api_buddies', 'api_invite_counter', 'api_invite_decline'];
  const src = async fn => (await one(`select prosrc from pg_proc where proname = $1`, [fn])).prosrc;
  const before = await Promise.all(fns.map(src));
  const MIG = fs.readFileSync(path.join(DIR, 'server/migrations/20270117_no_meet_dm.sql'), 'utf8');
  const MIG2 = fs.readFileSync(path.join(DIR, 'server/migrations/20270118_no_meet_dm_fix.sql'), 'utf8');
  const MIG3 = fs.readFileSync(path.join(DIR, 'server/migrations/20270306_buddies_invite.sql'), 'utf8');   // #110 PR-A2：api_invite 又改了一次，按顺序补跑
  // 测试库的实际顺序：20270117 → 20270118 → 20270306；修订版再跑一次也不报错
  r = await q(MIG).then(() => q(MIG2)).then(() => q(MIG2)).then(() => q(MIG3)).then(() => ({ ok: true }), e => ({ ok: false, err: e.message })); T('迁移依次跑、修订版再跑一次不报错', r.ok, r);
  T('迁移里的函数与 schema.sql 一致', JSON.stringify(before) === JSON.stringify(await Promise.all(fns.map(src))));
  T('nbq_user 不能直接调 nbq_i_blocked', (await one(`select has_function_privilege('nbq_user', 'nbq_i_blocked(uuid,uuid)', 'execute') as v`)).v === false);
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`no_meet_dm: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
