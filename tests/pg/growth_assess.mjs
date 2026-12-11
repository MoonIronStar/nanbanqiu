// 我的网球手帐 P1a-2（#992，ADR 0025 D1/D2）：growth_assessments（自评，当天覆盖）+ growth_skips（先不写）的校验、权限、读回、导出、注销、迁移可重复。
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
  const q = (s, p) => pool.query(s, p);
  const as = async (uid, sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query('set local role nbq_user'); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, v: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const assess = (uid, x) => as(uid, 'select api_growth_assess($1::jsonb) v', [JSON.stringify(x)]);
  const skip = (uid, g) => as(uid, 'select api_growth_skip($1) v', [g]);
  const get = async uid => (await as(uid, 'select api_growth_get() v')).v;
  const bad = (r, code, detail) => !r.ok && r.err === code && (detail === undefined || r.detail === detail);
  const id = n => '00000000-0000-0000-0000-0000000000' + String(n).padStart(2, '0'); const A = id(1), B = id(2);
  for (const [u, nm] of [[A, 'Amy'], [B, 'Ben']]) await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,$3,5)`, [u, '+6140000' + u.slice(-4), nm]);
  const today = (await q(`select mel_today()::text d`)).rows[0].d;

  // —— 自评：六项 1–5 或空，当天覆盖
  let r = await assess(A, { serve: 3, forehand: 4, backhand: 2, volley: 3, footwork: 3, mental: 4 });
  T('自评：返回当天那行', r.ok && r.v.assessed_on === today && r.v.forehand === 4 && !('user_id' in r.v), r);
  r = await assess(A, { serve: 5, mental: null });
  T('当天再提交 = 覆盖（没给的项变空）', r.ok && r.v.serve === 5 && r.v.forehand === null && +(await q('select count(*) from growth_assessments where user_id=$1', [A])).rows[0].count === 1, r);
  T('分数只收 1–5 整数', bad(await assess(A, { serve: 6 }), 'invalid', 'serve') && bad(await assess(A, { forehand: 0 }), 'invalid', 'forehand') && bad(await assess(A, { backhand: 2.5 }), 'invalid', 'backhand') && bad(await assess(A, { volley: '3' }), 'invalid', 'volley'));
  T('六项全空不收', bad(await assess(A, {}), 'invalid', 'empty'));
  T('不是对象不收', bad(await as(A, `select api_growth_assess('[1]'::jsonb) v`), 'invalid', 'body'));
  await q(`insert into growth_assessments(user_id, assessed_on, serve) values ($1, mel_today() - 180, 2)`, [A]);
  let G = await get(A); T('读回：assess 按日期升序，历史全留', G.assess.length === 2 && G.assess[0].serve === 2 && G.assess[1].serve === 5 && Array.isArray(G.skips) && Array.isArray(G.logs), G);
  T('别人读不到自评', (await get(B)).assess.length === 0 && (await as(B, 'select count(*)::int v from growth_assessments')).v === 0);
  T('nbq_user 不能直接写自评表', !(await as(A, `insert into growth_assessments(user_id, assessed_on) values ('${A}', current_date)`)).ok);
  T('没登录 → login_required', bad(await assess(null, { serve: 3 }), 'login_required'));

  // —— 先不写：球局归属同 api_growth_save
  const V = (await q(`select id from venues limit 1`)).rows[0]?.id || (await q(`insert into venues(name,short_name,location) values ('Test Park','Test Park','POINT(144.9 -37.8)') returning id`)).rows[0].id;
  // 先建 open 再改状态：直接插已取消的局会报 game_closed（已结束的可以直接插）
  const mk = async (host, ago, st = 'completed') => { const g = (await q(`insert into games(share_code,game_type,capacity,utr_min,utr_max,host_id,venue_id,starts_at,duration_min) values (substr(md5(random()::text),1,8),'singles',2,1,16,$1,$2,now() - $3::interval,60) returning id`, [host, V, ago])).rows[0].id;
    if (st !== 'open') await q(`update games set status=$2::game_status, cancelled_at = case when $3 then now() end where id=$1`, [g, st, st === 'cancelled']); return g };
  let gEnd, gFuture, gCancel, mkErr = null;
  try { gEnd = await mk(B, '3 hours'); gFuture = await mk(B, '-3 hours', 'open'); gCancel = await mk(B, '3 hours', 'cancelled') } catch (e) { mkErr = e.message }
  if (mkErr) T('建测试球局', false, mkErr); else {
    T('没参加的球局不能 skip', bad(await skip(A, gEnd), 'invalid', 'game_id'));
    await q(`insert into game_participants(game_id, user_id, status) values ($1, $2, 'pending')`, [gEnd, A]);
    T('还在 pending 的参与者不能 skip', bad(await skip(A, gEnd), 'invalid', 'game_id'));
    await q(`update game_participants set status = 'approved' where game_id = $1 and user_id = $2`, [gEnd, A]);
    T('已通过参与者 skip 成功，重复点不报错', (await skip(A, gEnd)).ok && (await skip(A, gEnd)).ok && +(await q('select count(*) from growth_skips where user_id=$1', [A])).rows[0].count === 1);
    T('发起人也能 skip', (await skip(B, gEnd)).ok);
    T('没结束 / 取消的不能 skip', bad(await skip(B, gFuture), 'invalid', 'game_id') && bad(await skip(B, gCancel), 'invalid', 'game_id'));
    G = await get(A); T('读回：skips 是球局号数组', G.skips.length === 1 && G.skips[0] === gEnd, G.skips);
    T('别人读不到 skip', (await as(id(3), 'select count(*)::int v from growth_skips')).v === 0);
  }

  // —— 导出 / 注销
  await q(`delete from rate_hits`).catch(() => { });
  r = await as(A, 'select api_export_me() v'); T('导出 growth 含 logs / assessments / skips', r.ok && Array.isArray(r.v.growth.logs) && r.v.growth.assessments.length === 2 && r.v.growth.skips.length === (mkErr ? 0 : 1), r.ok ? r.v.growth : r);
  await q(`update users set status = 'deleted', status_since = now() - interval '31 days' where id = $1`, [A]);
  await q(`select job_anonymize_deleted()`);
  T('注销满 30 天：自评、skip 都删了，别人的不动', +(await q('select count(*) from growth_assessments where user_id=$1', [A])).rows[0].count === 0 && +(await q('select count(*) from growth_skips where user_id=$1', [A])).rows[0].count === 0
    && (mkErr || +(await q('select count(*) from growth_skips where user_id=$1', [B])).rows[0].count === 1));

  // —— 迁移可重复，且函数与 schema.sql 一致
  const src = async n => (await q(`select prosrc from pg_proc where proname = $1`, [n])).rows[0].prosrc;
  const names = ['api_growth_get', 'api_growth_assess', 'api_growth_skip', 'nbq_growth_export', 'nbq_growth_wipe'];
  const before = await Promise.all(names.map(src));
  const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20261209_growth_assess.sql'), 'utf8');
  let e1 = null; try { await q(mig); await q(mig); for (const m of ['20261211_growth_open', '20261211_growth_open_v2', '20261211_growth_open_v3']) await q(fs.readFileSync(path.join(DIR, 'server/migrations', m + '.sql'), 'utf8')) /* #1254 重新定义过 get / export / wipe，按顺序再跑 */ } catch (e) { e1 = e.message } T('迁移连跑两次不报错', e1 === null, e1);
  T('迁移里的函数与 schema.sql 一致', (await Promise.all(names.map(src))).every((s, i) => s === before[i]));
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`growth_assess: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
