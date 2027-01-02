// 一起看澳网（澳网梳理 E4）：关注的球员有官方比赛 → 前一晚 19:00 推一次。真 PostgreSQL + 真产生函数 job_watch_player_notify + 真发送程序 dispatch + 假推送。
//   只看已发布配置里 set / moved 的比赛、只看今天和明天；一人一天一条（几位并成一条）；重跑不重复；推送前取消关注 / 比赛撤了 / 场次结束 / off_ao 就不推；
//   发送程序变量 AO_PLAYER_PUSH=1 才写通知。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { dispatch, aoPlayerNotify } = await import(pathToFileURL(path.join(DIR, 'server/notify/sender.mjs')));
const { runNotify } = await import(pathToFileURL(path.join(DIR, 'server/notify/run.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  for (const f of ['20270181_watch_player_kind.sql', '20270182_watch_player_notify.sql']) { const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations', f)); T('迁移可以重复运行 ' + f, !again.length, again.slice(0, 3)) }
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  await pool.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const api = new pg.Pool({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq', max: 2 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  await q(`update cities set quiet_start = '22:00', quiet_end = '08:00'`);
  const at = s => +new Date(s);   // 墨尔本夏令时 +11:00
  const job = now => aoPlayerNotify(api, { now });
  const calls = []; const push = { async send(sub, p) { calls.push({ ep: sub.endpoint, kind: p.data.kind, title: p.title, body: p.body }); return { status: 201 } } };
  const run = now => dispatch(api, { push, now, maxAgeMs: 1e12 });
  let un = 0;
  const user = async name => { const id = (await one(`insert into users(phone_e164,nickname,utr,pact_accepted_at) values ($1,$2,5,now()) returning id`, ['+6140200' + String(++un).padStart(4, '0'), name])).id;
    await q(`insert into user_devices(user_id,platform,push_endpoint,push_p256dh,push_auth) values ($1,'mobile',$2,'p','a')`, [id, 'ep-' + name]); return id };
  const follow = (u, k) => q(`insert into watch_follow(user_id, event_id, player_key) values ($1,'ao27',$2) on conflict do nothing`, [u, k]);
  const P = [{ key: 'zqw', name: '郑钦文' }, { key: 'sin', name: '辛纳' }, { key: 'alc', name: '阿尔卡拉斯' }, { key: 'djo', name: '德约科维奇' }];
  const M = [{ id: 'm1', session: '2027-01-20:d', court: 'Rod Laver Arena', order: 2, a: 'zqw', b: 'alc', status: 'set' },
    { id: 'm2', session: '2027-01-20:n', court: 'Margaret Court Arena', order: 1, a: 'sin', b: 'djo', status: 'moved' },
    { id: 'm3', session: '2027-01-21:d', court: '', order: 1, a: 'zqw', b: '待定', status: 'set' },
    { id: 'm4', session: '2027-01-20:d', court: 'Court 3', order: 1, a: 'djo', b: 'x', status: 'over' }];
  const publish = (v, matches) => q(`insert into watch_content(event_id, version, doc, note) values ('ao27', $1, $2, 't')`, [v, { event: { id: 'ao27' }, players: P, sessions: [], matches, slots: [{ player: 'alc', sure: 'expected', dates: ['2027-01-21'] }] }]);
  const mine = async u => (await q(`select n.id, n.send_after, n.pushed_at, (select array_agg(w.player_key order by w.player_key) from watch_player_notice w where w.notif_id = n.id) ps from notifications n where n.user_id = $1 and n.kind = 'watch_player' order by n.id`, [u])).rows;

  T('还没发布配置：不写', (await job(at('2027-01-19T10:00:00+11:00'))) === 0);
  await publish(1, M);
  const U1 = await user('U1'), U2 = await user('U2'), U3 = await user('U3'), U4 = await user('U4');
  await follow(U1, 'zqw'); await follow(U1, 'sin'); await follow(U2, 'djo'); await follow(U4, 'zqw');
  const T0 = at('2027-01-19T10:00:00+11:00');
  T('1 月 19 日上午：给明天有比赛的关注者各写一条', (await job(T0)) === 3);
  let r = await mine(U1);
  T('同一天几位球员并成一条；明细两位', r.length === 1 && r[0].ps.join() === 'sin,zqw', r);
  T('到期时间 = 前一晚 19:00（墨尔本）', +r[0].send_after === at('2027-01-19T19:00:00+11:00'), r[0].send_after);
  T('已结束的比赛（over）不算：只关注德约的人这条只因夜场（moved）', (await mine(U2)).length === 1 && (await mine(U2))[0].ps.join() === 'djo');
  T('没关注的人没有；出场预测不推；后天的比赛今天不写', (await mine(U3)).length === 0 && (await one(`select count(*)::int n from watch_player_notice where day = '2027-01-21'`)).n === 0);
  T('重跑不重复', (await job(T0 + 60e3)) === 0 && (await one(`select count(*)::int n from notifications where kind = 'watch_player'`)).n === 3);
  await follow(U1, 'alc');
  T('后来又关注一位：并进还没发出去的那一条，不新建', (await job(T0 + 120e3)) === 0 && (await mine(U1)).length === 1 && (await mine(U1))[0].ps.join() === 'alc,sin,zqw');

  await q(`delete from watch_follow where user_id = $1 and player_key = 'djo'`, [U2]);
  await run(at('2027-01-19T18:59:00+11:00'));
  T('19:00 前不推', calls.filter(x => x.kind === 'watch_player').length === 0);
  await run(at('2027-01-19T19:00:30+11:00'));
  const pu = ep => calls.filter(x => x.kind === 'watch_player' && x.ep === ep);
  T('19:00 推：几位合成一条，写「明天有比赛」，不分性别', pu('ep-U1').length === 1 && pu('ep-U1')[0].title === '郑钦文、阿尔卡拉斯 等 3 位 明天有比赛' && /郑钦文 日场；阿尔卡拉斯 日场；辛纳 夜场/.test(pu('ep-U1')[0].body) && !/[他她]/.test(pu('ep-U1')[0].title + pu('ep-U1')[0].body), pu('ep-U1'));
  T('一位：正文写日期 · 日夜场 · 球场', pu('ep-U4').length === 1 && pu('ep-U4')[0].title === '郑钦文 明天有比赛' && pu('ep-U4')[0].body === '1月20日 日场 · Rod Laver Arena', pu('ep-U4'));
  T('推之前取消关注了：不推，收件箱照常保留', pu('ep-U2').length === 0 && (await one(`select d.reason from notification_deliveries d join notifications n on n.id = d.notification_id where n.user_id = $1 and n.kind = 'watch_player'`, [U2])).reason === 'stale:not_playing');

  const T1 = at('2027-01-20T00:30:00+11:00');
  T('过了 0 点：后天变明天，写 21 日那场（只给关注郑钦文的）', (await job(T1)) === 2 && (await mine(U4)).length === 2 && +(await mine(U4))[1].send_after === at('2027-01-20T19:00:00+11:00'));
  const U5 = await user('U5'); await follow(U5, 'sin');
  const T2 = at('2027-01-20T09:00:00+11:00');
  T('当天才关注 / 当天才发布：立刻排队', (await job(T2)) === 1 && +(await mine(U5))[0].send_after === T2);
  await run(T2 + 30e3);
  T('当天的写「今天有比赛」', pu('ep-U5').length === 1 && pu('ep-U5')[0].title === '辛纳 今天有比赛' && pu('ep-U5')[0].body === '1月20日 夜场 · Margaret Court Arena', pu('ep-U5'));
  await publish(2, M.filter(x => x.id !== 'm3'));
  await run(at('2027-01-20T19:00:30+11:00'));
  T('比赛从配置里撤了：21 日那条不推', pu('ep-U4').length === 1 && pu('ep-U1').length === 1);
  const U6 = await user('U6'); await follow(U6, 'zqw');
  T('场次已结束（日场过了 18:00）不写', (await job(at('2027-01-20T18:30:00+11:00'))) === 0);
  const U7 = await user('U7'); await follow(U7, 'alc');
  await q(`insert into app_switches(key, is_on) values ('off_ao', true)`);
  T('off_ao 开着：不写', (await job(T2 + 60e3)) === 0 && (await mine(U7)).length === 0);
  await q(`update app_switches set is_on = false where key = 'off_ao'`);
  // 夜里写的（23:00 才发布）：发送程序顺延到 8 点
  await q(`delete from watch_player_notice where user_id = $1`, [U7]);
  const T3 = at('2027-01-20T23:00:00+11:00');
  await publish(3, [...M, { id: 'm5', session: '2027-01-21:n', court: '', order: 1, a: 'alc', b: 'x', status: 'set' }]);
  T('夜里 23:00 发布明天的比赛：写一条（今天的日场已结束不写）', (await job(T3)) >= 1 && (await mine(U7)).length === 1 && (await mine(U7))[0].ps.join() === 'alc', await mine(U7));
  await run(T3 + 30e3);
  T('夜里不推，顺延到早上 8 点', pu('ep-U7').length === 0 && +(await one(`select send_after from notifications where user_id = $1 and kind = 'watch_player'`, [U7])).send_after === at('2027-01-21T08:00:00+11:00'));

  // 权限：前台只读自己的明细；产生函数只给发送程序
  const ucl = await api.connect();
  try {
    await ucl.query('begin'); await ucl.query('set local role nbq_user'); await ucl.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: (await one(`select auth_id from users where id = $1`, [U1])).auth_id || '' })]);
    let denied = false; try { await ucl.query(`select job_watch_player_notify('ao27', now())`) } catch (e) { denied = e.code === '42501' }
    T('用户角色不能调产生函数', denied);
  } finally { await ucl.query('rollback').catch(() => { }); ucl.release() }

  // 前台消息列表（GET /api/notifications 的 NOTIF_LIST_SQL）：watch_player 带 ao_players（球员键 · 名字 · 场次），只看得到自己的；别的种类这一列为空
  { const { NOTIF_LIST_SQL } = await import(pathToFileURL(path.join(DIR, 'server/api/handler.mjs')));
    const as = async (u, sql) => { const cl = await api.connect(); try { await cl.query('begin'); await cl.query('set local role nbq_user'); await cl.query(`select set_config('nbq.uid', $1, true)`, [u]); return (await cl.query(sql)).rows } finally { await cl.query('rollback').catch(() => { }); cl.release() } };
    await q(`insert into notifications(user_id, kind) values ($1, 'badge')`, [U4]);
    const rows = await as(U4, NOTIF_LIST_SQL), wp = rows.filter(x => x.kind === 'watch_player');
    T('消息列表：watch_player 带 ao_players，按场次排', wp.length === 2 && wp.every(x => Array.isArray(x.ao_players)) && JSON.stringify(wp.map(x => x.ao_players[0])).includes('"k":"zqw","n":"郑钦文","s":"2027-01-20:d"'), wp);
    T('消息列表：别的种类没有 ao_players', rows.filter(x => x.kind === 'badge').every(x => x.ao_players === null));
    const exp = async n => (await q(`select player_key k from watch_player_notice where notif_id = $1 order by session_key, created_at`, [n])).rows.map(x => x.k).join();
    const full = async u => { const out = []; for (const x of (await as(u, NOTIF_LIST_SQL)).filter(x => x.kind === 'watch_player')) out.push([(x.ao_players || []).map(p => p.k).join(), await exp(x.id)]); return out };
    const f1 = await full(U1), f4 = await full(U4);
    T('消息列表：每条 ao_players 只含这条通知自己的球员，个数、顺序都和明细一致（按场次）', f1.length >= 1 && f4.length === 2 && [...f1, ...f4].every(([a, b]) => a === b) && f1.some(([a]) => a.split(',').length >= 2) && f4.every(([a]) => a.split(',').length === 1), [f1, f4]);
    T('明细表：用户只读得到自己的行', (await as(U4, `select distinct user_id from watch_player_notice`)).map(x => x.user_id).join() === U4) }

  // 发送程序变量：AO_PLAYER_PUSH=1 才写
  const U8 = await user('U8'); await follow(U8, 'djo');
  const connect = async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl };
  const quiet = { error: () => { }, log: () => { } };
  let o = await runNotify({ RESEND_KEY: 'k' }, { connect, passes: 0, now: () => T2, log: quiet });
  T('没设 AO_PLAYER_PUSH：不写', o.aoPlayer === undefined && (await mine(U8)).length === 0, o);
  o = await runNotify({ RESEND_KEY: 'k', AO_PLAYER_PUSH: '1' }, { connect, passes: 0, now: () => T2, log: quiet });
  T('AO_PLAYER_PUSH=1：写', o.aoPlayer >= 1 && (await mine(U8)).length === 1, o);
  await api.end();
} catch (e) { T('没有异常', false, String(e && e.stack || e)) }
finally { if (pool) await pool.end(); c.stop() }
console.log(`watch_player_notify: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
