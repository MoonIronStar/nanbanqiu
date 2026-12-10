// 一月看球 M1（#1006，ADR 0028）：看球配置一份 JSON，后台存草稿 → 发布成版本 → 前台读最新版；退回；权限；留痕。
//   内容校验在 server/watch/content.mjs（unit/ao_content）；这里只测库。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261210_watch_content.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const as = (role, id) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (id) await cl.query(`select set_config('nbq.admin', $1, true)`, [id]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, v: r.rows[0] && Object.values(r.rows[0])[0], rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const is = (r, code, detail) => !r.ok && r.err.includes(code) && (detail === undefined || r.detail === detail);
  const mk = async (email, role, cities = null) => (await one(`insert into admin_users(email,name,role,password_hash,totp_secret,cities) values ($1,$2,$3,'x','x',$4) returning id`, [email, email.split('@')[0], role, cities])).id;
  const op = as('nbq_admin', await mk('amy@x.com', 'operator')), melb = as('nbq_admin', await mk('melb@x.com', 'operator', ['melb'])), vw = as('nbq_viewer', await mk('view@x.com', 'viewer'));
  const anon = as('nbq_user', null);
  const doc = t => JSON.stringify({ event: { id: 'ao27' }, title: t });
  const save = (who, d, base) => who(`select admin_watch_content_save('ao27', $1::jsonb, $2)`, [d, base]);
  const publish = (who, d, note, base) => who(`select admin_watch_content_publish('ao27', $1::jsonb, $2, $3)`, [d, note, base]);
  const back = (who, v, base) => who(`select admin_watch_content_rollback('ao27', $1, $2)`, [v, base]);
  const draft = async () => (await op(`select admin_watch_content_draft('ao27')`)).v;
  const read = async have => (await anon(`select watch_content_public('ao27', $1)`, [have])).v;

  let d = await draft();
  T('什么都没有时：版本 0、没草稿', d?.version === 0 && d.doc === null && d.has_draft === false, d);
  T('前台读：还没发布 → null', await read(null) === null);
  T('只读管理员不能存', !(await save(vw, doc('a'), 0)).ok);
  T('限城市的运营不能改全站内容', is(await save(melb, doc('a'), 0), 'admin_forbidden', 'city'));
  T('不是对象 → invalid', is(await save(op, '[1]', 0), 'invalid', 'doc'));
  T('event.id 对不上 → invalid', is(await save(op, '{"event":{"id":"other"}}', 0), 'invalid', 'doc'));
  T('太大（> 256KB）→ invalid', is(await save(op, doc('x'.repeat(270000)), 0), 'invalid', 'size'));
  let r = await save(op, doc('a'), 0);
  T('存草稿', r.ok && r.v.has_draft && r.v.doc.title === 'a' && r.v.updated_by === 'amy', r);
  T('草稿不下发给前台', await read(null) === null);
  T('发布要写说明', is(await publish(op, doc('a'), ' ', 0), 'invalid', 'note'));
  T('发布的内容和草稿不一样（校验后被别人改过）→ stale', is(await publish(op, doc('b'), '首版', 0), 'admin_config_stale'));
  r = await publish(op, doc('a'), '首版', 0);
  T('发布 → 版本 1', r.ok && r.v === 1, r);
  d = await draft();
  T('发布后草稿清掉', d.version === 1 && d.has_draft === false && d.doc.title === 'a', d);
  T('没草稿不能发布', is(await publish(op, doc('a'), '再发', 1), 'invalid', 'unchanged'));
  T('旧版本号 → stale', is(await save(op, doc('b'), 0), 'admin_config_stale'));
  r = await read(null);
  T('前台读到最新版', r?.version === 1 && r.doc.title === 'a', r);
  r = await read(1);
  T('版本没变只回 same', r?.same === true && r.doc === undefined, r);
  await save(op, doc('b'), 1);
  r = await save(op, doc('a'), 1);
  T('草稿改回和线上一样 → 草稿删掉', r.ok && r.v.has_draft === false, r);
  await save(op, doc('b'), 1); await publish(op, doc('b'), '二版', 1); await save(op, doc('c'), 2);
  T('退回不存在的版本', is(await back(op, 9, 2), 'not_found'));
  T('退回当前版本 → unchanged', is(await back(op, 2, 2), 'invalid', 'unchanged'));
  r = await back(op, 1, 2); d = await draft();
  T('退回 v1 → 新版本 3，草稿清掉', r.v === 3 && d.doc.title === 'a' && d.has_draft === false, { r, d });
  r = await vw(`select * from admin_watch_content_versions('ao27')`);
  T('版本列表：新的在前，记着从哪退回', r.ok && r.rows.map(x => x.version).join() === '3,2,1' && r.rows[0].from_version === 1, r);
  T('留痕：watch.publish', +(await one(`select count(*) n from admin_audit_log where action = 'watch.publish'`)).n >= 3);
  T('前台角色读不到两张表', !(await anon(`select * from watch_content`)).ok && !(await anon(`select * from watch_content_draft`)).ok);
  T('后台角色不能绕过函数写表', !(await op(`delete from watch_content`)).ok);
  T('前台角色不能调后台函数', !(await anon(`select admin_watch_content_draft('ao27')`)).ok);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await pool?.end() } catch (_) { } c.stop();
console.log(`watch_content: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
