// Club Social 数据流水线（ADR 0036，迁移 20270151_venue_social_pipeline）：抓取排期与上报、变化检测进审核队列、座机补全、
// 过期不列、停一次 / 改时间 / 加场、后台改球场档案、「该复核了」清单、质量指标
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270151_venue_social_pipeline.sql')); T(`迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270181_venue_social_metrics.sql')); T(`指标迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270191_venue_social_gaps.sql')); T(`补漏迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270192_venue_social_stop.sql')); T(`开关迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270193_venue_social_channels.sql')); T(`通道迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270194_venue_social_club.sql')); T(`资料迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  for (const k of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270195_venue_social_info_due.sql')); T(`核对日迁移第 ${k} 次跑无错误`, !e.length, e.slice(0, 3)) }
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const as = (role, uid, adm) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      if (adm) await cl.query(`select set_config('nbq.admin', $1, true)`, [adm]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, r: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const err = (r, code) => !r.ok && r.err === code;
  const mkAdmin = async role => (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ($1, $1, $1, 'x', 'x') returning id`, [role])).id;
  const OP = await mkAdmin('operator'), VW = await mkAdmin('viewer');
  const op = as('nbq_admin', null, OP), vw = as('nbq_viewer', null, VW), vwA = as('nbq_admin', null, VW), svc = as('nbq_service'), anon = as('nbq_user', null);
  const mkVenue = async name => (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city)
      values ($1, $1, 'Testville', st_setsrid(st_makepoint(145.1, -37.8), 4326)::geography, '{hard}', 'active', 'melb') returning id`, [name])).id;
  const V1 = await mkVenue('Alpha TC'), V2 = await mkVenue('No Sessions TC');
  const ALL = [{ repeat: 'weekly', dow: [1, 2, 3, 4, 5, 6, 7], start: '18:00', end: '20:00' }];
  const imp = async (v, x) => svc(`select svc_social_import($1::jsonb)`, [JSON.stringify({ venue_id: v, ...x })]);
  const URL1 = 'https://alpha.example.org/social';
  await imp(V1, { sources: [{ url: URL1, kind: 'club_site' }, { url: 'https://facebook.com/alpha', kind: 'facebook' }],
    sessions: [{ title: 'Social', kind: 'social', access: 'drop_in', visitors: 'yes', source_url: URL1, times: ALL }] });
  await imp(V2, { sources: [{ url: 'https://idle.example.org', kind: 'club_site' }] });
  const no = +(await one(`select no from venue_sessions`)).no;
  await op(`select admin_social_verify($1, 'active')`, [no]);

  // ---- 抓取排期 ----
  let r = await svc(`select svc_social_watch_due(10)`);
  T('只排有未结束活动的球场、且是能抓的来源类型', r.ok && r.r.length === 1 && r.r[0].url === URL1 && r.r[0].hash === null && r.r[0].venue === 'Alpha TC', r);
  const SID = r.r[0].id;
  const rep = x => svc(`select svc_social_watch_report($1::jsonb)`, [JSON.stringify({ id: SID, ...x })]);
  const H = c => c.repeat(64);
  const pend = async () => (await q(`select * from venue_suggestions where origin='machine' and status='pending' order by created_at`)).rows;

  // ---- 变化检测 ----
  r = await rep({ status: 'ok', hash: H('a'), facts: ['Wednesday 7pm social $10'] });
  T('第一次只记基线，不打扰审核', r.ok && r.r.changed === false && (await pend()).length === 0, r);
  T('抓过之后 6 天内不再排', (await svc(`select svc_social_watch_due(10)`)).r.length === 0);
  T('记了指纹、事实、状态、看过时间', (await one(`select content_hash, facts, fetch_status, last_seen_at from venue_sources where id=$1`, [SID])).facts.length === 1);
  r = await rep({ status: 'ok', hash: H('a'), facts: ['Wednesday 7pm social $10'] });
  T('没变：不进队列', r.ok && !r.r.changed && (await pend()).length === 0);
  await q(`update venue_sessions set next_check_at = mel_today() + 80`);
  r = await rep({ status: 'ok', hash: H('b'), facts: ['Thursday 7pm social $12'] });
  let p = await pend();
  T('变了：队列里一条「机器 · 页面有变化」，带来源和读到的字', r.ok && r.r.changed && p.length === 1 && p[0].op === 'flag' && p[0].target === 'venue' && p[0].venue_id === V1 && p[0].evidence.url === URL1 && p[0].evidence.note.includes('Thursday'), p);
  T('变了：这家的活动下次核对日提到今天', (await one(`select next_check_at = mel_today() x from venue_sessions`)).x);
  T('对外的值一个没动', (await one(`select status, rev from venue_sessions`)).status === 'active' && (await anon(`select api_social_list('{}'::jsonb)`)).r.items[0].start === '18:00');
  await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'] }); p = await pend();
  T('又变了：还是一条，内容换新的', p.length === 1 && p[0].evidence.note.includes('Friday'), p);
  r = await op(`select admin_social_review($1, 'apply')`, [p[0].id]);
  T('后台「看过了」能关掉这条', r.ok && (await pend()).length === 0, r);
  r = await rep({ status: 'ok' });
  T('没带 facts（熔断时脚本删掉）：不算消失', r.ok && !r.r.changed && (await pend()).length === 0 && (await one(`select facts from venue_sources where id=$1`, [SID])).facts.length === 1, r);
  await q(`update venue_sessions set next_check_at = mel_today() + 80`);
  r = await rep({ status: 'ok', facts: [] }); p = await pend();
  T('原有事实消失：进队列、带新旧事实、复核日提到今天', r.ok && r.r.changed && p.length === 1 && /读不到了/.test(p[0].evidence.note) && p[0].evidence.old[0].includes('Friday') && p[0].evidence.new.length === 0
    && (await one(`select next_check_at = mel_today() x from venue_sessions`)).x, p);
  T('指纹保留', (await one(`select content_hash from venue_sources where id=$1`, [SID])).content_hash === H('c'));
  await op(`select admin_social_review($1, 'apply')`, [p[0].id]);
  r = await rep({ status: 'ok', facts: [] });
  T('处理过后还是读不到：不重复提醒', r.ok && !r.r.changed && (await pend()).length === 0, r);
  r = await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'] });
  T('原文回来、指纹一样：不算变化', r.ok && !r.r.changed && (await pend()).length === 0, r);

  // ---- 打不开 ----
  await rep({ status: 'gone' }); await rep({ status: 'gone' });
  T('打不开两次：先不提醒', (await pend()).length === 0);
  await rep({ status: 'gone' }); await rep({ status: 'gone' }); p = await pend();
  T('连续 3 次打不开：提醒一次（第 4 次不重复）', p.length === 1 && p[0].op === 'flag' && /打不开/.test(p[0].evidence.note), p);
  await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'] });
  T('又打开了：失败计数清零', +(await one(`select fail_count from venue_sources where id=$1`, [SID])).fail_count === 0);
  await q(`delete from venue_suggestions where origin='machine'`);
  await rep({ status: 'error' });
  await q(`update venue_sources set next_fetch_at = null`);
  r = await svc(`select svc_social_watch_due(10)`);
  T('排期带 retry（失败过）和 had（记着事实）', r.ok && r.r[0].retry === true && r.r[0].had === true, r);
  await rep({ status: 'error' }); await rep({ status: 'error' }); p = await pend();
  T('连续 3 次超时 / 5xx 也进队列', p.length === 1 && /出错/.test(p[0].evidence.note), p);
  await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'] });
  await q(`delete from venue_suggestions where origin='machine'`);

  // ---- 停抓开关、按运行整批驳回 ----
  await q(`update venue_sources set next_fetch_at = null`);
  await q(`insert into app_switches(key, is_on) values ('off_social_watch', true)`);
  r = await svc(`select svc_social_watch_due(10)`);
  T('开关 off_social_watch 打开：排期为空', r.ok && r.r.length === 0 && (await svc(`select svc_social_watch_off()`)).r === true, r);
  await q(`delete from app_switches where key = 'off_social_watch'`);
  T('关掉：照常排', (await svc(`select svc_social_watch_due(10)`)).r.length === 1);
  const repRun = async (run, x) => svc(`select svc_social_watch_report_run($1::jsonb)`, [JSON.stringify({ id: SID, run, ...x })]);
  await q(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence) values ($1, '{"v":2}', 'machine', 'venue', $1, 'flag', '{}', '{"url":"https://other.example.org"}')`, [V1]);
  r = await repRun('2027-01-03T21:23:00Z', { status: 'ok', hash: H('e'), facts: ['Monday 6pm social'] }); p = await pend();
  T('带运行号上报：只给这次的提醒记号，旧的待审不动', r.ok && r.r.changed && p.length === 2 && p.filter(x => x.evidence.run === '2027-01-03T21:23:00Z').length === 1, { r, p });
  T('运行号不合法 → invalid', err(await repRun('a b', { status: 'ok' }), 'invalid'));
  T('只读管理员不能整批驳回', !(await vw(`select admin_social_reject_run('2027-01-03T21:23:00Z')`)).ok && !(await vwA(`select admin_social_reject_run('2027-01-03T21:23:00Z')`)).ok);
  r = await op(`select admin_social_reject_run('2027-01-03T21:23:00Z')`); p = await pend();
  T('整批驳回：只驳这一批', r.ok && r.r.rejected === 1 && p.length === 1 && !p[0].evidence.run, { r, p });
  await q(`delete from venue_suggestions where origin='machine'`);
  await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'] });
  await q(`delete from venue_suggestions where origin='machine'`);

  // ---- 来源登记与保鲜通道 ----
  const srcs = async v => (await q(`select url, kind from venue_sources where venue_id=$1 and url is not null order by url`, [v])).rows;
  const n0 = (await srcs(V1)).length;
  await q(`update venues set website_url = 'https://alpha-club.example.org', social_url = 'https://facebook.com/alphaclub' where id = $1`, [V1]);
  let s1 = await srcs(V1);
  T('改官网 / social 页：自动登记来源', s1.length === n0 + 2 && s1.find(x => x.url === 'https://alpha-club.example.org').kind === 'club_site' && s1.find(x => x.url === 'https://facebook.com/alphaclub').kind === 'facebook', s1);
  await q(`update venues set website_url = 'https://melbourneplaygrounds.com.au/x' where id = $1`, [V1]);
  await q(`update venues set website_url = 'https://alpha-club.example.org' where id = $1`, [V1]);
  T('汇总站不收、同一网址不重复', (await srcs(V1)).length === n0 + 2);
  await q(`delete from venue_sessions where venue_id = $1`, [V2]);
  await q(`update venues set website_url = 'https://nosession.example.org' where id = $1`, [V2]);
  T('没有活动的球场不登记', !(await srcs(V2)).some(x => x.url === 'https://nosession.example.org'));
  r = await vw(`select admin_social_channels()`);
  T('上线场次按通道计数，没通道 = 0', r.ok && r.r.auto + r.r.club + r.r.manual === +(await one(`select count(*)::int n from venue_sessions where status='active'`)).n && r.r.none === 0, r);
  T('前台角色看不了', !(await anon(`select admin_social_channels()`)).ok);
  // 迁移里的补登记（触发器没经过的存量球场）
  await q(`delete from venue_sources where venue_id = $1 and url like 'https://alpha-club%'`, [V1]);
  const em = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270193_venue_social_channels.sql'));
  T('迁移补登记现有球场的官网', !em.length && (await srcs(V1)).some(x => x.url === 'https://alpha-club.example.org' && x.kind === 'club_site'), em.slice(0, 3));
  loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270194_venue_social_club.sql'));   // 重跑旧迁移会把新版函数盖回去，装回来
  // ---- 俱乐部资料检查 ----
  await q(`delete from venue_suggestions where origin='machine'`);
  const CS = (await one(`select id from venue_sources where venue_id=$1 and url='https://alpha-club.example.org'`, [V1])).id;
  const club = async (x, id = CS) => svc(`select svc_social_club_report($1::jsonb)`, [JSON.stringify({ id, ...x })]);
  await q(`update venues set contact_phone = '(03) 9000 0000', contact_email = null where id=$1`, [V1]);
  const INFO = { email: 'secretary@alpha.example.org', social: 'https://www.facebook.com/alphanew', phone: '03 9000 0001', run: 'r1' };
  r = await club(INFO); const cp = await pend();
  T('和库里不一样的邮箱 / 社交 / 座机各提一条，带原值和运行号', r.ok && r.r.proposed === 3 && cp.length === 3 && cp.every(x => x.evidence.run === 'r1' && x.evidence.url === 'https://alpha-club.example.org')
    && cp.some(x => x.changes.contact_phone?.old === '(03) 9000 0000'), { r, cp });
  T('同样的值不再提', (await club(INFO)).r.proposed === 0);
  T('个人邮箱、手机号不入库', (await club({ email: 'john.smith@gmail.com', phone: '0412 345 678' })).r.proposed === 0);
  T('同一座机换个写法不算变化', (await club({ phone: '+61 3 9000 0000' })).r.proposed === 0);
  T('不是俱乐部官网的来源不认', (await club({ email: 'info@x.example.org' }, SID === CS ? CS : (await one(`select id from venue_sources where url='https://facebook.com/alphaclub'`)).id)).r.proposed === 0);
  await q(`insert into app_switches(key, is_on) values ('off_social_club', true)`);
  T('开关 off_social_club：不提', (await club({ email: 'info@x.example.org' })).r.proposed === 0);
  await q(`delete from app_switches where key='off_social_club'`);
  await q(`delete from venue_suggestions where origin='machine'`);
  await q(`update venues set contact_phone = null, website_url = null, social_url = null where id=$1`, [V1]);
  await q(`delete from venue_sources where venue_id=$1 and url in ('https://alpha-club.example.org', 'https://facebook.com/alphaclub')`, [V1]);

  // ---- 资料核对日 ----
  await q(`update venues set website_url = 'https://alpha-club.example.org', contact_email = 'info@alpha.example.org' where id=$1`, [V1]);
  const due = async () => (await vw(`select admin_social_info_due()`)).r.items.find(x => x.venue_id === V1)?.fields.map(f => f.grp) || [];
  T('没经人手的值（导入 / 脚本）：该复核', (await due()).join() === 'email,website', await due());
  T('点「核对过」就不列了；只读管理员不能点', (await op(`select admin_social_info_check($1, 'email')`, [V1])).ok && (await due()).join() === 'website' && !(await vwA(`select admin_social_info_check($1, 'website')`, [V1])).ok);
  await q(`update venue_info_checks set checked_at = mel_today() - 181`);
  T('超过 180 天又进清单', (await due()).join() === 'email,website');
  // 20270309：坐标、场地数也有核对日；区中心估值不算有值
  const again9 = [1, 2].flatMap(() => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270309_social_info_geo_courts.sql')));
  T('20270309 可重复运行', !again9.length, again9.slice(0, 3));
  const keep0 = await one(`select location::text l, geo_source g, courts c from venues where id=$1`, [V1]), chk = g => one(`select checked_at = mel_today() t, source_url u from venue_info_checks where venue_id=$1 and grp=$2`, [V1, g]);
  await q(`update venues set geo_source = 'suburb_centroid', courts = null where id=$1`, [V1]);
  T('区中心估值、没写场地数：不进复核，也不能点核对过', (await due()).join() === 'email,website' && err(await op(`select admin_social_info_check($1, 'geo')`, [V1]), 'invalid') && err(await op(`select admin_social_info_check($1, 'courts')`, [V1]), 'invalid'), await due());
  await q(`update venues set location = 'SRID=4326;POINT(145.01 -37.81)', geo_source = 'admin', courts = 6 where id=$1`, [V1]);
  T('导入时标成已核对的坐标和场地数：没经人手，要复核', (await due()).join() === 'courts,email,geo,website' && (await vw(`select admin_social_info_due()`)).r.items.find(x => x.venue_id === V1).fields.find(f => f.grp === 'geo').value === '-37.810000,145.010000', await due());
  const cand = (ch, url) => one(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence) values ($1, '{"v":2}', 'machine', 'venue', $1, 'update', $2, $3) returning id`, [V1, ch, { url }]);
  const cg = await cand({ geo: { old: { lat: -37.81, lng: 145.01, source: 'admin' }, new: { lat: -37.82, lng: 145.02 } } }, 'https://www.openstreetmap.org/way/9'), cc = await cand({ courts: { old: 6, new: 8 } }, 'https://club.example.org/courts');
  for (const x of [cg, cc]) { const z = await op(`select admin_social_review($1, 'apply')`, [x.id]); T('候选通过', z.ok, z) }
  T('通过候选 = 记今天核对，来源是候选的依据网址', (x => x?.t && x.u === 'https://www.openstreetmap.org/way/9')(await chk('geo')) && (x => x?.t && x.u === 'https://club.example.org/courts')(await chk('courts')) && (await due()).join() === 'email,website', [await chk('geo'), await chk('courts'), await due()]);
  await q(`update venue_info_checks set checked_at = mel_today() - 181 where grp in ('geo', 'courts')`);
  T('到期再进清单；点「核对过」后不列、来源网址留着', (await due()).join() === 'courts,email,geo,website' && (await op(`select admin_social_info_check($1, 'geo')`, [V1])).ok && !(await due()).includes('geo') && (await chk('geo')).u === 'https://www.openstreetmap.org/way/9');
  await q(`update venues set location = $2::geography, geo_source = $3, courts = $4 where id=$1`, [V1, keep0.l, keep0.g, keep0.c]);
  await q(`delete from venue_suggestions where id = any($1)`, [[cg.id, cc.id]]); await q(`delete from venue_info_checks where grp in ('geo', 'courts')`);
  T('没有值的字段不能记', err(await op(`select admin_social_info_check($1, 'phone')`, [V1]), 'invalid'));
  r = await as('nbq_admin', null, OP)(`select admin_social_venue_set($1, '{"contact_phone":"(03) 9111 2222"}'::jsonb)`, [V1]);
  T('后台直接改字段 = 记今天核对', r.ok && !(await due()).includes('phone') && !!(await one(`select 1 x from venue_info_checks where grp='phone' and checked_at = mel_today()`)), r);
  await q(`update venues set website_url = null, contact_email = null, contact_phone = null where id=$1`, [V1]);
  await q(`delete from venue_sources where venue_id=$1 and url = 'https://alpha-club.example.org'`, [V1]);
  await q(`delete from venue_suggestions where venue_id=$1`, [V1]);

  // ---- 座机补全 ----
  r = await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'], phone: '0412 345 678' });
  T('手机号一律不要', r.ok && (await pend()).length === 0, await pend());
  await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'], phone: '(03) 9888 1234' }); p = await pend();
  T('球场没电话时提一条座机修改（不直接写）', p.length === 1 && p[0].op === 'update' && p[0].changes.contact_phone.new === '(03) 9888 1234' && (await one(`select contact_phone from venues where id=$1`, [V1])).contact_phone === null, p);
  await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'], phone: '(03) 9888 1234' });
  T('同一个号不重复提', (await pend()).length === 1);
  await op(`select admin_social_review($1, 'reject', '{"reason":"wrong"}')`, [p[0].id]);
  await rep({ status: 'ok', hash: H('c'), facts: ['Friday 7pm social'], phone: '(03) 9888 1234' });
  T('驳回过的号不再提', (await pend()).length === 0);
  T('上报参数不对被拦', err(await rep({ status: 'maybe' }), 'invalid') && err(await rep({ status: 'ok', hash: 'xx' }), 'invalid') && err(await rep({ status: 'ok', hash: H('a'), facts: 'x' }), 'invalid'));
  T('事实条数和长度有上限', err(await rep({ status: 'ok', hash: H('a'), facts: Array(41).fill('x') }), 'invalid') && err(await rep({ status: 'ok', hash: H('a'), facts: ['x'.repeat(121)] }), 'invalid'));

  // ---- 过期不列 ----
  const listN = async () => (await anon(`select api_social_list('{}'::jsonb)`)).r.items.length;
  await q(`update venue_sessions set verified_at = mel_today() - 120`);
  T('核对 120 天内照列', await listN() === 1);
  await q(`update venue_sessions set verified_at = mel_today() - 121`);
  T('超过 120 天接口就不列', await listN() === 0);
  await q(`update venue_sessions set verified_at = mel_today()`);

  // ---- 停一次 / 改时间 / 加场 ----
  const today = (await one(`select mel_today()::text d`)).d, plus = async n => (await one(`select (mel_today() + $1::int)::text d`, [n])).d;
  const date = (f, d, ch, x = {}) => f(`select admin_social_date($1, $2::date, $3, $4::jsonb)`, [no, d, ch, JSON.stringify(x)]);
  T('只读管理员不能改', !(await date(vwA, today, 'cancel')).ok);
  r = await date(op, today, 'cancel', { note: '圣诞停' });
  T('停一次：当天不列了，版本 +1', r.ok && await listN() === 0 && r.r.rev > 1, r);
  r = await date(op, today, 'moved', { start: '17:00', end: '19:00' });
  T('改时间：同一天换成新时间', r.ok && (await anon(`select api_social_list('{}'::jsonb)`)).r.items[0].start === '17:00', r);
  r = await date(op, today, 'remove');
  T('撤掉例外：回到平时的时间', r.ok && (await anon(`select api_social_list('{}'::jsonb)`)).r.items[0].start === '18:00', r);
  T('改时间没给开始时间被拦', err(await date(op, today, 'moved'), 'invalid'));
  T('过去的日子、太远的日子被拦', err(await date(op, await plus(-1), 'cancel'), 'invalid') && err(await date(op, await plus(200), 'cancel'), 'invalid'));
  T('类型只收三种加撤销', err(await date(op, today, 'gone'), 'invalid'));
  T('留了操作记录', +(await one(`select count(*) n from admin_audit_log where detail->>'action'='social_date'`)).n >= 3);

  // ---- 后台改球场档案 ----
  const vset = (f, ch) => f(`select admin_social_venue_set($1, $2::jsonb)`, [V1, JSON.stringify(ch)]);
  T('只读管理员不能改档案', !(await vset(vwA, { contact_phone: '03 9000 0000' })).ok);
  r = await vset(op, { contact_phone: '03 9000 0000' });
  const g = await one(`select * from venue_suggestions where origin='admin' order by created_at desc limit 1`);
  T('后台改电话：走队列、直接生效、能撤回', r.ok && g.status === 'applied' && (await one(`select contact_phone from venues where id=$1`, [V1])).contact_phone === '03 9000 0000', r);
  r = await op(`select admin_social_review($1, 'revert')`, [g.id]);
  T('撤回后电话回到原值', r.ok && (await one(`select contact_phone from venues where id=$1`, [V1])).contact_phone === null, r);
  T('手机号、词表外字段、坏网址被拦', err(await vset(op, { contact_phone: '0412 345 678' }), 'invalid') && err(await vset(op, { social_checked_at: today }), 'invalid') && err(await vset(op, { website_url: 'ftp://x' }), 'invalid'));
  T('后台活动列表带球场电话', 'phone' in (await vw(`select admin_social_sessions('active', 5)`)).r.items[0]);

  // ---- 该复核了 ----
  await q(`update venue_sessions set next_check_at = mel_today() + 15`);
  T('15 天后到期的还不算', (await vw(`select admin_social_sessions('due', 10)`)).r.total === 0);
  await q(`update venue_sessions set next_check_at = mel_today() + 14`);
  r = await vw(`select admin_social_sessions('due', 10)`);
  T('14 天内到期进「该复核了」', r.ok && r.r.total === 1 && r.r.items[0].no === no, r);

  // ---- 质量指标 ----
  await q(`update venue_sessions set next_check_at = mel_today() - 20, verified_at = mel_today() - 70`);
  await q(`insert into venue_suggestions(venue_id, payload, origin, op, created_at) values ($1, '{"v":2}', 'machine', 'flag', now() - interval '9 days')`, [V1]);
  r = await vw(`select admin_social_health()`);
  T('指标：场数、新鲜度、过期未核、待审最老天数、来源失败、缺电话、数据问题', r.ok && r.r.sessions.active === 1 && r.r.fresh.aging === 1 && r.r.overdue === 1 && r.r.pending === 1 && r.r.pending_oldest_days >= 8
    && r.r.sources.watched >= 1 && r.r.sources.failing === 0 && r.r.venues_without_phone === 1 && r.r.problems.active_without_times === 0, r);
  T('指标：45 天外核对的不算进 verified_45d；还没有球友更正时都是 0', r.r.verified_45d === 0 && r.r.fixes.total === 0 && r.r.fixes.median_hours === null, r);
  const U = (await one(`insert into users(phone_e164, nickname, utr, gender, pact_accepted_at, home_city) values ('+61420000999', 'fixer', 5, 'm', now(), 'melb') returning id`)).id;
  await q(`insert into venue_suggestions(venue_id, user_id, payload, origin, op, status, created_at, reviewed_at) values
    ($1, $2, '{"v":2}', 'user', 'flag', 'applied', now() - interval '6 hours', now() - interval '2 hours'), ($1, $2, '{"v":2}', 'user', 'flag', 'rejected', now() - interval '3 hours', now() - interval '1 hour'),
    ($1, $2, '{"v":2}', 'user', 'flag', 'applied', now() - interval '100 days', now() - interval '99 days')`, [V1, U]);
  await q(`update venue_sessions set verified_at = mel_today() - 45 where status = 'active'`);
  const m = (await vw(`select admin_social_health()`)).r;
  T('指标：球友更正只算 90 天内的（通过、驳回、处理中位小时）；正好 45 天的算核对过', m.fixes.total === 2 && m.fixes.applied === 1 && m.fixes.rejected === 1 && +m.fixes.median_hours === 3 && m.verified_45d === 1, m);
  await q(`delete from venue_suggestions where origin = 'user'`);
  await q(`update venue_sessions set verified_at = mel_today() - 70`);
  T('库里闸门（20270174）不许把上线活动的时间删光', await q(`delete from venue_session_times`).then(() => false, e => e.message === 'invalid'));
  await q(`alter table venue_session_times disable trigger venue_session_times_gate`);   // 指标是兜底：模拟闸门之前留下的坏数据
  await q(`delete from venue_session_times`);
  T('指标：上线却没有时间规则的算数据问题', (await svc(`select svc_social_health()`)).r.problems.active_without_times === 1);

  // ---- 市政 / 政府网页不当俱乐部官网 ----
  const V3 = await mkVenue('Council TC'), GOV = 'https://www.stonnington.vic.gov.au/tennis', NSW = 'https://ryde.nsw.gov.au/courts';
  await q(`update venues set website_url = $2, social_url = $3 where id = $1`, [V3, GOV, NSW]);
  await imp(V3, { sessions: [{ title: 'Social', kind: 'social', access: 'drop_in', visitors: 'yes', source_url: GOV, times: ALL }] });
  await q(`delete from venue_sources where venue_id = $1 and id not in (select source_id from venue_sessions where source_id is not null)`, [V3]);
  await q(`select social_register_sources($1)`, [V3]);
  const kinds = async () => (await q(`select url, kind from venue_sources where venue_id = $1 order by url`, [V3])).rows;
  let k = await kinds();
  T('登记来源：市政网页记成 council', k.length === 2 && k.every(x => x.kind === 'council'), k);
  await q(`update venue_sources set kind = 'club_site' where venue_id = $1`, [V3]);   // 模拟 20270193 已经记错的行
  const bad = (await one(`select id from venue_sources where venue_id = $1 and url = $2`, [V3, GOV])).id;
  const clubRep = () => svc(`select svc_social_club_report($1::jsonb)`, [JSON.stringify({ id: bad, email: 'info@stonnington.vic.gov.au', social: 'https://www.facebook.com/citycouncil', phone: '03 8290 1333' })]);
  r = await clubRep();
  T('即使记成 club_site，市政页也不提联系方式', r.ok && r.r.proposed === 0, r);
  for (const k2 of [1, 2]) { const e = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270194_venue_social_club.sql')); T(`有数据时资料迁移第 ${k2} 次跑无错误`, !e.length, e.slice(0, 3)) }
  k = await kinds();
  T('迁移不改已有行，记错的标签下联系方式照样不提', k.some(x => x.kind === 'club_site') && (await clubRep()).r.proposed === 0, k);
  T('俱乐部自己的来源不受影响', (await one(`select kind from venue_sources where url = $1`, [URL1])).kind === 'club_site');

  // ---- 权限 ----
  const priv = async (role, fn) => (await one(`select has_function_privilege($1, $2, 'execute') b`, [role, fn])).b;
  for (const fn of ['svc_social_watch_due(integer)', 'svc_social_watch_report(jsonb)', 'svc_social_health()'])
    T(`${fn}：只给服务角色`, await priv('nbq_service', fn) && !(await priv('nbq_user', fn)) && !(await priv('nbq_admin', fn)) && !(await priv('anon', fn)));
  for (const fn of ['admin_social_date(bigint, date, text, jsonb)', 'admin_social_venue_set(uuid, jsonb)'])
    T(`${fn}：只给 nbq_admin`, await priv('nbq_admin', fn) && !(await priv('nbq_viewer', fn)) && !(await priv('nbq_user', fn)));
  T('指标：后台角色能看、前台不能', await priv('nbq_viewer', 'admin_social_health()') && !(await priv('nbq_user', 'admin_social_health()')));
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { if (pool) await pool.end(); c.stop() }
console.log(`venue_social_pipeline: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
