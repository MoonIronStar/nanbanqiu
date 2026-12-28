// 球友提的更正被采纳后通知提交人（迁移 20270216，体验与数据质量优化方案 §5.7 第二期）
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270216_social_fix_thanks.sql')));
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const V = (await one(`insert into venues(name, short_name, suburb, location, geo_source) values ('Box Hill TC', 'Box Hill', 'Box Hill', st_setsrid(st_makepoint(145.12, -37.82), 4326)::geography, 'admin') returning id`)).id;
  const S = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status) values ($1, 'Friday Social', 'social', 'drop_in', 'yes', 'draft') returning id, no::int as no`, [V]);
  const U = (await one(`insert into users(nickname, phone_e164, utr, gender, created_at) values ('阿甲', '+61400000001', 5, 'm', now() - interval '3 days') returning id`)).id;
  const sug = async (o = {}) => (await one(`insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values ($1, $2, '{"v":2}', $3, $4, $5, 'flag', '{}', '{"note":"x"}') returning id`, [V, o.user === undefined ? U : o.user, o.origin || 'user', o.target || 'session', o.target === 'venue' ? V : S.id])).id;
  const set = (id, st) => q(`update venue_suggestions set status = $2 where id = $1`, [id, st]);
  const notes = async () => (await q(`select kind::text, social_no::int as no, read_at from notifications where user_id = $1 order by id`, [U])).rows;

  const a = await sug(); await set(a, 'applied');
  T('球友的更正通过 → 提交人收到一条 social_fixed，带活动编号', JSON.stringify(await notes()) === JSON.stringify([{ kind: 'social_fixed', no: S.no, read_at: null }]), await notes());
  const b = await sug(); await set(b, 'rejected'); const d = await sug(); await set(d, 'duplicate');
  T('驳回、判重复不发', (await notes()).length === 1);
  const m = await sug({ origin: 'machine', user: null }); await set(m, 'applied');
  const vv = await sug({ target: 'venue' }); await set(vv, 'applied');
  T('机器提醒、改球场档案的不发', (await notes()).length === 1, await notes());
  const e = await sug(); await set(e, 'applied');
  T('同一场一天内只发一次', (await notes()).length === 1);
  await set(a, 'reverted');
  T('撤回不再发', (await notes()).length === 1);
  await q(`delete from notifications`);
  for (const k of ['off_social', 'off_social_thanks']) {
    await q(`insert into app_switches(key, is_on) values ($1, true) on conflict (key) do update set is_on = true`, [k]);
    const x = await sug(); await set(x, 'applied');
    T(`开关 ${k} 熄灭时不发`, (await notes()).length === 0, await notes());
    await q(`update app_switches set is_on = false where key = $1`, [k]);
  }
  const y = await sug(); await set(y, 'applied');
  T('开关恢复后照常发', (await notes()).length === 1);
  const S2 = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status) values ($1, 'Sunday Hit', 'social', 'drop_in', 'yes', 'draft') returning id, no::int as no`, [V]);
  const s2 = async origin => (await one(`insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence) values ($1, $2, '{"v":2}', $3, 'session', $4, 'flag', '{}', '{}') returning id`, [V, U, origin, S2.id])).id;
  const im = await s2('import'); await set(im, 'applied');
  T('导入的（带了提交人也）不发', !(await notes()).some(n => n.no === S2.no));
  const rj = await s2('user'); await set(rj, 'rejected'); await set(rj, 'applied');
  T('先驳回后又通过：发', (await notes()).filter(n => n.no === S2.no).length === 1, await notes());
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`social_fix_thanks: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
