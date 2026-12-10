// 我的网球手帐一期（#1254，ADR 0025 D11）：第一次打开带入打过的球局（口径 v_counted_games、只一次、最多 200）、删掉不回来、再写并到带入那条、导出 / 注销 / 权限 / 迁移可重复。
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
  const open = uid => as(uid, 'select api_growth_open() v');
  const get = async uid => (await as(uid, 'select api_growth_get() v')).v;
  const save = (uid, x) => as(uid, 'select api_growth_save($1::jsonb) v', [JSON.stringify(x)]);
  const del = (uid, l) => as(uid, 'select api_growth_del($1) v', [l]);
  const bad = (r, code, detail) => !r.ok && r.err === code && (detail === undefined || r.detail === detail);
  const one = async (s, p) => Object.values((await q(s, p)).rows[0])[0];
  const id = n => '00000000-0000-0000-0000-' + String(n).padStart(12, '0');
  const A = id(1), B = id(2), C = id(3), D = id(4), E = id(5), F = id(6);
  for (const [u, nm] of [[A, 'Amy'], [B, 'Ben'], [C, 'abcdefghijklmnop'], [D, 'a@b.com'], [E, 'Eve'], [F, 'Fay']])
    await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,$3,5)`, [u, '+6140000' + u.slice(-4), nm]);
  const mkV = async (name, short) => one(`insert into venues(name,short_name,location) values ($1,$2,'POINT(144.9 -37.8)') returning id`, [name, short]);
  const V = await mkV('Royal Park Tennis', 'Royal Park'), VL = await mkV('A Very Long Tennis Club Name Over Thirty Characters', 'Long Club');
  // at = timestamptz 表达式；others = 已通过的其他人；status 最后改（直接插已取消的局会报 game_closed）
  const mk = async ({ host = B, at = `now() - interval '2 days'`, type = 'singles', venue = V, min = 90, others = [A], pending = [], filled = 0, status = 'completed' }) => {
    const g = await one(`insert into games(share_code,game_type,capacity,utr_min,utr_max,host_id,venue_id,starts_at,duration_min) values (substr(md5(random()::text),1,8),$1,$2,1,16,$3,$4,${at},$5) returning id`, [type, type === 'doubles' ? 4 : 2, host, venue, min]);
    for (const [list, st] of [[[host], 'approved'], [others, 'approved'], [pending, 'pending']]) for (const u of list)
      await q(`insert into game_participants(game_id,user_id,status) values ($1,$2,$3) on conflict (game_id,user_id) do update set status = excluded.status`, [g, u, st]);
    if (filled) await q('update games set filled=$2 where id=$1', [g, filled]);
    if (status !== 'open') await q(`update games set status=$2::game_status, cancelled_at = case when $3 then now() end where id=$1`, [g, status, status === 'cancelled']);
    return g };

  // —— 该带的
  const gDouble = await mk({ type: 'doubles', host: B, others: [A, C, D], at: `timestamptz '2026-01-10 14:00:00+00'` });   // 墨尔本 1 月 11 日
  const gRally = await mk({ type: 'rally', host: A, others: [B], at: `now() - interval '3 days'`, min: 60 });
  const Z = id(7); await q(`insert into users(id,phone_e164,nickname,utr) values ($1,'+61400000007','已注销',5)`, [Z]);
  const gLong = await mk({ venue: VL, type: 'doubles', others: [A, Z], at: `now() - interval '4 days'` });
  await q('update users set anonymized_at = now() where id = $1', [Z]);
  const gFill = await mk({ host: A, others: [], filled: 1, at: `now() - interval '5 days'` });
  // —— 不该带的
  await mk({ status: 'cancelled' });
  await mk({ host: A, others: [] });                       // 没人参加
  const gNo = await mk({ host: B });                       // 被发起人记爽约
  await q(`update game_participants set attendance='no_show' where game_id=$1 and user_id=$2`, [gNo, A]);
  await mk({ host: B, others: [E] });                      // 别人的局
  await mk({ host: B, others: [E], pending: [A] });        // 我还没通过
  await mk({ at: `now() + interval '3 hours'`, status: 'open' });
  const gSkip = await mk({});                              // 之前点过「先不写」
  await as(A, 'select api_growth_skip($1) v', [gSkip]);
  const gMine = await mk({});                              // 之前自己记过
  const mine = await save(A, { game_id: gMine, played_on: '2026-02-01', notes: [{ kind: 'good', body: '自己写的' }] });

  let G = await get(A); T('打开前：opened=false，读接口不带入', G.opened === false && G.logs.length === 1 && G.logs[0].auto === false, G);
  let r = await open(A); T('第一次打开：带入 4 场', r.ok && r.v.first === true && r.v.added === 4, r);
  G = await get(A);
  const by = g => G.logs.find(l => l.game_id === g);
  T('读回：opened=true，只有该带的 + 原来那条', G.opened === true && G.logs.length === 5 && [gDouble, gRally, gLong, gFill, gMine].every(by), G.logs.map(l => l.game_id));
  T('带入的打 auto 标记，自己记的不动', [gDouble, gRally, gLong, gFill].every(g => by(g)?.auto === true) && by(gMine)?.auto === false && by(gMine).id === mine.v.id);
  const d = by(gDouble) || {};
  T('日期按墨尔本、双打、时长、球场', d.played_on === '2026-01-11' && d.fmt === 'double' && +d.dur_h === 1.5 && d.venue_id === V && d.place === 'Royal Park Tennis', d);
  T('球友进 opponents：长昵称截 12、通不过校验的略过；搭档 / 比分 / 笔记为空', JSON.stringify([...(d.opponents || [])].sort()) === JSON.stringify(['Ben', 'abcdefghijkl']) && !d.partners.length && d.score === null && !d.notes.length, d);
  T('对拉按单打', by(gRally)?.fmt === 'single' && +by(gRally).dur_h === 1);
  T('球场全名超 30 字 → 用简称', by(gLong)?.place === 'Long Club', by(gLong));
  T('已注销的球友不带名字', by(gLong)?.opponents.join() === 'Ben', by(gLong)?.opponents);
  T('只有线下补位也算打过，球友为空', by(gFill)?.opponents.length === 0, by(gFill));

  // —— 只一次
  await mk({ at: `now() - interval '1 days'` });
  r = await open(A); T('第二次打开：first=false，不再带（之后打完的走「打完没写」）', r.ok && r.v.first === false && r.v.added === 0 && (await get(A)).logs.length === 5, r);

  // —— 再写并到带入的那条
  const body = { game_id: gRally, played_on: by(gRally)?.played_on, kind: 'play', fmt: 'single', place: null, partners: [], opponents: [], score: null, dur_h: null, notes: [{ kind: 'fix', body: '抛球靠前' }] };
  r = await save(A, body);
  T('带 game_id 再写：并到带入那条（同一个 id），笔记加上，auto 清掉', r.ok && r.v.id === by(gRally).id && r.v.notes.length === 1 && r.v.auto === false, r);
  T('没给的字段保留带入值', r.ok && r.v.venue_id === V && r.v.place === 'Royal Park Tennis' && r.v.opponents.join() === 'Ben' && +r.v.dur_h === 1 && r.v.fmt === 'single', r.v);
  T('并过之后再写同一场 → game_dup', bad(await save(A, body), 'invalid', 'game_dup'));
  T('教练课不并进球局记录', bad(await save(A, { game_id: gDouble, played_on: '2026-01-11', kind: 'lesson' }), 'invalid', 'game_dup'));
  r = await save(A, { id: by(gDouble)?.id, game_id: gDouble, played_on: '2026-01-11', fmt: 'double', score: '6:4' });
  T('按 id 改带入记录：auto 清掉，整条覆盖照旧', r.ok && r.v.auto === false && r.v.place === null && r.v.score === '6:4', r);

  // —— 删掉不回来
  r = await del(A, by(gLong)?.id);
  T('删带入的记录：记一条「先不写」', r.ok && (await get(A)).skips.includes(gLong), r);
  await q('delete from growth_opens where user_id=$1', [A]);   // 强行再带一次：删过的和 skip 过的也不回来
  r = await open(A); G = await get(A);
  T('即使重新带入，删掉 / 先不写的也不回来', r.ok && !G.logs.some(l => l.game_id === gLong || l.game_id === gSkip), r);
  const free = await save(A, { played_on: '2026-02-02' }); const n0 = (await get(A)).skips.length;
  await del(A, free.v.id); T('删没有球局的记录不写 skip', (await get(A)).skips.length === n0);

  // —— 上限 200（最近的）
  for (let i = 0; i < 203; i++) await mk({ host: F, others: [E], at: `now() - interval '${i + 10} days'` });
  const two = await Promise.all([open(F), open(F)]);   // 两台设备同时第一次打开
  T('并发打开：只带一次', two.every(x => x.ok) && two.filter(x => x.v.first).length === 1, two);
  T('最多最近 200 场', await one('select count(*)::int from growth_logs where user_id=$1', [F]) === 200
    && await one(`select (min(played_on) >= mel_today() - 210) from growth_logs where user_id=$1`, [F]) === true);

  // —— 权限
  T('没登录 → login_required', bad(await open(null), 'login_required'));
  T('别人看不到我的打开记录，也不能直接写', (await as(B, 'select count(*)::int v from growth_opens')).v === 0 && !(await as(B, `insert into growth_opens(user_id) values ('${B}')`)).ok);
  T('函数授权', await one(`select has_function_privilege('nbq_user','api_growth_open()','execute') and not has_function_privilege('nbq_viewer','api_growth_open()','execute')
      and not has_function_privilege('nbq_user','nbq_growth_try(text,int)','execute') and not has_table_privilege('nbq_viewer','growth_opens','select')`));

  // —— 导出 / 注销
  await q(`delete from rate_hits`).catch(() => { });
  r = await as(A, 'select api_export_me() v'); T('导出含首次打开时间', r.ok && typeof r.v.growth.opened_at === 'string', r.ok ? r.v.growth.opened_at : r);
  await q(`update users set status = 'deleted', status_since = now() - interval '31 days' where id = $1`, [A]);
  await q(`select job_anonymize_deleted()`);
  T('注销满 30 天：打开记录删了，别人的不动', await one('select count(*)::int from growth_opens where user_id=$1', [A]) === 0 && await one('select count(*)::int from growth_opens where user_id=$1', [F]) === 1);

  // —— 迁移可重复，且函数与 schema.sql 一致
  const src = async n => one(`select prosrc from pg_proc where proname = $1`, [n]);
  const names = ['api_growth_open', 'api_growth_save', 'api_growth_del', 'api_growth_get', 'nbq_growth_try', 'nbq_growth_export', 'nbq_growth_wipe'];
  const before = await Promise.all(names.map(src));
  const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20261211_growth_open.sql'), 'utf8');
  let e1 = null; try { await q(mig); await q(mig) } catch (e) { e1 = e.message } T('迁移连跑两次不报错', e1 === null, e1);
  T('迁移里的函数与 schema.sql 一致', (await Promise.all(names.map(src))).every((s, i) => s === before[i]));
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`growth_open: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
