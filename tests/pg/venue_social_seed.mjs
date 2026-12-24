// 球场 social 采集数据导入（迁移 20270101_venue_social_seed_1–3 / 20270102_venue_social_seed_owner，server/seed/social_seed.mjs 生成）+ 后台按状态列活动（20270101_venue_social_admin_list）：
//   生成器和迁移一致；在种子球场上跑两遍不出错、不重复；活动全是草稿；时间规则都挂上；球场档案全进待审核队列且每条都能通过约束生效
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const MIGS = fs.readdirSync(path.join(DIR, 'server/migrations')).filter(f => /^2027010[12]_venue_social_seed(_\d+|_owner)\.sql$/.test(f)).map(f => f.slice(0, -4)).sort();
let gen = '';
const { checkVerified } = await import(pathToFileURL(path.join(DIR, 'server/seed/social_seed.mjs')));
{ const v = r => checkVerified([{ key: 'E12-01', source_url: 'https://club.example.org/social', ...r }]);
  T('核对批次：官方来源过', !v({}).length && !v({ source_url: 'https://play.tennis.com.au/x/SocialTennis' }).length);
  T('核对批次：第三方站、总会首页和短链、会所、没有来源都报错', [{ source_url: 'https://www.melbourneplaygrounds.com.au/x' }, { source_url: 'https://playsport.com/x' }, { join_url: 'https://www.tennis.com.au/' }, { source_url: 'https://tennis.com.au/sometc' }, { how_to_join: '到会所登记' }, { source_url: '' }].every(r => v(r).length === 1)); }
try { gen = execFileSync('node', [path.join(DIR, 'server/seed/social_seed.mjs'), '--check'], { encoding: 'utf8' }); T('生成器校验：数据 0 问题、迁移和数据一致', true) }
catch (e) { T('生成器校验：数据 0 问题、迁移和数据一致', false, (e.stdout || '') + (e.stderr || '')) }
const want = {}; for (const m of gen.matchAll(/一致 · (\d{8}_\w+)：球场 (\d+)、来源 (\d+)、活动 (\d+)、时间 (\d+)/g)) want[m[1]] = m.slice(2).map(Number);
const sum = i => Object.values(want).reduce((s, x) => s + x[i], 0);
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const se = loadSchema(c, 'nbq', path.join(DIR, 'server/seed/venues_seed.sql')); T('球场种子执行无错误', !se.length, se.slice(0, 3));
  for (const k of [1, 2]) { const e2 = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270101_venue_social_admin_list.sql')); T(`迁移 20270101_venue_social_admin_list 第 ${k} 次跑无错误`, !e2.length, e2.slice(0, 3)) }
  for (const m of MIGS) for (const k of [1, 2]) { const again = loadSchema(c, 'nbq', path.join(DIR, `server/migrations/${m}.sql`)); T(`迁移 ${m} 第 ${k} 次跑无错误`, !again.length, again.slice(0, 3)) }
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const n = async t => +(await one(`select count(*)::int n from ${t}`)).n;
  T('来源条数和数据一致（重跑不重复）', await n('venue_sources') === sum(1), [await n('venue_sources'), sum(1)]);
  T('活动场数和数据一致（重跑不重复）', await n('venue_sessions') === sum(2), [await n('venue_sessions'), sum(2)]);
  T('时间规则条数和数据一致（重跑不重复）', await n('venue_session_times') === sum(3), [await n('venue_session_times'), sum(3)]);
  T('每家球场一条待审核的导入档案（重跑不重复）', +(await one(`select count(*)::int n from venue_suggestions where origin='import' and target='venue' and status='pending'`)).n === sum(0));
  T('生成器报的迁移都跑了', Object.keys(want).every(v => MIGS.includes(v)) && MIGS.length >= 1, [Object.keys(want), MIGS]);
  T('活动全是草稿', +(await one(`select count(*)::int n from venue_sessions where status <> 'draft'`)).n === 0);
  T('每场活动都挂到了来源', +(await one(`select count(*)::int n from venue_sessions where source_id is null`)).n === 0);
  T('导入不直接改球场档案', +(await one(`select count(*)::int n from venues where social_state <> 'unknown' or website_url is not null`)).n === 0);
  T('档案改动都是 {字段:{old,new}}，带 v2 标记',
    +(await one(`select count(*)::int n from venue_suggestions g where g.payload->>'v' <> '2' or exists (select 1 from jsonb_each(g.changes) e where not (e.value ? 'new'))`)).n === 0);
  // 每条档案改动按后台「通过」的路子写进球场都不违反约束（事务里试完回滚）
  const cl = await pool.connect(); let bad = [];
  try {
    await cl.query('begin');
    for (const g of (await cl.query(`select id, venue_id, (select jsonb_object_agg(key, value->'new') from jsonb_each(changes)) ch from venue_suggestions where origin='import'`)).rows) {
      try { await cl.query('savepoint s'); await cl.query('select venue_social_write($1, $2)', [g.venue_id, g.ch]); await cl.query('release savepoint s') }
      catch (e) { bad.push(e.message); await cl.query('rollback to savepoint s') }
    }
    T('每条档案改动都能生效（不违反 venues 约束）', !bad.length, bad.slice(0, 3));
    T('生效后能直接去的球场有 40 家以上', +(await cl.query(`select count(*)::int n from venues where social_state='has_open'`)).rows[0].n >= 40);
  } finally { await cl.query('rollback'); cl.release() }
  T('活动的时间规则能展开（至少一场下周有日子）', +(await one(`select count(distinct s.id)::int n from venue_sessions s, lateral venue_session_slots(s.id, current_date, current_date + 6) x`)).n > 0);
  // 后台「活动待核对」：按状态列活动（只读管理员也能看）
  const VW = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('vw@x','只读','viewer','x','x') returning id`)).id;
  const asRole = async (role, sql, p) => { const cl = await pool.connect(); try { await cl.query('begin'); await cl.query(`set local role ${role}`); await cl.query(`select set_config('nbq.admin', $1, true)`, [VW]);
    const r = await cl.query(sql, p); await cl.query('rollback'); return { ok: true, r: r.rows[0] && Object.values(r.rows[0])[0] } } catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  let L = await asRole('nbq_viewer', `select admin_social_sessions('draft', 200)`);
  T('后台列草稿：总数和条数对、带球场和时间规则', L.ok && L.r.total === sum(2) && L.r.items.length === Math.min(200, sum(2)) && L.r.items.every(x => x.venue && Array.isArray(x.times) && x.status === 'draft'), L.ok ? { total: L.r.total, n: L.r.items.length } : L);
  T('后台列活动：limit 生效', (L = await asRole('nbq_viewer', `select admin_social_sessions('draft', 5)`)).ok && L.r.items.length === 5);
  T('后台列活动：状态不在词表 invalid', !(await asRole('nbq_viewer', `select admin_social_sessions('live', 5)`)).ok);
  T('后台列活动：limit 超范围 invalid', !(await asRole('nbq_viewer', `select admin_social_sessions('draft', 0)`)).ok);
  T('后台列活动：前台角色不能调', !(await asRole('nbq_user', `select admin_social_sessions('draft', 5)`)).ok);
  T('不存个人手机：备注、费用说明、参加方式里没有 04 开头的号码',
    +(await one(`select count(*)::int n from venue_sessions where concat_ws(' ', note, fee_note, how_to_join, trial_note) ~ '(\\+?61 ?|(^|[^0-9])0)4[0-9]{2}[ -]?[0-9]{3}[ -]?[0-9]{3}'`)).n === 0);
  // 运行时导入（新批次走这条路）：拿 E1–E11 整个再跑一遍（事务里试完回滚）。种子迁移没带的只有 --owner 那几家（网址触发迁移检查），其余一条不新建
  const seedMod = await import(pathToFileURL(path.join(DIR, 'server/seed/social_seed.mjs')).href), data = seedMod.build();
  const own = seedMod.plan(data).at(-1).part, cl2 = await pool.connect(); let ir, ir2;
  try { await cl2.query('begin'); ir = await seedMod.importBatches(cl2, data); ir2 = await seedMod.importBatches(cl2, data); await cl2.query('rollback') } finally { cl2.release() }
  T('运行时导入：参数库里认、球场都找得到、只补种子迁移没带的那几家', ir.created === own.ses.length && ir.sources === own.src.length && ir.updated === sum(2) && !ir.missing.length, [ir, own.ses.length, own.src.length]);
  T('运行时导入可重复跑：第二遍什么都不新建', ir2.created === 0 && ir2.sources === 0 && ir2.suggested === 0, ir2);
} catch (e) { T('运行', false, e.stack) }
finally { if (pool) await pool.end(); c.stop() }
console.log(`venue_social_seed: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
