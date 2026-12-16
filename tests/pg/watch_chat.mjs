// 一月看球 #25（#1006，ADR 0028）：搭子组聊天 + 通知（加入 / 新消息 / 取消 / 下架 / 退组后）。走真实 handleApi，过时与文字走 rules.mjs。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { staleReason, pushText } = await import(path.join(DIR, 'server/notify/rules.mjs'));
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261219_watch_chat.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const deps = { verify, switchesTtlMs: 0, db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const r = await handleApi(new Request('https://x.test' + p, { method, headers: { ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };
  const AU = {}; const tok = {}; const uid = {};
  for (const [i, k] of ['a', 'b', 'c', 'd', 'e', 'f', 'g'].entries()) { const h = k === 'g' ? '9' : k; AU[k] = `${h.repeat(8)}-${h.repeat(4)}-4${h.repeat(3)}-8${h.repeat(3)}-${h.repeat(12)}`;
    uid[k] = (await admin.query(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at) values ($1,$2,$3,5, now()) returning id`, [AU[k], '+6140000010' + i, '用户' + k])).rows[0].id; tok[k] = await token(AU[k]) }
  const sw = (key, on) => admin.query(`insert into app_switches(key, is_on) values ($1,$2) on conflict (key) do update set is_on = excluded.is_on`, [key, on]);
  await admin.query(`insert into watch_content(event_id, version, doc, note) values ('ao27', 1, $1, 't')`, [{ event: { id: 'ao27' }, players: [{ key: 'sinner' }], sessions: [{ key: '2099-01-17:n' }, { key: '2020-01-17:n' }] }]);
  // 约看帖直接写库（发起约看的接口在 #26 之前不开放）：发起人入组为 is_host
  const meet = async (host, { cap = null, session = '2099-01-17:n' } = {}) => {
    const id = (await admin.query(`insert into sb_posts(user_id, city, body, forever, scene) values ($1,'melb','约看',true,'ao27') returning id`, [uid[host]])).rows[0].id;
    await admin.query(`insert into watch_post(post_id, event_id, session_key, meet_at, meet_place, capacity) values ($1,'ao27',$2,'17:30','Garden Square',$3)`, [id, session, cap]);
    await admin.query(`insert into watch_member(post_id, user_id, is_host) values ($1,$2,true)`, [id, uid[host]]); return id };
  const act = (a, id, t, body) => call('POST', `/api/watch/posts/${id}/${a}`, t, body || {});
  const mem = async id => (await admin.query(`select u.nickname n, m.left_at is null as in_group, m.removed from watch_member m join users u on u.id = m.user_id where post_id = $1 order by u.nickname`, [id])).rows;

  const notes = async (k, kind) => (await admin.query(`select * from notifications where user_id = $1 and kind::text = $2 order by id`, [uid[k], kind])).rows;
  const P = await meet('a');
  await act('join', P, tok.b, { hello: ' 一起看！ ' }); await act('join', P, tok.b);
  const th = (await admin.query(`select thread_id t from watch_post where post_id = $1`, [P])).rows[0].t;
  const read = k => call('GET', `/api/threads/${th}/messages`, tok[k]), send = (k, body) => call('POST', `/api/threads/${th}/messages`, tok[k], { body });
  let r = await read('a'); T('首次加入建线程，招呼是第一条组消息（去空格，重复加入不重写）', r.s === 200 && r.j.messages.map(m => m.body).join() === '一起看！', r);
  T('发起人收到 1 条 watch_join', (await notes('a', 'watch_join')).length === 1);
  await act('leave', P, tok.b); await act('join', P, tok.b);
  T('退出再加入：未读的 watch_join 不重复', (await notes('a', 'watch_join')).length === 1);
  await act('join', P, tok.d);
  T('组员能发，其他组员收到 chat 通知', (await send('d', '几点到')).s === 200 && (await notes('b', 'chat')).length === 1 && (await notes('a', 'chat')).length === 1);
  T('组外人读到空、发不了', (await read('e')).j.messages.length === 0 && (await send('e', 'hi')).s === 403);
  const list = async (k, q = '') => (await call('GET', '/api/threads' + q, tok[k])).j.threads.filter(x => x.id === th);
  T('会话列表默认不下发 watch', (await list('a')).length === 0);
  T('?watch=1 下发并带 post_id', (await list('a', '?watch=1'))[0]?.post_id === P);
  await act('remove', P, tok.a, { user: uid.d });
  T('被移出：立即读不到、发不了', (await read('d')).j.messages.length === 0 && (await send('d', 'x')).s === 403);
  await sw('off_ao_meet', true);
  T('off_ao_meet：发 403 watch_off、读为空', (await send('b', 'x')).j?.error === 'watch_off' && (await read('b')).j.messages.length === 0);
  await sw('off_ao_meet', false);
  await act('cancel', P, tok.a); await act('cancel', P, tok.a);
  T('取消：组里一条系统话，历史可读、不能再发', (await read('b')).j.messages.filter(m => m.body === '这个约看取消了').length === 1 && (await send('b', 'x')).j?.error === 'chat_closed');
  const Q = await meet('a'); await act('join', Q, tok.b);
  await admin.query(`update sb_posts set deleted_at = now() where id = $1`, [Q]);
  T('删帖：组里发取消', (await admin.query(`select 1 from messages m join watch_post w on w.thread_id = m.thread_id where w.post_id = $1 and m.body = '这个约看取消了'`, [Q])).rowCount === 1);
  T('删帖：?watch=1 列表里消失', !(await call('GET', '/api/threads?watch=1', tok.b)).j.threads.some(x => x.post_id === Q));
  const R = await meet('a', { session: '2020-01-17:n' }); const t2 = (await admin.query(`insert into threads(kind) values ('watch') returning id`)).rows[0].id;
  await admin.query(`update watch_post set thread_id = $1 where post_id = $2`, [t2, R]);
  T('场次结束 48 小时后只读', (await call('POST', `/api/threads/${t2}/messages`, tok.a, { body: 'x' })).j?.error === 'chat_closed');
  T('退组后不推（聊天 / watch_join）', staleReason({ kind: 'chat' }, { chat: { kind: 'watch', left: true } }, Date.now()) === 'left_group' && staleReason({ kind: 'watch_join', created_at: new Date() }, { joinerLeft: true }, Date.now()) === 'left_group');
  T('推送文字区分约看组', pushText({ kind: 'chat' }, { chat: { kind: 'watch' } }).title === '约看搭子组有新消息');
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await admin?.end() } catch (_) { } c.stop();
console.log(`watch_chat: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
