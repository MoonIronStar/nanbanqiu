// 程序读原页的逐场证据 + 后台整批通过（迁移 20270225；所有者 12-31「可以」，台账 D:no-letters-read-ta）
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { RULE } = await import(path.join(DIR, 'server/social/verify.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270302_social_live_reads.sql')));
  T('迁移可重复运行', !again.length, again);
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const as = (role, adm) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (adm) await cl.query(`select set_config('nbq.admin', $1, true)`, [adm]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, r: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => {}); return { ok: false, err: e.message } } finally { cl.release() } };
  const OP = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('op@x','运营','operator','x','x') returning id`)).id;
  const VW = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('vw@x','只读','viewer','x','x') returning id`)).id;
  const op = as('nbq_admin', OP), vw = as('nbq_viewer', VW), svc = as('nbq_service');
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ('Ta TC', 'Ta', 'Kew', 'SRID=4326;POINT(145.03 -37.8)', '{hard}', 'active', 'melb') returning id`)).id;
  const src = async url => (await one(`insert into venue_sources(venue_id, url, kind) values ($1, $2, 'clubspark') returning id`, [V, url])).id;
  const S1 = await src('https://play.tennis.com.au/tatc/social'), S2 = await src('https://play.tennis.com.au/tatc/other');
  const mk = async (title, source, dows = '{3}', start = '19:00') => {
    const s = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status, source_id) values ($1, $2, 'social', 'drop_in', 'yes', 'draft', $3) returning id, no::int, rev`, [V, title, source]);
    await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', $2, $3)`, [s.id, dows, start]);
    return s;
  };
  const a = await mk('Wed Social', S1), b = await mk('Sat Social', S1, '{6,7}', '14:00'), cOther = await mk('Other', S2), off = await mk('Off', S1);

  const t = (await svc(`select svc_social_session_times($1::uuid[]) as r`, [[S1]])).r;
  T('取时间：只给这个来源的草稿，格式同核对清单', t.length === 3 && t.find(x => x.session === a.id).when === '每周三 19:00' && t.find(x => x.session === b.id).when === '每周六日 14:00' && !t.some(x => x.session === cOther.id), t);
  await q(`update venue_session_times set end_time = '21:00' where session_id = $1`, [a.id]); await q(`update venue_sessions set fee_visitor = 10, fee_member = 5 where id = $1`, [a.id]);
  const ta = (await svc(`select svc_social_session_times($1::uuid[]) as r`, [[S1]])).r.find(x => x.session === a.id);
  T('取时间：带编号、结束时间、价格、外人能不能去', ta.no === a.no && ta.when === '每周三 19:00–21:00' && ta.fee_visitor === 10 && ta.fee_member === 5 && ta.visitors === 'yes', ta);
  T('规则版本：库里和 verify.mjs 一致', (await one(`select social_read_rule() r`)).r === RULE);
  const rep = (rows, rule = RULE) => svc(`select svc_social_session_reads($1::jsonb) as r`, [JSON.stringify(Array.isArray(rows) ? rows.map(x => ({ ...x, rule })) : rows)]);
  const r1 = await rep([{ session: a.id, source: S1, rev: a.rev, level: 'match', line: 'Wednesday 7pm social' }, { session: b.id, source: S1, rev: b.rev, level: 'differs', line: 'Saturday 3pm' },
    { session: cOther.id, source: S1, rev: cOther.rev, level: 'match', line: 'x' }, { session: off.id, source: S1, rev: off.rev + 1, level: 'match', line: 'x' }, { session: off.id, source: S1, rev: off.rev, level: 'bogus' }]);
  T('上报：只收本来源下、读时那一版的场次，等级不合法的不收', r1.ok && r1.r === 2, r1);
  T('上报参数不是数组 → 报错', !(await rep({ x: 1 })).ok);
  const list = async () => (await op(`select admin_social_read_matches() as r`)).r;
  T('列表：只列吻合的草稿，带读到的那一行', (l => l.length === 1 && l[0].no === a.no && l[0].line === 'Wednesday 7pm social' && l[0].when === '每周三 19:00–21:00')(await list()), await list());
  T('只读后台能看列表', (await vw(`select admin_social_read_matches() as r`)).ok);

  // 旧标准（只比星期和开始时间）写进库的 match、旧抓取作业晚到的上报，都不算数；有矛盾的收下但不列
  const mine = { session: a.id, source: S1, rev: a.rev, line: 'Wednesday 7pm social' };
  await rep([{ ...mine, level: 'match' }], undefined); await q(`update venue_session_reads set rule = default where session_id = $1`, [a.id]);
  T('旧规则的 match 证据作废：不列，硬传编号也不上线', (await list()).length === 0 && (await op(`select admin_social_verify_batch($1::bigint[]) as r`, [[a.no]])).r.applied.length === 0);
  await rep([{ ...mine, level: 'match' }], null); T('上报不带规则版本 = 旧作业，不算数', (await list()).length === 0);
  T('有矛盾（conflict）：收下、不列', (await rep([{ ...mine, level: 'conflict' }])).r === 1 && (await list()).length === 0);
  await rep([{ ...mine, level: 'match' }]); T('按新规则重读后列出', (await list()).length === 1);

  await q(`update venue_sessions set rev = rev + 1 where id = $1`, [a.id]);
  T('场次改过（版本变了）→ 证据作废，不列', (await list()).length === 0);
  await rep([{ session: a.id, source: S1, rev: a.rev + 1, level: 'match', line: 'Wednesday 7pm social' }]);
  await q(`update venue_session_reads set read_at = now() - interval '15 days' where session_id = $1`, [a.id]);
  T('超过 14 天 → 不列', (await list()).length === 0);
  await q(`update venue_session_reads set read_at = now() where session_id = $1`, [a.id]);
  T('重读后又列出来', (await list()).length === 1);

  const batch = nos => op(`select admin_social_verify_batch($1::bigint[]) as r`, [nos]);
  const r2 = await batch([a.no, b.no, cOther.no]);
  T('整批通过：证据成立的上线，其余跳过', r2.ok && JSON.stringify(r2.r.applied) === JSON.stringify([a.no]) && r2.r.skipped.length === 2, r2);
  const liveRow = await one(`select status, verified_at from venue_sessions where id = $1`, [a.id]);
  T('上线了、有核对日', liveRow.status === 'active' && !!liveRow.verified_at, liveRow);
  T('操作记录写明程序读的、接受条款风险', !!(await one(`select 1 x from admin_audit_log where detail->>'action' = 'social_read_source' and detail->>'session' = $1 and detail->>'read_by' = 'program'`, [String(a.no)])));
  T('没被选中的草稿不动', (await one(`select status from venue_sessions where id = $1`, [b.id])).status === 'draft');
  T('已上线的不再列', (await list()).length === 0);
  T('空列表 / 超过 100 条 → 报错', !(await batch([])).ok && !(await batch(Array.from({ length: 101 }, (_, i) => i + 1))).ok);
  T('只读后台不能整批通过', !(await vw(`select admin_social_verify_batch($1::bigint[]) as r`, [[b.no]])).ok);
  T('没登录后台 → 报错', !(await as('nbq_admin')(`select admin_social_verify_batch($1::bigint[]) as r`, [[b.no]])).ok);
  const priv = async (role, fn) => (await one(`select has_function_privilege($1, $2, 'execute') x`, [role, fn])).x;
  T('权限：上报只给服务 / 采集角色；前台都不能调', await priv('nbq_service', 'svc_social_session_reads(jsonb)') && await priv('nbq_collector', 'svc_social_session_reads(jsonb)')
    && !(await priv('nbq_user', 'svc_social_session_reads(jsonb)')) && !(await priv('nbq_admin', 'svc_social_session_reads(jsonb)')) && !(await priv('nbq_user', 'admin_social_read_matches()')));
  T('表只给服务角色', !(await one(`select has_table_privilege('nbq_admin', 'venue_session_reads', 'select') x`)).x && !(await one(`select has_table_privilege('nbq_user', 'venue_session_reads', 'select') x`)).x);

  // 已上线的也比对（20270302）：对不上只放一条提醒，场次一个字不改
  const now = async () => one(`select status, rev, next_check_at::text, verified_at::text from venue_sessions where id = $1`, [a.id]);
  const before = await now(), L = (await svc(`select svc_social_session_times($1::uuid[]) as r`, [[S1]])).r;
  T('取时间：已上线的也给，带状态；草稿照旧', L.find(x => x.session === a.id)?.status === 'active' && L.find(x => x.session === b.id)?.status === 'draft', L);
  await q(`update venue_sessions set status = 'paused', verified_at = current_date, next_check_at = current_date + 30 where id = $1`, [off.id]);
  T('取时间：暂停的不给', !(await svc(`select svc_social_session_times($1::uuid[]) as r`, [[S1]])).r.some(x => x.session === off.id));
  const flags = async (id = a.id) => (await q(`select id, op, origin, status, changes, evidence, base_rev from venue_suggestions where target = 'session' and target_id = $1 order by created_at`, [id])).rows;
  const live = (o, rule) => rep([{ session: a.id, source: S1, rev: before.rev, run: '2027-01-03T00:00:00Z', ...o }], rule), halt = { level: 'conflict', why: '停办', line: 'No social until further notice' };
  for (const level of ['match', 'day', 'none']) await live({ level, line: 'x' });
  T('已上线：吻合 / 只对上星期 / 没提 → 不提醒', (await flags()).length === 0, await flags());
  await live(halt, 1); T('旧规则的比对不提醒', (await flags()).length === 0);
  await rep([{ session: b.id, source: S1, rev: b.rev, level: 'conflict', line: 'x' }]); T('草稿有矛盾 → 不提醒', (await flags(b.id)).length === 0);
  await live(halt); await live(halt);
  let f = await flags();
  T('已上线有矛盾：同一场只留一条待审提醒，写明哪里矛盾、两边各写什么、来源和批次', f.length === 1 && f[0].op === 'flag' && f[0].origin === 'machine' && f[0].status === 'pending' && JSON.stringify(f[0].changes) === '{}' && f[0].evidence.url === 'https://play.tennis.com.au/tatc/social'
    && f[0].evidence.run === '2027-01-03T00:00:00Z' && ['停办', '每周三 19:00–21:00', '会员 5 / 外人 10', 'No social until'].every(w => f[0].evidence.note.includes(w)), f);
  await live({ level: 'differs', line: 'Wednesday 8pm' }); f = await flags();
  T('再读到别的矛盾：更新那一条，不加新的', f.length === 1 && f[0].evidence.note.includes('时间不同') && f[0].evidence.note.includes('8pm'), f);
  T('只放提醒：状态、版本、核对日都没动', JSON.stringify(await now()) === JSON.stringify(before), await now());
  T('后台按批次整批驳回', (await op(`select admin_social_reject_run($1) as r`, ['2027-01-03T00:00:00Z'])).r.rejected === 1);
  await live({ level: 'differs', line: 'Wednesday 8pm' }); T('驳回过、两边都没变 → 不再提', (await flags()).length === 1);
  await live(halt); T('页面又变了 → 再提一条', (await flags()).filter(x => x.status === 'pending').length === 1);
  T('批次号不合法 → 报错', !(await live({ ...halt, run: 'bad run!' })).ok);
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`social_session_reads: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
