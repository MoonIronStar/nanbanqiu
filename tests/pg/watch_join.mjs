// 一月看球 #24（#1006，ADR 0028）：约看加入 / 退出 / 移出 / 取消 + 满员并发 + 屏蔽 / 被移出 / 开关 / 限频。走真实 handleApi。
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
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261218_watch_join.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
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

  // 加入
  const P1 = await meet('a', { cap: 4 });
  let r = await act('join', P1, tok.b, { hello: '一起看！' }); T('加入 200，在组 2 人', r.s === 200 && r.j.joined && r.j.members === 2, r);
  r = await act('join', P1, tok.b); T('已在组再点：成功且人数不变（幂等）', r.s === 200 && r.j.members === 2, r);
  T('加入顺手补「我要去」', (await admin.query(`select 1 from watch_attend where user_id = $1 and session_key = '2099-01-17:n'`, [uid.b])).rowCount === 1);
  T('发起人本来就在组，再点也是成功', (await act('join', P1, tok.a)).s === 200);
  T('未登录 401', (await act('join', P1, null)).s === 401);
  T('id 格式不对 404/422', [404, 422].includes((await act('join', 'zzz', tok.b)).s));
  T('招呼超过 60 字 422', (await act('join', P1, tok.c, { hello: '啊'.repeat(61) })).s === 422);
  T('招呼带链接 422 message_link', (await act('join', P1, tok.c, { hello: 'www.abc.com' })).j?.error === 'message_link');
  T('招呼带转票词 422 watch_ticket_trade', (await act('join', P1, tok.c, { hello: '出票' })).j?.error === 'watch_ticket_trade');
  T('招呼不是字符串 422', (await act('join', P1, tok.c, { hello: 5 })).s === 422);
  const plain = (await admin.query(`insert into sb_posts(user_id, city, body, forever, scene) values ($1,'melb','普通看球帖',true,'ao27') returning id`, [uid.a])).rows[0].id;
  await admin.query(`insert into watch_post(post_id, event_id) values ($1,'ao27')`, [plain]);
  T('不是约看帖 404', (await act('join', plain, tok.b)).s === 404);

  // 退出 / 再加入 / 发起人不能退
  r = await act('leave', P1, tok.b); T('退出 200', r.s === 200 && r.j.joined === false, r);
  T('退出后不在组', (await mem(P1)).find(x => x.n === '用户b').in_group === false);
  T('重复退出幂等', (await act('leave', P1, tok.b)).s === 200);
  T('从没入过组的人退出也成功', (await act('leave', P1, tok.c)).s === 200);
  T('发起人退出 403 watch_cannot_join', (await act('leave', P1, tok.a)).j?.error === 'watch_cannot_join');
  r = await act('join', P1, tok.b); T('退出后再加入', r.s === 200 && r.j.members === 2, r);

  // 移出
  T('非发起人移出 403 not_host', (await act('remove', P1, tok.c, { user: uid.b })).j?.error === 'not_host');
  T('移出缺 user 422', (await act('remove', P1, tok.a, {})).s === 422);
  T('发起人移出自己 403', (await act('remove', P1, tok.a, { user: uid.a })).s === 403);
  T('移出从没入过组的人 404', (await act('remove', P1, tok.a, { user: uid.c })).s === 404);
  r = await act('remove', P1, tok.a, { user: uid.b }); T('发起人移出 200', r.s === 200, r);
  T('被移出：不在组且 removed', (await mem(P1)).find(x => x.n === '用户b').in_group === false && (await mem(P1)).find(x => x.n === '用户b').removed);
  T('被移出不能再加入 403 watch_cannot_join', (await act('join', P1, tok.b)).j?.error === 'watch_cannot_join');
  T('被移出的人再退出：成功', (await act('leave', P1, tok.b)).s === 200);

  // 屏蔽：与任一在组成员有屏蔽关系不能加入（双向）
  await admin.query(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [uid.c, uid.a]);
  T('与发起人互相屏蔽：404（帖子对他不可见）', (await act('join', P1, tok.c)).s === 404);
  const P2 = await meet('d'); await act('join', P2, tok.e);
  await admin.query(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [uid.e, uid.f]);
  T('与某个成员屏蔽：403 watch_cannot_join', (await act('join', P2, tok.f)).j?.error === 'watch_cannot_join');
  T('没有屏蔽关系的人能进', (await act('join', P2, tok.g)).s === 200);

  // 取消
  const P3 = await meet('a'); await act('join', P3, tok.b);
  T('非发起人取消 403 not_host', (await act('cancel', P3, tok.b)).j?.error === 'not_host');
  r = await act('cancel', P3, tok.a); T('发起人取消 200', r.s === 200 && r.j.cancelled, r);
  T('重复取消幂等', (await act('cancel', P3, tok.a)).s === 200);
  T('取消后加入 409 watch_meet_closed', (await act('join', P3, tok.d)).j?.error === 'watch_meet_closed');
  T('取消后成员行保留', (await mem(P3)).length === 2);
  T('取消后成员仍可退出', (await act('leave', P3, tok.b)).s === 200);

  // 场次已结束
  const P4 = await meet('a', { session: '2020-01-17:n' });
  T('场次已结束 409 watch_meet_closed', (await act('join', P4, tok.b)).j?.error === 'watch_meet_closed');

  // 满员 + 并发（容量 2 = 发起人 + 1 个名额，5 人同时抢）
  const P5 = await meet('a', { cap: 2 });
  const R5 = ['b', 'd', 'e', 'g'];   // c 与发起人 a 互相屏蔽、e 与 f 互相屏蔽：这几个人不参与抢名额
  const rs = await Promise.all(R5.map(k => act('join', P5, tok[k])));
  const okN = rs.filter(x => x.s === 200).length, full = rs.filter(x => x.j?.error === 'watch_meet_full').length;
  T('并发抢最后 1 个名额：只有 1 人成功', okN === 1 && full === 3, rs.map(x => x.s + ':' + x.j?.error));
  T('库里在组人数 = 2，没超员', (await mem(P5)).filter(x => x.in_group).length === 2);
  const inWho = rs.findIndex(x => x.s === 200), who = R5[inWho];
  T('满员时退出一人后，名额空出可再加入', (await act('leave', P5, tok[who])).s === 200 && (await act('join', P5, tok[R5.find(k => k !== who)])).s === 200);
  T('同一人并发连点两次加入：成功且只有一行', (await Promise.all([act('join', P1, tok.g), act('join', P1, tok.g)])).every(x => x.s === 200) && (await mem(P1)).filter(x => x.n === '用户g').length === 1);

  // 开关：off_ao_meet 服务端拦加入 / 移出 / 取消，退出不拦
  const P6 = await meet('a'); await act('join', P6, tok.b);
  await sw('off_ao_meet', true);
  T('off_ao_meet 开：加入 403 watch_off', (await act('join', P6, tok.c)).j?.error === 'watch_off');
  T('off_ao_meet 开：取消 403 watch_off', (await act('cancel', P6, tok.a)).j?.error === 'watch_off');
  T('off_ao_meet 开：退出仍可', (await act('leave', P6, tok.b)).s === 200);
  await sw('off_ao_meet', false); await sw('off_ao', true);
  T('off_ao 开：加入 403 watch_off', (await act('join', P6, tok.c)).j?.error === 'watch_off');
  await sw('off_ao', false);

  // 限频：加入每天 10 次（已在组再点不计）。g 已用掉 4 次（P1、P2、P5 可能、…）：先清计数再数
  await admin.query(`delete from rate_hits`);
  let nOk = 0, lastR; for (let i = 0; i < 12; i++) { const P = await meet('a'); lastR = await act('join', P, tok.g); if (lastR.s !== 200) break; nOk++ }
  T('加入每天 10 次，第 11 次 429 watch_join_limit', nOk === 10 && lastR.s === 429 && lastR.j.error === 'watch_join_limit', [nOk, lastR.s, lastR.j]);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await admin?.end() } catch (_) { } c.stop();
console.log(`watch_join: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
