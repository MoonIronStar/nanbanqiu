// #52 第二部分：接口实际返回的每个字段都要在 tests/lib/xss_fields.js 登记（文字 → 前台字段名，投毒；不是文字 → safe）。
//   查法：真接口 + 真库，把库里能写的文字都塞上记号 XM，逐个调 GET，收集返回 JSON 的全部键（null 值的键也在），和登记表两边相等：
//   多出（新字段没登记）→ 红；少了（字段改名 / 数组空了没测到）→ 红；带记号的值落在 safe 里 → 红；新加 GET 接口没表态 → 红。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
const { OBJECTS, COVERED, SKIPPED } = require(path.join(DIR, 'tests/lib/xss_fields.js'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 900) : '')) };

// 返回 JSON → [对象类型, 键, 值]。对象类型 = 装它的那个键（下面 TYPE 归并同形的）；按 id 做键的字典（profiles）不算一层
const TYPE = { games: 'game', profiles: 'card', player: 'card', profile: 'card' };
function* walk(v, type) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x, type) }
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (/^[0-9a-f]{8}-/.test(k)) { yield* walk(x, type); continue }
    yield [type, k, x]; yield* walk(x, TYPE[k] || k) }
}

const marked = v => typeof v === 'string' && (v.includes('XM') || v === 'Q');   // Q = 姓氏首字母只能一个字
const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: U + '/auth/v1', aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const deps = { verify: makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) }),
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };

  // ---- 造数据：直接写库（绕过业务规则），每个文字列都带记号 XM ----
  const one = async (sql, args) => (await admin.query(sql, args)).rows[0];
  const AH = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', AP = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const user = async (auth, n) => (await one(`insert into users(auth_id, phone_e164, nickname, last_initial, utr, pact_accepted_at, wechat_id, email, gender) values ($1, $2, $3, 'Q', 6, now(), $4, $5, 'f') returning id`,
    [auth, '+6140000000' + n, 'XM名' + n, 'XMwx' + n, `xm${n}@x.test`])).id;
  const H = await user(AH, 1), P = await user(AP, 2);
  const V = (await one(`insert into venues(name, short_name, suburb, location, booking_url) values ('XM球场全称','XM简称','XM区', st_makepoint(145.05, -37.86)::geography, 'https://x.test/XM') returning id`)).id;
  await admin.query(`insert into venue_aliases(venue_id, alias, kind) values ($1, 'XM别名', 'alias')`, [V]);
  await admin.query(`insert into user_clubs(user_id, venue_id) values ($1, $2)`, [H, V]);
  const G = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, note, venue_name) values ('Xm01', $1, $2, now() + interval '30 hours', 90, 'doubles', 4, 4, 8, 'XM说明', 'XM自填场') returning id`, [H, V])).id;
  await admin.query(`insert into game_participants(game_id, user_id, role, status, message, decline_reason, decline_note) values ($1, $2, 'player', 'rejected', 'XM留言', 'level', 'XM婉拒')`, [G, P]);
  await admin.query(`insert into invites(from_user, to_user, starts_at, ends_at, venue_name, game_type, note, counter_starts_at, counter_ends_at, counter_venue_name, decline_reason, decline_note)
    values ($1, $2, now() + interval '30 hours', now() + interval '31 hours', 'XM场地', 'singles', 'XM附言', now() + interval '32 hours', now() + interval '33 hours', 'XM改场地', 'rest', 'XM不约')`, [P, H]);
  await admin.query(`insert into user_rackets(user_id, slot, brand, series, other_text, other_brand_text, nickname) values ($1, 1, 'XM牌', 'XM系列', 'XM型号', 'XM品牌', 'XM拍名'), ($2, 1, 'XM牌', 'XM系列', null, null, 'XM拍名')`, [H, P]);
  await admin.query(`insert into blocks(blocker_id, blocked_id) values ($1, $2)`, [H, P]);
  await admin.query(`insert into reports(reporter_id, target_type, target_id, reason, note, source, via) values ($1, 'user', $2, 'harass', 'XM举报', 'in_app', 'card')`, [H, P]);
  await admin.query(`insert into player_prefs(user_id, target_id, pref, game_id) values ($1, $2, 'less', $3)`, [H, P, G]);
  await admin.query(`insert into game_feel(game_id, user_id, feel) values ($1, $2, 'ok')`, [G, H]);
  await admin.query(`insert into impressions(game_id, from_id, to_id, kinds) values ($1, $2, $3, '{ontime}')`, [G, H, P]);
  await admin.query(`insert into noshow_reports(game_id, reporter_id, target_id) values ($1, $2, $3)`, [G, H, P]);
  await admin.query(`insert into noshow_appeals(game_id, user_id, reason, note) values ($1, $2, 'other', 'XM申诉')`, [G, H]);
  await admin.query(`insert into user_badges(user_id, code) values ($1, 'first_game')`, [H]);
  const th = (await one(`insert into threads(kind, user_a, user_b) values ('dm', least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid)) returning id`, [H, P])).id;
  await admin.query(`insert into messages(thread_id, sender_id, body) values ($1, $2, 'XM私信')`, [th, H]);
  await admin.query(`insert into buddies(user_a, user_b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid))`, [H, P]);
  const P3 = await user('33333333-cccc-4ccc-8ccc-cccccccccccc', 3), P4 = await user('44444444-dddd-4ddd-8ddd-dddddddddddd', 4);
  await admin.query(`insert into buddy_requests(from_user, to_user, source) values ($1, $2, 'qr'), ($2, $3, 'qr')`, [P3, H, P4]);

  const post = (await one(`insert into sb_posts(user_id, city, body) values ($1, (select key from cities order by key = 'mel' desc, key limit 1), 'XM场边') returning id`, [P3])).id;
  const reply = (await one(`insert into sb_replies(post_id, user_id, body) values ($1, $2, 'XM回复') returning id`, [post, P3])).id;
  await admin.query(`insert into notifications(user_id, kind, actor_id, sb_post_id, sb_reply_id) values ($1, 'sb_reply', $2, $3, $4)`, [H, P3, post, reply]);

  // 看球（澳网梳理 E4）：关注球员有比赛的通知，ao_players 里的球员名是运营在赛程里写的文字
  const wpn = (await one(`insert into notifications(user_id, kind) values ($1, 'watch_player') returning id`, [H])).id;
  await admin.query(`insert into watch_player_notice(user_id, event_id, player_key, day, notif_id, player_name, session_key) values ($1, 'ao27', 'zqw', '2027-01-20', $2, 'XM球员', '2027-01-20:d')`, [H, wpn]);

  // ---- 逐个调，收字段 ----
  const no = (await one('select member_no from users where id = $1', [P3])).member_no, tok = await token(AH), seen = new Map();
  for (const [route, urls] of Object.entries(COVERED)) {
    for (const u of urls) {
      const url = u.replace(':game', G).replace(':thread', th).replace(':user', P).replace(':venue', V).replace('/no/:no', '/no/' + no);
      const r = await handleApi(new Request('https://x.test' + url.replace(/^anon /, ''), { headers: url.startsWith('anon ') ? {} : { Authorization: 'Bearer ' + tok } }), deps);
      const j = await r.json(); T(route + ' → 200', r.status === 200, [url, r.status, j]);
      for (const [type, k, v] of walk(j, 'top')) { const id = type + '.' + k; if (!seen.has(id)) seen.set(id, []); if ([].concat(v).some(marked)) seen.get(id).push(url) }
    }
  }
  const text = new Set(), safe = new Set();
  for (const [type, o] of Object.entries(OBJECTS)) { for (const k of Object.keys(o.text || {})) text.add(type + '.' + k); for (const k of (o.safe || '').split(/\s+/).filter(Boolean)) safe.add(type + '.' + k) }
  const unlisted = [...seen.keys()].filter(k => !text.has(k) && !safe.has(k)), gone = [...text, ...safe].filter(k => !seen.has(k));
  T('接口返回的字段都登记了（新增的：文字写进 tests/lib/xss_fields.js 的 text，确实不是用户能写的文字才进 safe）', !unlisted.length, unlisted);
  T('登记的字段接口都还返回（改名 / 删了要同步；这里红也可能是造的数据让某个列表空了）', !gone.length, gone);
  const wrong = [...safe].filter(k => seen.get(k)?.length); T('带用户文字的字段没有登记成 safe', !wrong.length, wrong);
  const empty = [...text].filter(k => seen.has(k) && !seen.get(k).length); T('登记成文字的字段在造的数据里都有文字值', !empty.length, empty);
  const gets = [...fs.readFileSync(path.join(DIR, 'server/api/handler.mjs'), 'utf8').matchAll(/'(GET \/[^']+)':/g)].map(m => m[1]), both = [...Object.keys(COVERED), ...Object.keys(SKIPPED)];
  T('每个 GET 接口都表态（COVERED 或 SKIPPED 写理由）', !gets.filter(k => !both.includes(k)).length && !both.filter(k => !gets.includes(k)).length, [gets.filter(k => !both.includes(k)), both.filter(k => !gets.includes(k))]);
} catch (e) { fail++; console.log('FAIL 异常', e.stack || e.message) }
finally { try { await admin?.end() } catch (_) { } c.stop() }
console.log(`xss_fields: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
