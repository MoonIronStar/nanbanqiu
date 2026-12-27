// 球场 social 活动 · HTTP 层（ADR 0034，S2b）：GET /api/social、GET /api/social/:no、GET /api/venues/:id/social、POST /api/venues/suggest
//   经 server/api/handler.mjs 连真实数据库：没登录能读、查询参数类型检查、草稿不出来、错误码 → HTTP 状态、幂等、限频、远程熄灭
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const connect = async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl };
  const deps = { verify, db: makeDb(connect) };
  const call = async (method, p, tok, body, hdr = {}) => { const init = { method, headers: { ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...hdr } };
    if (body !== undefined) { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json' }
    const r = await handleApi(new Request('https://x.test' + p, init), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };

  const AO = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', AN = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await admin.query(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at, created_at) values ($1,'+61400000001','老号',5, now(), now() - interval '3 days'), ($2,'+61400000002','新号',5, now(), now())`, [AO, AN]);
  const tO = await token(AO), tN = await token(AN);
  const V = (await admin.query(`insert into venues(name, short_name, suburb, location, status, city) values ('Social Test TC','Social TC','Glen Iris', st_setsrid(st_makepoint(145.05, -37.86), 4326)::geography, 'active', 'melb') returning id`)).rows[0].id;
  const src = (await admin.query(`insert into venue_sources(venue_id, kind) values ($1, 'phone') returning id`, [V])).rows[0].id;
  // 先建草稿、挂来源和时间，再上线（库里的发布闸门 20270174 不许直接插一条没来源的「上线」）
  const mkS = async (title, status) => { const r = (await admin.query(`insert into venue_sessions(venue_id, title, kind, access, visitors, source_id) values ($1, $2, 'social', 'drop_in', 'yes', $3) returning id, no`, [V, title, src])).rows[0];
    await admin.query(`insert into venue_session_times(session_id, repeat, dow, start_time, end_time) values ($1, 'weekly', '{1,2,3,4,5,6,7}', '19:00', '21:00')`, [r.id]);
    if (status === 'active') await admin.query(`update venue_sessions set status = 'active', verified_at = current_date where id = $1`, [r.id]);
    return { id: r.id, no: +r.no } };
  const ON = await mkS('Every Night Social', 'active'), DR = await mkS('Draft Social', 'draft');

  // ---- 读：没登录也能看 ----
  let r = await call('GET', '/api/social');
  T('GET /api/social 没登录 200', r.s === 200, r);
  T('列表里有上线的活动、没有草稿', (r.j?.items || []).some(i => i.no === ON.no) && !(r.j?.items || []).some(i => i.no === DR.no), r.j);
  r = await call('GET', '/api/social?days=7&lat=-37.86&lng=145.05&km=5&access=drop_in,weekly_signup&audience=women&all=1');
  T('完整参数 200', r.s === 200, r);
  T('days 不是数字 422 invalid', (r = await call('GET', '/api/social?days=abc')).s === 422 && r.j?.error === 'invalid', r);
  T('all 不是 1 / 0 / true / false 422', (r = await call('GET', '/api/social?all=maybe')).s === 422, r);
  T('days 超范围由数据库判 422', (r = await call('GET', '/api/social?days=30')).s === 422, r);
  T('access 不在词表 422', (r = await call('GET', '/api/social?access=members_only_party')).s === 422, r);
  r = await call('GET', `/api/social/${ON.no}`);
  T('GET /api/social/:no 上线的 200', r.s === 200 && JSON.stringify(r.j).includes('Every Night Social'), r);
  T('草稿 404', (await call('GET', `/api/social/${DR.no}`)).s === 404);
  T('编号不是数字 404', (await call('GET', '/api/social/abc')).s === 404);
  r = await call('GET', `/api/venues/${V}/social`);
  T('GET /api/venues/:id/social 200，只带对外的活动', r.s === 200 && JSON.stringify(r.j).includes('Every Night Social') && !JSON.stringify(r.j).includes('Draft Social'), r);
  T('球场 id 不对 404', (await call('GET', '/api/venues/nope/social')).s === 404);
  T('球场不存在 404', (await call('GET', '/api/venues/00000000-0000-4000-8000-000000000000/social')).s === 404);

  // ---- 写：补充 / 纠错 ----
  const sug = (tok, changes, hdr) => call('POST', '/api/venues/suggest', tok, { venue_id: V, changes, evidence: { kind: 'club_site', url: 'https://example.org/social' }, junk: 1 }, hdr);
  T('没登录 401', (await sug(null, { parking_note: '后面有停车场' })).s === 401);
  T('新号 403 venue_new_account', (r = await sug(tN, { parking_note: '后面有停车场' })).s === 403 && r.j?.error === 'venue_new_account', r);
  r = await sug(tO, { parking_note: '后面有停车场' }, { 'Idempotency-Key': 'social-key-0000000001' });
  T('老号提交 200 pending', r.s === 200 && r.j?.status === 'pending', r);
  const r2 = await sug(tO, { parking_note: '后面有停车场' }, { 'Idempotency-Key': 'social-key-0000000001' });
  T('同一个 Idempotency-Key 重发拿到同一条', r2.s === 200 && r2.j?.id === r.j?.id, [r.j, r2.j]);
  T('多余字段不传给数据库（junk 不影响）', +(await admin.query(`select count(*) n from venue_suggestions where venue_id = $1 and origin = 'user'`, [V])).rows[0].n === 1);
  T('个人手机 422 invalid', (r = await sug(tO, { contact_phone: '0412 345 678' })).s === 422 && r.j?.error === 'invalid', r);
  T('文字带链接 422 message_link', (r = await sug(tO, { parking_note: '看 www.example.com' })).s === 422 && r.j?.error === 'message_link', r);
  T('同一球场 30 天第 2、3 条 200', (await sug(tO, { transport_note: '火车站走路 5 分钟' })).s === 200 && (await sug(tO, { social_state: 'has_open' })).s === 200);
  T('同一球场 30 天第 4 条 429 venue_suggest_limit', (r = await sug(tO, { parking_note: '路边' })).s === 429 && r.j?.error === 'venue_suggest_limit', r);

  // ---- 远程熄灭 ----
  await admin.query(`insert into app_switches(key, is_on) values ('off_social', true) on conflict (key) do update set is_on = true`);
  T('off_social 开着：读 403 social_off', (r = await call('GET', '/api/social')).s === 403 && r.j?.error === 'social_off', r);
  await admin.query(`update app_switches set is_on = false where key = 'off_social'`);
  await admin.query(`insert into app_switches(key, is_on) values ('off_social_write', true) on conflict (key) do update set is_on = true`);
  T('off_social_write 开着：读照常', (await call('GET', '/api/social')).s === 200);
  T('off_social_write 开着：写 403 social_off', (r = await sug(tO, { parking_note: '后面' })).s === 403 && r.j?.error === 'social_off', r);
} catch (e) { T('运行', false, e.stack) }
finally { if (admin) await admin.end(); c.stop() }
console.log(`venue_social_http: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
