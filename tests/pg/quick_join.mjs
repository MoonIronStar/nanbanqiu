// 一个「加入」（#2181 原路走短，迁移 20270229）：打过球直接进、没打过等确认；少遇到 / 开打后 / 婉拒过 / 满员 / 屏蔽 / 女生局 / 移出 / 不再碰面照旧；off_quickjoin 回到原规则；旧接口不变。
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
  const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20270229_quick_join.sql'), 'utf8');
  let e1 = null; try { await admin.query(mig); await admin.query(mig) } catch (e) { e1 = e.message } T('迁移连跑两次不报错', !e1, e1);
  const perm = (await q(`select has_function_privilege('nbq_user', f, 'execute') u, has_function_privilege('nbq_viewer', f, 'execute') v, has_function_privilege('public', f, 'execute') p from (select 'api_enter(uuid,int,boolean)'::text f) x`))[0];
  T('执行权只给 nbq_user', perm.u && !perm.v && !perm.p, perm);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: U + '/auth/v1', aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const deps = { verify: makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) }), switchesTtlMs: 0,
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const r = await handleApi(new Request('https://x.test' + p, { method, headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: body === undefined ? undefined : JSON.stringify(body) }), deps);
    let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };
  // H 发起人（女）；K 打过、水平合适；L 打过、水平差很远；N 没打过；M 没打过的男生；X 无关球友
  const uid = {}, tok = {};
  for (const [i, k, utr, g] of [[1, 'H', 5, 'f'], [2, 'K', 5, 'm'], [3, 'L', 1.5, 'f'], [4, 'N', 5, 'f'], [5, 'M', 5, 'm'], [6, 'X', 5, 'f']]) {
    const auth = `${String(i).repeat(8)}-${String(i).repeat(4)}-4${String(i).repeat(3)}-8${String(i).repeat(3)}-${String(i).repeat(12)}`;
    uid[k] = (await q(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at, gender) values ($1,$2,$3,$4, now(), $5) returning id`, [auth, '+6140000040' + i, '球友' + k, utr, g]))[0].id; tok[k] = await token(auth) }
  const V = (await q(`insert into venues(name, short_name, suburb, location) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris', st_makepoint(145.05, -37.86)::geography) returning id`))[0].id;
  let hr = 0;
  const game = async (o = {}) => { const id = (await q(`insert into games(capacity, share_code, host_id, venue_id, starts_at, duration_min, game_type, utr_min, utr_max, filled, tags, join_mode)
      values ((case when $4::text = 'doubles' then 4 else 2 end), substr(md5(random()::text), 1, 8), $1,$2, date_trunc('hour', now()) + interval '2 days' + make_interval(hours => $3), 90, $4::text::game_type, 4, 8, $5, $6, $7) returning id`, [uid[o.host || 'H'], V, hr++ * 2, o.type || 'singles', o.filled || 0, o.tags || [], o.mode || 'approve']))[0].id;
    await q(`insert into game_participants(game_id, user_id, role, status, approved_at) values ($1,$2,'host','approved',now()) on conflict do nothing`, [id, uid[o.host || 'H']]); return id };
  const put = async (id, k) => q(`insert into game_participants(game_id, user_id, role, status, via, approved_at) values ($1,$2,'player','approved','instant',now())`, [id, uid[k]]);
  const past = async (id, st) => q(`update games set starts_at = now() - interval '3 days'${st ? `, status = '${st}'` : ''} where id = $1`, [id]);
  for (const k of ['K', 'L']) { const id = await game(); await put(id, k); await past(id) }
  const enter = async (k, id, body = {}) => { await q('delete from rate_hits'); return call('POST', `/api/games/${id}/enter`, k && tok[k], body) };
  const st = async (id, k) => (await q('select status, via, message, eta_min from game_participants where game_id=$1 and user_id=$2', [id, uid[k]]))[0];
  const ntf = async (id, kind) => (await q('select count(*)::int n from notifications where user_id=$1 and game_id=$2 and kind=$3', [uid.H, id, kind]))[0].n;

  let g = await game(), r = await enter(null, g); T('没登录 → 401', r.s === 401, r);
  r = await enter('K', g, { eta: 'x' }); T('eta 不是整数 → 422', r.s === 422, r);
  r = await enter('K', g); T('打过球 → 直接进', r.s === 200 && r.j.status === 'approved' && (await st(g, 'K')).status === 'approved', r);
  T('发起人收到「加入」，不是「申请」', await ntf(g, 'joined') === 1 && await ntf(g, 'request') === 0);
  r = await enter('K', g); T('再点一次 → already_applied', r.j.error === 'already_applied', r);
  r = await enter('N', g); T('满员 → game_full', r.j.error === 'game_full', r);
  g = await game(); r = await enter('L', g); T('打过球、水平不在范围 → 也直接进', r.j.status === 'approved', r);
  g = await game(); r = await enter('N', g); const n1 = await st(g, 'N');
  T('没打过 → 等确认，不带留言、不占位', r.j.status === 'pending' && n1.status === 'pending' && n1.message === null && await ntf(g, 'request') === 1 && await ntf(g, 'joined') === 0, [r, n1]);
  r = await enter('K', g); T('有人待确认时，打过球的照样先进', r.j.status === 'approved', r);

  // 「打过」只认算数的场次：取消的、还没打的都不算
  g = await game(); await put(g, 'M'); await past(g, 'cancelled'); g = await game(); await put(g, 'M');
  g = await game(); r = await enter('M', g); T('只有取消的 / 还没打的场次 → 仍等确认', r.j.status === 'pending', r);
  g = await game({ host: 'X' }); r = await enter('K', g); T('和别人打过不算，只看这场的发起人', r.j.status === 'pending', r);

  // 不用我确认：照旧
  g = await game({ mode: 'instant' }); r = await enter('N', g); T('instant 局、水平合适、没打过 → 直接进', r.j.status === 'approved', r);
  await q('update users set utr = 2 where id=$1', [uid.M]); g = await game({ mode: 'instant' }); r = await enter('M', g); T('instant 局、水平不合适、没打过 → 等确认', r.j.status === 'pending', r);

  // 开打后 30 分钟内：一律确认，带多久到；过了不行
  g = await game(); await q(`update games set starts_at = now() - interval '5 minutes' where id=$1`, [g]);
  r = await enter('K', g, { eta: 10 }); T('开打后打过球的也要确认，记下多久到', r.j.status === 'pending' && (await st(g, 'K')).eta_min === 10, r);
  g = await game(); await q(`update games set starts_at = now() - interval '31 minutes' where id=$1`, [g]); r = await enter('K', g, { eta: 10 }); T('开打 30 分钟后 → game_started', r.j.error === 'game_started', r);

  // 婉拒过 / 退出过 / 移出过
  g = await game(); await q(`insert into game_participants(game_id, user_id, role, status, via, decline_reason) values ($1,$2,'player','rejected','request','level')`, [g, uid.K]);
  r = await enter('K', g); T('这一场被亲手婉拒过 → 打过球也要再确认', r.j.status === 'pending', r);
  g = await game(); await q(`insert into game_participants(game_id, user_id, role, status, via, decline_reason) values ($1,$2,'player','rejected','request','full_auto')`, [g, uid.K]);
  r = await enter('K', g); T('只是当时满员没排上 → 打过球直接进', r.j.status === 'approved', r);
  r = await call('DELETE', `/api/games/${g}/requests/me`, tok.K); r = await enter('K', g); T('自己退出后能再直接进', r.j.status === 'approved', r);
  await call('POST', `/api/games/${g}/players/${uid.K}/remove`, tok.H); r = await enter('K', g); T('被移出 → removed_from_game', r.j.error === 'removed_from_game', r);

  g = await game({ tags: ['women'] }); r = await enter('K', g); T('女生局：打过球的男生也进不来', r.s >= 400 && !(await st(g, 'K')), r);
  r = await enter('L', g); T('女生局：打过球的女生直接进', r.j.status === 'approved', r);

  // 熄灭：回到原规则，没打过的不受影响
  await q(`insert into app_switches(key, is_on) values ('off_quickjoin', true)`);
  g = await game(); r = await enter('K', g); T('off_quickjoin 开 → 打过球也等确认', r.j.status === 'pending', r);
  g = await game({ mode: 'instant' }); r = await enter('K', g); T('off_quickjoin 开 → instant 局照旧直接进', r.j.status === 'approved', r);
  await q(`delete from app_switches where key='off_quickjoin'`);

  // 旧接口一字不变：旧前端照常
  g = await game(); r = await call('POST', `/api/games/${g}/join`, tok.K); T('旧 /join：没开「不用我确认」仍被拒', r.j.error === 'join_not_allowed', r);
  r = await call('POST', `/api/games/${g}/requests`, tok.K, { message: '你好' }); T('旧 /requests：打过球仍是申请，留言还在', r.j.status === 'pending' && (await st(g, 'K')).message === '你好', r);

  await q(`update users set pact_accepted_at = null where id=$1`, [uid.K]); g = await game(); r = await enter('K', g); T('没同意《球友约定》→ pact_required', r.j.error === 'pact_required', r);
  await q(`update users set pact_accepted_at = now() where id=$1`, [uid.K]);
  // 频率：和申请合计
  await q('delete from rate_hits'); let last; for (let i = 0; i < 11; i++) last = await call('POST', `/api/games/${await game()}/enter`, tok.K, {});
  T('一小时第 11 次 → apply_hourly_limit', last.j.error === 'apply_hourly_limit', last);

  await q(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'less')`, [uid.H, uid.K]);
  g = await game(); r = await enter('K', g); T('「少遇到」：打过球也等确认，不露原因', r.s === 200 && r.j.status === 'pending' && Object.keys(r.j).join() === 'status', r);
  g = await game({ mode: 'instant' }); r = await enter('K', g); T('「少遇到」：instant 局也等确认', r.j.status === 'pending', r);

  // 不再碰面：按普通满员处理
  await q(`delete from player_prefs`); await q('insert into blocks(blocker_id, blocked_id) values ($1,$2)', [uid.X, uid.K]);
  g = await game({ type: 'doubles' }); await put(g, 'X'); r = await enter('K', g); const old = await call('POST', `/api/games/${g}/requests`, tok.K, {});
  T('局里有不再碰面的人 → 进不来，报错和原来的申请一样', r.s >= 400 && r.j.error === old.j.error && !(await st(g, 'K')), [r, old]);
  await q('insert into blocks(blocker_id, blocked_id) values ($1,$2)', [uid.H, uid.L]);
  g = await game(); r = await enter('L', g); T('被屏蔽 → 打过球也进不来', r.s >= 400 && !(await st(g, 'L')), r);
} finally { try { await admin?.end() } catch (_) { } c.stop() }
console.log(`quick_join: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
