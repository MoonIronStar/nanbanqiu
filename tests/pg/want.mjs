// 「想打」时间格 + 撮合（Issue #1676，迁移 20270120 / 20270121）：真实 PostgreSQL 上走接口层：存时间 → 配对 → 两人都「我去」才成局；
// 配不上的几种情况、取消、越权、注销清理、两张表前台碰不到、迁移可重复执行。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };

const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 3 });
  const q = async (s, p) => (await admin.query(s, p)).rows;
  await q(`create role nbq_api login in role nbq_user, nbq_service`);
  for (const f of ['20270120_want_kind.sql', '20270121_want.sql']) {
    let ok = true; try { await admin.query(fs.readFileSync(path.join(DIR, 'server/migrations', f), 'utf8')) } catch (e) { ok = e.message }
    T(`迁移 ${f} 再跑一遍不报错`, ok === true, ok);
  }

  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const deps = { verify, db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const init = { method, headers: tok ? { Authorization: 'Bearer ' + tok } : {} };
    if (body !== undefined) init.body = JSON.stringify(body);
    const r = await handleApi(new Request('https://x.test' + p, init), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };

  // 球友：A/B 水平接近；C 差得远；D 没同意约定；E 和 A 屏蔽
  const who = {}, tk = {};
  let n = 0;
  for (const [k, utr, pact] of [['A', 5.0, true], ['B', 5.5, true], ['C', 9.0, true], ['D', 5.0, false], ['E', 5.0, true]]) {
    const auth = `0000000${++n}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
    who[k] = (await q(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at) values ($1,$2,$3,$4,$5) returning id`, [auth, '+6140000000' + n, '球友' + k, utr, pact ? new Date() : null]))[0].id;
    tk[k] = await token(auth);
  }
  const V1 = (await q(`insert into venues(name, short_name, suburb, location) values ('Near Courts','Near','Glen Iris', st_makepoint(145.05,-37.86)::geography) returning id`))[0].id;
  await q(`insert into venues(name, short_name, suburb, location) values ('Far Courts','Far','Werribee', st_makepoint(144.66,-37.90)::geography)`);
  const [{ d1, d2, d3, past }] = await q(`select (city_today('melb')+1)::text d1, (city_today('melb')+2)::text d2, (city_today('melb')+3)::text d3, (city_today('melb')-1)::text past`);
  const near = { lat: -37.86, lng: 145.05 }, far = { lat: -33.87, lng: 151.21 };
  const set = (k, slots, loc = near) => call('PUT', '/api/want', tk[k], { city: 'melb', slots, ...loc });
  const state = async k => (await call('GET', '/api/want?city=melb', k ? tk[k] : null)).j;
  const slot = (j, day, part) => j.days.find(x => x.day === day).parts[part];

  let r = await call('PUT', '/api/want', null, { city: 'melb', slots: [] }); T('没登录不能存', r.s === 401, r);
  r = await set('D', [{ day: d1, part: 'am' }]); T('没同意球友约定 → pact_required', r.j.error === 'pact_required', r);
  r = await set('A', [{ day: d1, part: 'night' }]); T('时段写错 → invalid', r.s === 422 && r.j.error === 'invalid', r);
  r = await set('A', 'x'); T('slots 不是数组 → invalid', r.j.error === 'invalid', r);
  r = await set('A', Array.from({ length: 23 }, () => ({ day: d1, part: 'am' }))); T('超过 22 个 → invalid', r.j.error === 'invalid', r);

  let s = await state(null); T('没登录能看：7 天、都没人', s.days.length === 7 && !slot(s, d1, 'am').others && !s.matches.length, s);
  r = await set('A', [{ day: d1, part: 'am' }, { day: d2, part: 'eve' }, { day: past, part: 'am' }]); T('A 存两个时间，没有配对', r.s === 200 && r.j.matched === 0, r);
  T('过去的日子丢掉', (await q(`select count(*)::int n from want_slots where user_id=$1`, [who.A]))[0].n === 2);
  s = await state(null); T('别人看得到「有人想打」', slot(s, d1, 'am').others === true && slot(s, d1, 'pm').others === false, s.days);
  s = await state('A'); T('自己看到的是「我点了」，不算别人', slot(s, d1, 'am').mine === true && slot(s, d1, 'am').others === false);
  T('位置只存两位小数', (await q(`select lat::text, lng::text from want_slots where user_id=$1 limit 1`, [who.A]))[0].lat === '-37.86');

  r = await set('C', [{ day: d1, part: 'am' }]); T('水平差太多：不配', r.j.matched === 0, r);
  r = await set('B', [{ day: d1, part: 'am' }], far); T('离得太远：不配', r.j.matched === 0, r);
  await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [who.A, who.E]);
  r = await set('E', [{ day: d1, part: 'am' }]); T('屏蔽过：不配', r.j.matched === 0, r);
  await set('E', []); await set('C', []);
  await q(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'less')`, [who.A, who.B]);
  r = await set('B', [{ day: d1, part: 'am' }]); T('选过「少遇到」：不配', r.j.matched === 0, r);
  await q(`delete from player_prefs`);
  r = await set('B', [{ day: d1, part: 'am' }]); T('水平和距离都合适：配上 1 对', r.j.matched === 1, r);
  r = await set('B', [{ day: d1, part: 'am' }]); T('原样再存一次不会配第二次', r.j.matched === 0, r);
  T('两人各一条提醒', (await q(`select count(*)::int n from notifications where kind='want_match'`))[0].n === 2);

  s = await state('A'); const m = s.matches[0];
  T('A 看到配对：对方是 B、球场是近的那个、还没点', s.matches.length === 1 && m.other.nickname === '球友B' && m.venue_id === V1 && m.mine_go === false && m.game_id === null, s.matches);
  T('配对里没有手机号和对方点没点', !('phone_e164' in m.other) && !Object.keys(m).some(k => /other_go|a_go|b_go/.test(k)), m);
  r = await call('POST', `/api/want/matches/${m.id}/go`, tk.C); T('外人点不了', r.s === 404, r);
  r = await call('POST', `/api/want/matches/${m.id}/go`, tk.A); T('A 点「我去」：还不成局', r.s === 200 && r.j.game_id === null, r);
  s = await state('B'); T('B 看不出 A 点了没有', s.matches[0].mine_go === false && s.matches[0].game_id === null && JSON.stringify(s).indexOf('a_go') < 0);
  T('这时没有新球局', (await q(`select count(*)::int n from games`))[0].n === 0);
  r = await call('POST', `/api/want/matches/${m.id}/go`, tk.B); T('B 也点：成局', r.s === 200 && !!r.j.game_id, r);
  const g = (await q(`select g.*, (select count(*)::int from game_participants p where p.game_id=g.id and p.status='approved') appr from games g`))[0];
  T('成的是私人单打局，9:00，两个人', g.visibility === 'private' && g.game_type === 'singles' && g.capacity === 2 && g.venue_id === V1 && g.host_id === who.A
    && new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Melbourne', hour: '2-digit', minute: '2-digit' }).format(g.starts_at) === '09:00', g);
  T('先点的人收到「加入」提醒', (await q(`select count(*)::int n from notifications where kind='joined' and user_id=$1`, [who.A]))[0].n === 1);
  r = await call('POST', `/api/want/matches/${m.id}/go`, tk.B); T('再点一次返回同一局', r.j.game_id === g.id, r);

  // 取消时间：没成局的配对跟着撤
  await set('A', [{ day: d3, part: 'pm' }]); await set('B', [{ day: d3, part: 'pm' }]);
  T('第二次配对', (await q(`select count(*)::int n from want_matches where day=$1`, [d3]))[0].n === 1);
  await set('A', []);
  T('A 取消时间后，没成局的配对撤掉、成了局的保留', (await q(`select count(*)::int n from want_matches where day=$1`, [d3]))[0].n === 0 && (await q(`select count(*)::int n from want_matches where game_id is not null`))[0].n === 1);

  // 过了时间不能点
  await set('A', [{ day: d3, part: 'pm' }]);
  const m3 = (await q(`select id from want_matches where day=$1`, [d3]))[0];
  T('重新点上会再配', !!m3);
  await q(`update want_matches set starts_at = now() - interval '1 minute' where id=$1`, [m3.id]);
  r = await call('POST', `/api/want/matches/${m3.id}/go`, tk.A); T('时间过了 → state_changed', r.j.error === 'state_changed', r);

  // 下周同一时间（第 8 天）：记得下；之后在格子里保存不会把它冲掉
  const [{ d8, d9 }] = await q(`select (city_today('melb')+7)::text d8, (city_today('melb')+8)::text d9`);
  await set('A', [{ day: d8, part: 'am' }, { day: d9, part: 'am' }]);
  await set('A', [{ day: d1, part: 'pm' }]);
  T('第 8 天记下了、第 9 天丢掉', (await q(`select count(*) filter (where day=$2)::int a, count(*) filter (where day=$3)::int b from want_slots where user_id=$1`, [who.A, d8, d9]))[0].a === 1
    && (await q(`select count(*)::int n from want_slots where user_id=$1 and day=$2`, [who.A, d9]))[0].n === 0);

  // 注销清理
  await q(`update users set status='deleted', status_since=now() where id=$1`, [who.B]);
  T('注销后时间和没成局的配对删掉', (await q(`select (select count(*) from want_slots where user_id=$1)::int s, (select count(*) from want_matches where $1 in (user_a,user_b) and game_id is null)::int m`, [who.B]))[0].s === 0);

  // 权限：前台身份直接碰两张表
  const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect();
  for (const t of ['want_slots', 'want_matches']) {
    let err = ''; try { await cl.query('begin'); await cl.query('set local role nbq_user'); await cl.query(`select * from ${t}`) } catch (e) { err = e.message } await cl.query('rollback');
    T(`前台身份读不了 ${t}`, /permission denied/.test(err), err);
  }
  await cl.end();
} finally { if (admin) await admin.end(); c.stop(); }
console.log(`want: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
