// 定期抓取也读 TA / ClubSpark 页面（迁移 20270224，所有者 12-31「可以」；#2123 程序读过原页可放行）。
// 对账：库里允许「程序读过原页」放行的站，抓取范围（social_watchable）和读页程序（fetch.mjs denied）默认都不能挡；停读名单写了就挡。
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { denied } = await import(pathToFileURL(path.join(DIR, 'server/social/fetch.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270224_social_watch_ta.sql')));
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const V = (await one(`insert into venues(name, short_name, suburb, location) values ('Ta TC', 'Ta', 'Kew', 'SRID=4326;POINT(145.03 -37.8)') returning id`)).id;
  await q(`alter table venue_sessions disable trigger venue_sessions_gate`);
  await q(`insert into venue_sessions(venue_id, title, kind, access, visitors, status) values ($1, 'Social', 'social', 'drop_in', 'yes', 'draft')`, [V]);
  const src = async (url, kind) => (await one(`insert into venue_sources(venue_id, url, kind) values ($1, $2, $3) returning id`, [V, url, kind])).id;
  const watchable = async id => (await one(`select social_watchable(x) as w from venue_sources x where id = $1`, [id])).w;
  const TA = [['https://play.tennis.com.au/tatc/social', 'clubspark'], ['https://www.tennis.com.au/club/tatc', 'other'], ['https://clubspark.net/TaTC', 'clubspark']];
  for (const [u, k] of TA) {
    const id = await src(u, k);
    T(`抓取范围包括 ${u}`, await watchable(id));
    T(`读页程序默认不挡 ${u}`, !denied(u));
    T(`程序读过原页的声明对它有效（不声明不放行）`, !(await one(`select social_source_ok($1) as ok`, [id])).ok);
  }
  for (const [u, k] of [['https://www.facebook.com/tatc', 'facebook'], ['https://instagram.com/tatc', 'instagram'], ['https://www.facebook.com/tatc2', 'other']])
    T(`社交平台照旧不抓：${u}`, !(await watchable(await src(u, k))));
  T('俱乐部官网照旧抓', await watchable(await src('https://tatc.example.org/social', 'club_site')));
  await q(`update venues set status = 'pending' where id = $1`, [V]);
  T('球场不在用就不抓（规则未变）', !(await watchable((await one(`select id from venue_sources where kind = 'clubspark' limit 1`)).id)));
  process.env.NBQ_SOCIAL_DENY_HOSTS = 'tennis.com.au,clubspark.net';
  T('停读名单写了站名：读页程序挡住，别的站不受影响', TA.every(([u]) => denied(u)) && !denied('https://tatc.example.org/social'));
  delete process.env.NBQ_SOCIAL_DENY_HOSTS;
} catch (e) { fail++; console.log('FAIL 异常 ' + e.message) } finally { await pool?.end(); c.stop() }
console.log(`social_watch_ta: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
