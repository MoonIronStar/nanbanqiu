// watch_wall*.mjs 共用：起库、假登录、直接调 handleApi。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
export async function setup(extra = {}) {
  const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
  const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
  let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
  const c = startCluster(); c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const sign = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const deps = { verify, switchesTtlMs: 0, ...extra, db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const r = await handleApi(new Request('https://x.test' + p, { method, headers: { ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j, h: r.headers } };
  const AUTH = { a: 'a1111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', b: 'b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb', d: 'd4444444-dddd-4ddd-8ddd-dddddddddddd' }, ids = {};
  let n = 11;
  for (const k of Object.keys(AUTH)) ids[k] = (await admin.query(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at, created_at) values ($1,$2,$3,5, now(), now() - interval '3 days') returning id`, [AUTH[k], '+614000000' + n++, '用户' + k])).rows[0].id;
  await admin.query(`insert into watch_content(event_id, version, doc, note) values ('ao27', 1, $1, 't')`, [{ event: { id: 'ao27' }, players: [{ key: 'sinner' }], sessions: [{ key: '2027-01-17:n' }] }]);
  return { T, call, admin, c, loadSchema, path: DIR, deps,   // deps：测缓存时要数查了几次库
    token: async k => ({ tok: await sign(AUTH[k]), uid: ids[k], auth: AUTH[k] }),
    sw: (key, on) => admin.query(`insert into app_switches(key, is_on) values ($1,$2) on conflict (key) do update set is_on = excluded.is_on`, [key, on]),
    done: async name => { try { await admin.end() } catch (_) { } c.stop(); console.log(`${name}: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0) } };
}
