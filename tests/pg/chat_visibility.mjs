// 球局群聊可见范围（#1616，迁移 20261222_chat_visibility）：新成员只看自己最近一次通过之后的消息，发起人看全部，成员变化写系统行。
// 场景是线上真事：Han 发起 → Lauren 通过 → Han 发消息 → Lauren 退出 → Tim 通过。Tim 不该看到上午那条；退出再加入同理。
// 走真实 handleApi 读（会话列表 / 消息），函数调用走 nbq_user 身份（行级策略生效）。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261222_chat_visibility.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const deps = { verify, switchesTtlMs: 0, db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const r = await handleApi(new Request('https://x.test' + p, { method, headers: { ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };
  // 函数调用：每次一个事务（approved_at 各不相同），nbq_user 身份
  const fn = async (uid, sql, params) => { const cl = await admin.connect();
    try { await cl.query('begin'); await cl.query('set local role nbq_user'); await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]); const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, v: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  const ids = {}, tok = {};
  for (const [i, k] of ['han', 'lauren', 'tim', 'zoe'].entries()) { const h = String(i + 1), auth = `${h.repeat(8)}-${h.repeat(4)}-4${h.repeat(3)}-8${h.repeat(3)}-${h.repeat(12)}`;
    ids[k] = (await admin.query(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at) values ($1,$2,$3,5, now()) returning id`, [auth, '+6140000020' + i, k]));
    ids[k] = ids[k].rows[0].id; tok[k] = await token(auth) }
  await admin.query(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  const venue = (await admin.query(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status) values ('Brighton TC','Brighton TC','Brighton','3186','POINT(145 -37.9)','{hard}','active') returning id`)).rows[0].id;
  const G = (await admin.query(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max) values ('cv',$1,$2,now()+interval '3 days',90,'doubles',4,3,7) returning id`, [ids.han, venue])).rows[0].id;
  const apply = async k => { const r = await fn(ids[k], `select api_apply($1)`, [G]); if (!r.ok) throw new Error('apply ' + k + ' ' + r.err) };
  const approve = async k => { const r = await fn(ids.han, `select api_approve($1,$2)`, [G, ids[k]]); if (!r.ok) throw new Error('approve ' + k + ' ' + r.err) };
  const pause = () => new Promise(r => setTimeout(r, 15));
  const TH = async () => (await admin.query(`select id from threads where kind = 'game' and game_id = $1`, [G])).rows[0]?.id;
  const read = (k, sys = true) => call('GET', `/api/threads/${TH_ID}/messages${sys ? '?sys=1' : ''}`, tok[k]);
  const lines = r => r.j.messages.map(m => m.sys_kind ? `${m.sys_kind}:${Object.keys(ids).find(n => ids[n] === m.sys_user)}` : m.body);
  let TH_ID;

  await apply('lauren'); T('申请待确认时还没有聊天室', !(await TH()));
  await pause(); await approve('lauren'); TH_ID = await TH(); T('通过时聊天室自动建好', !!TH_ID);
  await pause(); let r = await fn(ids.han, `select api_message_send($1,'明天九点见')`, [TH_ID]); T('发起人发消息', r.ok, r);
  await pause(); r = await fn(ids.lauren, `select api_leave($1)`, [G]); T('Lauren 退出', r.ok, r);
  await apply('tim'); await pause(); await approve('tim');
  T('发起人看全部：通过 / 消息 / 退出 / 通过', lines(await read('han')).join() === 'join:lauren,明天九点见,leave:lauren,join:tim', lines(await read('han')));
  T('Tim 只看到自己通过之后的：只有自己加入那一行', lines(await read('tim')).join() === 'join:tim', lines(await read('tim')));
  T('Lauren 退出后读不到任何东西', (await read('lauren')).j.messages.length === 0);
  T('不在局里的人读不到', (await read('zoe')).j.messages.length === 0);
  T('不带 sys=1（旧前台）：没有系统行，Tim 为空、发起人只有那一条', (await read('tim', false)).j.messages.length === 0 && lines(await read('han', false)).join() === '明天九点见');
  await pause(); r = await fn(ids.tim, `select api_message_send($1,'我周六可以')`, [TH_ID]); T('Tim 发消息', r.ok, r);
  T('Tim 之后的消息 Tim 看得到', lines(await read('tim')).join() === 'join:tim,我周六可以');
  // 导出我的数据（#1625）：和聊天界面一致，通过之前的消息不导出
  const exp = async k => { const x = await fn(ids[k], `select api_export_me()`); return x.ok ? x.v.messages.map(m => m.body).join() : x };
  T('导出：Tim 只含通过之后的消息，没有上午那条', await exp('tim') === '我周六可以', await exp('tim'));
  T('导出：发起人含全部真消息', await exp('han') === '明天九点见,我周六可以', await exp('han'));
  // 退出再加入：只看重新通过之后的，之前那一轮的消息不补给她
  await apply('lauren'); await pause(); await approve('lauren');
  T('Lauren 重新通过：看不到 Tim 的消息和自己上一轮的行，只有新的加入行', lines(await read('lauren')).join() === 'join:lauren', lines(await read('lauren')));
  T('发起人仍看全部（共 6 行）', (await read('han')).j.messages.length === 6, lines(await read('han')));
  // 会话列表：系统行不当最后一句、不算未读
  const list = async k => (await call('GET', '/api/threads', tok[k])).j.threads.find(t => t.id === TH_ID);
  T('列表最后一句是真消息，不是系统行', (await list('han')).last_body === '我周六可以', await list('han'));
  T('Tim 的最后一句也是他看得到的真消息', (await list('tim')).last_body === '我周六可以');
  T('只有系统行时：Lauren 的列表没有最后一句、不算未读', (await list('lauren')).last_body == null && (await list('lauren')).unread === false, await list('lauren'));
  // 约束：系统行必须无发送人、有对象；普通消息必须有发送人
  r = await fn(ids.han, `insert into messages(thread_id, sender_id, body) values ($1, null, 'x')`, [TH_ID]); T('普通消息不能没有发送人', !r.ok);
  // 私信不受影响
  const [a, b] = [ids.han, ids.zoe].sort(); const dm = (await admin.query(`insert into threads(kind,user_a,user_b) values ('dm',$1,$2) returning id`, [a, b])).rows[0].id;
  await admin.query(`insert into messages(thread_id,sender_id,body,created_at) values ($1,$2,'很久以前',now()-interval '30 days')`, [dm, ids.han]);
  const dmr = await call('GET', `/api/threads/${dm}/messages`, tok.zoe); T('私信不按通过时间过滤', dmr.j.messages.length === 1, dmr);
} catch (e) { T('运行', false, e.stack || String(e)) }
finally { if (admin) await admin.end().catch(() => { }); c.stop() }
console.log(`chat_visibility: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
