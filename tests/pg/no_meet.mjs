// 不再碰面 N1a（方案 docs/design/球友偏好方案.md §15.4，ADR 0031 补充 1，迁移 20270114_no_meet_games + 修订 20270115_no_meet_fix、20270116_no_meet_join_order）：
//   局的双向不可见（发起人或已加入的人里有 TA → 公开局看不到），加入 / 申请 / 通过时按普通「满员」处理，对方看不出原因。
//   以前台球友身份按 API 的写法调用（begin; set local role nbq_user; set_config('nbq.uid', …); select api_xxx(…); commit）。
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
  const U = { H: 1, A: 2, B: 3, X: 4, H2: 5 }; for (const k in U) U[k] = id(U[k]);
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  for (const k in U) await q(`insert into users(id,phone_e164,nickname,utr,gender,pact_accepted_at) values ($1,$2,$3,5,'m',now())`, [U[k], '+614000000' + U[k].slice(-2), k]);
  const V = id(90); await q(`insert into venues(id,name,short_name,suburb,postcode,location,surfaces,status) values ($1,'Brighton TC','Brighton TC','Brighton','3186','POINT(145 -37.9)','{hard}','active')`, [V]);
  let n = 0; const game = async (host, mode = 'approve', start = "now() + interval '30 hours'") => (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,visibility,join_mode)
    values ($1,$2,$3,${start},90,'doubles',4,3,7,'public',$4) returning id`, ['nm' + (++n), host, V, mode])).id;
  const join = (g, u, st = 'approved') => q(`insert into game_participants(game_id,user_id,status,approved_at) values ($1,$2,$3::part_status, case when $3::text = 'approved' then now() end)`, [g, u, st]);
  const sees = async (u, g) => +(await call(u, `select count(*) from api_game_cards where id = $1`, [g])).v === 1;
  const part = async (g, u) => await one(`select status::text, decline_reason from game_participants where game_id=$1 and user_id=$2`, [g, u]);
  let r;

  // 没有不再碰面时一切照常（基线）
  const G0 = await game(U.H); await join(G0, U.B);
  T('基线：没设时 A 看得到 B 已加入的局', await sees(U.A, G0));

  await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [U.A, U.B]);   // A 对 B 点了不再碰面

  // ---------- ① 别人发起、对方已加入的局：双向不可见 ----------
  T('别人的局里有 B（已加入）→ A 看不到', !(await sees(U.A, G0)));
  T('第三人 X 照常看得到', await sees(U.X, G0));
  T('B 自己照常看得到（已加入）', await sees(U.B, G0));
  const G1 = await game(U.H); await join(G1, U.A);
  T('别人的局里有 A（已加入）→ B 也看不到（双向）', !(await sees(U.B, G1)));
  T('A 照常看得到自己已加入的局', await sees(U.A, G1));
  const Gp = await game(U.H); await join(Gp, U.B, 'pending');
  T('B 只是待确认（还没加入）→ A 仍看得到', await sees(U.A, Gp));

  // ---------- ② 加入 / 申请：按普通「满员」处理，不报 blocked ----------
  r = await call(U.A, `select api_apply($1)`, [G0]); T('A 申请有 B 的局 → not_found（局本来就看不到，与已结束相同）', is(r, 'not_found'), r);
  const Gi = await game(U.H, 'instant', "now() + interval '1 hour'"); await join(Gi, U.B);
  r = await call(U.A, `select api_join($1)`, [Gi]); T('A 直接加入有 B 的局 → not_found', is(r, 'not_found'), r);
  const GB = await game(U.B);
  T('B 发起的局 A 看不到', !(await sees(U.A, GB)));
  r = await call(U.A, `select api_apply($1)`, [GB]); T('A 申请 B 发起的局 → not_found（局本来就看不到，与已结束相同）', is(r, 'not_found'), r);
  const GA = await game(U.A);
  r = await call(U.B, `select api_apply($1)`, [GA]); T('被设的 B 申请 A 发起的局 → not_found（看不出被设）', is(r, 'not_found'), r);
  r = await call(U.X, `select api_apply($1)`, [GA]); T('第三人 X 申请 A 的局照常', r.ok, r);

  // ---------- ③ 两人先后申请同一场：后到的一方提交即「满员」，发起人看不到这条申请 ----------
  const G2 = await game(U.H2);
  T('A 先申请', (await call(U.A, `select api_apply($1)`, [G2])).ok);
  r = await call(U.B, `select api_apply($1)`, [G2]); T('B 后申请 → game_full（对方的待确认也算）', is(r, 'game_full'), r);
  T('发起人那边没有 B 的申请', !(await part(G2, U.B)));
  T('待确认不影响可见：B 仍看得到这局', await sees(U.B, G2));
  r = await call(U.H2, `select api_approve($1,$2)`, [G2, U.A]); T('发起人照常通过 A', r.ok, r);

  // ---------- ③b 设之前两人都已在等确认：先通过的一方，另一方按满员结束；之后看不到这局、也不收「有空位了」 ----------
  const G2b = await game(U.H2); await q(`delete from blocks`); await join(G2b, U.A, 'pending'); await join(G2b, U.B, 'pending'); await join(G2b, U.X);
  await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [U.A, U.B]);
  r = await call(U.H2, `select api_approve($1,$2)`, [G2b, U.B]); T('发起人通过 B', r.ok, r);
  T('A 的申请按满员自动结束', JSON.stringify(await part(G2b, U.A)) === JSON.stringify({ status: 'rejected', decline_reason: 'full_auto' }), await part(G2b, U.A));
  T('A 收到普通的「满员」通知', !!(await one(`select 1 x from notifications where user_id=$1 and game_id=$2 and kind='full'`, [U.A, G2b])));
  T('被按满员结束后 A 看不到这局（不会看到「其实没满」）', !(await sees(U.A, G2b)));
  r = await call(U.H2, `select api_approve($1,$2)`, [G2b, U.A]); T('发起人再点通过 A → 不成功（与普通满员后点通过相同）', !r.ok, r);
  r = await call(U.X, `select api_leave($1)`, [G2b]); T('X 退出', r.ok, r);
  T('B 还在：A 不收「有空位了」', !(await one(`select 1 x from notifications where user_id=$1 and game_id=$2 and kind='reopen'`, [U.A, G2b])));
  r = await call(U.B, `select api_leave($1)`, [G2b]); T('B 退出', r.ok, r);
  T('B 走了：A 照常收「有空位了」', !!(await one(`select 1 x from notifications where user_id=$1 and game_id=$2 and kind='reopen'`, [U.A, G2b])));
  T('B 走了：A 又看得到这局', await sees(U.A, G2b));

  // ---------- ④ 兜底：绕过前面的检查直接通过 / 直接加入，也按满员处理 ----------
  const G3 = await game(U.H); await join(G3, U.B); await join(G3, U.A, 'pending');
  await q(`update game_participants set status='approved', approved_at=now() where game_id=$1 and user_id=$2`, [G3, U.A]);
  T('通过时局里已有 B → 按满员自动结束', (await part(G3, U.A)).decline_reason === 'full_auto', await part(G3, U.A));
  const G4 = await game(U.H); await join(G4, U.B);
  r = await q(`insert into game_participants(game_id,user_id,status,via,approved_at) values ($1,$2,'approved','instant',now())`, [G4, U.A]).then(() => ({ ok: true }), e => ({ ok: false, err: e.message }));
  T('直接写入已加入 → game_full，整笔失败', is(r, 'game_full'), r);

  // ---------- ④b 报错和平常一致：看不到的局按 not_found，不提前露出「满员」 ----------
  { const Gpv = (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,visibility,join_mode) values ('nmpv',$1,$2,now()+interval '30 hours',90,'doubles',4,3,7,'private','approve') returning id`, [U.H, V])).id;
    await join(Gpv, U.B);
    r = await call(U.A, `select api_apply($1)`, [Gpv]); T('私人局（有 B）→ not_found，与没有 B 时相同', is(r, 'not_found'), r);
    const Gc = await game(U.H); await join(Gc, U.B); await q(`update games set status='cancelled' where id=$1`, [Gc]);
    r = await call(U.A, `select api_apply($1)`, [Gc]); T('已取消（有 B）→ not_found（这局对 A 本来就看不到）', is(r, 'not_found'), r);
    const Gs = await game(U.H, 'approve', "now() - interval '10 minutes'"); await join(Gs, U.B);
    r = await call(U.A, `select api_apply($1)`, [Gs]); T('已开打 30 分钟内（有 B）→ not_found，不报满员', is(r, 'not_found'), r);
    r = await call(U.A, `select nbq_nomeet_in_game($1,$2)`, [Gc, U.B]); T('前台角色不能直接调 nbq_nomeet_in_game', !r.ok, r); }

  // ---------- ⑤ 设之前已经一起在的局：双方照常可见（由前台提醒，N2） ----------
  const G5 = await game(U.H); await q(`delete from blocks`); await join(G5, U.A); await join(G5, U.B); await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [U.A, U.B]);
  T('设之前已一起加入的局：A、B 都照常看得到', (await sees(U.A, G5)) && (await sees(U.B, G5)));
  r = await call(U.A, `select api_apply($1)`, [G5]); T('已一起加入后 A 再申请 → already_applied（与没设时相同）', is(r, 'already_applied'), r);
  r = await call(U.A, `select api_join($1)`, [G5]); T('已一起加入后 A 再直接加入 → already_applied', is(r, 'already_applied'), r);
  { const G5p = await game(U.H); await q(`delete from blocks`); await join(G5p, U.A, 'pending'); await join(G5p, U.B, 'pending'); await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [U.A, U.B]);
    r = await call(U.A, `select api_apply($1)`, [G5p]); T('两人都待确认后 A 再申请 → already_applied', is(r, 'already_applied'), r); }

  // ---------- ⑥ 恢复：删掉 blocks 后一切回到原样 ----------
  await q(`delete from blocks`);
  T('恢复后 A 又看得到有 B 的局', await sees(U.A, G0));
  r = await call(U.A, `select api_apply($1)`, [G0]); T('恢复后 A 可以申请', r.ok, r);

  // ---------- ⑦ 迁移可重复执行，函数与 schema.sql 一致 ----------
  const src = async fn => (await one(`select prosrc from pg_proc where proname = $1`, [fn])).prosrc;
  const before = await Promise.all(['game_visible', 'nbq_join_checks', 'nbq_nomeet_in_game', 'nbq_nomeet_conflict', 'gp_nomeet_guard', 'gp_nomeet_after', 'api_leave'].map(src));
  const MIG14 = fs.readFileSync(path.join(DIR, 'server/migrations/20270114_no_meet_games.sql'), 'utf8');
  const MIG15 = fs.readFileSync(path.join(DIR, 'server/migrations/20270115_no_meet_fix.sql'), 'utf8');
  const MIG = fs.readFileSync(path.join(DIR, 'server/migrations/20270116_no_meet_join_order.sql'), 'utf8');
  const MIG31 = fs.readFileSync(path.join(DIR, 'server/migrations/20270131_after_game_p0.sql'), 'utf8');   // 之后又替换了 api_leave
  // 测试库的实际顺序：20270114 → 20270115 → 20270116 → 20270131；最后一版再跑一次也不报错
  r = await q(MIG14).then(() => q(MIG15)).then(() => q(MIG)).then(() => q(MIG)).then(() => q(MIG31)).then(() => q(MIG31)).then(() => ({ ok: true }), e => ({ ok: false, err: e.message })); T('迁移连跑两次不报错', r.ok, r);
  const after = await Promise.all(['game_visible', 'nbq_join_checks', 'nbq_nomeet_in_game', 'nbq_nomeet_conflict', 'gp_nomeet_guard', 'gp_nomeet_after', 'api_leave'].map(src));
  T('迁移里的函数与 schema.sql 一致', JSON.stringify(before) === JSON.stringify(after));
  const userCan = (await one(`select has_function_privilege('nbq_user', 'nbq_nomeet_in_game(uuid,uuid)', 'execute') as v`)).v;
  T('先跑旧版再跑修订后 nbq_user 仍不能直接调 nbq_nomeet_in_game', userCan === false);
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`no_meet: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
