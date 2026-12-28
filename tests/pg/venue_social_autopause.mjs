// 去后一问连续两条「没开」→ 自动暂停待核（迁移 20270185）
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270185_venue_social_autopause.sql')));
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const run = async () => (await one(`select svc_social_autopause() as r`)).r;
  T('开关默认是「开」= 不自动暂停', (await one(`select is_on from app_switches where key = 'off_social_autopause'`))?.is_on === true);

  const V = (await one(`insert into venues(name, short_name, suburb, location, geo_source) values ('Box Hill TC', 'Box Hill', 'Box Hill', st_setsrid(st_makepoint(145.12, -37.82), 4326)::geography, 'admin') returning id`)).id;
  const src = (await one(`insert into venue_sources(venue_id, url, kind) values ($1, 'https://boxhilltc.example/social', 'club_site') returning id`, [V])).id;
  const mk = async title => {
    const s = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status, source_id) values ($1, $2, 'social', 'drop_in', 'yes', 'draft', $3) returning id, no::int as no`, [V, title, src]);
    await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{5}', '19:00')`, [s.id]);
    await q(`update venue_sessions set status = 'active', verified_at = mel_today() - 10, updated_at = now() - interval '10 days' where id = $1`, [s.id]);
    return s;
  };
  let un = 0;
  const user = async (age = '40 days') => (await one(`insert into users(nickname, phone_e164, utr, gender, created_at) values ($1, $2, 4, 'm', now() - $3::interval) returning id`, ['球友' + (++un), '+6140000' + String(1000 + un), age])).id;
  const fb = (u, no, ans, ago = '2 days') => q(`insert into events(occurred_at, user_id, anon_id, session_id, build, event, props) values (now() - $4::interval, $1, 'anon' || $2, 'sid' || $2, 'pwa', 'social_feedback', jsonb_build_object('no', $2::int, 'ans', $3::text))`, [u, no, ans, ago]);
  const st = async no => (await one(`select status, next_check_at = mel_today() as due from venue_sessions where no = $1`, [no]));

  const a = await mk('Friday Social'), [u1, u2] = [await user(), await user()];
  await fb(u1, a.no, 'closed', '3 days'); await fb(u2, a.no, 'closed', '1 day');
  T('开关开着：两条「没开」也不暂停', (r => r.on === false && !r.paused.length)(await run()) && (await st(a.no)).status === 'active');
  await q(`update app_switches set is_on = false where key = 'off_social_autopause'`);

  const b = await mk('Sunday Hit'), c3 = await mk('Wed Night'), d = await mk('Mon Social'), e = await mk('Tue Social'), f = await mk('Thu Social'), g = await mk('Sat Social');
  await fb(u1, b.no, 'closed', '3 days');                                   // b：只有一位说没开
  const [u3, u4, young] = [await user(), await user(), await user('10 hours')];
  await fb(u1, c3.no, 'closed', '5 days'); await fb(u3, c3.no, 'same', '2 days'); await fb(u4, c3.no, 'closed', '1 day');   // c：中间有人说一样
  await fb(u1, d.no, 'closed', '3 days'); await fb(u1, d.no, 'closed', '1 day');   // d：同一人说两次
  await fb(u1, e.no, 'closed', '2 days'); await fb(young, e.no, 'closed', '1 hour');   // e：新号不算
  await fb(u1, f.no, 'closed', '30 days'); await fb(u2, f.no, 'closed', '1 day');   // f：一条超过 21 天
  await fb(u1, g.no, 'closed', '2 days'); await fb(u2, g.no, 'nogo', '1 day');      // g：「没去」不算回答
  await q(`insert into events(occurred_at, user_id, anon_id, session_id, build, event, props) values (now() - interval '1 day', null, 'anonX', 'sidX', 'pwa', 'social_feedback', jsonb_build_object('no', $1::int, 'ans', 'closed'))`, [g.no]);   // 没登录的不算

  const r1 = await run();
  T('只暂停两位都说没开的那一场', r1.on === true && JSON.stringify(r1.paused) === JSON.stringify([a.no]), r1);
  T('暂停后核对日提到今天', (s => s.status === 'paused' && s.due)(await st(a.no)), await st(a.no));
  for (const [n, s] of [['一位', b], ['中间有人说一样', c3], ['同一人两次', d], ['新号', e], ['超过 21 天', f], ['没去和没登录', g]]) T(`不暂停：${n}`, (await st(s.no)).status === 'active');
  const flag = await one(`select origin, target, op, evidence->>'kind' as kind, status from venue_suggestions where target_id = $1`, [a.id]);
  T('审核队列里留一条机器提醒', flag && flag.origin === 'machine' && flag.target === 'session' && flag.op === 'flag' && flag.kind === 'feedback' && flag.status === 'pending', flag);
  T('再跑一次不重复', !(await run()).paused.length && +(await one(`select count(*)::int n from venue_suggestions where target_id = $1`, [a.id])).n === 1);

  // 后台核对后改回上线：旧回答不再算
  await q(`update venue_sessions set status = 'active', verified_at = mel_today(), updated_at = now() where no = $1`, [a.no]);
  T('改回上线后旧回答不算', !(await run()).paused.length && (await st(a.no)).status === 'active');
  await fb(u3, a.no, 'closed', '0 seconds'); await fb(u4, a.no, 'closed', '0 seconds');
  T('改回上线后又有两位说没开，再暂停', JSON.stringify((await run()).paused) === JSON.stringify([a.no]));

  const as = async sql => { const cl = await pool.connect(); try { await cl.query('set role nbq_collector'); await cl.query(sql); return true } catch { return false } finally { await cl.query('reset role'); cl.release() } };
  T('采集角色能调', await as(`select svc_social_autopause()`));
  const asUser = async () => { const cl = await pool.connect(); try { await cl.query('set role nbq_user'); await cl.query(`select svc_social_autopause()`); return true } catch { return false } finally { await cl.query('reset role'); cl.release() } };
  T('普通用户调不了', !(await asUser()));
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`venue_social_autopause: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
