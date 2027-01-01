// 写个名字就加入第 ② 步（#2181）：接口。cookie 认人、座位与空位、群主才拿得到编号、先写名字后登录不占两个位、off_names / off_board。经 handleApi 走一遍。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const c = startCluster(); let admin;
try {
  c.createdb('nbq'); const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const q = async (s, p) => (await admin.query(s, p)).rows;
  // 令牌就是 auth_id（验签在 auth 测试里）
  const deps = { verify: async t => ({ ok: true, sub: t, claims: {} }), switchesTtlMs: 0,
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const auth = {}, uid = {};
  for (const [i, k] of [[1, 'H'], [2, 'P'], [3, 'Q']]) { auth[k] = `${i}1111111-1111-4111-8111-111111111111`;
    uid[k] = (await q(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at, gender) values ($1,$2,$3,5, now(), 'f') returning id`, [auth[k], '+6140000040' + i, '球友' + k]))[0].id }
  // 一台设备 = 一个 cookie 罐；who = 登录着谁
  const device = () => { const d = { ck: '', set: '' }; d.call = async (method, p, body, who) => {
    const r = await handleApi(new Request('https://x.test' + p, { method, headers: { ...(d.ck ? { Cookie: 'a=1; ' + d.ck } : {}), ...(who ? { Authorization: 'Bearer ' + auth[who] } : {}) }, body: body && JSON.stringify(body) }), deps);
    const s = r.headers.get('Set-Cookie'); if (s) { d.set = s; d.ck = s.split(';')[0] } return { s: r.status, j: await r.json().catch(() => null) } }; return d };
  const code = 'abcabcabc123'; await q('insert into host_boards(host_id, code) values ($1,$2)', [uid.H, code]);
  const V = (await q(`insert into venues(name, short_name, suburb, location) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris', st_makepoint(145.05, -37.86)::geography) returning id`))[0].id;
  let no = 0; const game = async ({ at = '2 days', filled = 0, tags = '{}', vis = 'public', mode = 'instant' } = {}) => {
    const id = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, filled, tags, join_mode) values ($1,$2,$3, now() + $4::interval, 90, 'doubles', 4, 1, 16, $5, $6, $7, $8) returning id`,
      ['nm' + String(++no).padStart(4, '0'), uid.H, V, at, vis, filled, tags, mode]))[0].id;
    await q(`insert into game_participants(game_id, user_id, role, status, approved_at) values ($1,$2,'host','approved',now()) on conflict do nothing`, [id, uid.H]); return id };
  const filled = async g => (await q('select filled::int f from games where id=$1', [g]))[0].f;
  const g1 = await game(), g2 = await game({ at: '9 days', filled: 1 }); await game({ tags: '{women}' }); await game({ vis: 'private' }); await game({ at: '-10 minutes' });
  const list = (d, who) => d.call('GET', '/api/names?code=' + code, null, who), join = (d, g, name, who) => d.call('POST', '/api/names/join', { code, game_id: g, ...(name ? { name } : {}) }, who), seat = (r, g) => r.j.games.find(x => x.id === g);

  // 读
  const A = device(), B = device(); let r = await A.call('POST', '/api/names/join', { code, game_id: g1, name: '小明' });
  T('没有 cookie 不给加入', r.s === 409 && r.j.error === 'names_cookie', r);
  r = await list(A); T('不登录能看：只列没开打的公开场次（7 天外也列），女生局 / 私人 / 已开打不列', r.s === 200 && r.j.games.map(x => x.id).join() === [g1, g2].join(), r);
  T('座位：发起人 + 线下补位，空位数对', seat(r, g1).left === 3 && seat(r, g1).seats[0].host && seat(r, g2).left === 2 && seat(r, g2).seats[1].name === null, r.j);
  T('cookie 前台读不到、别的网站带不出来', /^nbq_nm=[\w-]{43}; Path=\/api; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/.test(A.set), A.set);
  const ck = A.ck; await list(A); T('再打开还是同一个 cookie', A.ck === ck);
  T('女生局登录了也不列', (await list(device(), 'P')).j.games.length === 2);

  // 加入 / 认得 / 退出
  r = await join(A, g1); T('第一次不写名字不行', r.s === 422, r);
  r = await join(A, g1, '小明'); T('写名字加入', r.s === 200 && r.j.name === '小明', r);
  r = await join(A, g1, '小明'); T('重复点不占第二个位', r.s === 200 && await filled(g1) === 1, r);
  r = await join(A, g2); T('下一场不用再写', r.s === 200 && r.j.name === '小明', r);
  r = await list(A); T('下次打开认得：名字和自己的座位', r.j.name === '小明' && seat(r, g1).seats[1].mine === 'name' && seat(r, g1).left === 2, r.j);
  await list(B); r = await list(B); T('别的手机看到名字，但不是自己的', r.j.name === null && seat(r, g1).seats[1].name === '小明' && !('mine' in seat(r, g1).seats[1]), r.j);
  T('没有编号、手机号、随机码外露', !/"uid"|"nid"|key_hash|phone|auth_id/.test(JSON.stringify(r.j)) && !JSON.stringify(r.j).includes(uid.H), r.j);
  r = await join(B, g1, '小明'); T('重名', r.s === 409 && r.j.error === 'name_taken', r);
  r = await B.call('POST', '/api/names/leave', { game_id: g1 }); T('别人的手机退不掉我', r.j.left === false && await filled(g1) === 1, r);
  r = await A.call('POST', '/api/names/leave', { game_id: g1 }); T('自己退出', r.j.left === true && await filled(g1) === 0, r);

  // 登录与写名字并存：不占两个位
  await join(A, g1, '小明');
  for (const [n, p, b] of [['直接加入', `/api/games/${g1}/join`], ['申请', `/api/games/${g1}/requests`, {}], ['清单加入', `/api/board/${code}/join`, { game_id: g1 }]]) {
    r = await A.call('POST', p, b, 'P'); T('先写名字后登录，' + n + ' → 已在场', r.s === 409 && r.j.error === 'already_named', r) }
  T('还是一个位', await filled(g1) === 1 && !(await q(`select 1 from game_participants where game_id=$1 and user_id=$2`, [g1, uid.P])).length);
  r = await A.call('POST', `/api/games/${g1}/join`, undefined, 'P'); await A.call('POST', '/api/names/leave', { game_id: g1 }); r = await A.call('POST', `/api/games/${g1}/join`, undefined, 'P'); T('退掉名字后能用账号加入', r.s === 200, r);
  r = await join(A, g1, '小明', 'P'); T('已用账号加入，不能再写名字', r.s === 409 && r.j.error === 'already_applied' && await filled(g1) === 0, r);
  r = await list(A, 'P'); T('账号的座位也认得', seat(r, g1).seats[1].mine === 'account', r.j);
  for (const who of [undefined, 'Q']) { r = await list(B, who); T('场上有账号座位，' + (who ? '普通账号' : '没登录') + '也拿不到编号', seat(r, g1).seats[1].name === '球友P' && !/"uid"|"nid"/.test(JSON.stringify(r.j)) && !JSON.stringify(r.j).includes(uid.P), r.j) }
  const C = device(); r = await list(C, 'Q'); T('登录着、没写过名字：带出昵称', r.j.name === '球友Q', r.j);
  const g3 = await game({ mode: 'approve' }); r = await C.call('POST', `/api/games/${g3}/requests`, {}, 'Q'); T('准备：申请', r.j.status === 'pending', r);
  r = await join(C, g3, '球友Q', 'Q'); T('申请没确认时写名字加入：申请撤回，只占一个位', r.s === 200 && (await q('select status::text s from game_participants where game_id=$1 and user_id=$2', [g3, uid.Q]))[0].s === 'withdrawn' && await filled(g3) === 1, r);
  const g4 = await game({ filled: 3, mode: 'approve' }); await q(`update games set filled=2 where id=$1`, [g4]); await C.call('POST', `/api/games/${g4}/requests`, {}, 'Q');
  r = await join(C, g4, '一二三四五六七八九十一二三', 'Q'); T('加入没成，申请原样还在', r.s === 422 && (await q('select status::text s from game_participants where game_id=$1 and user_id=$2', [g4, uid.Q]))[0].s === 'pending', r);

  // 群主
  const H = device(); r = await list(H, 'H'); const n3 = seat(r, g3).seats[1]; T('群主本人拿得到移出用的编号', r.j.own && /^[0-9a-f-]{36}$/.test(n3.nid) && seat(r, g1).seats[1].uid === uid.P, r.j);
  r = await join(H, g1, '阿May', 'H'); T('群主不能再写名字占位', r.j.error === 'already_applied', r);
  r = await H.call('POST', `/api/games/${g3}/names/${n3.nid}/remove`, undefined, 'P'); T('别人不能移出', r.s === 403 && r.j.error === 'not_host', r);
  r = await H.call('POST', `/api/games/${g3}/names/${n3.nid}/remove`); T('没登录不能移出', r.s === 401, r);
  r = await H.call('POST', `/api/games/${g3}/names/${n3.nid}/remove`, undefined, 'H'); T('群主移出', r.s === 200 && await filled(g3) === 0, r);
  r = await join(C, g3, '球友Q', 'Q'); T('移出后不能再进', r.j.error === 'removed_from_game', r);

  // 被移出的人：同一部手机登录着，换另一种身份也进不来
  const inGame = async (g, u) => (await q(`select 1 from game_participants where game_id=$1 and user_id=$2 and status in ('pending','approved')`, [g, u])).length;
  r = await H.call('POST', `/api/games/${g1}/players/${uid.P}/remove`, undefined, 'H'); T('准备：移出账号', r.s === 200, r);
  r = await join(A, g1, '小明', 'P'); T('账号被移出后不能再写名字加入', r.s === 409 && r.j.error === 'removed_from_game' && await filled(g1) === 0, r);
  const g5 = await game(); await join(C, g5, '球友Q', 'Q'); r = await list(H, 'H');
  r = await H.call('POST', `/api/games/${g5}/names/${seat(r, g5).seats[1].nid}/remove`, undefined, 'H'); T('准备：移出名字', r.s === 200, r);
  for (const [n, p, b] of [['直接加入', `/api/games/${g5}/join`], ['申请', `/api/games/${g5}/requests`, {}], ['清单加入', `/api/board/${code}/join`, { game_id: g5 }]]) {
    r = await C.call('POST', p, b, 'Q'); T('名字被移出后不能再用账号' + n, r.s === 409 && r.j.error === 'removed_from_game' && !await inGame(g5, uid.Q), r);
    await q('delete from game_participants where game_id=$1 and user_id=$2', [g5, uid.Q]) }
  r = await C.call('POST', `/api/games/${g1}/join`, undefined, 'Q'); T('别的场照常能用账号加入', r.s === 200, r);
  const g6 = await game(); await A.call('POST', `/api/games/${g6}/join`, undefined, 'P'); await A.call('DELETE', `/api/games/${g6}/requests/me`, undefined, 'P'); T('准备：账号自己退出', !await inGame(g6, uid.P));
  r = await join(A, g6, '小明', 'P'); T('在别的场被移出过、这一场是自己退出的：照常能写名字加入', r.s === 200 && await filled(g6) === 1, r);

  // 熄灭
  await join(B, g2, '小红'); r = await list(H, 'H'); const n2 = seat(r, g2).seats.find(x => x.name === '小红');
  await q(`insert into app_switches(key, is_on) values ('off_board', true)`); r = await list(A); T('不看 off_board', r.s === 200, r);
  await q(`insert into app_switches(key, is_on) values ('off_names', true)`); r = await list(A); const j = await join(A, g3, '小明'); T('off_names：看不到也加不进', r.s === 404 && j.s === 404, [r, j]);
  r = await A.call('POST', '/api/names/leave', { game_id: g2 }); T('off_names：已加入的仍能退出', r.j.left === true, r);
  r = await H.call('POST', `/api/games/${g2}/names/${n2.nid}/remove`, undefined, 'H'); T('off_names：发起人仍能移出', r.s === 200 && await filled(g2) === 1, r); await q('delete from app_switches');
  r = await A.call('GET', '/api/names?code=x'); T('码格式不对', r.s === 400, r); r = await A.call('GET', '/api/names?code=zzzzzzzzzzzz'); T('码不存在', r.s === 404, r);
  await q('update host_boards set active=false'); r = await list(A); T('停用这位群主的链接', r.s === 404, r);
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { try { await admin?.end() } catch (_) { } c.stop() }
console.log(`names_api: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
