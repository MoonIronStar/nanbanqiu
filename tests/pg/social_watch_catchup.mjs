// 抓取补读（迁移 20270226）：草稿没有当前版本的逐场证据 → 来源下一次作业就读；读过、证据进库就回到每 6 天一次
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270230_social_read_strict.sql')));
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ('Cu TC', 'Cu', 'Kew', 'SRID=4326;POINT(145.03 -37.8)', '{hard}', 'active', 'melb') returning id`)).id;
  // 刚读过：下次抓取在 5 天后
  const src = async (url, set = '') => {
    const id = (await one(`insert into venue_sources(venue_id, url, kind) values ($1, $2, 'clubspark') returning id`, [V, url])).id;
    await q(`update venue_sources set fetch_status = 'ok', fail_count = 0, facts = '["Wednesday 7pm social"]'::jsonb, next_fetch_at = now() + interval '5 days' where id = $1`, [id]);
    if (set) await q(`update venue_sources set ${set.slice(2)} where id = $1`, [id]);
    return id;
  };
  const mk = async (source, status = 'draft', times = true) => {
    const s = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status, source_id, verified_at) values ($1, 'Social ' || $3::text, 'social', 'drop_in', 'yes', $2, $3::uuid, case when $2 <> 'draft' then now() end) returning id, rev`, [V, status, source]);
    if (times) await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{3}', '19:00')`, [s.id]);
    return s;
  };
  const due = async () => (await one(`select svc_social_watch_due(200) as r`)).r.map(x => x.id);
  const A = await src('https://play.tennis.com.au/cu/a'), a = await mk(A);
  T('草稿没有证据 → 刚读过也到期', (await due()).includes(A), await due());
  await q(`insert into venue_session_reads(session_id, source_id, rev, level, line) values ($1, $2, $3, 'match', '')`, [a.id, A, a.rev]);
  T('只有旧规则的证据（20270230 之前写的）→ 补读', (await due()).includes(A));
  await q(`update venue_session_reads set rule = social_read_rule(), level = 'none'`);
  T('有了当前版本的证据（哪怕没对上）→ 不再补读', !(await due()).includes(A));
  await q(`update venue_sessions set rev = rev + 1 where id = $1`, [a.id]);
  T('后台改了草稿（版本变了）→ 又到期', (await due()).includes(A));
  await q(`update venue_sources set next_fetch_at = now() - interval '1 minute' where id = $1`, [A]);
  await q(`update venue_session_reads set rev = $2 where session_id = $1`, [a.id, a.rev + 1]);
  T('本来就到期的照旧到期', (await due()).includes(A));

  const E = await src('https://play.tennis.com.au/cu/empty', `, facts = '[]'::jsonb`); await mk(E);
  T('上次读不出事实 → 不补读（免得天天抓）', !(await due()).includes(E));
  const F = await src('https://play.tennis.com.au/cu/fail', `, fail_count = 2`); await mk(F);
  T('失败退避中 → 不补读', !(await due()).includes(F));
  const G = await src('https://play.tennis.com.au/cu/gone', `, fetch_status = 'gone'`); await mk(G);
  T('上次打不开 → 不补读', !(await due()).includes(G));
  const N = await src('https://play.tennis.com.au/cu/notimes'); await mk(N, 'draft', false);
  T('草稿没有每周时间（比不了）→ 不补读', !(await due()).includes(N));
  const L = await src('https://play.tennis.com.au/cu/live'); await mk(L, 'paused');
  T('只有非草稿场次（暂停）→ 不补读', !(await due()).includes(L));
  const B = await src('https://www.facebook.com/cu'); await mk(B);
  T('不抓的站（Facebook）→ 照旧不到期', !(await due()).includes(B));
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e.message)) }
finally { await pool?.end(); c.stop() }
console.log(`social_watch_catchup: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
