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
  const gLong = await mk({ venue: VL, type: 'doubles', others: [A, Z], pending: [E], at: `now() - interval '4 days'` });   // E 只是申请中
  await q('update users set anonymized_at = now() where id = $1', [Z]);
  const gFill = await mk({ host: A, others: [], filled: 1, at: `now() - interval '5 days'` });
  const H = id(8), I = id(9);
  for (const [u, nm] of [[H, 'Hal'], [I, 'Ivy']]) await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,$3,5)`, [u, '+6140000' + u.slice(-4), nm]);
  const gGone = await mk({ type: 'doubles', others: [A, H, I], at: `now() - interval '6 days'` });
  T('H 本人注销（未满 30 天，还没匿名化）', (await as(H, 'select api_account_delete() v')).ok);
  await q(`update users set status = 'banned' where id = $1`, [I]);
  // 约球的自填场地（venue_id 为空、只有 venue_name）；另有一个被婉拒的人
  const mkOwn = async (name, at) => { const g = await one(`insert into games(share_code,game_type,capacity,utr_min,utr_max,host_id,venue_id,venue_name,visibility,starts_at,duration_min) values (substr(md5(random()::text),1,8),'singles',2,1,16,$1,null,$2,'private',${at},60) returning id`, [B, name]);
    for (const [u, st, why] of [[B, 'approved'], [A, 'approved'], [E, 'rejected', 'pass']]) await q(`insert into game_participants(game_id,user_id,status,decline_reason) values ($1,$2,$3,$4) on conflict (game_id,user_id) do update set status = excluded.status`, [g, u, st, why || null]);
    await q(`update games set status='completed' where id=$1`, [g]); return g };
  const gOwn = await mkOwn('朋友小区球场', `now() - interval '7 days'`);
  const gOwnLong = await mkOwn('Somewhere Behind The Old Library Courts', `now() - interval '8 days'`);   // 39 字
  const gBoth = await mk({ venue: await mkV('Northern Suburbs Community Tennis Centre', 'Northern Suburbs Community Tennis'), at: `now() - interval '9 days'` });   // 全名、简称都超 30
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
  let r = await open(A); T('第一次打开：带入 8 场', r.ok && r.v.first === true && r.v.added === 8, r);
  G = await get(A);
  const by = g => G.logs.find(l => l.game_id === g);
  T('读回：opened=true，只有该带的 + 原来那条', G.opened === true && G.logs.length === 9 && [gDouble, gRally, gLong, gFill, gGone, gOwn, gOwnLong, gBoth, gMine].every(by), G.logs.map(l => l.game_id));
  T('带入的打 auto 标记，自己记的不动', [gDouble, gRally, gLong, gFill].every(g => by(g)?.auto === true) && by(gMine)?.auto === false && by(gMine).id === mine.v.id);
  const d = by(gDouble) || {};
  T('日期按墨尔本、双打、时长、球场', d.played_on === '2026-01-11' && d.fmt === 'double' && +d.dur_h === 1.5 && d.venue_id === V && d.place === 'Royal Park Tennis', d);
  T('球友进 opponents：长昵称截 12、通不过校验的略过；搭档 / 比分 / 笔记为空', JSON.stringify([...(d.opponents || [])].sort()) === JSON.stringify(['Ben', 'abcdefghijkl']) && !d.partners.length && d.score === null && !d.notes.length, d);
  T('对拉按单打', by(gRally)?.fmt === 'single' && +by(gRally).dur_h === 1);
  T('球场全名超 30 字 → 用简称', by(gLong)?.place === 'Long Club', by(gLong));
  T('已匿名化的球友、只在申请中的人都不带名字', by(gLong)?.opponents.join() === 'Ben', by(gLong)?.opponents);
  T('注销中、封禁的球友不带名字（口径同 public_profiles.gone）', by(gGone)?.opponents.join() === 'Ben', by(gGone)?.opponents);
  T('只有线下补位也算打过，球友为空', by(gFill)?.opponents.length === 0, by(gFill));

  T('自填场地的球局也带：地点用自填名、场地号为空、被婉拒的人不带', by(gOwn)?.place === '朋友小区球场' && by(gOwn).venue_id === null && by(gOwn).opponents.join() === 'Ben', by(gOwn));
  T('自填场地名超 30 字 → 截到 30', by(gOwnLong)?.place === 'Somewhere Behind The Old Libra', by(gOwnLong));
  T('球场全名、简称都超 30 字 → 全名截到 30', by(gBoth)?.place === 'Northern Suburbs Community Ten' && by(gBoth).venue_id !== null, by(gBoth));

  // —— 只一次
  await mk({ at: `now() - interval '1 days'` });
  r = await open(A); T('第二次打开：first=false，不再带（之后打完的走「打完没写」）', r.ok && r.v.first === false && r.v.added === 0 && (await get(A)).logs.length === 9, r);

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
  const again = await save(A, { game_id: gLong, played_on: '2026-02-03' });   // 删过（已记「先不写」）又手动记回来
  T('先不写过的场次手动记回来，再删掉不报错', again.ok && (await del(A, again.v.id)).ok && (await get(A)).skips.filter(x => x === gLong).length === 1, again);
  const free = await save(A, { played_on: '2026-02-02' }); const n0 = (await get(A)).skips.length;
  await del(A, free.v.id); T('删没有球局的记录不写 skip', (await get(A)).skips.length === n0);

  // —— 上限 200（最近的）
  for (let i = 0; i < 203; i++) await mk({ host: F, others: [E], at: `now() - interval '${i + 10} days'` });
  const two = await Promise.all([open(F), open(F)]);   // 两台设备同时第一次打开
  T('并发打开：只带一次', two.every(x => x.ok) && two.filter(x => x.v.first).length === 1, two);
  T('最多最近 200 场', await one('select count(*)::int from growth_logs where user_id=$1', [F]) === 200
    && await one(`select (min(played_on) >= mel_today() - 210) from growth_logs where user_id=$1`, [F]) === true);

  // —— 并入与改写的细节
  const J = id(10), K = id(11), L = id(12);
  for (const [u, nm] of [[J, 'Jo'], [K, 'Kim'], [L, 'Lee']]) await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,$3,5)`, [u, '+6140000' + u.slice(-4), nm]);
  const jg = [];
  for (let i = 0; i < 8; i++) jg.push(await mk({ host: J, type: 'doubles', others: [K, L], at: `now() - interval '${i + 1} days'` }));
  await open(J);
  const jb = async g => (await get(J)).logs.find(l => l.game_id === g);
  const put = async (g, x) => { const l = await jb(g); return save(J, { game_id: g, played_on: l.played_on, kind: 'play', ...x }) };
  const NAMES = 'Kim,Lee', P0 = 'Royal Park Tennis';
  let w = await put(jg[0], { fmt: 'solo', partners: [], opponents: [], place: P0 });
  T('并入时改成「练习」：不留带入的对手', w.ok && w.v.fmt === 'solo' && !w.v.opponents.length, w);
  w = await put(jg[1], { opponents: null });
  T('并入时没给单双打、对手传 null：保留带入值', w.ok && w.v.fmt === 'double' && w.v.opponents.join() === NAMES && w.v.venue_id === V && w.v.place === P0, w);
  w = await put(jg[2], { fmt: 'double', partners: ['Kim', 'Lee'], opponents: [], place: P0 });
  T('并入时带入的名字改填成搭档：不在对手里重复', w.ok && w.v.partners.join() === NAMES && !w.v.opponents.length, w);
  w = await put(jg[3], { fmt: 'double', opponents: [], place: '别的球场' });
  T('并入时换了地点名：不再挂原球场 venue_id', w.ok && w.v.place === '别的球场' && w.v.venue_id === null, w);
  let l4 = await jb(jg[4]);
  w = await save(J, { id: l4.id, game_id: jg[4], played_on: l4.played_on, fmt: 'double', place: P0 });
  T('按 id 改、没传 venue_id 且地点名没变：venue_id 保留', w.ok && w.v.venue_id === V, w);
  w = await save(J, { id: l4.id, game_id: jg[4], played_on: l4.played_on, fmt: 'double', place: '别的球场' });
  T('按 id 改了地点名：venue_id 清掉', w.ok && w.v.venue_id === null, w);
  const l5 = await jb(jg[5]);
  w = await save(J, { id: l5.id, game_id: jg[5], played_on: l5.played_on, fmt: 'double', place: P0, venue_id: null });
  T('按 id 改、明确传 venue_id: null：清掉', w.ok && w.v.venue_id === null, w);
  const l6 = await jb(jg[6]);
  w = await save(J, { id: l6.id, game_id: jg[6], played_on: l6.played_on, fmt: 'double' });
  T('按 id 改、清掉地点名：venue_id 一起清', w.ok && w.v.place === null && w.v.venue_id === null, w);

  // —— 打开与「记下」同时发生：先记的那条保留，带入跳过这场，不报错
  const M = id(13); await q(`insert into users(id,phone_e164,nickname,utr) values ($1,'+61400000013','Moe',5)`, [M]);
  const gM = await mk({ host: M, others: [K] });
  const hold = await pool.connect(); let opening;
  try {
    await hold.query('begin'); await hold.query('set local role nbq_user'); await hold.query(`select set_config('nbq.uid', $1, true)`, [M]);
    await hold.query('select api_growth_save($1::jsonb)', [JSON.stringify({ game_id: gM, played_on: '2026-03-01', notes: [{ kind: 'good', body: '同时记的' }] })]);
    opening = open(M); await new Promise(f => setTimeout(f, 500));
    await hold.query('commit');
  } finally { hold.release() }
  const om = await opening, gm = await get(M);
  T('打开排在保存后面：不报错、不重复带', om.ok && om.v.first === true && om.v.added === 0 && gm.logs.length === 1 && gm.logs[0].notes.length === 1, om);

  // —— 每人 5000 条总上限
  const N = id(14); await q(`insert into users(id,phone_e164,nickname,utr) values ($1,'+61400000014','Ned',5)`, [N]);
  for (let i = 0; i < 3; i++) await mk({ host: N, others: [K], at: `now() - interval '${i + 1} days'` });
  await q(`insert into growth_logs(user_id, played_on) select $1, date '2025-01-01' from generate_series(1, 4999)`, [N]);
  const on = await open(N);
  T('总数到 5000 就不再带', on.ok && on.v.added === 1 && await one('select count(*)::int from growth_logs where user_id=$1', [N]) === 5000, on);

  // —— 球友被记爽约：这场对 TA 不算打过（v_counted_games），名字不带（#1271）
  const mkU = async (n, nm) => { await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,$3,5)`, [id(n), '+6140000' + id(n).slice(-4), nm]); return id(n) };
  const P = await mkU(15, 'Pat'), Q = await mkU(16, 'Quinn'), R = await mkU(17, 'Ray');
  const gAbsent = await mk({ host: P, type: 'doubles', others: [Q, R], at: `now() - interval '1 days'` });
  const gAppeal = await mk({ host: P, type: 'doubles', others: [Q, R], at: `now() - interval '2 days'` });
  for (const g of [gAbsent, gAppeal]) await q(`update game_participants set attendance='no_show' where game_id=$1 and user_id=$2`, [g, Q]);
  await q(`insert into noshow_appeals(game_id,user_id,reason) values ($1,$2,'came')`, [gAppeal, Q]);   // 申诉中：不计爽约
  await open(P);
  const pl = async g => (await get(P)).logs.find(l => l.game_id === g);
  T('被记爽约的球友不进对手', (await pl(gAbsent))?.opponents.join() === 'Ray', (await pl(gAbsent))?.opponents);
  T('爽约申诉中的球友照带（口径同 v_counted_games）', [...((await pl(gAppeal))?.opponents || [])].sort().join() === 'Quinn,Ray', (await pl(gAppeal))?.opponents);

  // —— 昵称里的分隔符换成空格：前台 szNames 按 / ／ 、 , ， 拆名字，原样带入的话一保存就变成两个人（#1271）
  const S = await mkU(18, 'Sam');
  const cases = [['Li,Ming', 'Li Ming'], ['a/b', 'a b'], ['王、李', '王 李'], ['x ／， y', 'x y'], ['/Zed/', 'Zed'], ['abcdefghij,klm', 'abcdefghij k'],
    ['abcdefghijk,lm', 'abcdefghijk'], ['///', null], ['http://x.cn', null]];   // 只剩分隔符的、原本就通不过校验的（拿掉斜杠也不放行）都略过
  const sg = [];
  for (let i = 0; i < cases.length; i++) sg.push(await mk({ host: S, others: [await mkU(20 + i, cases[i][0])], at: `now() - interval '${i + 1} days'` }));
  await open(S);
  const sl = (await get(S)).logs;
  for (let i = 0; i < cases.length; i++) {
    const got = sl.find(l => l.game_id === sg[i])?.opponents, want = cases[i][1] === null ? [] : [cases[i][1]];
    T(`昵称「${cases[i][0]}」带入为 ${JSON.stringify(want)}`, JSON.stringify(got) === JSON.stringify(want), got);
  }

  // —— 重复记录口径（#1271，ADR 0025 D11）：手记过、没关联球局的同一场照常带入，不按「同一天 + 同球场」猜
  const W = await mkU(30, 'Wen'), gDup = await mk({ host: W, others: [R], at: `timestamptz '2026-03-05 02:00:00+00'` });
  T('先手记一条同一天、同球场（不关联球局）', (await save(W, { played_on: '2026-03-05', place: 'Royal Park Tennis', notes: [{ kind: 'good', body: '手记的' }] })).ok);
  const od = await open(W), wl = (await get(W)).logs;
  T('照常带入：手记那条原样，另有一条带入的', od.ok && od.v.added === 1 && wl.length === 2 && wl.some(l => !l.game_id && !l.auto && l.notes.length === 1) && wl.some(l => l.game_id === gDup && l.auto), [od, wl]);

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
  const versions = ['20261211_growth_open', '20261211_growth_open_v2', '20261211_growth_open_v3'];
  const migs = versions.map(m => fs.readFileSync(path.join(DIR, 'server/migrations', m + '.sql'), 'utf8'));
  let e1 = null; try { for (const m of [...migs, ...migs]) await q(m) } catch (e) { e1 = e.message } T('三个迁移按顺序连跑两次不报错', e1 === null, e1);
  T('三个版本都登记了（两库比对看这个清单）', await one(`select count(*)::int from schema_migrations where version = any ($1)`, [versions]) === versions.length);
  T('迁移里的函数与 schema.sql 一致', (await Promise.all(names.map(src))).every((s, i) => s === before[i]));
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`growth_open: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
