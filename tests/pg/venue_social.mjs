// 球场 social 活动（ADR 0034，方案 docs/design/球场social数据方案.md）：表约束、权限、时间规则展开、导入草稿、读接口、补充 / 纠错队列、后台审核
// 迁移 20261229_venue_social / 20261230_venue_suggestions_v2 / 20261231_venue_social_api / 20270141_venue_social_brief_court；接口层（handler）的用例随 S2 加
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const MIGS = ['20261229_venue_social', '20261230_venue_suggestions_v2', '20261231_venue_social_api', '20270141_venue_social_brief_court', '20270171_venue_social_gate', '20270174_venue_social_gate_db', '20270182_social_verify_rev', '20270217_social_source_no_ta', '20270218_social_program_read'];
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  for (const m of MIGS) for (const k of [1, 2]) { const again = loadSchema(c, 'nbq', path.join(DIR, `server/migrations/${m}.sql`)); T(`迁移 ${m} 第 ${k} 次重跑无错误`, !again.length, again.slice(0, 3)) }
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const as = (role, uid, adm) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      if (adm) await cl.query(`select set_config('nbq.admin', $1, true)`, [adm]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows, r: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const err = (r, code, detail) => !r.ok && r.err === code && (detail === undefined || r.detail === detail);
  const bad = async (sql, p) => { try { await q(sql, p); return false } catch { return true } };
  let un = 0; const mkUser = async (old = true) => (await one(`insert into users(nickname, phone_e164, utr, gender, created_at) values ($1, $2, 5, 'm', now() - $3::interval) returning id`,
    ['U' + (++un), '+6140001' + String(1000 + un), old ? '3 days' : '1 hour'])).id;
  const A = await mkUser(), B = await mkUser(), N = await mkUser(false);
  const a = as('nbq_user', A), b = as('nbq_user', B), n = as('nbq_user', N), anon = as('nbq_user', null), svc = as('nbq_service');
  const mkVenue = async (name, lng, lat, extra = '') => (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city${extra ? ', ' + extra.split('=')[0] : ''})
      values ($1, $1, 'Testville', st_setsrid(st_makepoint($2, $3), 4326)::geography, '{hard}', 'active', 'melb'${extra ? ', ' + extra.split('=')[1] : ''}) returning id`, [name, lng, lat])).id;
  const V1 = await mkVenue('East Burwood TC', 145.15, -37.85), V2 = await mkVenue('Far Away TC', 145.9, -38.3), V3 = await mkVenue('Members Only TC', 145.16, -37.86, "social_state='members_only'");

  // ---- 表和约束 ----
  T('venues 新列：网址必须 http(s)', await bad(`update venues set website_url='ftp://x' where id=$1`, [V1]));
  T('venues 新列：social_state 词表', await bad(`update venues set social_state='maybe' where id=$1`, [V1]));
  T('venues 新列：默认 social_state = unknown', (await one(`select social_state from venues where id=$1`, [V1])).social_state === 'unknown');
  const S0 = (await one(`insert into venue_sessions(venue_id, title, kind, access) values ($1, '约束测试', 'social', 'drop_in') returning id`, [V1])).id;
  T('上线必须有核对日', await bad(`update venue_sessions set status='active' where id=$1`, [S0]));
  T('access = unknown 不能上线', await bad(`update venue_sessions set status='active', verified_at=current_date, access='unknown' where id=$1`, [S0]));
  T('UTR 下限不能高于上限', await bad(`update venue_sessions set utr_min=8, utr_max=5 where id=$1`, [S0]));
  T('audience 只收词表', await bad(`update venue_sessions set audience='{kids}' where id=$1`, [S0]));
  T('同球场同名同类不能重复录入', await bad(`insert into venue_sessions(venue_id, title, kind, access) values ($1, '约束测试', 'social', 'drop_in')`, [V1]));
  T('weekly 必须有 dow、不能有 on_date', await bad(`insert into venue_session_times(session_id, repeat) values ($1, 'weekly')`, [S0]) && await bad(`insert into venue_session_times(session_id, repeat, dow, on_date) values ($1, 'weekly', '{2}', current_date)`, [S0]));
  T('monthly 必须有 month_week', await bad(`insert into venue_session_times(session_id, repeat, dow) values ($1, 'monthly', '{7}')`, [S0]));
  T('once 不能带 dow', await bad(`insert into venue_session_times(session_id, repeat, dow, on_date) values ($1, 'once', '{1}', current_date)`, [S0]));
  T('dow 只收 1–7', await bad(`insert into venue_session_times(session_id, repeat, dow) values ($1, 'weekly', '{8}')`, [S0]));
  T('结束时间要晚于开始', await bad(`insert into venue_session_times(session_id, repeat, dow, start_time, end_time) values ($1, 'weekly', '{2}', '19:00', '18:00')`, [S0]));
  T('例外：改时间必须给新时间', await bad(`insert into venue_session_dates(session_id, on_date, change) values ($1, current_date, 'moved')`, [S0]));
  T('来源：没网址只能是电话 / 邮件 / 实地 / 球友', await bad(`insert into venue_sources(venue_id, kind) values ($1, 'club_site')`, [V1]) && !(await bad(`insert into venue_sources(venue_id, kind) values ($1, 'phone')`, [V1])));
  T('修改队列：球友提交必须有提交人', await bad(`insert into venue_suggestions(venue_id, payload, origin) values ($1, '{}', 'user')`, [V1]));
  T('修改队列：机器 / 导入可以没有提交人', !(await bad(`insert into venue_suggestions(venue_id, payload, origin) values ($1, '{}', 'machine')`, [V1])));
  T('修改队列：status 新增 duplicate / reverted', !(await bad(`insert into venue_suggestions(venue_id, payload, origin, status) values ($1, '{}', 'import', 'duplicate')`, [V1])));
  await q(`delete from venue_suggestions`); await q(`delete from venue_sources where url is null`);

  // ---- 权限：新表前台 / 后台都不能直接碰 ----
  for (const t of ['venue_sources', 'venue_sessions', 'venue_session_times', 'venue_session_dates', 'venue_suggestions'])
    T(`${t}：nbq_user 不能直接读`, !(await a(`select count(*) from ${t}`)).ok);
  T('venue_sessions：后台只读角色不能直接读', !(await as('nbq_viewer')(`select count(*) from venue_sessions`)).ok);
  T('venue_suggestions：前台不能直接写', !(await a(`insert into venue_suggestions(venue_id, user_id, payload) values ($1, $2, '{}')`, [V1, A])).ok);

  // ---- 时间规则展开 ----
  const slots = async (sid, f, t) => (await q(`select on_date::text d, to_char(start_time,'HH24:MI') s, change from venue_session_slots($1, $2, $3)`, [sid, f, t])).rows;
  const W = (await one(`insert into venue_sessions(venue_id, title, kind, access) values ($1, 'Tuesday Social', 'social', 'drop_in') returning id`, [V1])).id;
  await q(`insert into venue_session_times(session_id, repeat, dow, start_time, end_time) values ($1, 'weekly', '{2}', '19:00', '21:00')`, [W]);
  let r = await slots(W, '2027-01-01', '2027-01-31');
  T('每周二：1 月有 4 次', r.map(x => x.d).join() === '2027-01-05,2027-01-12,2027-01-19,2027-01-26' && r.every(x => x.s === '19:00'), r);
  await q(`insert into venue_session_dates(session_id, on_date, change, note) values ($1, '2027-01-26', 'cancel', 'Australia Day')`, [W]);
  await q(`insert into venue_session_dates(session_id, on_date, change, start_time) values ($1, '2027-01-12', 'moved', '18:00')`, [W]);
  await q(`insert into venue_session_dates(session_id, on_date, change, start_time) values ($1, '2027-01-14', 'extra', '10:00')`, [W]);
  r = await slots(W, '2027-01-01', '2027-01-31');
  T('例外：取消去掉、改时间换成新时间、加一场多出来', JSON.stringify(r) === JSON.stringify([{ d: '2027-01-05', s: '19:00', change: null }, { d: '2027-01-12', s: '18:00', change: 'moved' },
    { d: '2027-01-14', s: '10:00', change: 'extra' }, { d: '2027-01-19', s: '19:00', change: null }]), r);
  const M = (await one(`insert into venue_sessions(venue_id, title, kind, access) values ($1, 'Sunday Social', 'social', 'drop_in') returning id`, [V1])).id;
  await q(`insert into venue_session_times(session_id, repeat, dow, month_week, start_time) values ($1, 'monthly', '{7}', '{1,-1}', '14:00')`, [M]);
  r = await slots(M, '2027-01-01', '2027-01-31');
  T('每月第一个和最后一个周日', r.map(x => x.d).join() === '2027-01-03,2027-01-31', r);
  await q(`update venue_session_times set month_week='{3}' where session_id=$1`, [M]);
  T('每月第三个周日', (await slots(M, '2027-01-01', '2027-01-31')).map(x => x.d).join() === '2027-01-17');
  const O = (await one(`insert into venue_sessions(venue_id, title, kind, access) values ($1, 'Open Day', 'open_day', 'drop_in') returning id`, [V1])).id;
  await q(`insert into venue_session_times(session_id, repeat, on_date, start_time) values ($1, 'once', '2027-01-09', '09:00')`, [O]);
  T('单次活动只出现那一天', (await slots(O, '2027-01-01', '2027-01-31')).map(x => x.d).join() === '2027-01-09');
  await q(`update venue_session_times set valid_from='2027-01-10', valid_to='2027-01-20' where session_id=$1`, [W]);
  T('有效期外的不算', (await slots(W, '2027-01-01', '2027-01-31')).map(x => x.d).join() === '2027-01-12,2027-01-14,2027-01-19');
  T('最多展开 63 天', (await slots(W, '2027-01-01', '2028-01-01')).length <= 10 && (await one(`select count(*) n from venue_session_slots($1, '2027-01-01', '2028-01-01')`, [M])).n <= 3);
  await q(`delete from venue_sessions where id = any($1)`, [[S0, W, M, O]]);

  // ---- 导入：采集批次写成草稿 ----
  const imp = (x) => svc(`select svc_social_import($1::jsonb) as r`, [JSON.stringify(x)]);
  const ALLDAYS = [{ repeat: 'weekly', dow: [1, 2, 3, 4, 5, 6, 7], start: '18:00', end: '20:00' }];
  const batch = {
    venue_id: V1, venue: { website_url: 'https://ebtc.example.org', platform: 'clubspark', platform_slug: 'EastBurwoodTC', contact_email: 'secretary@ebtc.example.org', parking_note: '门口有停车场' },
    sources: [{ url: 'https://ebtc.example.org/social', kind: 'club_site' }, { url: 'https://ebtc.example.org/social', kind: 'club_site' }],
    sessions: [{ title: 'Social Tennis', kind: 'social', access: 'drop_in', visitors: 'yes', audience: ['all'], fee_visitor: 10, fee_member: 5, times: ALLDAYS, source_url: 'https://ebtc.example.org/social' },
      { title: 'Ladies Day', kind: 'social', access: 'unknown', audience: ['women'], times: [{ repeat: 'weekly', dow: [3], start: '09:30' }] }]
  };
  r = await imp(batch);
  T('导入：新建 2 场草稿、来源去重后 1 条', r.ok && r.r.created === 2 && r.r.sources === 1 && r.r.updated === 0, r);
  const v1 = await one(`select * from venues where id=$1`, [V1]);
  T('导入：球场空字段补上', v1.website_url === 'https://ebtc.example.org' && v1.platform_slug === 'EastBurwoodTC' && v1.contact_email === 'secretary@ebtc.example.org', v1);
  T('导入：活动都是草稿、挂上来源', +(await one(`select count(*) n from venue_sessions where venue_id=$1 and status='draft' and source_id is not null`, [V1])).n === 1
    && +(await one(`select count(*) n from venue_sessions where venue_id=$1 and status='draft'`, [V1])).n === 2);
  r = await imp({ ...batch, venue: { website_url: 'https://other.example.org', transport_note: '火车站走 10 分钟' } });
  T('导入重跑：同名草稿整体更新、不新建；已有的球场字段不覆盖、空的补上', r.ok && r.r.created === 0 && r.r.updated === 2 && r.r.sources === 0, r);
  const v1b = await one(`select website_url, transport_note from venues where id=$1`, [V1]);
  T('导入重跑：官网没被覆盖、交通补上', v1b.website_url === 'https://ebtc.example.org' && v1b.transport_note === '火车站走 10 分钟', v1b);
  T('导入：手机号不收', !(await imp({ venue_id: V1, venue: { contact_phone: '0412 345 678' } })).ok);
  T('导入：不认识的球场字段被拦', !(await imp({ venue_id: V1, venue: { name: 'x' } })).ok);
  T('导入：前台不能调', !(await a(`select svc_social_import('{}'::jsonb)`)).ok);
  const SOC = await one(`select id, no::int from venue_sessions where venue_id=$1 and title='Social Tennis'`, [V1]);
  const LAD = await one(`select id, no::int from venue_sessions where venue_id=$1 and title='Ladies Day'`, [V1]);

  // ---- 读：草稿不出现 ----
  const list = (f, x = {}) => f(`select api_social_list($1::jsonb) as r`, [JSON.stringify(x)]);
  r = await list(anon); T('没登录能读列表；草稿不出现', r.ok && r.r.items.length === 0 && r.r.city === 'melb' && r.r.days === 1, r);
  T('草稿打开 = 不存在', err(await anon(`select api_social_get($1) as r`, [SOC.no]), 'not_found'));

  // ---- 后台核对上线 ----
  const OP = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('op@x','运营','operator','x','x') returning id`)).id;
  const VW = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('vw@x','只读','viewer','x','x') returning id`)).id;
  const op = as('nbq_admin', null, OP), vw = as('nbq_viewer', null, VW), vwAsAdmin = as('nbq_admin', null, VW);
  const verify = (f, no, st, nx = null) => f(`select admin_social_verify($1, $2, $3) as r`, [no, st, nx]);
  T('access 还不清楚的不能上线', err(await verify(op, LAD.no, 'active'), 'invalid', 'access'));
  T('只读管理员不能核对', !(await verify(vw, SOC.no, 'active')).ok && err(await verify(vwAsAdmin, SOC.no, 'active'), 'admin_forbidden', 'venue.review'));
  // ---- 发布闸门（20270171）----
  const SRC = (f, no, kind, url = null) => f(`select admin_social_source($1, $2, $3) as r`, [no, kind, url]);
  await q(`update venue_sessions set source_id = null where id=$1`, [SOC.id]);
  T('没有来源不能上线', err(await verify(op, SOC.no, 'active'), 'invalid', 'source'));
  for (const u of ['https://melbourneplaygrounds.com.au/x', 'https://www.playsport.com/a', 'https://www.tennis.com.au/', 'https://www.tennis.com.au:443/', 'https://tennis.com.au/?a=1', 'https://playsport.com:443/x', 'https://playsport.com./x', 'ftp://x', '']) T(`这种网址不算来源：${u || '空'}`, err(await SRC(op, SOC.no, 'club_site', u), 'invalid', 'url'));
  T('只读管理员不能补来源', !(await SRC(vw, SOC.no, 'phone')).ok);
  T('电话问到的可以没有网址', (await SRC(op, SOC.no, 'phone')).ok);
  const was = await one(`select start_time, end_time from venue_session_times where session_id=$1 limit 1`, [SOC.id]);
  await q(`update venue_session_times set start_time = null, end_time = null where session_id=$1`, [SOC.id]);
  T('没写几点开始不能上线', err(await verify(op, SOC.no, 'active'), 'invalid', 'start'));
  await q(`update venue_session_times set start_time = $2, end_time = $3 where session_id=$1`, [SOC.id, was.start_time, was.end_time]);
  T('俱乐部自己的页面算来源', (await SRC(op, SOC.no, 'club_site', 'https://ebtc.example.org/social')).ok && (await SRC(op, SOC.no, 'club_site', 'https://ebtc.example.org/social')).ok);
  // ---- TA 平台网址不能当发布依据（20270217）：条款限制复制建库，搜索缓存草稿不得据此发布；能挂来源，不能凭它上线 ----
  for (const u of ['https://play.tennis.com.au/eastburwood/social', 'https://c.clubspark.net/a']) T(`TA 网址来源发布被拒：${u}`, (await SRC(op, SOC.no, 'clubspark', u)).ok && err(await verify(op, SOC.no, 'active'), 'invalid', 'source'));
  T('TA 网址来源：直接写表也拦', await (async () => { try { await q(`update venue_sessions set status='active', verified_at=current_date where id=$1`, [SOC.id]); return false } catch (e) { return e.message === 'invalid' && e.detail === 'source' } })());
  // 人打开原页核对过：带声明的那一笔放行（收尾方案处置段）；默认一键仍拦，声明不留到下一次
  const seen = (f, st, flag) => f(`select admin_social_verify($1, $2, null, null, false, $3) as r`, [SOC.no, st, flag]);
  await SRC(op, SOC.no, 'clubspark', 'https://play.tennis.com.au/eastburwood/social');
  T('没声明看过原页：仍拒', err(await seen(op, 'active', false), 'invalid', 'source'));
  T('只读管理员声明了也不行', !(await seen(vw, 'active', true)).ok);
  T('声明看过原页：放行', (await seen(op, 'active', true)).ok && (await one(`select status from venue_sessions where id=$1`, [SOC.id])).status === 'active');
  T('声明记进操作记录（带网址）', +(await one(`select count(*) n from admin_audit_log where detail->>'action'='social_seen_source' and detail->>'url'='https://play.tennis.com.au/eastburwood/social'`)).n === 1);
  T('下次核对不带声明仍拒', err(await verify(op, SOC.no, 'active'), 'invalid', 'source'));
  // 程序读过原页（20270218）：另一种声明，操作记录写明是程序读的
  const readV = f => f(`select admin_social_verify_read($1, 'active', null, null, false) as r`, [SOC.no]);
  await q(`update venue_sessions set status='draft' where id=$1`, [SOC.id]);
  T('只读管理员用程序读原页也不行', !(await readV(vw)).ok);
  T('程序读原页：放行', (await readV(op)).ok && (await one(`select status from venue_sessions where id=$1`, [SOC.id])).status === 'active');
  T('记成程序读的、不记成人打开过', await one(`select count(*) filter (where detail->>'action'='social_read_source' and detail->>'read_by'='program' and detail->>'terms_risk'='accepted') r, count(*) filter (where detail->>'action'='social_seen_source') s from admin_audit_log`).then(x => +x.r === 1 && +x.s === 1));
  T('程序读原页的放行也不留到下一次', err(await verify(op, SOC.no, 'active'), 'invalid', 'source'));
  await SRC(op, SOC.no, 'club_site', 'https://www.tennis.com.au/');
  await q(`update venue_sessions set status='draft' where id=$1`, [SOC.id]);
  await q(`update venue_sessions set source_id = (select id from venue_sources where venue_id=$1 and url like 'https://play.tennis%' limit 1) where id=$2`, [V1, SOC.id]);
  T('声明也救不了总会首页这类本来就不算的来源', await (async () => { const id = (await one(`insert into venue_sources(venue_id, url, kind) values ($1, 'https://www.tennis.com.au/x', 'other') returning id`, [V1])).id; await q(`update venue_sessions set source_id=$2 where id=$1`, [SOC.id, id]); const r = await seen(op, 'active', true); await q(`delete from venue_sources where id=$1`, [id]); return err(r, 'invalid', 'source') })());
  T('六参只给 nbq_admin', (await one(`select has_function_privilege('nbq_admin', 'admin_social_verify(bigint,text,date,int,boolean,boolean)', 'execute') a, has_function_privilege('nbq_user', 'admin_social_verify(bigint,text,date,int,boolean,boolean)', 'execute') u, has_function_privilege('nbq_viewer', 'admin_social_verify(bigint,text,date,int,boolean,boolean)', 'execute') v`).then(x => x.a && !x.u && !x.v).catch(() => false)));
  const srcOk = async (url, kind) => (await one(`with x as (insert into venue_sources(venue_id, url, kind) values ($1, $2, $3) on conflict (venue_id, url) where url is not null do update set kind = excluded.kind returning id) select id from x`, [V2, url, kind])).id;
  const okOf = async (url, kind = 'other') => (await one(`select social_source_ok($1) b`, [await srcOk(url, kind)])).b;
  for (const u of ['https://tennis.com.au/clubs/x', 'https://PLAY.Tennis.com.AU/a', 'https://play.tennis.com.au:443/a', 'https://play.tennis.com.au./a', 'https://me@play.tennis.com.au/a', 'https://clubspark.tennis.com.au/x', 'https://clubspark.lta.org.uk/a', 'http://clubspark.com.au?x=1'])
    T(`不能当发布依据：${u}`, await okOf(u) === false);
  for (const u of ['https://nottennis.com.au/a', 'https://tennis.com.au.example.org/a', 'https://club.example.org/?ref=play.tennis.com.au', 'https://club.example.org/clubspark.net', 'https://myclubspark.example.org/a', 'https://www.facebook.com/a', 'https://www.example.vic.gov.au/a'])
    T(`照常能当发布依据：${u}`, await okOf(u) === true);
  T('自有网站存成 clubspark 类型照常（看网址不看类型）', await okOf('https://own.example.org/a', 'clubspark') === true);
  for (const k of ['phone', 'email', 'visit']) T(`电话 / 邮件 / 实地不受影响：${k}`, await okOf(null, k) === true);
  await SRC(op, SOC.no, 'club_site', 'https://ebtc.example.org/social');
  await q(`delete from venue_sources where venue_id = $2 or (venue_id = $1 and url ~ 'play\\.tennis|clubspark\\.net')`, [V1, V2]);
  r = await verify(op, SOC.no, 'active');
  T('核对上线：版本 +1', r.ok && r.r.status === 'active' && r.r.rev >= 2, r);
  const s1 = await one(`select verified_at, next_check_at, rev from venue_sessions where id=$1`, [SOC.id]);
  T('核对日 = 今天、下次核对按编号错开在 75–105 天', +s1.next_check_at - +s1.verified_at === (75 + SOC.no % 31) * 86400000, s1);
  T('TA 平台和 clubspark 来源不定期抓，自有网站照抓', (await q(`select x.u, social_watchable(row(gen_random_uuid(), $1::uuid, x.u, x.k, true, null, null, null, null, null, now(), '[]'::jsonb, 0, null)::venue_sources) as w from (values (1,'https://play.tennis.com.au/a','other'),(2,'https://tennis.com.au/a','club_site'),(3,'https://c.clubspark.net/a','other'),(4,'https://club.example.org/a','clubspark'),(5,'https://club.example.org/a','club_site'),(6,'https://nottennis.com.au/a','club_site'),(7,'https://www.facebook.com/a','club_site')) x(i,u,k) order by i`, [V1])).rows.map(r => +r.w).join('') === '0000110');
  T('球场结论跟着变成 has_open、核对日同步', (await one(`select social_state, social_checked_at from venues where id=$1`, [V1])).social_state === 'has_open');
  T('后台留了操作记录', +(await one(`select count(*) n from admin_audit_log where action='venue.review' and detail->>'action'='social_verify'`)).n >= 1);
  await q(`update venues set geo_source = 'suburb_centroid' where id=$1`, [V1]);
  const near = (await list(anon, { lat: -37.8, lng: 145.1, km: 60 })).r?.items?.[0];
  T('坐标只是区中心：不给坐标、不算距离', !!near && near.km === null && near.venue.lat === null && near.venue.lng === null, near);
  await q(`update venues set geo_source = 'google' where id=$1`, [V1]);

  // ---- 发布闸门挪到库里（20270174）：绕开「核对过，上线」也拦得住 ----
  const gate = async (sql, p) => { try { await q(sql, p); return 'ok' } catch (e) { return `${e.message}:${e.detail || ''}` } };
  T('直接写表：没来源的草稿不能变上线', await gate(`update venue_sessions set status='active', verified_at=current_date, access='drop_in' where id=$1`, [LAD.id]) === 'invalid:source');
  T('已上线的：把来源拿掉 → 拦', await gate(`update venue_sessions set source_id=null where id=$1`, [SOC.id]) === 'invalid:source');
  T('已上线的：参加方式改回不清楚 → 拦（约束或闸门）', await gate(`update venue_sessions set access='unknown' where id=$1`, [SOC.id]) !== 'ok');
  T('已上线的：把开始时间抹掉 → 拦', await gate(`update venue_session_times set start_time=null, end_time=null where session_id=$1`, [SOC.id]) === 'invalid:start');
  T('已上线的：时间规则删光 → 拦', await gate(`delete from venue_session_times where session_id=$1`, [SOC.id]) === 'invalid:access');
  T('已上线的：换一套带开始时间的时间规则照常（先插新的再删旧的）', await gate(`select venue_session_times_set($1, '[{"repeat":"weekly","dow":[1,2,3,4,5,6,7],"start":"18:00","end":"20:00"}]'::jsonb)`, [SOC.id]) === 'ok');
  T('已上线的：改别的字段不受影响', await gate(`update venue_sessions set next_check_at=next_check_at where id=$1`, [SOC.id]) === 'ok');
  const nil = (await one(`insert into venue_sessions(venue_id, title, kind, access) values ($1, '直接插上线', 'social', 'drop_in') returning id`, [V1])).id;
  T('直接插一条上线的也拦', await gate(`insert into venue_sessions(venue_id, title, kind, access, status, verified_at) values ($1, '直插', 'social', 'drop_in', 'active', current_date)`, [V1]) !== 'ok');
  await q(`delete from venue_sessions where id=$1`, [nil]);

  r = await list(anon);
  T('上线后：今天的列表里有它，带球场、时间、新鲜度', r.ok && r.r.items.length === 1 && r.r.items[0].no === SOC.no && r.r.items[0].start === '18:00' && r.r.items[0].fresh === 'fresh' && r.r.items[0].venue.name === 'East Burwood TC', r.r);
  const bv = async () => (await list(anon)).r.items[0].venue;
  let vb = await bv(); T('球场简要带场地：材质有、片数没填 = null、灯光默认 false', JSON.stringify(vb.surfaces) === '["hard"]' && vb.courts === null && vb.lights === false, vb);
  await q(`update venues set surfaces='{clay,hard}', courts=6, lights=true where id=$1`, [V1]);
  vb = await bv(); T('球场简要带场地：填了就带出来', JSON.stringify(vb.surfaces) === '["clay","hard"]' && vb.courts === 6 && vb.lights === true, vb);
  r = await list(anon, { days: 7 }); T('一周：7 次', r.ok && r.r.items.length === 7, r.r?.items?.length);
  r = await list(anon, { lat: -37.85, lng: 145.15, km: 5 }); T('按距离：5 公里内有、带公里数', r.ok && r.r.items.length === 1 && r.r.items[0].km === 0, r.r);
  r = await list(anon, { lat: -38.5, lng: 146.5, km: 5 }); T('按距离：太远就没有', r.ok && r.r.items.length === 0);
  r = await list(anon, { audience: 'women' }); T('按人群：audience = all 的也算', r.ok && r.r.items.length === 1);
  r = await list(anon, { access: ['members'] }); T('按参加方式过滤', r.ok && r.r.items.length === 0);
  T('参数不对被拦', err(await list(anon, { days: 30 }), 'invalid', 'days') && err(await list(anon, { date: 'tomorrow' }), 'invalid', 'date')
    && err(await list(anon, { lat: -37.8 }), 'invalid', 'location') && err(await list(anon, { access: ['x'] }), 'invalid', 'access') && err(await list(anon, { city: 'xx' }), 'not_found', 'city'));
  r = await anon(`select api_social_get($1) as r`, [SOC.no]);
  T('打开一场：时间规则、接下来几次、球场档案', r.ok && r.r.session.times.length === 1 && r.r.session.next.length === 4 && r.r.venue_social.contact_email === 'secretary@ebtc.example.org' && !('note' in r.r.session), r.r);
  r = await anon(`select api_venue_social($1) as r`, [V1]);
  T('球场页：档案 + 对外的活动（不含草稿）', r.ok && r.r.social_state === 'has_open' && r.r.sessions.length === 1 && r.r.sessions[0].no === SOC.no, r.r);
  r = await vw(`select admin_social_venue($1) as r`, [V1]);
  T('后台看球场：含草稿、来源（官网自动登记）、内部字段', r.ok && r.r.sessions.length === 2 && r.r.sources.length === 3 && 'note' in r.r.sessions[0], r.r);

  // ---- 补充 / 纠错 ----
  const sug = (f, x) => f(`select api_venue_suggest($1::jsonb) as r`, [JSON.stringify(x)]);
  const SU = (x) => ({ venue_id: V1, target: 'session', op: 'update', session_no: SOC.no, ...x });
  T('没登录不能提交', err(await sug(anon, SU({ changes: { fee_visitor: 12 } })), 'login_required'));
  T('新号不能提交', err(await sug(n, SU({ changes: { fee_visitor: 12 } })), 'venue_new_account'));
  T('不认识的字段被拦', err(await sug(a, SU({ changes: { status: 'ended' } })), 'invalid', 'status'));
  T('字段类型不对被拦', err(await sug(a, SU({ changes: { fee_visitor: 'abc' } })), 'invalid', 'changes'));
  T('网址必须 https', err(await sug(a, SU({ changes: { join_url: 'http://x.org' } })), 'invalid', 'join_url'));
  T('文字带链接被拦', err(await sug(a, SU({ changes: { how_to_join: '去 www.x.com 报名' } })), 'message_link'));
  T('球场：手机号不收', err(await sug(a, { venue_id: V1, target: 'venue', changes: { contact_phone: '+61 412 345 678' } }), 'invalid', 'contact_phone'));
  T('时间格式不对被拦', err(await sug(a, SU({ changes: { times: [{ repeat: 'weekly', dow: [2], start: '7pm' }] } })), 'invalid', 'times'));
  T('草稿不能被提交修改（对外看不到）', err(await sug(a, SU({ session_no: LAD.no, changes: { fee_visitor: 3 } })), 'not_found', 'session'));
  T('报不办了不能带改动', err(await sug(a, SU({ op: 'flag', changes: { fee_visitor: 1 } })), 'invalid', 'changes'));
  T('球场不能 create', err(await sug(a, { venue_id: V1, target: 'venue', op: 'create', changes: { website_url: 'https://x.org' } }), 'invalid', 'op'));
  r = await sug(a, SU({ changes: { fee_visitor: 12, times: [{ repeat: 'weekly', dow: [2, 4], start: '19:00', end: '21:00' }] }, evidence: { kind: 'club_site', url: 'https://ebtc.example.org/social' } }));
  T('提交改价钱和时间：待审核', r.ok && r.r.status === 'pending', r);
  const g1 = await one(`select * from venue_suggestions where id=$1`, [r.r.id]);
  T('队列里记了旧值、新值、提交时的版本', g1.changes.fee_visitor.old === 10 && g1.changes.fee_visitor.new === 12 && g1.base_rev === s1.rev && g1.origin === 'user' && g1.target_id === SOC.id, g1);
  T('提交后活动本身没变', +(await one(`select fee_visitor from venue_sessions where id=$1`, [SOC.id])).fee_visitor === 10);
  r = await sug(b, SU({ changes: { bring: '自带球拍' } })); const g2 = r.r.id;
  r = await sug(b, { venue_id: V1, target: 'venue', changes: { parking_note: '周末停车难', contact_phone: '03 9888 1234' } }); const g3 = r.r.id;
  T('球场档案也能提交（座机可以）', r.ok, r);
  r = await sug(b, SU({ op: 'flag', evidence: { note: '上周去没人' } })); const g4 = r.r.id;
  T('报信息不对 / 不办了', r.ok, r);

  // ---- 后台审核 ----
  const queue = (f, st = 'pending') => f(`select admin_social_queue($1) as r`, [st]);
  const review = (f, id, act, x = {}) => f(`select admin_social_review($1, $2, $3::jsonb) as r`, [id, act, JSON.stringify(x)]);
  r = await queue(vw); T('只读管理员能看队列：4 条、带提交人', r.ok && r.r.length === 4 && r.r[0].user.nickname && r.r[0].session.no === SOC.no, r);
  T('只读管理员不能审核', !(await review(vw, g1.id, 'apply')).ok);
  r = await review(op, g2, 'apply');
  T('通过一条：活动版本 +1', r.ok && r.r.rev === s1.rev + 1, r);
  T('另一条的提交版本过时：要人看', err(await review(op, g1.id, 'apply'), 'venue_stale', String(s1.rev + 1)));
  T('过时的队列项标了 stale', (await queue(op)).r.find(x => x.id === g1.id).stale === true);
  r = await review(op, g1.id, 'apply', { force: true });
  const s2 = await one(`select fee_visitor, bring, rev from venue_sessions where id=$1`, [SOC.id]);
  T('确认后强制通过：价钱、时间改了，之前那条的改动还在', r.ok && +s2.fee_visitor === 12 && s2.bring === '自带球拍' && s2.rev === s1.rev + 2, s2);
  T('时间规则整体换成新的', JSON.stringify((await q(`select dow from venue_session_times t join venue_sessions s on s.id=t.session_id where s.id=$1`, [SOC.id])).rows.map(x => x.dow)) === '[[2,4]]');
  T('已处理的不能再处理', err(await review(op, g1.id, 'apply'), 'state_changed'));
  r = await review(op, g1.id, 'revert');
  const s3 = await one(`select fee_visitor, rev from venue_sessions where id=$1`, [SOC.id]);
  T('撤回：价钱、时间回到旧值', r.ok && r.r.status === 'reverted' && +s3.fee_visitor === 10
    && JSON.stringify((await q(`select dow from venue_session_times where session_id=$1`, [SOC.id])).rows.map(x => x.dow)) === '[[1,2,3,4,5,6,7]]', s3);
  T('撤回后不能再撤', err(await review(op, g1.id, 'revert'), 'state_changed'));
  T('之后又改过的不能撤（版本对不上）', err(await review(op, g2, 'revert'), 'venue_stale'));
  r = await review(op, g3, 'apply');
  T('通过球场档案修改', r.ok && (await one(`select parking_note, contact_phone, website_url from venues where id=$1`, [V1])).parking_note === '周末停车难', r);
  r = await review(op, g4, 'apply');
  T('通过「信息不对」：活动排进今天核对', r.ok && (await one(`select next_check_at <= mel_today() x from venue_sessions where id=$1`, [SOC.id])).x, r);
  r = await sug(a, { venue_id: V1, target: 'session', op: 'create', changes: { title: 'Friday Night Doubles', kind: 'social', access: 'drop_in', visitors: 'yes', times: [{ repeat: 'weekly', dow: [5], start: '19:30' }] } });
  const g5 = r.r?.id; r = await review(op, g5, 'apply');
  T('新增活动通过 = 新草稿（还要核对才上线）', r.ok && r.r.session_no > 0 && (await one(`select status from venue_sessions where no=$1`, [r.r.session_no])).status === 'draft', r);
  r = await sug(a, SU({ changes: { fee_visitor: 11 } })); r = await review(op, r.r.id, 'reject', { reason: 'nope' });
  T('驳回原因只收词表', err(r, 'invalid', 'reason'));
  T('驳回 / 标重复', (await review(op, (await queue(op)).r[0].id, 'reject', { reason: 'wrong' })).ok && (await queue(op, 'rejected')).r.length === 1);
  r = await sug(b, SU({ changes: { fee_visitor: -5 } }));
  T('通过时表约束挡住坏值', r.ok && err(await review(op, r.r.id, 'apply', { force: true }), 'invalid', 'changes'), r);

  // ---- 限频 ----
  await q(`delete from rate_hits`);
  for (let i = 0; i < 3; i++) await sug(b, SU({ changes: { bring: '球拍' + i } }));
  T('同一场活动 30 天 3 条', err(await sug(b, SU({ changes: { bring: '再一次' } })), 'venue_suggest_limit'));
  for (let i = 0; i < 2; i++) await sug(b, { venue_id: V1, target: 'venue', changes: { parking_note: '停车' + i } });
  T('每天 5 条', err(await sug(b, { venue_id: V2, target: 'venue', changes: { parking_note: '停车' } }), 'venue_suggest_limit'));
  for (let i = 0; i < 10; i++) await sug(a, SU({ op: 'flag' }));
  T('报不办了每天 10 次', err(await sug(a, SU({ op: 'flag' })), 'venue_flag_limit'));

  // ---- 导入碰到已上线的：变成待审核修改，不直接改 ----
  r = await imp({ venue_id: V1, sessions: [{ title: 'Social Tennis', kind: 'social', fee_visitor: 15, times: ALLDAYS }] });
  T('已上线的不覆盖，生成 1 条 import 待审核', r.ok && r.r.suggested === 1 && +(await one(`select fee_visitor from venue_sessions where id=$1`, [SOC.id])).fee_visitor === 10, r);
  r = await imp({ venue_id: V1, sessions: [{ title: 'Social Tennis', kind: 'social', fee_visitor: 15, times: ALLDAYS }] });
  T('重跑：import 待审核只留一条，时间规则一样的不算改动', r.ok && +(await one(`select count(*) n from venue_suggestions where origin='import' and status='pending'`)).n === 1
    && !('times' in (await one(`select changes from venue_suggestions where origin='import' and status='pending'`)).changes), r);
  T('球场结论：会员制等人工结论不被活动改写', (await one(`select social_state from venues where id=$1`, [V3])).social_state === 'members_only');

  // ---- 开关 ----
  await q(`insert into app_switches(key, is_on) values ('off_social_write', true) on conflict (key) do update set is_on = true`);
  T('off_social_write：不能写、还能看', err(await sug(a, { venue_id: V2, target: 'venue', changes: { parking_note: 'x' } }), 'social_off') && (await list(anon)).ok);
  await q(`insert into app_switches(key, is_on) values ('off_social', true) on conflict (key) do update set is_on = true`);
  T('off_social：读也停', err(await list(anon), 'social_off') && err(await anon(`select api_social_get($1) as r`, [SOC.no]), 'social_off') && err(await anon(`select api_venue_social($1) as r`, [V1]), 'social_off'));

  // ---- 函数权限 ----
  const priv = async (role, fn) => (await one(`select has_function_privilege($1, $2, 'execute') b`, [role, fn])).b;
  T('前台函数：nbq_user 能调，后台 / 公开角色不能', await priv('nbq_user', 'api_venue_suggest(jsonb)') && await priv('nbq_user', 'api_social_list(jsonb)') && !(await priv('nbq_admin', 'api_venue_suggest(jsonb)')) && !(await priv('anon', 'api_social_list(jsonb)')));
  T('内部函数只给服务角色', !(await priv('nbq_user', 'venue_session_write(uuid, uuid, jsonb)')) && !(await priv('nbq_admin', 'venue_social_write(uuid, jsonb)')) && !(await priv('nbq_user', 'venue_social_sync(uuid)')));
  T('审核函数只给 nbq_admin', await priv('nbq_admin', 'admin_social_review(uuid, text, jsonb)') && !(await priv('nbq_viewer', 'admin_social_review(uuid, text, jsonb)')) && await priv('nbq_viewer', 'admin_social_queue(text, uuid, integer)') && !(await priv('nbq_user', 'admin_social_queue(text, uuid, integer)')));
  T('导入只给服务角色', await priv('nbq_service', 'svc_social_import(jsonb)') && !(await priv('nbq_admin', 'svc_social_import(jsonb)')));
  // 版本保护（#1621 第 2 条）
  const vr = (no, st, rev, force = false) => op(`select admin_social_verify($1, $2, null, $3, $4) as r`, [no, st, rev, force]);
  const { rev: rv, status: cur } = await one(`select rev, status from venue_sessions where id=$1`, [SOC.id]);
  T('版本对不上 → venue_stale（带当前版本），不改', err(await vr(SOC.no, 'ended', rv - 1), 'venue_stale', String(rv)) && (await one(`select status from venue_sessions where id=$1`, [SOC.id])).status === cur);
  T('带 force 照改', (await vr(SOC.no, 'paused', rv - 1, true)).ok);
  T('版本对得上直接改', (await vr(SOC.no, 'paused', rv + 1)).ok);
  T('版本对得上也照样过发布闸门（没来源不能上线）', await (async () => { const { rev } = await one(`select rev from venue_sessions where id=$1`, [SOC.id]); const sid = (await one(`select source_id from venue_sessions where id=$1`, [SOC.id])).source_id;
    await q(`update venue_sessions set source_id = null where id=$1`, [SOC.id]); const r = await vr(SOC.no, 'active', rev); await q(`update venue_sessions set source_id = $2 where id=$1`, [SOC.id, sid]); return err(r, 'invalid', 'source') })());
  T('程序读原页函数只给 nbq_admin', await one(`select has_function_privilege('nbq_admin', 'admin_social_verify_read(bigint,text,date,int,boolean)', 'execute') a, has_function_privilege('nbq_user', 'admin_social_verify_read(bigint,text,date,int,boolean)', 'execute') u, has_function_privilege('nbq_viewer', 'admin_social_verify_read(bigint,text,date,int,boolean)', 'execute') v`).then(x => x.a && !x.u && !x.v));
  T('旧三参还在、五参六参另立（先加后删）', +(await one(`select count(*) n from pg_proc where proname='admin_social_verify'`)).n === 3);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { if (pool) await pool.end(); c.stop() }
console.log(`venue_social: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
