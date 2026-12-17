// 一月看球 #13（#1006，ADR 0028）：发帖 / 读帖接口 + 场边读取过滤（看球帖不出现在场边 feed、mine）+ 开关服务端拦。走真实 handleApi。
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
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261217_watch_posts.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  const meet2 = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261221_watch_meet_create.sql')); T('发起约看迁移可以重复运行（旧迁移重跑后要再跑它）', !meet2.length, meet2.slice(0, 3));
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
  const AU = { a: 'a1111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', b: 'b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb' };
  for (const [k, ph] of [['a', '+61400000011'], ['b', '+61400000012']]) await admin.query(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at) values ($1,$2,$3,5, now())`, [AU[k], ph, '用户' + k]);
  const tA = await token(AU.a), tB = await token(AU.b);
  const sw = (key, on) => admin.query(`insert into app_switches(key, is_on) values ($1,$2) on conflict (key) do update set is_on = excluded.is_on`, [key, on]);
  await admin.query(`insert into watch_content(event_id, version, doc, note) values ('ao27', 1, $1, 't')`, [{ event: { id: 'ao27' }, players: [{ key: 'sinner' }], sessions: [{ key: '2027-01-17:n' }] }]);
  const post = (tok, body) => call('POST', '/api/watch/posts', tok, body);

  // 发帖
  let r = await post(tA, { text: '一起看辛纳夜场', player: 'sinner', session: '2027-01-17:n' }); T('发帖 200', r.s === 200 && r.j.id && r.j.player === 'sinner', r);
  const id1 = r.j.id;
  r = await post(tB, { text: '只是随便聊聊' }); T('不带球员 / 场次也行', r.s === 200, r); const id2 = r.j.id;
  T('未登录 401', (await post(null, { text: 'x' })).s === 401);
  T('空文字 422', (await post(tA, { text: '  ' })).s === 422);
  T('超过 60 字 422', (await post(tA, { text: '啊'.repeat(61) })).s === 422);
  T('正好 60 字 200', (await post(tB, { text: '啊'.repeat(60) })).s === 200);
  T('text 不是字符串 422', (await post(tA, { text: 5 })).s === 422);
  T('链接 422 message_link', (await post(tA, { text: '看 www.abc.com' })).j?.error === 'message_link');
  T('转票词 422 watch_ticket_trade', (await post(tA, { text: '出票 3 张' })).j?.error === 'watch_ticket_trade');
  T('未知球员 422 watch_bad_key', (await post(tA, { text: 'x', player: 'nobody' })).j?.error === 'watch_bad_key');
  T('未知场次 422 watch_bad_key', (await post(tA, { text: 'x', session: '2027-01-18:d' })).j?.error === 'watch_bad_key');
  // 发起约看：固定时间 / 地点、发起人入组
  const mt = { at: '17:45', place: 'Garden Square 入口', capacity: 4 }, meet = o => post(tA, { text: '约夜场', session: '2027-01-17:n', meet: { ...mt, ...o } });
  T('约看不带场次 422', (await post(tA, { text: 'x', meet: mt })).s === 422);
  T('手填时间 / 地点 / 人数 422', (await meet({ at: '17:30' })).s === 422 && (await meet({ place: '我家' })).s === 422 && (await meet({ capacity: 3 })).s === 422);
  r = await meet({}); T('发起约看 200', r.s === 200 && r.j.id, r);
  const mrow = (await admin.query(`select w.meet_at::text at, w.meet_place, w.capacity, t.kind, m.is_host from watch_post w join threads t on t.id=w.thread_id join watch_member m on m.post_id=w.post_id where w.post_id=$1`, [r.j.id])).rows;
  T('组线程 + 发起人在组', mrow.length === 1 && mrow[0].kind === 'watch' && mrow[0].is_host && mrow[0].at === '17:45:00' && mrow[0].capacity === 4, mrow);
  await sw('off_ao_meet', true); T('off_ao_meet 开：发起约看 403', (await meet({})).s === 403); await sw('off_ao_meet', false);
  // 注销 / 封禁退组、90 天清理
  const mid = r.j.id, st = (a, v) => admin.query(`update users set status=$2 where auth_id=$1`, [a, v]);
  const state = async () => (await admin.query(`select w.cancelled_at is not null c, count(m.*) filter (where m.left_at is null)::int n from watch_post w join watch_member m on m.post_id=w.post_id where w.post_id=$1 group by w.cancelled_at`, [mid])).rows[0];
  await call('POST', `/api/watch/posts/${mid}/join`, tB, {});
  r = await call('GET', '/api/watch/posts/' + mid, tB); let mm = r.j.post.meet;
  T('详情带约看信息 + 成员资料', mm?.at === '17:45' && mm.members === 2 && mm.joined && mm.thread && mm.last === null && mm.people.length === 2 && mm.people[0].is_host && mm.people.every(i => r.j.profiles[i.id]), mm);
  r = await call('GET', '/api/watch/posts/' + mid, null); mm = r.j.post.meet; T('匿名只有人数、没有名单和线程', mm.members === 2 && mm.people.length === 0 && mm.thread === null && !mm.joined, mm);
  T('列表也带 meet', (await call('GET', '/api/watch/posts', null)).j.posts.some(x => x.id === mid && x.meet?.members === 2));
  r = await call('GET', '/api/watch/posts?mine=1', tB); T('mine=1 只给我在组里的', r.j.posts.length === 1 && r.j.posts[0].id === mid, r.j);
  T('匿名 mine=1 为空', (await call('GET', '/api/watch/posts?mine=1', null)).j.posts.length === 0);
  await sw('off_ao', true);
  T('off_ao 开：详情 / 列表不带 meet', (await call('GET', '/api/watch/posts/' + mid, tB)).j.post?.meet === undefined && !(await call('GET', '/api/watch/posts?mine=1', tB)).j.posts?.some(x => x.meet));
  await sw('off_ao', false);
  await st(AU.b, 'banned'); let x = await state(); T('成员封禁：退组、约看不取消', !x.c && x.n === 1, x);
  await st(AU.b, 'active'); await st(AU.a, 'banned'); x = await state(); T('发起人封禁：取消、退组', x.c && x.n === 0, x);
  await st(AU.a, 'active');
  const msgs = async () => (await admin.query(`select count(*)::int n from messages x join watch_post w on w.thread_id=x.thread_id where w.post_id=$1`, [mid])).rows[0].n;
  const clean = d => admin.query(`select job_watch_chat_cleanup($1::timestamptz)`, [d]);
  await clean('2027-04-01T00:00:00+11:00'); T('场次后 90 天内不删消息', (await msgs()) === 1);
  await clean('2027-04-20T00:00:00+10:00'); T('过 90 天删组聊天', (await msgs()) === 0);
  await admin.query(`delete from sb_posts where id=$1`, [mid]);   // 后面的列表条数断言不算这条
  const row = (await admin.query(`select scene, forever, city, topic_id from sb_posts where id=$1`, [id1])).rows[0];
  T('库里：scene=ao27、forever、melb、无话题', row.scene === 'ao27' && row.forever && row.city === 'melb' && row.topic_id === null, row);

  // 读帖
  r = await call('GET', '/api/watch/posts', null); T('列表（匿名）能看到两条以上', r.s === 200 && r.j.posts.length >= 3, r.j?.posts?.length);
  r = await call('GET', '/api/watch/posts?session=2027-01-17:n', null); T('按场次筛', r.j.posts.length === 1 && r.j.posts[0].id === id1 && r.j.posts[0].session_key === '2027-01-17:n', r.j);
  r = await call('GET', '/api/watch/posts?player=sinner&kind=player', null); T('按球员筛', r.j.posts.length === 1, r.j);
  r = await call('GET', '/api/watch/posts?kind=session', null); T('kind=session 只要带场次的', r.j.posts.length === 1, r.j.posts.length);
  T('kind 不合法 422', (await call('GET', '/api/watch/posts?kind=x', null)).s === 422);
  T('session 格式不合法 422', (await call('GET', '/api/watch/posts?session=abc', null)).s === 422);
  r = await call('GET', '/api/watch/posts?limit=2', null); T('分页：limit=2 有 next', r.j.posts.length === 2 && r.j.next, r.j.next);
  r = await call('GET', '/api/watch/posts?limit=2&cursor=' + encodeURIComponent(r.j.next), null); T('下一页不重复', r.j.posts.length === 1 && !r.j.next, r.j.posts?.length);
  r = await call('GET', '/api/watch/posts/' + id1, null); T('详情', r.s === 200 && r.j.post.body === '一起看辛纳夜场' && r.j.post.player_key === 'sinner' && Array.isArray(r.j.replies), r.j);

  // 场边读取过滤：看球帖不出现在场边 feed、mine、也不当场边详情之外的统计
  r = await call('GET', '/api/sideline/feed?city=melb', null); T('场边 feed 里没有看球帖', r.s === 200 && !r.j.posts.some(x => [id1, id2].includes(x.id)), r.j.posts.map(x => x.body));
  r = await call('GET', '/api/sideline/mine', tA); T('场边 mine 里没有看球帖', r.s === 200 && r.j.posts.length === 0, r.j.posts.map(x => x.body));
  const sbp = (await admin.query(`insert into sb_posts(user_id, city, body, forever) select id, 'melb', '场边帖', true from users where auth_id=$1 returning id`, [AU.a])).rows[0].id;
  T('场边帖仍在 feed', (await call('GET', '/api/sideline/feed?city=melb', null)).j.posts.some(x => x.id === sbp));
  T('场边帖在 mine', (await call('GET', '/api/sideline/mine', tA)).j.posts.some(x => x.id === sbp));
  T('场边帖不能用看球详情读', (await call('GET', '/api/watch/posts/' + sbp, null)).s === 404);
  T('看球列表里没有场边帖', !(await call('GET', '/api/watch/posts', null)).j.posts.some(x => x.id === sbp));
  T('详情 id 格式不对 404', (await call('GET', '/api/watch/posts/zzz', null)).s === 404);

  // 后台隐藏 / 作者删除后列表消失（沿用场边权限）
  await admin.query(`update sb_posts set status='hidden' where id=$1`, [id2]);
  T('隐藏后匿名列表看不到、详情 404', !(await call('GET', '/api/watch/posts', null)).j.posts.some(x => x.id === id2) && (await call('GET', '/api/watch/posts/' + id2, null)).s === 404);

  // 开关：服务端拦
  await sw('off_ao_social', true);
  r = await post(tA, { text: '关着发不了' }); T('off_ao_social 开：发帖 403 watch_off', r.s === 403 && r.j.error === 'watch_off', r);
  T('off_ao_social 开：读帖仍可', (await call('GET', '/api/watch/posts', null)).s === 200);
  await sw('off_ao_social', false); await sw('off_ao', true);
  T('off_ao 开：发帖 403 watch_off', (await post(tA, { text: '整页关了' })).j?.error === 'watch_off');
  await sw('off_ao', false); T('开关关回去：恢复发帖', (await post(tA, { text: '又开了' })).s === 200);

  // 限频：每小时 5 条（A 已发 4 条：id1、'又开了' + 失败的不算；补到第 6 次）
  let last, n = 0; for (let i = 0; i < 8; i++) { last = await post(tA, { text: '刷屏' + i }); if (last.s !== 200) break; n++ }
  T('发帖每小时 5 条，超了 429 watch_post_limit', last.s === 429 && last.j.error === 'watch_post_limit' && n >= 1 && n <= 4, [n, last.s, last.j]);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await admin?.end() } catch (_) { } c.stop();
console.log(`watch_posts: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
