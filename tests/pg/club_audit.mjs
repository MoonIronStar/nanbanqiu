// 俱乐部资料盘点（迁移 20270223，执行计划 A1）：范围、逐项口径、汇总、权限、只读，以及每日检查报告里那一节的写法
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { audit } = await import(pathToFileURL(path.join(DIR, 'server/social/check.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270223_club_audit.sql')).concat(loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270305_club_audit_shared_geo.sql'))));
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const run = async () => (await one(`select svc_club_audit() as r`)).r;
  T('空库：0 家、没有条目', (r => r.clubs === 0 && !r.items.length && !Object.keys(r.summary).length)(await run()), await run());

  let at = 0;   // 每家隔开约 900 米：同一个点的会算「待核」
  const venue = async (name, extra = {}) => {
    const cols = { name, short_name: name, suburb: 'Kew', location: `SRID=4326;POINT(${145.03 + at++ / 100} -37.8)`, ...extra };
    const k = Object.keys(cols);
    return (await one(`insert into venues(${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(cols))).id;
  };
  await q(`alter table venue_sessions disable trigger venue_sessions_gate`);   // 只测盘点口径，不走发布闸门
  const sess = (v, status) => q(`insert into venue_sessions(venue_id, title, kind, access, visitors, status, verified_at) values ($1, 'Social ' || $2, 'social', 'drop_in', 'yes', $2, mel_today())`, [v, status]);
  const full = await venue('Alpha TC', { geo_source: 'admin', address: '1 Main St', courts: 6, surfaces: '{hard}', visitor: 'social', booking_method: 'ClubSpark',
    website_url: 'https://alpha.example', contact_email: 'club@alpha.example' });
  await sess(full, 'active'); await sess(full, 'draft'); await sess(full, 'ended');
  await q(`insert into venue_info_checks(venue_id, grp, checked_at) values ($1, 'website', mel_today() - 10), ($1, 'email', mel_today() - 10)`, [full]);
  const bare = await venue('Beta TC', { website_url: 'https://beta.example', contact_phone: '03 9000 0000' });   // 区中心估值、只有官网和电话
  await sess(bare, 'active');
  await q(`insert into venue_info_checks(venue_id, grp, checked_at) values ($1, 'website', mel_today() - 200)`, [bare]);
  const gone = await venue('Gamma TC'); await sess(gone, 'ended');   // 只有已结束的活动：不在范围
  await venue('Delta TC');                                            // 没有活动：不在范围

  const r = await run(), by = Object.fromEntries(r.items.map(x => [x.name, x]));
  T('范围：只算有未结束活动的球场', r.clubs === 2 && Object.keys(by).join() === 'Alpha TC,Beta TC', r.items.map(x => x.name));
  T('活动数不算已结束的', by['Alpha TC'].sessions === 2 && by['Beta TC'].sessions === 1);
  T('资料齐全且核对过 → 全部「有」', Object.values(by['Alpha TC'].fields).every(x => x === 'ok'), by['Alpha TC'].fields);
  const b = by['Beta TC'].fields;
  T('区中心估值的坐标 → 待核', b.geo === 'check', b);
  T('官网超过 180 天没核对 → 待核；电话没核对过 → 待核', b.website === 'check' && b.contact === 'check', b);
  T('地址、场地数、场地类型、外来球友、订场方式为空 → 缺', ['address', 'courts', 'surfaces', 'visitor', 'booking'].every(k => b[k] === 'missing'), b);
  await q(`update venues set website_url = null, contact_phone = null where id = $1`, [bare]);
  const b2 = (await run()).items.find(x => x.name === 'Beta TC').fields;
  T('官网、联系方式为空 → 缺（不是待核）', b2.website === 'missing' && b2.contact === 'missing', b2);
  await q(`update venues set geo_source = 'google', booking_url = 'https://book.example' where id = $1`, [bare]);
  const r2 = await run(), b3 = r2.items.find(x => x.name === 'Beta TC').fields;
  T('谷歌坐标 → 有；只有订场链接也算有订场方式', b3.geo === 'ok' && b3.booking === 'ok', b3);
  T('汇总按项数「有 / 待核 / 缺」', r2.summary.geo.ok === 2 && r2.summary.address.ok === 1 && r2.summary.address.missing === 1 && r2.summary.website.missing === 1, r2.summary);

  // 20270305：已核对的坐标和别家同一个点 → 待核；别家下架或相距十米以上 → 照旧
  const geoOf = async () => (await run()).items.find(x => x.name === 'Alpha TC').fields.geo;
  const twin = await venue('Alpha North TC', { geo_source: 'admin', status: 'active', location: 'SRID=4326;POINT(145.03 -37.8)' });
  T('和别家同一个点 → 坐标待核', await geoOf() === 'check', await geoOf());
  await q(`update venues set location = 'SRID=4326;POINT(145.0303 -37.8)' where id = $1`, [twin]);
  T('相距 26 米 → 有', await geoOf() === 'ok');
  await q(`update venues set location = 'SRID=4326;POINT(145.03 -37.8)', status = 'hidden' where id = $1`, [twin]);
  T('同一个点但已下架 → 有', await geoOf() === 'ok');

  const before = (await one(`select md5(string_agg(t::text, '|' order by t::text)) h from venues t`)).h;
  await run();
  T('只读：调用前后球场表不变', (await one(`select md5(string_agg(t::text, '|' order by t::text)) h from venues t`)).h === before);
  const as = async role => { const cl = await pool.connect(); try { await cl.query(`set role ${role}`); await cl.query('select svc_club_audit()'); return true } catch { return false } finally { await cl.query('reset role'); cl.release() } };
  T('采集角色、服务角色能调', await as('nbq_collector') && await as('nbq_service'));
  T('前台和只读后台角色不能调', !(await as('nbq_user')) && !(await as('nbq_viewer')) && !(await as('nbq_admin')) && !(await as('anon')));

  const text = audit(r2);
  T('报告：家数、表格、缺口清单逐家列出缺的和待核的项', /有活动的俱乐部 2 家，资料齐全 1 家/.test(text) && /\| 坐标 \| 2 \| 0 \| 0 \|/.test(text)
    && /- Beta TC（1 场）：缺 地址、场地数、场地类型、外来球友、官网、联系方式/.test(text) && !/Alpha TC（/.test(text), text);
  T('报告：库里没有这个函数时不出这一节', audit(null) === '');
} catch (e) { fail++; console.log('FAIL 异常 ' + e.message) } finally { await pool?.end(); c.stop() }
console.log(`club_audit: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
