// 我的网球手帐 P1a-1（#992，ADR 0025 D1/D2）：growth_logs / growth_notes / growth_insights 三张表 + api_growth_* 的校验、权限、限额、按 id 合并、迁移可重复。
//   调用方式和 pg/rackets 一样：begin; set local role nbq_user; set_config('nbq.uid', …); select api_growth_…(…); commit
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
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, v: r.rows[0] && Object.values(r.rows[0])[0], rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const save = (uid, x) => as(uid, 'select api_growth_save($1::jsonb) v', [JSON.stringify(x)]);
  const get = async uid => (await as(uid, 'select api_growth_get() v')).v;
  const bad = (r, code, detail) => !r.ok && r.err === code && (detail === undefined || r.detail === detail);
  const id = n => '00000000-0000-0000-0000-0000000000' + String(n).padStart(2, '0'); const A = id(1), B = id(2);
  for (const [u, nm] of [[A, 'Amy'], [B, 'Ben']]) await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,$3,5)`, [u, '+6140000' + u.slice(-4), nm]);
  const today = (await q(`select mel_today()::text d`)).rows[0].d;

  // —— 写一条打球 + 三类笔记，读回形状
  let r = await save(A, { played_on: today, kind: 'play', fmt: 'double', place: ' Royal  Park ', partners: ['小王'], opponents: ['老李', 'Kev'], score: '6:4 3:6 10:8', dur_h: 1.5,
    notes: [{ kind: 'good', skill: 'forehand', body: '正手放松了' }, { kind: 'fix', skill: 'serve', body: '抛球太靠前' }, { kind: 'idea', body: '早点到场热身' }] });
  T('写一条打球：返回整条（含笔记，顺序 = 数组顺序）', r.ok && r.v.place === 'Royal Park' && r.v.notes.map(n => n.kind).join() === 'good,fix,idea' && r.v.notes[2].skill === null && r.v.notes[0].pos === 1, r);
  const L1 = r.v.id, [n1, n2, n3] = r.v.notes.map(n => n.id);
  let G = await get(A); T('读回：1 条记录，笔记 3 条，各带空体会', G.logs.length === 1 && G.logs[0].notes.length === 3 && G.logs[0].notes.every(n => Array.isArray(n.insights) && !n.insights.length) && !('user_id' in G.logs[0]), G);
  T('别人读不到（api_growth_get 只给自己的）', (await get(B)).logs.length === 0);
  T('RLS：B 直接 select 看不到 A 的行', (await as(B, 'select count(*)::int v from growth_logs')).v === 0 && (await as(B, 'select count(*)::int v from growth_notes')).v === 0);
  T('nbq_user 不能直接写表', !(await as(A, `insert into growth_logs(user_id, played_on) values ('${A}', current_date)`)).ok);
  T('没登录 → login_required', bad(await as(null, 'select api_growth_get() v'), 'login_required'));

  // —— 体会 + 按 id 合并不丢体会（ADR 0025 否决「整组删了重建」）
  r = await as(A, 'select api_growth_insight($1, $2) v', [n2, '这周抛球稳多了']);
  T('给想改进加体会：返回该条全部体会，并记 asked_on', r.ok && r.v.length === 1 && r.v[0].body === '这周抛球稳多了' && (await q('select asked_on::text d from growth_notes where id=$1', [n2])).rows[0].d === today, r);
  T('只有「想改进」能加体会', bad(await as(A, 'select api_growth_insight($1, $2) v', [n1, '体会']), 'not_found', 'note'));
  T('别人的笔记加不了体会', bad(await as(B, 'select api_growth_insight($1, $2) v', [n2, '体会']), 'not_found', 'note'));
  T('RLS：B 直接 select 看不到 A 的体会', (await as(B, 'select count(*)::int v from growth_insights')).v === 0 && (await as(A, 'select count(*)::int v from growth_insights')).v === 1);
  T('别人的笔记点不了「下次再说」', bad(await as(B, 'select api_growth_ask_later($1) v', [n2]), 'not_found', 'note'));
  r = await save(A, { id: L1, played_on: today, kind: 'play', fmt: 'double', notes: [{ id: n2, kind: 'fix', skill: 'serve', body: '抛球太靠前（改）' }, { kind: 'good', body: '新的一条' }] });
  T('按 id 合并：改的保留 id、新的新建、没出现的删掉', r.ok && r.v.notes.length === 2 && r.v.notes[0].id === n2 && r.v.notes[0].body === '抛球太靠前（改）' && r.v.notes[1].id !== n1 && r.v.notes[1].id !== n3, r);
  T('按 id 合并：挂在想改进下的体会还在', r.ok && r.v.notes[0].insights.length === 1, r && r.v);
  T('更新：没传的字段被清掉（整条覆盖记录字段）', r.ok && r.v.place === null && r.v.partners.length === 0, r && r.v);
  T('别的记录下的笔记 id 不收', bad(await save(A, { played_on: today, notes: [{ id: n2, kind: 'good', body: 'x' }] }), 'invalid', 'note_id'));
  T('改别人的记录 → not_found', bad(await save(B, { id: L1, played_on: today }), 'not_found', 'log'));
  r = await as(A, 'select api_growth_ask_later($1) v', [n2]); T('下次再说：只写 asked_on', r.ok);

  // —— 教练课
  r = await save(A, { played_on: today, kind: 'lesson', coach: 'Coach Tom', lesson_kind: 'private', fee: 80, dur_h: 1, notes: [{ kind: 'idea', body: '拍头先下' }] });
  T('写一节教练课（费用、私教）', r.ok && r.v.kind === 'lesson' && +r.v.fee === 80 && r.v.lesson_kind === 'private' && r.v.fmt === null, r);
  const L2 = r.v.id;
  T('打球不能带课费 / 教练', bad(await save(A, { played_on: today, kind: 'play', fee: 50 }), 'invalid', 'lesson') && bad(await save(A, { played_on: today, coach: 'X' }), 'invalid', 'lesson'));
  T('课不能带形式', bad(await save(A, { played_on: today, kind: 'lesson', fmt: 'single' }), 'invalid', 'fmt'));

  // —— 校验
  T('日期：1990 之前不收', bad(await save(A, { played_on: '1989-12-31' }), 'invalid', 'played_on'));
  T('日期：后天不收', bad(await save(A, { played_on: (await q(`select (mel_today() + 2)::text d`)).rows[0].d }), 'invalid', 'played_on'));
  T('日期格式错 → invalid format', bad(await save(A, { played_on: '昨天' }), 'invalid', 'format'));
  T('类别只收 good/fix/idea', bad(await save(A, { played_on: today, notes: [{ kind: 'done', body: 'x' }] }), 'invalid', 'note_kind'));
  T('分项只收六项', bad(await save(A, { played_on: today, notes: [{ kind: 'good', skill: 'smash', body: 'x' }] }), 'invalid', 'note_skill'));
  T('笔记不能空', bad(await save(A, { played_on: today, notes: [{ kind: 'good', body: '   ' }] }), 'invalid', 'note_body'));
  T('笔记 > 300 字不收', bad(await save(A, { played_on: today, notes: [{ kind: 'good', body: '好'.repeat(301) }] }), 'invalid', 'note_body'));
  T('笔记禁链接 / @ / 连续 6 位数字', bad(await save(A, { played_on: today, notes: [{ kind: 'good', body: '看 www.x.com' }] }), 'invalid', 'note_body') && bad(await save(A, { played_on: today, notes: [{ kind: 'good', body: '加我 @abc' }] }), 'invalid', 'note_body') && bad(await save(A, { played_on: today, notes: [{ kind: 'good', body: '电话 0412345678' }] }), 'invalid', 'note_body') && bad(await save(A, { played_on: today, score: 'http://x' }), 'invalid', 'score'));
  T('对手最多 6 个、每个 ≤ 12 字', bad(await save(A, { played_on: today, opponents: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), 'invalid', 'opponents') && bad(await save(A, { played_on: today, opponents: ['一二三四五六七八九十一二三'] }), 'invalid', 'opponents'));
  T('搭档最多 3 个', bad(await save(A, { played_on: today, partners: ['a', 'b', 'c', 'd'] }), 'invalid', 'partners'));
  T('一条最多 20 条笔记', bad(await save(A, { played_on: today, notes: Array.from({ length: 21 }, () => ({ kind: 'good', body: 'x' })) }), 'invalid', 'notes'));
  T('时长 0 / 12 不收', bad(await save(A, { played_on: today, dur_h: 0 }), 'invalid', 'dur_h') && bad(await save(A, { played_on: today, dur_h: 12 }), 'invalid', 'dur_h'));

  // —— 球局归属：发起人 / 已通过参与者、已结束、未取消；同一局只能记一次
  const V = (await q(`select id from venues limit 1`)).rows[0]?.id || (await q(`insert into venues(name,short_name,location) values ('Test Park','Test Park','POINT(144.9 -37.8)') returning id`)).rows[0].id;
  // 先建 open 再改状态：直接插已取消的局会报 game_closed（已结束的可以直接插）
  const mk = async (host, ago, st = 'completed') => { const g = (await q(`insert into games(share_code,game_type,capacity,utr_min,utr_max,host_id,venue_id,starts_at,duration_min) values (substr(md5(random()::text),1,8),'singles',2,1,16,$1,$2,now() - $3::interval,60) returning id`, [host, V, ago])).rows[0].id;
    if (st !== 'open') await q(`update games set status=$2::game_status, cancelled_at = case when $3 then now() end where id=$1`, [g, st, st === 'cancelled']); return g };
  let gEnd, gFuture, gCancel; let mkErr = null;
  try { gEnd = await mk(B, '3 hours'); gFuture = await mk(B, '-3 hours', 'open'); gCancel = await mk(B, '3 hours', 'cancelled') } catch (e) { mkErr = e.message }
  if (mkErr) T('建测试球局', false, mkErr); else {
    T('没参加的球局不能记', bad(await save(A, { played_on: today, game_id: gEnd }), 'invalid', 'game_id'));
    await q(`insert into game_participants(game_id, user_id, status) values ($1, $2, 'pending')`, [gEnd, A]);
    T('还在 pending 的参与者不能记', bad(await save(A, { played_on: today, game_id: gEnd }), 'invalid', 'game_id'));
    await q(`update game_participants set status = 'approved' where game_id = $1 and user_id = $2`, [gEnd, A]);
    r = await save(A, { played_on: today, game_id: gEnd, venue_id: V, fmt: 'double' }); T('已通过参与者、已结束 → 能记', r.ok && r.v.game_id === gEnd, r);
    T('同一局不能记两次', bad(await save(A, { played_on: today, game_id: gEnd }), 'invalid', 'game_dup'));
    T('发起人也能记', (await save(B, { played_on: today, game_id: gEnd })).ok);
    T('没结束的不能记', bad(await save(B, { played_on: today, game_id: gFuture }), 'invalid', 'game_id'));
    T('取消的不能记', bad(await save(B, { played_on: today, game_id: gCancel }), 'invalid', 'game_id'));
    T('更新时不能换球局', bad(await save(A, { id: r.v.id, played_on: today }), 'invalid', 'game_id'));
  }

  // —— 删除：连笔记、体会
  r = await as(A, 'select api_growth_del($1) v', [L1]);
  T('删一条：笔记、体会级联', r.ok && +(await q('select count(*) from growth_notes where log_id=$1', [L1])).rows[0].count === 0 && +(await q('select count(*) from growth_insights where note_id=$1', [n2])).rows[0].count === 0);
  T('删别人的 → not_found', bad(await as(B, 'select api_growth_del($1) v', [L2]), 'not_found', 'log'));

  // —— 限额：每人 5000 条（直接灌 4999 条，再写两条）
  await q(`insert into growth_logs(user_id, played_on) select $1, current_date from generate_series(1, 5000 - (select count(*)::int from growth_logs where user_id = $1))`, [B]);
  T('第 5001 条 → limit', bad(await save(B, { played_on: today }), 'limit', 'logs'));
  const n9 = (await save(A, { played_on: today, notes: [{ kind: 'fix', body: '反手' }] })).v.notes[0].id;
  await q(`insert into growth_insights(note_id, user_id, said_on, body) select $1, $2, current_date, 'x' from generate_series(1, 20)`, [n9, A]);
  T('一条想改进最多 20 条体会', bad(await as(A, 'select api_growth_insight($1, $2) v', [n9, '再一条']), 'limit', 'insights'));

  // —— 导出 / 注销
  await q(`delete from rate_hits`).catch(() => { });
  r = await as(A, 'select api_export_me() v'); T('导出含 growth.logs（含笔记、体会）', r.ok && Array.isArray(r.v.growth.logs) && r.v.growth.logs.length === (await q('select count(*)::int c from growth_logs where user_id=$1', [A])).rows[0].c, r.ok ? r.v.growth : r);
  await q(`update users set status = 'deleted', status_since = now() - interval '31 days' where id = $1`, [A]);
  await q(`select job_anonymize_deleted()`);
  T('注销满 30 天：记录、笔记、体会都删了，别人的不动', +(await q('select count(*) from growth_logs where user_id=$1', [A])).rows[0].count === 0 && +(await q('select count(*) from growth_notes where user_id=$1', [A])).rows[0].count === 0
    && +(await q('select count(*) from growth_insights where user_id=$1', [A])).rows[0].count === 0 && +(await q('select count(*) from growth_logs where user_id=$1', [B])).rows[0].count > 0);

  // —— 迁移可重复，且函数与 schema.sql 一致
  const src = async n => (await q(`select prosrc from pg_proc where proname = $1`, [n])).rows[0].prosrc;
  const before = { s: await src('api_growth_save'), e: await src('api_export_me'), j: await src('job_anonymize_deleted') };
  const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20261208_growth_logs.sql'), 'utf8');
  let e1 = null; try { await q(mig); await q(mig); for (const m of ['20261209_growth_assess', '20261211_growth_open', '20261211_growth_open_v2', '20261211_growth_open_v3', '20261218_watch_privacy', '20261226_pref_v2', '20261228_map_api', '20270105_pref_export_merge', '20270108_export_msg_visible', '20270112_pref_export_v3', '20270117_watch_wall', '20270127_wall_export', '20270128_user_prompt_state', '20270131_reach_monitor', '20270161_venue_social_corrections', '20270171_venue_social_gate', '20270203_avail_export', '20270211_reach_export_merge']) await q(fs.readFileSync(path.join(DIR, 'server/migrations', m + '.sql'), 'utf8')) /* 后面的迁移重新定义过这些函数，按顺序再跑 */ } catch (e) { e1 = e.message } T('迁移连跑两次不报错', e1 === null, e1);
  T('迁移里的函数与 schema.sql 一致', (await src('api_growth_save')) === before.s && (await src('api_export_me')) === before.e && (await src('job_anonymize_deleted')) === before.j);
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`growth: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
