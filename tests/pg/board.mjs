// 本周球局单（#2125 ②）：清单读取（匿名 / 登录 / 停用 / 熄灭）、清单直接加入（不要求「不用我确认」，其余限制照旧）、发局上限 10、注销。经 handleApi 走一遍。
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
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const q = async (s, p) => (await admin.query(s, p)).rows;
  const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20270216_host_board.sql'), 'utf8');
  let e1 = null; try { await admin.query(mig); await admin.query(mig) } catch (e) { e1 = e.message } T('迁移连跑两次不报错', !e1, e1);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: U + '/auth/v1', aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const deps = { verify: makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) }), switchesTtlMs: 0,
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const r = await handleApi(new Request('https://x.test' + p, { method, headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: body === undefined ? undefined : JSON.stringify(body) }), deps);
    let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };

  const uid = {}, tok = {};
  for (const [i, k, utr, g] of [[1, 'H', 5, 'f'], [2, 'P', 5, 'm'], [3, 'Q', 5, 'f'], [4, 'Lo', 2, null], [5, 'R', 5, null]]) {
    const auth = `${String(i).repeat(8)}-${String(i).repeat(4)}-4${String(i).repeat(3)}-8${String(i).repeat(3)}-${String(i).repeat(12)}`;
    uid[k] = (await q(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at, gender) values ($1,$2,$3,$4, now(), $5) returning id`, [auth, '+6140000030' + i, '球友' + k, utr, g]))[0].id; tok[k] = await token(auth) }
  const V = (await q(`insert into venues(name, short_name, suburb, location) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris', st_makepoint(145.05, -37.86)::geography) returning id`))[0].id;
  const slot = async (off, hm) => (await q(`select ((mel_today() + $1::int)::timestamp + $2::time) at time zone 'Australia/Melbourne' as t`, [off, hm]))[0].t.toISOString();
  const NG = async (off, hm, extra = {}) => ({ venue_id: V, starts_at: await slot(off, hm), duration_min: 90, game_type: 'singles', utr_min: 4, utr_max: 8, ...extra });
  const post = async (who, body) => { const r = await call('POST', '/api/games', tok[who], body); T('准备：发局 ' + body.starts_at, r.s === 200, r); return r.j };
  const g1 = await post('H', await NG(1, '18:00')), g2 = await post('H', await NG(2, '19:00', { game_type: 'doubles' })), gw = await post('H', await NG(3, '18:00', { tags: ['women'] })),
    far = await post('H', await NG(6, '18:00')), other = await post('P', await NG(2, '18:00'));

  await q(`update games set starts_at = starts_at + interval '4 days' where id=$1`, [far.id]);   // 发局只能选 7 天内，这里直接改库造一场更远的
  let r = await call('POST', '/api/me/board'); T('取清单码：没登录 → 401', r.s === 401 && r.j.error === 'login_required', r);
  r = await call('POST', '/api/me/board', tok.H); const code = r.j.code; T('取清单码：12 位小写字母数字', r.s === 200 && /^[a-z0-9]{12}$/.test(code), r);
  r = await call('POST', '/api/me/board', tok.H); T('再取一次是同一个码', r.j.code === code, r);
  const board = (who, extra = '') => call('GET', `/api/board?code=${code}${extra}`, who && tok[who]);
  r = await board();
  T('匿名清单：发起人昵称头像、7 天内公开场次；女生局和 7 天外不列', r.s === 200 && r.j.host.nickname === '球友H' && r.j.own === false && r.j.games.map(x => x.id).join() === [g1.id, g2.id].join(), r.j);
  T('清单不带手机号、登录身份', !/\+614|auth_id|phone/.test(JSON.stringify(r.j)), r.j);
  r = await board('Q'); T('女生登录后看得到女生局', r.s === 200 && r.j.games.some(x => x.id === gw.id), r.j);
  r = await board('H'); T('发起人看自己的清单：own = true', r.j.own === true, r.j);
  r = await call('GET', '/api/board?code=zzzzzzzzzzzz'); T('码不存在 → 404', r.s === 404, r);
  r = await call('GET', '/api/board?code=ABC'); T('码格式不对 → 400', r.s === 400, r);

  const join = (who, id, cd = code) => call('POST', `/api/board/${cd}/join`, who && tok[who], { game_id: id });
  r = await join(null, g1.id); T('清单加入：没登录 → 401', r.s === 401, r);
  r = await join('P', 'x'); T('game_id 不对 → 422', r.s === 422, r);
  r = await join('P', g1.id, 'zzzzzzzzzzzz'); T('清单码不对 → 404', r.s === 404 && r.j.error === 'not_found', r);
  r = await join('Q', other.id); T('场次不属于这张清单 → 404', r.s === 404, r);
  r = await join('P', far.id); T('7 天以外的场次不能从清单加入', r.s === 404, r);
  r = await call('POST', `/api/games/${g1.id}/join`, tok.P); T('同一场从发现页直接加入仍被拒（原规则不变）', r.s === 409 && r.j.error === 'join_not_allowed', r);
  r = await join('Lo', g1.id); T('水平不在区间 → level_mismatch（前台转申请）', r.j.error === 'level_mismatch', r);
  r = await join('P', g1.id); T('清单直接加入（发起人没开「不用我确认」）', r.s === 200 && r.j.status === 'approved', r);
  r = await join('P', g1.id); T('再点一次 → already_applied', r.j.error === 'already_applied', r);
  r = await join('R', g1.id); T('满员 → game_full', r.j.error === 'game_full', r);
  T('发起人收到「加入」通知', (await q(`select 1 from notifications where user_id=$1 and kind='joined' and game_id=$2`, [uid.H, g1.id])).length === 1);
  const no = (await q('select member_no from users where id=$1', [uid.P]))[0].member_no;
  r = await board(null, `&j=${g1.share_code}.${no}`); T('分享带的加入者对得上 → 回昵称', r.j.joiner && r.j.joiner.nickname === '球友P' && r.j.games[0].players.join() === '球友P', r.j);
  r = await board(null, `&j=${g2.share_code}.${no}`); T('对不上 → 不回昵称', r.j.joiner === null, r.j);

  await q(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'less')`, [uid.H, uid.R]);
  r = await join('R', g2.id); T('「少遇到」→ join_not_allowed，不露原因', r.j.error === 'join_not_allowed' && !r.j.detail, r);
  r = await board('R'); T('「少遇到」的人看清单：direct = false，看不出被标', r.j.games.every(x => x.direct === false), r.j);
  r = await call('POST', `/api/games/${g2.id}/players/${uid.P}/remove`, tok.H); r = await join('P', g2.id); T('加入后', r.j.status === 'approved', r);
  r = await call('POST', `/api/games/${g2.id}/players/${uid.P}/remove`, tok.H); T('发起人移出', r.s === 200, r);
  r = await join('P', g2.id); T('被移出后不能从清单再加入', r.j.error === 'removed_from_game', r);
  await q('insert into blocks(blocker_id, blocked_id) values ($1,$2)', [uid.H, uid.Q]);
  r = await join('Q', g2.id); T('被屏蔽 → 加入不了', r.s === 404 || r.j.error === 'blocked', r);
  r = await board('Q'); T('被屏蔽的人看不到场次', r.s === 200 && r.j.games.length === 0, r.j);
  await q(`update games set starts_at = now() - interval '5 minutes' where id=$1`, [g2.id]);
  r = await board(); T('开打了的场次从清单撤下', !r.j.games.some(x => x.id === g2.id), r.j);

  // 发局上限 5 → 10（此时 H 进行中 3 场：g1、gw、far）
  let last = null; for (let i = 0; i < 9 && !(last && last.s !== 200); i++) { await q(`delete from rate_hits`); last = await call('POST', '/api/games', tok.H, await NG(4 + (i % 2), ['09:00', '11:00', '13:00', '15:00', '17:00'][i % 5])) }
  const open = +(await q(`select count(*) from games where host_id=$1 and status in ('open','full') and starts_at > now()`, [uid.H]))[0].count;
  T('进行中最多 10 场', open === 10 && last.j.error === 'game_open_limit', [open, last.j]);
  T('每天最多发 10 场', +(await q(`select max_hits from rate_rules where rule='game_day'`))[0].max_hits === 10);

  // 批量发布（③）：整批成功 / 整批回滚
  const n = async u => +(await q('select count(*) from games where host_id=$1', [uid[u]]))[0].count;
  const bodies = async times => Promise.all(times.map(([d, t]) => NG(d, t)));
  const n0 = await n('R'); r = await call('POST', '/api/games/batch', tok.R, { games: await bodies([[1, '09:00'], [2, '09:00'], [3, '09:00']]) });
  T('批量发 3 场：返回 3 个分享码', r.s === 200 && r.j.games.length === 3 && r.j.games.every(g => g.share_code) && await n('R') === n0 + 3, r);
  r = await call('POST', '/api/games/batch', tok.R, { games: [...await bodies([[4, '09:00']]), { ...(await NG(5, '09:00')), duration_min: 45 }] });
  T('第二场不合格：整批不发，detail 指出第几场', r.s === 422 && r.j.detail === 'n1' && await n('R') === n0 + 3, r);
  r = await call('POST', '/api/games/batch', tok.H, { games: await bodies([[6, '19:00']]) });
  T('进行中已满 10 场：批量同样拒绝', r.j.error === 'game_open_limit' && r.j.detail === 'n0', r);
  r = await call('POST', '/api/games/batch', tok.R, { games: [] }); const r8 = await call('POST', '/api/games/batch', tok.R, { games: Array(8).fill(await NG(1, '11:00')) });
  T('空批 / 超过 7 场 → 422', r.s === 422 && r8.s === 422 && await n('R') === n0 + 3, [r.s, r8.s]);
  T('没登录不能批量发', (await call('POST', '/api/games/batch', null, { games: [] })).s === 401);

  await q(`insert into app_switches(key, is_on) values ('off_board', true)`);
  r = await board(); const r2 = await join('R', g1.id); T('off_board：清单和清单加入都当不存在', r.s === 404 && r2.s === 404, [r.s, r2.s]);
  await q(`delete from app_switches where key='off_board'`);
  await q(`update host_boards set active=false where host_id=$1`, [uid.H]); r = await board(); T('后台停用 → 404', r.s === 404, r);
  await q(`update host_boards set active=true where host_id=$1`, [uid.H]);
  r = await call('DELETE', '/api/me', tok.H); T('发起人注销', r.s === 200, r);
  r = await board(); T('注销后清单打不开', r.s === 404, r);
  await call('POST', '/api/me/restore', tok.H); r = await board(); T('恢复账号后原链接照旧', r.s === 200, r);
  await call('DELETE', '/api/me', tok.H); await q(`update users set status_since = now() - interval '31 days' where id=$1`, [uid.H]); await q('select job_anonymize_deleted()');
  T('注销满 30 天：清单删掉', !(await q('select 1 from host_boards where host_id=$1', [uid.H])).length);
} finally { try { await admin?.end() } catch (_) { } c.stop() }
console.log(`pg/board: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
