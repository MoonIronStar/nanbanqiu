// 每日检查对照用的「今天该列几场」（迁移 20270186）：和 api_social_list 默认口径一致
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270186_venue_social_today.sql')));
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const today = async () => (await one(`select svc_social_today() as r`)).r;
  const list = async () => (await one(`select api_social_list(jsonb_build_object('date', city_today('melb')::text, 'days', 1)) as r`)).r.items.length;
  T('空库 0 场，日期是墨尔本今天', (await today()).n === 0 && (await today()).date === (await one(`select city_today('melb')::text as d`)).d);

  const V = (await one(`insert into venues(name, short_name, suburb, location, geo_source) values ('Box Hill TC', 'Box Hill', 'Box Hill', st_setsrid(st_makepoint(145.12, -37.82), 4326)::geography, 'admin') returning id`)).id;
  const src = (await one(`insert into venue_sources(venue_id, url, kind) values ($1, 'https://boxhilltc.example/social', 'club_site') returning id`, [V])).id;
  const dow = (await one(`select extract(isodow from city_today('melb'))::int as d`)).d, other = dow % 7 + 1;
  const mk = async (title, { d = dow, visitors = 'yes', age = 10 } = {}) => {
    const s = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status, source_id) values ($1, $2, 'social', 'drop_in', $3, 'draft', $4) returning id, no::int as no`, [V, title, visitors, src]);
    await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', array[$2::smallint], '19:00')`, [s.id, d]);
    await q(`update venue_sessions set status = 'active', verified_at = mel_today() - $2::int where id = $1`, [s.id, age]);
    return s;
  };
  await mk('Today A'); await mk('Today B'); await mk('Other day', { d: other }); await mk('Members', { visitors: 'no' });
  await mk('Old', { age: 200 });
  const cx = await mk('Cancelled today');
  await q(`insert into venue_session_dates(session_id, on_date, change) values ($1, city_today('melb'), 'cancel')`, [cx.id]);
  const n = (await today()).n, l = await list();
  T('只数今天、外人能去、120 天内核对过、没停办的', n === 2, { n });
  T('和列表接口今天的条数一样', n === l, { n, l });

  const as = async (role, sql) => { const cl = await pool.connect(); try { await cl.query('set role ' + role); await cl.query(sql); return true } catch { return false } finally { await cl.query('reset role'); cl.release() } };
  T('采集角色能调', await as('nbq_collector', `select svc_social_today()`));
  T('普通用户调不了', !(await as('nbq_user', `select svc_social_today()`)));
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`venue_social_today: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
