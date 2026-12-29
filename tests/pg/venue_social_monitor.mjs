// 采集记账、数据不变量、最小权限角色（迁移 20270172）
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270172_venue_social_monitor.sql')));
  again.push(...loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270211_social_dup_rule.sql')));   // 上一行把函数换回了旧版
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  T('迁移可重复运行，占位记录只有一条', !again.length && +(await one(`select count(*)::int n from collector_runs`)).n === 1, again);
  const inv = async () => (await one(`select svc_social_invariants() as r`)).r;
  T('空库：没有问题、心跳 0 天', (r => r.live === 0 && !Object.keys(r.problems).length && r.watch_age_days === 0)(await inv()), await inv());
  await q(`update collector_runs set finished_at = now() - interval '9 days'`);
  await q(`select svc_collector_run('{"collector":"social_watch","status":"failed"}')`);
  T('失败的运行不算心跳', (await inv()).watch_age_days === 9);
  await q(`select svc_collector_run('{"collector":"social_watch","status":"ok","counts":{"due":3}}')`);
  T('成功一次心跳归零', (await inv()).watch_age_days === 0);
  const bad = async p => { try { await q(`select svc_collector_run($1::jsonb)`, [p]); return false } catch { return true } };
  T('记账参数不对报错', await bad('{"collector":"X!","status":"ok"}') && await bad('{"collector":"a","status":"done"}') && await bad('{"collector":"a","status":"ok","counts":[1]}'));
  const V = (await one(`insert into venues(name, short_name, suburb, location, geo_source) values ('Mon TC', 'Mon', 'Perth', st_setsrid(st_makepoint(115.8, -31.9), 4326)::geography, 'admin') returning id`)).id;
  await q(`alter table venue_sessions disable trigger venue_sessions_gate`);   // 数据不变量是兜底：这里模拟库里发布闸门（20270174）之前留下的坏数据
  const mk = async title => (await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status, verified_at) values ($1, $2, 'social', 'drop_in', 'yes', 'active', mel_today() - 200) returning id, no::int as no`, [V, title]));
  const a = await mk('Friday Social'), b = await mk('Friday Hit');
  for (const s of [a, b]) await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{5}', '19:00')`, [s.id]);
  const n = await mk('No Time');
  const p = (await inv()).problems;
  T('不变量逐项认得出', p.no_source?.length === 3 && p.no_start?.join() === String(n.no) && p.stale?.length === 3 && p.outside_city?.length === 3 && p.duplicate?.length === 1, p);
  // #2013：中高级要预约 / 所有水平直接来是两个组；只差一样、或有一样没写清，仍算重复
  const dup = async (lv, ac) => { await q(`update venue_sessions set level_band = $2, access = $3 where id = $1`, [b.id, lv, ac]); return (await inv()).problems.duplicate?.length || 0 };
  await q(`update venue_sessions set level_band = 'all' where id = $1`, [a.id]);
  T('水平和参加方式都不同：不算重复', await dup('advanced', 'booking') === 0);
  T('只差一样或没写清：仍算重复', await dup('advanced', 'drop_in') === 1 && await dup('all', 'booking') === 1 && await dup('unknown', 'booking') === 1);
  T('20270211 可重复运行、函数与 schema 一致', await (async () => { const d = async () => (await one(`select prosrc from pg_proc where proname = 'svc_social_invariants'`)).prosrc, x = await d(); const e = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270211_social_dup_rule.sql'))); return !e.length && x === await d() })());
  const as = async (sql, args) => { const cl = await pool.connect(); try { await cl.query('set role nbq_collector'); return { ok: true, r: (await cl.query(sql, args)).rows } } catch (x) { return { ok: false, m: x.message } } finally { await cl.query('reset role'); cl.release() } };
  for (const f of ['svc_social_watch_due(10)', 'svc_social_health()', 'svc_social_invariants()']) T(`采集角色能调 ${f}`, (await as(`select ${f}`)).ok, await as(`select ${f}`));
  T('采集角色能记账', (await as(`select svc_collector_run('{"collector":"social_watch","status":"ok"}')`)).ok);
  for (const t of ['users', 'venues', 'venue_sessions', 'venue_sources', 'collector_runs']) T(`采集角色读不到表 ${t}`, !(await as(`select 1 from ${t} limit 1`)).ok);
  T('采集角色调不了后台和接口函数', !(await as(`select api_social_list('{}')`)).ok && !(await as(`select admin_social_health()`)).ok && !(await as(`select nbq_job_log('x', 1, now())`)).ok);
  T('普通用户角色调不了记账', !(await (async () => { const cl = await pool.connect(); try { await cl.query('set role nbq_user'); await cl.query(`select svc_social_invariants()`); return { ok: true } } catch { return { ok: false } } finally { await cl.query('reset role'); cl.release() } })()).ok);
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`venue_social_monitor: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
