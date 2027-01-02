// 「这场没打成 / 我没去」（P0-4、P1-4）：场次、爽约、通知、权限、时间窗、撤销、迁移可重复
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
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

  const id = n => '00000000-0000-0000-0000-0000000000' + String(n).padStart(2, '0');
  const [H, P, R, S] = [1, 2, 3, 4].map(id);
  for (const [u, nm] of [[H, 'Host'], [P, 'Ping'], [R, 'Rui'], [S, 'Sam']]) await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,$3,5)`, [u, '+6140000' + u.slice(-4), nm]);
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)') on conflict do nothing`);
  const V = id(90); await q(`insert into venues(id,name,short_name,suburb,postcode,location,surfaces,status) values ($1,'Brighton TC','Brighton TC','Brighton','3186','POINT(145 -37.9)','{hard}','active')`, [V]);
  let n = 0;
  const game = async (ago, players, cap = 4) => { const g = (await q(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max) values ($1,$2,$3,now()-$4::interval,90,'doubles',$5,3,7) returning id`, ['G' + (++n), H, V, ago, cap])).rows[0].id;
    for (const u of players) await q(`insert into game_participants(game_id,user_id,status,approved_at,created_at) values ($1,$2,'approved',now(),now()-interval '3 days') on conflict (game_id,user_id) do update set status='approved'`, [g, u]); return g };
  const counted = async (g, u) => +(await q('select count(*) from v_counted_games where game_id=$1 and user_id=$2', [g, u])).rows[0].count;
  const noshowOk = async (g, u) => +(await q('select count(*) from v_confirmed_noshow where game_id=$1 and user_id=$2', [g, u])).rows[0].count;
  const out = (u, g, k) => as(u, 'select api_game_optout($1,$2)', [g, k]);
  const undo = (u, g) => as(u, 'select api_game_optout_undo($1)', [g]);

  const g1 = await game('3 hours', [H, P, R]);
  T('打完：三人都算一场', await counted(g1, H) === 1 && await counted(g1, P) === 1 && await counted(g1, R) === 1);
  T('我这场没打成：只撤自己', (await out(P, g1, 'rain')).ok && await counted(g1, P) === 0 && await counted(g1, H) === 1 && await counted(g1, R) === 1);
  T('撤销后算回来', (await undo(P, g1)).ok && await counted(g1, P) === 1);
  T('非发起人不能说全场没打成', !(await out(P, g1, 'off')).ok);
  T('类型不对被拒', !(await out(P, g1, 'x')).ok);
  T('局外人被拒', !(await out(S, g1, 'rain')).ok);

  await as(H, 'select api_noshow_report($1,$2)', [g1, P]);
  T('被发起人反馈没来：成立', await noshowOk(g1, P) === 1);
  T('自己说我没去：不再算爽约，也不计场', (await out(P, g1, 'me')).ok && await noshowOk(g1, P) === 0 && await counted(g1, P) === 0);
  T('说过没去的人，别人不能再反馈没来', !(await as(H, 'select api_noshow_report($1,$2)', [g1, P])).ok);

  const g2 = await game('3 hours', [H, P, R]);
  T('发起人：全场没打成，谁都不计场', (await out(H, g2, 'off')).ok && await counted(g2, H) === 0 && await counted(g2, P) === 0 && await counted(g2, R) === 0);
  const notes = +(await q(`select count(*) from notifications where game_id=$1 and kind='game_cancelled' and user_id in ($2,$3)`, [g2, P, R])).rows[0].count;
  T('同局的人收到通知', notes === 2, notes);
  T('全场没打成后不能反馈没来', !(await as(P, 'select api_noshow_report($1,$2)', [g2, R])).ok);
  T('发起人撤销：全场算回来', (await undo(H, g2)).ok && await counted(g2, P) === 1 && await counted(g2, H) === 1);

  const g3 = await game('3 hours', [H, P, R]);
  await as(P, 'select api_noshow_report($1,$2)', [g3, H]);
  T('有人反馈发起人没来时，发起人不能把全场抹掉', !(await out(H, g3, 'off')).ok);

  const early = await game('-2 hours', [H, P]);
  T('还没开打不能用', !(await out(P, early, 'rain')).ok);
  const running = await game('10 minutes', [H, P]);
  T('开打后即可用', (await out(P, running, 'rain')).ok);
  const late = await game('60 hours', [H, P]);
  T('结束 48 小时后不能用', !(await out(P, late, 'rain')).ok);
  const recap = +(await q('select job_recap_notices(now() + interval \'1 day\')')).rows[0].job_recap_notices;
  const rained = +(await q(`select count(*) from notifications where kind='recap' and game_id=$1 and user_id=$2`, [running, P])).rows[0].count;
  T('说过没打成的人不收赛后提醒', rained === 0, { recap, rained });

  await q(`delete from schema_migrations where version='20270132_game_optout'`);
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server', 'migrations', '20270132_game_optout.sql'));
  T('迁移可重复执行', !again.length, again.slice(0, 3));
} finally { if (pool) await pool.end(); c.stop() }
console.log(`game_optout: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
