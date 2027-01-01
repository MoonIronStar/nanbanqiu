// #140 B 越权对照：用户 B 用自己的登录凭证去改用户 A 的数据，逐个写接口应被拒，且全库数据不变；新增写接口必须归类。走真实 handleApi。
import fs from 'fs';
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
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const q = async (s, p) => (await admin.query(s, p)).rows;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const deps = { verify, switchesTtlMs: 0, db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const r = await handleApi(new Request('https://x.test' + p, { method, headers: { ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };

  // A = 资源主人，P = A 的对方（球友 / 申请人），B = 攻击者
  const uid = {}, tok = {};
  for (const [i, k] of ['A', 'P', 'B'].entries()) { const h = String(i + 1), auth = `${h.repeat(8)}-${h.repeat(4)}-4${h.repeat(3)}-8${h.repeat(3)}-${h.repeat(12)}`;
    uid[k] = (await q(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at) values ($1,$2,$3,5, now()) returning id`, [auth, '+6140000020' + i, '用户' + k]))[0].id; tok[k] = await token(auth) }
  const ok = async (who, method, p, body) => { const r = await call(method, p, tok[who], body); T(`准备：${who} ${method} ${p}`, r.s === 200, r); return r.j || {} };
  const V = (await q(`insert into venues(name, short_name, suburb, location) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris', st_makepoint(145.05, -37.86)::geography) returning id`))[0].id;
  const at = async d => (await q(`select ((mel_today() + $1::int)::timestamp + time '18:00') at time zone 'Australia/Melbourne' as t`, [d]))[0].t.toISOString();
  const plus = async d => new Date(Date.parse(await at(d)) + 90 * 60000).toISOString();
  const game = async d => (await ok('A', 'POST', '/api/games', { venue_id: V, starts_at: await at(d), duration_min: 90, game_type: 'doubles', utr_min: 4, utr_max: 8 })).id;
  const G = await game(2); await ok('P', 'POST', `/api/games/${G}/requests`, {});   // P 申请中
  // 已结束的局（赛后类接口）：A 发起、P 参加
  const GE = await game(3); await ok('P', 'POST', `/api/games/${GE}/requests`, {}); await ok('A', 'POST', `/api/games/${GE}/requests/${uid.P}/approve`);
  await q(`update games set starts_at = now() - interval '5 hours' where id = $1`, [GE]);
  const IV = (await ok('A', 'POST', '/api/invites', { to_user: uid.P, starts_at: await at(4), ends_at: await plus(4), venue_id: V, game_type: 'singles' })).id;
  const TH = (await ok('A', 'POST', '/api/threads', { user_id: uid.P })).id;
  await ok('A', 'POST', `/api/threads/${TH}/messages`, { body: '私聊内容甲' });
  const SP = (await ok('A', 'POST', '/api/sideline/posts', { body: '今天球场很安静', venue_id: V, topic_title: '清晨球场' })).id;
  const RP = (await ok('A', 'POST', `/api/sideline/posts/${SP}/replies`, { body: '我也在附近' })).id;
  const L = (await ok('A', 'POST', '/api/growth', { played_on: (await q(`select mel_today()::text d`))[0].d, kind: 'play', fmt: 'double', notes: [{ kind: 'fix', skill: 'serve', body: '笔记甲' }] })).log;
  const note = L.notes[0];
  const BQ = (await ok('P', 'POST', '/api/buddies/requests', { to_user: uid.A })).id;
  await ok('A', 'POST', '/api/push/subscriptions', { endpoint: 'https://push.example/a', keys: { p256dh: 'BPk1', auth: 'au1' }, platform: 'mobile' });
  const WP = (await q(`insert into sb_posts(user_id, city, body, forever, scene) values ($1,'melb','约看',true,'ao27') returning id`, [uid.A]))[0].id;
  await q(`insert into watch_content(event_id, version, doc, note) values ('ao27', 1, $1, 't') on conflict do nothing`, [{ event: { id: 'ao27' }, players: [], sessions: [{ key: '2099-01-17:n' }] }]);
  await q(`insert into watch_post(post_id, event_id, session_key, meet_at, meet_place) values ($1,'ao27','2099-01-17:n','17:30','Garden Square')`, [WP]);
  await q(`insert into watch_member(post_id, user_id, is_host) values ($1,$2,true),($1,$3,false)`, [WP, uid.A, uid.P]);
  // A 和 P 之间一条「有人那个时间也能打」的引荐（库函数只认当事人回答）
  const AI = (await q(`insert into avail_intros(city, day, part, starts_at, user_a, user_b, venue_id) values ('melb', mel_today() + 6, 2, $1, $2, $3, $4) returning id`, [await at(6), uid.A, uid.P, V]))[0].id;
  const NT = (await q(`select id from notifications where user_id = $1 order by id`, [uid.A])).map(r => Number(r.id));
  T('A 有未读通知可供攻击', NT.length > 0);

  // 全库快照（限频 / 埋点 / 幂等键这类每次请求都会写的表除外）
  const tables = (await q(`select tablename t from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys' order by 1`)).map(r => r.t).filter(t => !/^(rate_|events$|api_idem|idempotency|perf_|client_errors)/.test(t));
  const snap = async () => { const o = {}; for (const t of tables) o[t] = (await q(`select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) h from "${t}" x`))[0].h; return o };

  // [路由模板, 实际路径, 请求体, 期望]；期望 'deny' = 必须被拒（403/404 或权限类错误码，不能是 422 参数错）；'noop' = 只对自己生效，随便回什么
  const DENY = /^(not_host|forbidden|not_found|not_in_game|state_changed|watch_cannot_join)/;
  const ATTACKS = [
    ['PATCH /api/games/:id', `/api/games/${G}`, { note: '改掉' }],
    ['POST /api/games/:id/postpone', `/api/games/${G}/postpone`, {}],
    ['POST /api/games/:id/cancel', `/api/games/${G}/cancel`, {}],
    ['POST /api/games/:id/requests/:uid/approve', `/api/games/${G}/requests/${uid.P}/approve`, {}],
    ['POST /api/games/:id/requests/:uid/decline', `/api/games/${G}/requests/${uid.P}/decline`, {}],
    ['POST /api/games/:id/players/:uid/remove', `/api/games/${G}/players/${uid.P}/remove`, {}],
    ['POST /api/games/:id/names/:nid/remove', `/api/games/${G}/names/${uid.P}/remove`, {}],
    ['DELETE /api/games/:id/requests/me', `/api/games/${G}/requests/me`],
    ['POST /api/games/:id/change-ack', `/api/games/${G}/change-ack`, { choice: 'out' }],
    ['PATCH /api/games/:id/me', `/api/games/${GE}/me`, { show_wechat: true }],
    ['PUT /api/games/:id/recap', `/api/games/${GE}/recap`, { prefs: { [uid.P]: 'more' } }],
    ['POST /api/games/:id/attendance/:uid', `/api/games/${GE}/attendance/${uid.P}`, { value: 'no_show' }],
    ['POST /api/games/:id/noshow', `/api/games/${GE}/noshow`, { target_id: uid.P }],
    ['DELETE /api/games/:id/noshow', `/api/games/${GE}/noshow`, { target_id: uid.P }],
    ['POST /api/games/:id/appeal', `/api/games/${GE}/appeal`, { reason: 'came' }],
    ['POST /api/games/:id/optout', `/api/games/${GE}/optout`, { kind: 'off' }],
    ['DELETE /api/games/:id/optout', `/api/games/${GE}/optout`],
    ['POST /api/players/:id/kudos', `/api/players/${uid.P}/kudos`, { game_id: GE }],
    ['POST /api/invites/:id/accept', `/api/invites/${IV}/accept`, {}],
    ['POST /api/invites/:id/counter', `/api/invites/${IV}/counter`, { starts_at: await at(5), ends_at: await plus(5), venue_id: V }],
    ['POST /api/invites/:id/decline', `/api/invites/${IV}/decline`, { reason: 'time' }],
    ['POST /api/invites/:id/withdraw', `/api/invites/${IV}/withdraw`, {}],
    ['POST /api/threads/:id/messages', `/api/threads/${TH}/messages`, { body: '我是外人' }],
    ['POST /api/threads/:id/read', `/api/threads/${TH}/read`, {}],
    ['DELETE /api/sideline/posts/:id', `/api/sideline/posts/${SP}`],
    ['PATCH /api/sideline/posts/:id', `/api/sideline/posts/${SP}`, { replies_open: false }],
    ['DELETE /api/sideline/replies/:id', `/api/sideline/replies/${RP}`],
    ['DELETE /api/growth/:id', `/api/growth/${L.id}`],
    ['POST /api/growth', `/api/growth`, { id: L.id, played_on: L.played_on }],
    ['POST /api/growth/insight', `/api/growth/insight`, { note_id: note.id, body: '体会' }],
    ['POST /api/growth/ask-later', `/api/growth/ask-later`, { note_id: note.id }],
    ['POST /api/buddies/requests/:id/accept', `/api/buddies/requests/${BQ}/accept`, {}],
    ['POST /api/buddies/requests/:id/ignore', `/api/buddies/requests/${BQ}/ignore`, {}],
    ['DELETE /api/buddies/:id', `/api/buddies/${uid.P}`, undefined, 'noop'],
    ['DELETE /api/blocks/:id', `/api/blocks/${uid.A}`, undefined, 'noop'],
    ['POST /api/notifications/read', `/api/notifications/read`, { ids: NT }, 'noop'],
    ['DELETE /api/push/subscriptions', `/api/push/subscriptions`, { endpoint: 'https://push.example/a' }, 'noop'],
    ['POST /api/watch/posts/:id/remove', `/api/watch/posts/${WP}/remove`, { user: uid.P }],
    ['POST /api/watch/posts/:id/cancel', `/api/watch/posts/${WP}/cancel`, {}],
    ['POST /api/watch/posts/:id/leave', `/api/watch/posts/${WP}/leave`, {}, 'noop'],
    ['POST /api/avail/intros/:id', `/api/avail/intros/${AI}`, { answer: 'yes' }],
    ['PUT /api/sideline/photos/:uid/:name', `/api/sideline/photos/${uid.A}/abcdefgh12345678-f`, {}],
  ];
  for (const [route, p, body, mode = 'deny'] of ATTACKS) {
    const before = await snap(), r = await call(route.split(' ')[0], p, tok.B, body), after = await snap();
    const changed = tables.filter(t => before[t] !== after[t]);
    T(`B → ${route}：A 的数据没变`, !changed.length, { changed, r });
    if (mode === 'deny') T(`B → ${route}：被拒绝`, r.s >= 400 && r.s < 500 && r.s !== 422 && (r.s === 403 || r.s === 404 || DENY.test(r.j?.error || '')), r);
    const anon = await call(route.split(' ')[0], p, null, body); T(`没登录 → ${route}：401`, anon.s === 401, anon);
  }
  const leak = await call('GET', `/api/threads/${TH}/messages`, tok.B); T('B 读不到 A 和 P 的私聊', !JSON.stringify(leak.j).includes('私聊内容甲'), leak);
  const mine = await call('GET', '/api/threads', tok.B); T('B 的会话列表里没有 A 的私聊', mine.s === 200 && !JSON.stringify(mine.j).includes('私聊内容甲'), mine);

  // 守卫：新增带目标的写接口必须进上面的表；只写自己数据的才能进 SELF
  const SELF = ['POST /api/me/moments/seen', 'POST /api/session/handoff', 'POST /api/session/handoff/revoke', 'POST /api/session/handoff/check', 'POST /api/session/redeem', 'POST /api/session/refresh', 'POST /api/session/logout',
    'POST /api/client-errors', 'POST /api/city-waitlist', 'POST /api/me/pact', 'POST /api/games', 'POST /api/games/batch', 'POST /api/invites', 'POST /api/threads', 'POST /api/reports', 'POST /api/blocks', 'POST /api/buddies/requests',
    'POST /api/me/push-diag', 'POST /api/events', 'POST /api/me/board', 'PATCH /api/me', 'POST /api/me/badges', 'POST /api/me/a2hs', 'POST /api/me/badges/seen', 'PUT /api/me/rackets', 'POST /api/growth/open', 'POST /api/growth/assess',
    'POST /api/growth/skip', 'PUT /api/me/utr', 'PUT /api/me/clubs', 'PUT /api/me/suburb', 'POST /api/sideline/posts', 'POST /api/sideline/views', 'PUT /api/watch/follow', 'PUT /api/watch/attend', 'PUT /api/watch/vote',
    'POST /api/watch/posts', 'PUT /api/sideline/photos/:name', 'DELETE /api/me', 'POST /api/me/restore', 'POST /api/push/subscriptions', 'POST /api/me/register', 'POST /api/venues/suggest',
    'PUT /api/avail', 'PUT /api/avail/notify', 'PUT /api/avail/women', 'POST /api/avail/peers', 'POST /api/names/leave'];
  // 别人公开内容上的互动（加入、申请、送球、回复、分享……）：本来就允许任何人做，规则由各自的测试守
  const OPEN = ['POST /api/names/join', 'POST /api/games/:id/requests', 'POST /api/games/:id/join', 'POST /api/board/:code/join', 'PUT /api/players/:id/pref', 'POST /api/sideline/posts/:id/replies', 'PUT /api/sideline/posts/:id/ball', 'DELETE /api/sideline/posts/:id/ball',
    'POST /api/sideline/posts/:id/hide', 'POST /api/sideline/posts/:id/share', 'POST /api/watch/posts/:id/join', 'POST /api/map/:layer', 'POST /api/map/:layer/nearby', 'POST /api/map/place/:no/feel'];
  const src = fs.readFileSync(path.join(DIR, 'server/api/handler.mjs'), 'utf8');
  const routes = [...src.matchAll(/^\s*'((?:POST|PUT|PATCH|DELETE) \/api\/[^']+)':/gm)].map(m => m[1]);
  const listed = new Set([...ATTACKS.map(a => a[0]), ...SELF, ...OPEN]);
  T('写接口清单读得到', routes.length > 60, routes.length);
  T('每个写接口都有归类（越权对照 / 只写自己 / 公开互动）', routes.every(x => listed.has(x)), routes.filter(x => !listed.has(x)));
  T('归类表里没有已经不存在的接口', [...listed].every(x => routes.includes(x)), [...listed].filter(x => !routes.includes(x)));
} finally { if (admin) await admin.end(); c.stop(); }
console.log(`authz_write: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
