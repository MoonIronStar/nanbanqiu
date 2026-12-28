// 免费公共网球场自动收集 · 入库（迁移 20270106_map_import，方案 handoff/public-courts-collector/方案.md §6）：map_import 幂等、只建待审核、查重认球友待审核点（20270150）、不动已审核的点、撤回、后台带来源。
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs'; import { sqlOf } from '../../server/seed/courts/seed.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270106_map_import.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  const again2 = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270150_map_import_pending_dup.sql')); T('20270150 迁移可以重复运行', !again2.length, again2.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const ok = async (sql, p) => pool.query(sql, p).then(() => true, e => e.message);
  const as = (role, adm) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (adm) await cl.query(`select set_config('nbq.admin', $1, true)`, [adm]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, r: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  await pool.query(`insert into suburbs(name, postcode, centroid) values ('Clayton','3168','SRID=4326;POINT(145.12 -37.92)')`);
  const imp = (items, label = 'osm 2026-12-22') => one(`select map_import('court', 'osm', $1, $2::jsonb) as r`, [label, JSON.stringify(items)]).then(x => x.r);
  const I1 = { refs: ['osm:way/11', 'osm:way/12'], name: 'Carlson Reserve Tennis Courts', lat: -37.92, lng: 145.12, tier: 'B', why: ['in_park'], attrs: { courts: 2 } };
  const I2 = { refs: ['osm:way/21'], name: 'Maidstone Tennis Court', lat: -37.78, lng: 144.87, tier: 'A', why: ['osm_public'], attrs: { fee: 'free', light: 'yes', courts: 1, surface: 'syn' } };
  const place = ref => one(`select pl.* from map_places pl join map_place_sources s on s.place_id = pl.id where s.source = 'osm' and s.ref = $1`, [ref]);
  const n = async () => +(await one(`select count(*) n from map_places where layer = 'court'`)).n;

  let r = await imp([I1, I2]);
  T('第一次导入：新建 2 个', r.new === 2 && r.updated === 0, r);
  const p1 = await place('osm:way/12');
  T('导入的点：待审核、提交人为空、类型 court、区按坐标算', p1.status === 'pending' && p1.submitted_by === null && p1.kind === 'court' && p1.suburb === 'Clayton', p1);
  T('客观信息存成文字（和球友提交一样）', p1.attrs.courts === '2' && (await place('osm:way/21')).attrs.fee === 'free');
  T('两个编号挂在同一个点上', (await place('osm:way/11')).id === p1.id);
  r = await imp([I1, I2]);
  T('原样重跑：条数不变、全部「没变」', r.new === 0 && r.same === 2 && await n() === 2, r);
  T('同一批重跑不多一行批次', +(await one(`select count(*) n from map_import_runs`)).n === 1);
  r = await imp([{ ...I1, refs: ['osm:way/12', 'osm:way/13'], attrs: { courts: 3, light: 'yes' } }, I2]);
  T('没人动过的待审核点：来源变了就更新（多一片场、有灯）', r.updated === 1 && (await place('osm:way/11')).attrs.courts === '3' && (await place('osm:way/13')).id === p1.id, r);
  T('前台谁都看不到导入的待审核点', !(await as('nbq_user')(`select api_map_list('court') as r`)).r.places.some(x => x.name === I1.name));

  const OP = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('op@x','运营','operator','x','x') returning id`)).id, op = as('nbq_admin', OP);
  const lst = await op(`select admin_map_list('court') as r`), row = lst.ok && lst.r.find(x => x.id === p1.id);
  T('后台审核列表带来源：OSM、编号、档、理由', row && row.src.source === 'osm' && row.src.refs.join() === 'osm:way/11,osm:way/12,osm:way/13' && row.src.tier === 'B' && row.src.reasons[0] === 'in_park', row);
  const v = await op(`select admin_map_review($1, 'verify', $2::jsonb) as r`, [p1.id, JSON.stringify({ attrs: { fee: 'free', light: 'yes', courts: '3' } })]);
  T('审核通过时可补客观信息（确认免费）', v.ok && (await one(`select status, attrs from map_places where id=$1`, [p1.id])).attrs.fee === 'free', v);
  T('审核时的客观信息仍按取值表检查', !(await op(`select admin_map_review($1, 'verify', '{"attrs":{"fee":"maybe"}}'::jsonb) as r`, [(await place('osm:way/21')).id])).ok);
  T('不带 attrs 通过 = 原样保留', (await op(`select admin_map_review($1, 'verify') as r`, [(await place('osm:way/21')).id])).ok && (await place('osm:way/21')).attrs.surface === 'syn');
  r = await imp([{ ...I1, refs: ['osm:way/12'], name: '改名了', attrs: { courts: 1 } }, I2], 'osm 2027-01-22');
  T('已通过的点：来源再变也不覆盖', r.same === 2 && (await place('osm:way/12')).name === I1.name && (await place('osm:way/12')).attrs.fee === 'free', r);

  const I3 = { refs: ['osm:way/31'], name: 'Bad Court', lat: -37.85, lng: 145.0, tier: 'B', why: ['in_park'], attrs: { courts: 1 } };
  await imp([I3], 'osm 2027-01-22'); const p3 = await place('osm:way/31');
  await op(`select admin_map_review($1, 'reject', '{"reason":"private"}'::jsonb) as r`, [p3.id]);
  r = await imp([I3], 'osm 2027-02-22');
  T('驳回的点永不再来（不新建、不改回待审核）', r.new === 0 && (await one(`select status from map_places where id=$1`, [p3.id])).status === 'rejected' && await n() === 3, r);
  const I4 = { refs: ['osm:way/41'], name: 'Near Carlson', lat: -37.9203, lng: 145.1202, tier: 'B', why: ['in_park'], attrs: { courts: 1 } };
  r = await imp([I4], 'osm 2027-02-22');
  T('同层 100 米内已有「已通过」的点：只挂编号、不新建、不改它', r.linked === 1 && r.new === 0 && (await place('osm:way/41')).id === p1.id && (await place('osm:way/41')).name === I1.name, r);

  T('档只能是 A / B（C 档不入库）', typeof await ok(`select map_import('court','osm','x', '[{"refs":["osm:way/9"],"lat":-37.9,"lng":145.1,"tier":"C"}]'::jsonb)`) === 'string');
  T('没有编号被拦', typeof await ok(`select map_import('court','osm','x', '[{"refs":[],"lat":-37.9,"lng":145.1,"tier":"B"}]'::jsonb)`) === 'string');
  T('城市范围外被拦', typeof await ok(`select map_import('court','osm','x', '[{"refs":["osm:way/8"],"lat":-33.86,"lng":151.2,"tier":"B"}]'::jsonb)`) === 'string');
  T('名字超 60 字被拦', typeof await ok(`select map_import('court','osm','x', $1::jsonb)`, [JSON.stringify([{ ...I3, refs: ['osm:way/7'], name: 'X'.repeat(61) }])]) === 'string');
  T('取值表外的客观信息被拦', typeof await ok(`select map_import('court','osm','x', $1::jsonb)`, [JSON.stringify([{ ...I3, refs: ['osm:way/6'], lat: -37.7, attrs: { light: 'maybe' } }])]) === 'string');
  T('一条坏数据整批不进（事务回滚）', +(await one(`select count(*) n from map_place_sources where ref in ('osm:way/6','osm:way/7','osm:way/8','osm:way/9')`)).n === 0);

  // 撤回：只删这批里仍待审核、没人动过、没有感受帖的点
  const I5 = { refs: ['osm:way/51'], name: 'Undo Me', lat: -37.7, lng: 145.0, tier: 'B', why: ['in_park'], attrs: {} }, I6 = { ...I5, refs: ['osm:way/61'], name: 'Keep Me', lat: -37.71 };
  r = await imp([I5, I6], 'osm 2027-03-22'); const run = r.run, p6 = await place('osm:way/61');
  await op(`select admin_map_review($1, 'verify') as r`, [p6.id]);
  const before = await n(), u = await one(`select map_import_undo($1) as r`, [run]);
  T('撤回：只删没人动过的那个', u.r === 1 && await n() === before - 1 && !(await place('osm:way/51')) && (await place('osm:way/61')), u);

  // 生成器（server/seed/courts/seed.mjs，12-22 起）：只导 A 档（区政府确认）、先撤回只靠 OSM 的旧批次（标签 osm …）、名字里的单引号转义、跑两遍条数不变
  T('生成器：没有 OSM 数据日期就报错', (() => { try { sqlOf({ items: [] }, '20270107'); return false } catch (e) { return true } })());
  const CA = { ...I1, tier: 'A', why: ['council_free', 'https://www.monash.vic.gov.au/x'], attrs: { fee: 'free', book: 'walkin', courts: 2 } };
  const g = sqlOf({ osm_base: '2027-04-01T03:00:00Z', items: [{ ...CA, refs: ['osm:way/71'], name: "O'Brien Park Tennis Court", lat: -37.75 }, { ...I1, refs: ['osm:way/72'], tier: 'L', why: ['in_park', 'osm_lead'], lat: -37.76 }] }, '20270107', { undoOsm: true });
  T('生成器：默认不带撤回旧 OSM 批次那句（12-23 起，免得正式库自动迁移整库备份）', !sqlOf({ osm_base: '2027-04-01T03:00:00Z', items: [CA] }, '20270108').sql.includes('map_import_undo(id)'));
  T('生成器：版本号 = 编号 + council + OSM 日期、只含 A', g.ver === '20270107_courts_council_20270401' && g.n === 1 && !g.sql.includes('osm:way/72'), g);
  await imp([{ ...I5, refs: ['osm:way/81'], name: 'Old OSM Only', lat: -37.72 }], 'osm 2027-03-30');   // 12-21 那种只靠 OSM 的批次，没人审过
  const old = +(await one(`select count(*) n from map_places pl where pl.status = 'pending' and pl.reviewed_at is null and exists (select 1 from map_place_sources s join map_import_runs r on r.id = s.run_id where s.place_id = pl.id and r.label like 'osm %')
     and not exists (select 1 from map_place_sources s join map_import_runs r on r.id = s.run_id where s.place_id = pl.id and r.label not like 'osm %')`)).n;
  const b0 = await n(); await pool.query(g.sql);
  T('生成的迁移：撤回旧 OSM 批次里没人审过的点、审过的留着', old > 0 && await n() === b0 - old + 1 && !(await place('osm:way/81')) && !!(await place('osm:way/61')), { old, b0, now: await n() });
  const b1 = await n(); await pool.query(g.sql);
  T('生成的迁移跑两遍：条数不变、名字带单引号原样、线索不入库', await n() === b1 && (await place('osm:way/71')).name === "O'Brien Park Tennis Court" && !(await place('osm:way/72')));
  // 20270150（二期）：100 米内有球友提交、还在待审核的点 → 只挂编号、不新建（12-22 Carlson 两个的原因）；远处的照常新建
  { const u5 = (await one(`insert into users(phone_e164,nickname,utr,gender,pact_accepted_at) values ('+61429990005','球友五',5,'m',now()) returning id`)).id;
    const pend = (await one(`insert into map_places(layer, kind, name, location, city, status, submitted_by) values ('court', 'court', 'Merrilands Public Court', 'SRID=4326;POINT(145.0102 -37.7101)', 'melb', 'pending', $1) returning id`, [u5])).id;
    const before = await n(), r5 = await imp([{ refs: ['osm:way/151'], name: 'Merrilands Reserve Tennis Court', lat: -37.7102, lng: 145.0103, tier: 'A', why: ['council_free'], attrs: { fee: 'free', courts: 1 } }], 'council 2027-01-01');
    T('100 米内有球友待审核的点：只挂编号、不新建、不改球友的', r5.linked === 1 && r5.new === 0 && await n() === before && (await place('osm:way/151')).id === pend && (await place('osm:way/151')).name === 'Merrilands Public Court', r5);
    await pool.query(`insert into map_places(layer, kind, name, location, city, status) values ('court', 'court', 'System Pending', 'SRID=4326;POINT(145.3001 -37.8001)', 'melb', 'pending')`);
    const r6 = await imp([{ refs: ['osm:way/152'], name: 'Next To System', lat: -37.8002, lng: 145.3002, tier: 'A', why: ['council_free'], attrs: { courts: 1 } }], 'council 2027-01-01');
    T('系统导入的待审核点不按距离认（按来源编号认）：新建', r6.new === 1 && r6.linked === 0, r6) }

  T('导入的点带区政府页面（后台理由里能点开）', (await one(`select reasons from map_place_sources where ref = 'osm:way/71'`)).reasons[1] === 'https://www.monash.vic.gov.au/x');
  T('生成的迁移记了版本', !!(await one(`select 1 x from schema_migrations where version = '20270107_courts_council_20270401'`)));

  // 20270110：导入的 Carlson 和球友提交、带照片的重复 → 导入那个标成已合并到球友那个；重跑不变；收集器再导入也不会多出一个
  { const CAR = { refs: ['osm:way/47654402'], name: 'Carlson Avenue Reserve Tennis Court', lat: -37.904538, lng: 145.124033, tier: 'A', why: ['council_free', 'https://www.monash.vic.gov.au/x'], attrs: { fee: 'free', courts: 1 } };
    await imp([CAR], 'council 2026-12-21'); const imported = await place('osm:way/47654402'); await op(`select admin_map_review($1, 'verify') as r`, [imported.id]);
    const u = (await one(`insert into users(phone_e164,nickname,utr,gender,pact_accepted_at) values ('+61429990001','球友',5,'m',now()) returning id`)).id;
    const mine = (await one(`insert into map_places(layer, kind, name, location, city, status, submitted_by) values ('court', 'court', 'Carlson Reserve Public Tennis Court', 'SRID=4326;POINT(145.1251 -37.9046)', 'melb', 'verified', $1) returning id`, [u])).id;
    const far = (await one(`insert into map_places(layer, kind, name, location, city, status, submitted_by) values ('court', 'court', 'Far Court', 'SRID=4326;POINT(145.2 -37.95)', 'melb', 'verified', $1) returning id`, [u])).id;
    const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20270110_courts_carlson_dup.sql'), 'utf8');
    await pool.query(mig); let x = await place('osm:way/47654402');
    T('Carlson 重复：导入的那个标成已合并到球友那个（不是远处的）', x.status === 'merged' && x.merged_into === mine, x);
    await pool.query(mig); T('Carlson 重复：再跑一遍不变', (await place('osm:way/47654402')).merged_into === mine);
    const again = await imp([CAR], 'council 2026-12-21'); T('收集器再导入同一处：认出已有的点，不多建', again.new === 0 && (await place('osm:way/47654402')).status === 'merged', again);
    T('球友那个和远处那个都还在、仍是通过', (await one(`select count(*) n from map_places where id in ($1, $2) and status = 'verified'`, [mine, far])).n === '2') }

  // 权限：两个导入函数、两张新表前台 / 后台角色都碰不到
  for (const role of ['nbq_user', 'nbq_admin', 'nbq_viewer']) {
    T(role + ' 不能调 map_import', !(await as(role, OP)(`select map_import('court','osm','x','[]'::jsonb) as r`)).ok);
    T(role + ' 不能调 map_import_undo', !(await as(role, OP)(`select map_import_undo(1) as r`)).ok);
    T(role + ' 不能读来源表', !(await as(role, OP)(`select count(*) from map_place_sources`)).ok && !(await as(role, OP)(`select count(*) from map_import_runs`)).ok);
  }
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { if (pool) await pool.end(); c.stop() }
console.log(`courts_import: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
