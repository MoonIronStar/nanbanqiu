// 球友偏好 S2（ADR 0031，迁移 20261226_pref_v2）：少遇到的原因、私信静音改成可选、风险不计水平 / 打法、多遇到提醒的总量上限、服务端事件表。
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
  const call = async (uid, sql, params, role = 'nbq_user') => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, v: r.rows[0] && Object.values(r.rows[0])[0], rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const is = (r, code) => !r.ok && r.err === code;
  const id = n => '00000000-0000-0000-0000-0000000000' + String(n).padStart(2, '0');
  const U = { H: 1, A: 2, B: 3, C: 4, D: 5, E: 6, F: 7, K: 8 }; for (const k in U) U[k] = id(U[k]);
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  for (const k in U) await q(`insert into users(id,phone_e164,nickname,utr,gender,pact_accepted_at) values ($1,$2,$3,5,'m',now())`, [U[k], '+614000000' + U[k].slice(-2), k]);
  const V = id(90); await q(`insert into venues(id,name,short_name,suburb,postcode,location,surfaces,status) values ($1,'Brighton TC','Brighton TC','Brighton','3186','POINT(145 -37.9)','{hard}','active')`, [V]);
  const GC = (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max) values ('gc',$1,$2,now()-interval '5 hours',90,'doubles',4,3,7) returning id`, [U.H, V])).id;
  for (const u of [U.A, U.B, U.C]) await q(`insert into game_participants(game_id,user_id,status,approved_at,created_at) values ($1,$2,'approved',now()-interval '6 hours',now()-interval '6 hours')`, [GC, u]);
  const pref = async (a, b) => await one(`select pref, reason, mute_dm from player_prefs where user_id=$1 and target_id=$2`, [a, b]);
  const openMutes = async (a, b) => +(await one(`select count(*) n from player_pref_mutes where user_id=$1 and target_id=$2 and muted_until is null`, [a, b])).n;
  const sev = async (ev, u) => (await q(`select props from server_events where event=$1 and ($2::uuid is null or user_id=$2) order by id`, [ev, u || null])).rows.map(r => r.props);
  let r;

  // ---------- ① 结构：迁移可重复执行、已有数据回填只做一次 ----------
  T('迁移版本已登记', !!(await one(`select 1 x from schema_migrations where version='20261226_pref_v2'`)));
  const MIG = fs.readFileSync(path.join(DIR, 'server/migrations/20261226_pref_v2.sql'), 'utf8');
  await q(`insert into player_prefs(user_id,target_id,pref) values ($1,$2,'less')`, [U.K, U.F]);          // 迁移之后新增的少遇到：默认不静音
  r = await q(MIG).then(() => ({ ok: true }), e => ({ ok: false, err: e.message })); T('迁移再跑一次无错误', r.ok, r);
  T('再跑不会把新的少遇到也回填成静音', (await pref(U.K, U.F)).mute_dm === false, await pref(U.K, U.F));
  // 模拟正式库第一次跑：退回旧结构（没有新列、没有服务端事件表、没登记版本），带一行旧的少遇到，再跑本迁移
  await q(`alter table player_prefs drop column reason, drop column mute_dm; drop table server_events cascade; delete from schema_migrations where version='20261226_pref_v2'`);
  T('退回旧结构：没有新列', !(await one(`select 1 x from information_schema.columns where table_name='player_prefs' and column_name in ('reason','mute_dm')`)));
  r = await q(MIG).then(() => ({ ok: true }), e => ({ ok: false, err: e.message })); T('旧结构 + 本迁移：执行无错误', r.ok, r);
  T('首次执行：旧的少遇到回填成静音私信', (await pref(U.K, U.F)).mute_dm === true);
  T('首次执行：约束和服务端事件表都建好', !!(await one(`select 1 x from pg_constraint where conname='player_prefs_reason_check'`)) && !!(await one(`select to_regclass('server_events') x`)).x);
  T('首次执行后版本已登记', !!(await one(`select 1 x from schema_migrations where version='20261226_pref_v2'`)));
  // 导出合并（20270105）：pref_v2 和地图迁移各改过 api_export_me，最终版本两边都有；重跑本迁移后按顺序把它补回
  r = await q(fs.readFileSync(path.join(DIR, 'server/migrations/20270105_pref_export_merge.sql'), 'utf8')).then(() => ({ ok: true }), e => ({ ok: false, err: e.message })); T('导出合并迁移可重复执行', r.ok, r);
  r = await q(fs.readFileSync(path.join(DIR, 'server/migrations/20270108_export_msg_visible.sql'), 'utf8') + fs.readFileSync(path.join(DIR, 'server/migrations/20270112_pref_export_v3.sql'), 'utf8')).then(() => ({ ok: true }), e => ({ ok: false, err: e.message })); T('导出第 3 版（消息可见范围之后）可重复执行', r.ok, r);
  await q(`delete from player_prefs where user_id=$1`, [U.K]);
  r = await q(`insert into player_prefs(user_id,target_id,pref,reason) values ($1,$2,'more','level')`, [U.K, U.F]).then(() => ({ ok: true }), e => ({ ok: false, err: e.message }));
  T('约束：多遇到不能带原因', !r.ok, r);
  r = await q(`insert into player_prefs(user_id,target_id,pref,reason) values ($1,$2,'less','rude')`, [U.K, U.F]).then(() => ({ ok: true }), e => ({ ok: false, err: e.message }));
  T('约束：原因只收四个值', !r.ok, r);

  // ---------- ② 设置：api_pref_set 新签名 ----------
  r = await call(U.A, `select api_pref_set($1,'less','level',false)`, [U.B]); T('设少遇到 + 原因「水平不太合」，不静音', r.ok, r);
  T('写进原因、不静音、不开静音时段', JSON.stringify(await pref(U.A, U.B)) === JSON.stringify({ pref: 'less', reason: 'level', mute_dm: false }) && await openMutes(U.A, U.B) === 0, await pref(U.A, U.B));
  r = await call(U.A, `select api_pref_set($1,'less','uncomfortable',true)`, [U.B]); T('改原因并开静音', r.ok, r);
  T('开静音 → 开一段静音时段', (await pref(U.A, U.B)).mute_dm === true && await openMutes(U.A, U.B) === 1);
  r = await call(U.A, `select api_pref_set($1,'less','uncomfortable',true)`, [U.B]); T('重复设同样的静音：不多开时段', r.ok && await openMutes(U.A, U.B) === 1);
  r = await call(U.A, `select api_pref_set($1,'less',null,false)`, [U.B]); T('取消静音 → 关上时段、原因可清空', r.ok && await openMutes(U.A, U.B) === 0 && JSON.stringify(await pref(U.A, U.B)) === JSON.stringify({ pref: 'less', reason: null, mute_dm: false }), await pref(U.A, U.B));
  r = await call(U.A, `select api_pref_set($1,'less','rude',false)`, [U.B]); T('原因不在四个里 → invalid', is(r, 'invalid'), r);
  r = await call(U.A, `select api_pref_set($1,'more','level',false)`, [U.B]); T('多遇到带原因 → invalid', is(r, 'invalid'), r);
  r = await call(U.A, `select api_pref_set($1,'more',null,true)`, [U.B]); T('多遇到时静音参数不生效', r.ok && (await pref(U.A, U.B)).mute_dm === false && await openMutes(U.A, U.B) === 0, await pref(U.A, U.B));
  r = await call(U.A, `select api_pref_set($1,'less',null,false)`, [U.A]); T('不能给自己设 → invalid', is(r, 'invalid'), r);
  r = await call(U.A, `select api_pref_set($1,'ok')`, [U.B]); T('旧签名（两个参数）照常：改随缘删掉记录', r.ok && !(await pref(U.A, U.B)), r);
  r = await call(U.A, `select api_pref_set($1,'less')`, [U.B]); T('旧签名设少遇到：照旧静音私信（旧前台效果不变）', r.ok && (await pref(U.A, U.B)).mute_dm === true && await openMutes(U.A, U.B) === 1, await pref(U.A, U.B));
  r = await call(U.A, `select api_pref_set($1,'ok')`, [U.B]); T('改随缘 → 关上静音时段', r.ok && await openMutes(U.A, U.B) === 0);
  r = await call(U.A, `select nbq_set_pref($1,$2,'less',null,null,true)`, [U.A, U.B]); T('前台不能直接调 nbq_set_pref（6 参数）', !r.ok && /permission denied/.test(r.err), r);
  r = await call(U.A, `select nbq_server_event('less_effect',$1,'{}')`, [U.A]); T('前台不能直接记服务端事件', !r.ok && /permission denied/.test(r.err), r);
  r = await call(U.A, `select count(*) from server_events`); T('前台不能读服务端事件表', !r.ok && /permission denied/.test(r.err), r);
  r = await call(null, `select nbq_server_event('no_such_event',$1,'{}')`, [U.A], 'nbq_service'); T('服务端事件：没登记的事件名 → invalid', is(r, 'invalid'), r);
  r = await call(null, `select nbq_server_event('less_effect',$1,'{"type":"join"}',$2)`, [U.A, GC], 'nbq_service'); T('服务端事件：登记过的照常写入', r.ok && (await sev('less_effect', U.A)).some(p => p.type === 'join'), r);

  // ---------- ③ 赛后卡片：新写法（对象）与旧写法（字符串） ----------
  r = await call(U.C, `select api_recap($1,$2)`, [GC, JSON.stringify({ prefs: { [U.A]: { pref: 'less', reason: 'style', mute: false }, [U.B]: { pref: 'more' } } })]);
  T('赛后卡片对象写法：原因写进、不静音', r.ok && JSON.stringify(await pref(U.C, U.A)) === JSON.stringify({ pref: 'less', reason: 'style', mute_dm: false }) && (await pref(U.C, U.B)).pref === 'more', [r, await pref(U.C, U.A)]);
  r = await call(U.C, `select api_recap($1,$2)`, [GC, JSON.stringify({ prefs: { [U.A]: { pref: 'less', reason: 'bad' } } })]); T('赛后卡片对象写法：原因不合法 → invalid', is(r, 'invalid'), r);
  r = await call(U.C, `select api_recap($1,$2)`, [GC, JSON.stringify({ prefs: { [U.A]: 'less' } })]); T('赛后卡片旧写法（字符串）：少遇到照旧静音、原因清空', r.ok && JSON.stringify(await pref(U.C, U.A)) === JSON.stringify({ pref: 'less', reason: null, mute_dm: true }), await pref(U.C, U.A));
  T('对方不收到任何通知', +(await one(`select count(*) n from notifications where user_id in ($1,$2)`, [U.A, U.B])).n === 0);

  // ---------- ④ 私信：只在设了静音时不提醒，并记在设置的人名下 ----------
  const dm = async (a, b) => (await one(`insert into threads(kind,user_a,user_b) values ('dm',least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid)) returning id`, [a, b])).id;
  const nc = async (u, t) => +(await one(`select count(*) n from notifications where user_id=$1 and kind='chat' and thread_id=$2`, [u, t])).n;
  const tDE = await dm(U.D, U.E);
  await q(`insert into player_prefs(user_id,target_id,pref,mute_dm) values ($1,$2,'less',false)`, [U.E, U.D]);
  await q(`select nbq_chat_notify($1,$2)`, [tDE, U.D]); T('少遇到但没静音 → 私信照常提醒', await nc(U.E, tDE) === 1);
  await q(`update notifications set read_at=now() where user_id=$1`, [U.E]);
  const before = (await sev('less_effect')).length;
  await q(`update player_prefs set mute_dm=true where user_id=$1 and target_id=$2`, [U.E, U.D]);
  await q(`select nbq_chat_notify($1,$2)`, [tDE, U.D]); T('少遇到且静音 → 私信不提醒', await nc(U.E, tDE) === 1);
  const evs = await sev('less_effect'); T('静音挡下时记一条 less_effect(type=dm)，记在设置的人名下、不带对方', evs.length === before + 1 && JSON.stringify((await sev('less_effect', U.E)).at(-1)) === '{"type":"dm"}' && (await sev('less_effect', U.D)).length === 0, evs);
  const GG = (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max) values ('gg',$1,$2,now()+interval '3 days',90,'doubles',4,3,7) returning id`, [U.D, V])).id;
  await q(`insert into game_participants(game_id,user_id,status,approved_at) values ($1,$2,'approved',now())`, [GG, U.E]);
  const tg = (await one(`select id from threads where kind='game' and game_id=$1`, [GG]) || await one(`insert into threads(kind,game_id) values ('game',$1) returning id`, [GG])).id;   // #1616 起建局时会自带群聊
  await q(`select nbq_chat_notify($1,$2)`, [tg, U.D]); T('球局群聊不受静音影响', await nc(U.E, tg) === 1);
  r = await one(`select * from less_effect_counts(now()-interval '1 day', now()+interval '1 minute') where type='dm'`); T('统计 less_effect_counts 读服务端事件', r && +r.n >= 1 && +r.people >= 1, r);
  T('服务端事件不进客户端事件表（不算活跃用户）', +(await one(`select count(*) n from events where event in ('less_effect','follow_notify')`)).n === 0);

  // ---------- ⑤ 风险：水平 / 打法不合不计入「被多人标少遇到」 ----------
  const lmv = async u => +((await one(`select value from risk_values() where user_id=$1 and code='less_marked'`, [u]))?.value || 0);
  await q(`delete from player_prefs where target_id=$1`, [U.F]);
  await q(`insert into player_prefs(user_id,target_id,pref,reason) values ($1,$5,'less','level'),($2,$5,'less','style'),($3,$5,'less','reliability'),($4,$5,'less',null)`, [U.A, U.B, U.C, U.D, U.F]);
  T('风险只计可靠性 / 不舒服 / 没写原因（2 人，不算水平和打法）', await lmv(U.F) === 2, await lmv(U.F));
  await q(`update player_prefs set reason='uncomfortable' where user_id=$1 and target_id=$2`, [U.A, U.F]); T('原因改成「相处不舒服」后计入', await lmv(U.F) === 3, await lmv(U.F));

  // ---------- ⑥ 多遇到提醒：总量上限（每人每天 1 条、7 天 3 条），挡下的记 suppressed ----------
  const slot = async (off, hm) => (await one(`select ((mel_today() + $1::int)::timestamp + $2::time) at time zone 'Australia/Melbourne' as t`, [off, hm])).t.toISOString();
  const G = async (off) => JSON.stringify({ venue_id: V, starts_at: await slot(off, '18:00'), duration_min: 90, game_type: 'singles', utr_min: 3, utr_max: 7 });
  const nf = async u => +(await one(`select count(*) n from notifications where user_id=$1 and kind='follow_game'`, [u])).n;
  await q(`delete from player_prefs where user_id=$1`, [U.K]);
  await q(`insert into player_prefs(user_id,target_id,pref) values ($1,$2,'more'),($1,$3,'more'),($1,$4,'more')`, [U.K, U.A, U.B, U.C]);
  r = await call(U.A, `select api_game_create($1)`, [await G(1)]); T('A 发局', r.ok, r);
  T('多遇到 A 的人收到提醒', await nf(U.K) === 1);
  let fe = await sev('follow_notify', U.K); T('记 follow_notify（host_id、suppressed=false）', fe.length === 1 && fe[0].host_id === U.A && fe[0].suppressed === false, fe);
  r = await call(U.B, `select api_game_create($1)`, [await G(2)]); T('同一天 B 也发局', r.ok, r);
  T('同一天第二条被总量上限挡下，不发通知', await nf(U.K) === 1);
  fe = await sev('follow_notify', U.K); T('挡下的也记 follow_notify（suppressed=true）', fe.length === 2 && fe[1].host_id === U.B && fe[1].suppressed === true, fe);
  T('被挡下的不占「同一人 7 天一次」的名额', !(await one(`select 1 x from follow_notices where user_id=$1 and target_id=$2`, [U.K, U.B])));
  await q(`update follow_notices set last_at = now() - interval '2 days' where user_id=$1`, [U.K]);
  await q(`insert into follow_notices(user_id,target_id,last_at) values ($1,$2,now()-interval '3 days'),($1,$3,now()-interval '4 days') on conflict (user_id,target_id) do update set last_at=excluded.last_at`, [U.K, U.D, U.E]);
  r = await call(U.C, `select api_game_create($1)`, [await G(3)]); T('C 发局', r.ok, r);
  T('7 天里已有 3 条 → 挡下', await nf(U.K) === 1 && (await sev('follow_notify', U.K)).at(-1).suppressed === true);
  await q(`update follow_notices set last_at = now() - interval '8 days' where user_id=$1 and target_id in ($2,$3)`, [U.K, U.D, U.E]);
  r = await call(U.B, `select api_game_create($1)`, [await G(4)]); T('一天以后、7 天里只剩 1 条 → B 再发局照常提醒', r.ok && await nf(U.K) === 2 && (await sev('follow_notify', U.K)).at(-1).suppressed === false, await sev('follow_notify', U.K));
  T('follow_notify 不出现在发起人名下', (await sev('follow_notify', U.B)).length === 0);

  // ---------- ⑦ 隐私：后台看不到原因、读不到服务端事件明细；导出带原因；注销清理 ----------
  r = await call(null, `select pref, mute_dm from player_prefs where user_id=$1`, [U.C], 'nbq_admin'); T('后台能看偏好本身', r.ok && r.rows.length >= 1, r);
  r = await call(null, `select reason from player_prefs limit 1`, [], 'nbq_admin'); T('后台读不到少遇到原因', !r.ok && /permission denied/.test(r.err), r);
  r = await call(null, `select count(*) from server_events`, [], 'nbq_admin'); T('后台读不到服务端事件明细', !r.ok && /permission denied/.test(r.err), r);
  r = await call(null, `select count(*) from less_effect_counts(now()-interval '1 day', now()+interval '1 minute')`, [], 'nbq_admin'); T('后台能看少遇到效果汇总', r.ok, r);
  r = await call(null, `select count(*) from server_events`, [], 'nbq_viewer'); T('只读角色读不到服务端事件', !r.ok, r);
  await q(`update player_prefs set reason='reliability' where user_id=$1 and target_id=$2`, [U.C, U.F]);
  r = await call(U.C, `select api_export_me()`); const mp = r.ok && r.v.my_preferences.find(x => x.player === 'F');
  T('导出：我设的偏好带原因和是否静音', !!mp && mp.reason === 'reliability' && mp.mute_dm === false, r.ok ? r.v.my_preferences : r);
  r = await call(U.K, `select api_export_me()`); const ke = r.ok ? r.v.server_events : null;
  T('导出合并：同时带地图和服务端事件', r.ok && r.v.map && Array.isArray(r.v.map.places) && Array.isArray(ke), r.ok ? Object.keys(r.v) : r);
  T('导出：带记在我名下的服务端事件，不带别人的 id', Array.isArray(ke) && ke.length === 4 && ke.every(x => x.event === 'follow_notify' && !('host_id' in x.props) && 'suppressed' in x.props), ke);
  await q(`update users set status='deleted', status_since=now()-interval '31 days' where id in ($1,$2)`, [U.E, U.B]);
  await q(`select job_anonymize_deleted()`);
  T('注销：本人名下的服务端事件删掉', (await sev('less_effect', U.E)).length === 0);
  fe = await sev('follow_notify', U.K);
  T('注销：别人事件里指向本人的 host_id 清掉，其他人的保留', fe.length === 4 && fe.filter(p => p.host_id === U.B).length === 0 && fe.filter(p => !('host_id' in p)).length === 2 && fe.filter(p => p.host_id === U.A).length === 1, fe);
} catch (e) { fail++; console.log('FAIL 异常', e.stack || e.message) }
finally { try { await pool?.end() } catch (_) { } c.stop() }
console.log(`pref_v2_s2: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
