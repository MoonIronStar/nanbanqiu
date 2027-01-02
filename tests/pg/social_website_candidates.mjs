// 俱乐部官网候选（迁移 20270227，俱乐部模块执行计划 A2）：官网空着、俱乐部自己的网页读得到 → 提建议进后台待审核，人点才写
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270227_social_website_candidates.sql')));
  const fix = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270308_social_website_no_platform.sql')));   // 上面重跑把函数换回了旧版
  T('20270308 可重复运行', !fix.length, fix);
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const as = role => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, r: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => {}); return { ok: false, err: e.message } } finally { cl.release() } };
  const svc = as('nbq_service'), usr = as('nbq_user');
  let k = 0;
  const club = async (url, { kind = 'club_site', website = null, status = 'ok', failN = 0 } = {}) => {
    k++;
    const v = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city, website_url) values ($1, $1, 'Kew', 'SRID=4326;POINT(145.03 -37.8)', '{hard}', 'active', 'melb', $2) returning id`, [`Club ${k}`, website])).id;
    await q(`insert into venue_sources(venue_id, url, kind, fetch_status, fail_count) values ($1, $2, $3, $4, $5)`, [v, url, kind, status, failN]);
    return v;
  };
  const sug = async v => (await q(`select changes->'website_url'->>'new' as val, evidence, origin, status from venue_suggestions where venue_id = $1 and changes ? 'website_url'`, [v])).rows;
  const A = await club('https://www.kewtc.com.au/social-tennis?x=1'), G = await club('https://sites.google.com/view/hawthorntc/social');
  const W = await club('https://www.has-site.com.au/social', { website: 'https://www.has-site.com.au/' }), TA = await club('https://play.tennis.com.au/tatc/social', { kind: 'clubspark' });
  const TA2 = await club('https://www.tennis.com.au/tatc', { kind: 'club_site' }), GOV = await club('https://www.boroondara.vic.gov.au/tennis');
  const GONE = await club('https://www.gone-tc.com.au/', { status: 'gone' }), FL = await club('https://www.flaky-tc.com.au/', { failN: 2 });
  const r1 = await svc(`select svc_social_website_candidates($1) as r`, ['2027-01-02T00:00:00Z']);
  T('提了两条：普通官网取站点根、共享建站平台用原网址', r1.ok && r1.r === 2, r1);
  const a = await sug(A);
  T('官网取站点根，带来源网址和批次号，机器提的', a.length === 1 && a[0].val === 'https://www.kewtc.com.au/' && a[0].evidence.url === 'https://www.kewtc.com.au/social-tennis?x=1' && a[0].evidence.run === '2027-01-02T00:00:00Z' && a[0].origin === 'machine', a);
  T('sites.google.com 上的用原网址', (await sug(G))[0]?.val === 'https://sites.google.com/view/hawthorntc/social', await sug(G));
  T('已有官网 / TA 平台页 / 政府站 / 打不开 / 失败退避中 → 不提', (await Promise.all([W, TA, TA2, GOV, GONE, FL].map(sug))).every(x => x.length === 0));
  // 平台页被登记成 club_site（社交页填了平台网址、或后台「改来源」选了官网）：站点根是平台首页，不能当这家的官网
  const P1 = await club('https://play.tennis.com.au/tatc/social'), P2 = await club('https://clubspark.net/tatc/'), P3 = await club('https://www.tennis.com.au/tatc/about-us'), OWN = await club('https://www.sunburytennis.com.au/about');
  const P4 = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city, social_url) values ('Reg TC', 'Reg', 'Kew', 'SRID=4326;POINT(145.03 -37.8)', '{hard}', 'active', 'melb', 'https://play.tennis.com.au/regtc') returning id`)).id;
  await q(`insert into venue_sessions(venue_id, title, kind, access, visitors, status) values ($1, 'Social', 'social', 'drop_in', 'yes', 'draft')`, [P4]);
  T('社交页填平台网址：登记成 club_site（就是这样进来的）', (await one(`update venue_sources set fetch_status = 'ok' where venue_id = $1 returning kind`, [P4]))?.kind === 'club_site');
  const r2 = await svc(`select svc_social_website_candidates(null) as r`);
  T('平台页不提官网；名字像平台的自有域名照常提', r2.r === 1 && (await sug(OWN))[0]?.val === 'https://www.sunburytennis.com.au/' && (await Promise.all([P1, P2, P3, P4].map(sug))).every(x => !x.length), { r2, got: await Promise.all([P1, P2, P3, P4].map(sug)) });
  T('再跑一次不重复提', (await svc(`select svc_social_website_candidates(null) as r`)).r === 0);
  await q(`delete from venue_suggestions where venue_id = $1`, [G]);
  await q(`insert into app_switches(key, is_on) values ('off_social_club', true) on conflict (key) do update set is_on = true`);
  T('off_social_club 开着 → 不提', (await svc(`select svc_social_website_candidates(null) as r`)).r === 0);
  await q(`update app_switches set is_on = false where key = 'off_social_club'`);
  T('开关关了又能提', (await svc(`select svc_social_website_candidates(null) as r`)).r === 1);
  T('批次号不合法 → 报错', !(await svc(`select svc_social_website_candidates($1) as r`, ['bad run!'])).ok);
  T('前台角色不能调', !(await usr(`select svc_social_website_candidates(null) as r`)).ok);
  const priv = async (role) => (await one(`select has_function_privilege($1, 'svc_social_website_candidates(text)', 'execute') x`, [role])).x;
  T('权限：只给服务 / 采集角色', await priv('nbq_service') && await priv('nbq_collector') && !(await priv('nbq_admin')) && !(await priv('nbq_viewer')) && !(await priv('anon')));
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e.message)) } finally { await pool?.end(); c.stop() }
console.log(`social_website_candidates: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
