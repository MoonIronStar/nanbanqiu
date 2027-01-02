// Club Social 球友纠错（迁移 20270161_venue_social_corrections）：备注字数 / 手机号 / 邮箱、flag 改过再通过与撤回、我已核对、队列带当前字段、导出、注销匿名化
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270161_venue_social_corrections.sql')); T(`迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const as = (role, uid, adm) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      if (adm) await cl.query(`select set_config('nbq.admin', $1, true)`, [adm]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, r: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const err = (r, code, d) => !r.ok && r.err === code && (d === undefined || r.detail === d);
  const OP = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('o', 'o', 'operator', 'x', 'x') returning id`)).id;
  const U = (await one(`insert into users(nickname, phone_e164, utr, gender, created_at) values ('阿甲', '+61400000001', 5, 'm', now() - interval '3 days') returning id`)).id;
  const op = as('nbq_admin', null, OP), me = as('nbq_user', U), svc = as('nbq_service');
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city)
      values ('Alpha TC', 'Alpha TC', 'Testville', st_setsrid(st_makepoint(145.1, -37.8), 4326)::geography, '{hard}', 'active', 'melb') returning id`)).id;
  await svc(`select svc_social_import($1::jsonb)`, [JSON.stringify({ venue_id: V, sources: [{ url: 'https://alpha.example.org/social', kind: 'club_site' }],
    sessions: [{ title: 'Social', kind: 'social', access: 'drop_in', visitors: 'yes', fee_visitor: 10, source_url: 'https://alpha.example.org/social', times: [{ repeat: 'weekly', dow: [3], start: '19:00', end: '21:00' }] }] })]);
  const no = +(await one(`select no from venue_sessions`)).no;
  await op(`select admin_social_verify($1, 'active')`, [no]);
  const sug = x => me(`select api_venue_suggest($1::jsonb)`, [JSON.stringify({ venue_id: V, target: 'session', session_no: no, ...x })]);
  const flag = ev => sug({ op: 'flag', evidence: ev });
  const get = await me(`select api_social_get($1)`, [no]);
  T('详情带原网页链接', get.ok && get.r.session.source_url === 'https://alpha.example.org/social', get);
  T('备注 301 字拒', err(await flag({ note: '字'.repeat(301) }), 'invalid', 'evidence'));
  for (const note of ['打我 0412 345 678', '电话+61 412-345-678', '微信手机 13800138000', '发到 a.b@example.com'])
    T('备注里不收手机号、邮箱：' + note, err(await flag({ note }), 'invalid', 'note_contact') || err(await flag({ note }), 'message_link'), await flag({ note }));
  const long = '地点：后面那两片场｜'.padEnd(300, '长');
  const s1 = await flag({ kind: 'club_confirmed', note: long });
  T('300 字和 club_confirmed 能提交', s1.ok, s1);
  // 批量导入排在后面（20270219）：页面只取前 50 条，积压的导入再早也不能挡住新提醒
  T('排序迁移可重复跑', [1, 2].every(() => !loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270219_social_queue_order.sql')).length));   // 上面重跑过 20270161，这里换回新版
  await q(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence, created_at)
    select v.id, '{"v":2}', 'import', 'venue', v.id, 'update', '{}', '{"batch":"order-test"}', now() - interval '30 days' from (select id from venues limit 1) v, generate_series(1, 60)`);
  const od = (await op(`select admin_social_queue()`)).r, od1 = od.findIndex(x => x.origin === 'import');
  T('待审核队列：60 条更早的导入不挡后来的提醒', od.length === 50 && od1 > 0 && od.slice(od1).every(x => x.origin === 'import'), od.map(x => x.origin));
  await q(`delete from venue_suggestions where evidence->>'batch' = 'order-test'`);
  let r = await op(`select admin_social_queue()`);
  const it = r.ok && r.r.find(x => x.id === s1.r.id);
  T('队列带当前全部字段和时间规则、原网页', !!it && it.session.current.fee_visitor === 10 && it.session.current.times.length === 1 && it.session.current.source.url.includes('alpha') && it.stale === false, it);
  await q(`update venue_sessions set verified_at = mel_today() - 40, next_check_at = mel_today() - 1 where no = $1`, [no]);   // 不先拨旧，「记今天」删掉了也看不出来
  r = await op(`select admin_social_review($1, 'apply', $2::jsonb)`, [s1.r.id, JSON.stringify({ changes: { fee_visitor: 12 }, verified: true })]);
  const after = () => one(`select fee_visitor, rev, verified_at = mel_today() as today, next_check_at = mel_today() + 90 as next90 from venue_sessions where no = $1`, [no]);
  let x = await after();
  T('flag 改过再通过：写入活动、记今天核对、90 天后再看', r.ok && +x.fee_visitor === 12 && x.today && x.next90, [r, x]);
  const g = await one(`select op, changes from venue_suggestions where id = $1`, [s1.r.id]);
  T('记成 update 并留旧值', g.op === 'update' && g.changes.fee_visitor.old === 10 && g.changes.fee_visitor.new === 12, g);
  r = await op(`select admin_social_review($1, 'revert')`, [s1.r.id]);
  T('撤回照常可用', r.ok && +(await after()).fee_visitor === 10, r);
  const s2 = await flag({ note: '停这一次' });
  await q(`update venue_sessions set rev = rev + 1 where no = $1`, [no]);
  r = await op(`select admin_social_review($1, 'apply', $2::jsonb)`, [s2.r.id, JSON.stringify({ changes: { fee_visitor: 15 } })]);
  T('提交后活动被改过：改字段要确认', err(r, 'venue_stale'), r);
  r = await op(`select admin_social_review($1, 'apply', $2::jsonb)`, [s2.r.id, JSON.stringify({ changes: { fee_visitor: 15 }, force: true })]);
  T('带 force 通过', r.ok && +(await after()).fee_visitor === 15, r);
  r = await me(`select api_export_me()`);
  T('导出带我提交过的更正和备注', r.ok && r.r.venue_suggestions.length === 2 && r.r.venue_suggestions.some(k => k.note === '停这一次' && k.venue === 'Alpha TC'), r.ok ? r.r.venue_suggestions : r);
  await q(`update users set status = 'deleted', status_since = now() - interval '40 days' where id = $1`, [U]);
  await q(`select job_anonymize_deleted()`);
  const left = await one(`select count(*)::int as n, count(*) filter (where evidence ? 'note')::int as noted from venue_suggestions where user_id = $1`, [U]);
  T('注销匿名化：备注清掉，记录保留', left.n === 2 && left.noted === 0, left);
} catch (e) { T('脚本异常', false, String(e.stack || e)) }
finally { if (pool) await pool.end().catch(() => { }); c.stop() }
console.log(`venue_social_corrections: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
