// 球友偏好（ADR 0031）。S1：「对方视角不变」——发起人 H 对 TA 设了「少遇到」后，TA 经接口看到的一切与「没标」时相同，
//   或与一个普通常见的状态相同：直接加入局显示成「需要确认」（普通局也会这样）、加入 / 邀约被拒的返回与普通情况逐字相同（不带 less）。
//   第三人、H 自己看到的不变；取消少遇到后恢复。经 HTTP 层（server/api/handler.mjs）连真实数据库跑。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);

  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const connect = async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl };
  const deps = { verify, db: makeDb(connect) };
  const call = async (method, p, tok, body) => { const init = { method, headers: tok ? { Authorization: 'Bearer ' + tok } : {} };
    if (body !== undefined) { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json' }
    const r = await handleApi(new Request('https://x.test' + p, init), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };

  const AH = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', AT = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb', AX = '33333333-cccc-4ccc-8ccc-cccccccccccc';
  await admin.query(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at) values ($1,'+61400000001','发起人H',6.0, now()), ($2,'+61400000002','球友T',6.0, now()), ($3,'+61400000003','第三人X',6.0, now())`, [AH, AT, AX]);
  const uid = async a => (await admin.query('select id from users where auth_id = $1', [a])).rows[0].id; const H = await uid(AH), TA = await uid(AT), X = await uid(AX);
  const tH = await token(AH), tT = await token(AT), tX = await token(AX);
  const V = (await admin.query(`insert into venues(name, short_name, suburb, location) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris', st_makepoint(145.05, -37.86)::geography) returning id`)).rows[0].id;
  const slot = async (off, hm) => (await admin.query(`select ((mel_today() + $1::int)::timestamp + $2::time) at time zone 'Australia/Melbourne' as t`, [off, hm])).rows[0].t.toISOString();
  const mk = async (code, mode, startSql) => (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, note, join_mode)
    values ($1,$2,$3, ${startSql}, 90, 'singles', 2, 4, 8, 'public', '来一场', $4) returning id`, [code, H, V, mode])).rows[0].id;
  const GI = await mk('Ins1', 'instant', "now() + interval '1 hour'");      // 直接加入（开打前 2 小时内才允许）
  const GA = await mk('Apr1', 'approve', "now() + interval '30 hours'");    // 普通的需要确认局
  const t18 = await slot(2, '18:00'), IV = to => ({ to_user: to, starts_at: t18, ends_at: new Date(+new Date(t18) + 90 * 6e4).toISOString(), venue_id: V, game_type: 'singles' });

  const byCode = (r, code) => (r.j.games || []).find(g => g.share_code === code);
  const strip = r => JSON.stringify((r.j.games || [r.j.game]).map(g => ({ ...g, join_mode: undefined })));
  const less = on => on ? admin.query(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'less') on conflict (user_id, target_id) do update set pref = 'less'`, [H, TA])
    : admin.query(`delete from player_prefs where user_id = $1 and target_id = $2`, [H, TA]);

  // ① 没标时的样子（基线）
  const L0 = await call('GET', '/api/games', tT), S0 = await call('GET', '/api/game?code=Ins1', tT);
  T('基线：TA 在列表里看到直接加入局', L0.s === 200 && byCode(L0, 'Ins1')?.join_mode === 'instant' && byCode(L0, 'Apr1')?.join_mode === 'approve', L0.j);
  T('基线：TA 打开分享码看到直接加入', S0.s === 200 && S0.j.game.join_mode === 'instant', S0.j);

  // ② H 对 TA 设少遇到
  await less(true);
  const L1 = await call('GET', '/api/games', tT), S1 = await call('GET', '/api/game?code=Ins1', tT);
  T('列表：直接加入局在 TA 这里显示成需要确认', byCode(L1, 'Ins1')?.join_mode === 'approve', byCode(L1, 'Ins1'));
  T('列表：除加入方式外逐字段相同（局数、顺序、余位、发起人…）', strip(L1) === strip(L0), [strip(L0), strip(L1)]);
  T('列表：普通的需要确认局不变', byCode(L1, 'Apr1')?.join_mode === 'approve');
  T('分享码：显示需要确认，其余逐字段相同', S1.j.game.join_mode === 'approve' && strip(S1) === strip(S0), S1.j);
  T('返回里没有任何「少遇到」字样', !/less|少遇到|pref/.test(JSON.stringify([L1.j, S1.j])), [L1.j, S1.j]);

  // ③ 第三人、发起人自己看到的不变
  const LX = await call('GET', '/api/games', tX); T('第三人 X：仍是直接加入', byCode(LX, 'Ins1')?.join_mode === 'instant', byCode(LX, 'Ins1'));
  const LH = await call('GET', '/api/games', tH); T('发起人 H 自己：仍是直接加入', byCode(LH, 'Ins1')?.join_mode === 'instant');
  const MH = await call('GET', '/api/games/mine', tH); T('发起人 H 的「我的球局」：仍是直接加入', byCode(MH, 'Ins1')?.join_mode === 'instant', MH.j);

  // ④ 加入被拒的返回与普通需要确认局逐字相同（旧前台 / 刚设完还没刷新时会走到这里）
  const J1 = await call('POST', `/api/games/${GI}/join`, tT), J0 = await call('POST', `/api/games/${GA}/join`, tT);
  T('直接加入被拦：409 join_not_allowed', J1.s === 409 && J1.j.error === 'join_not_allowed', J1);
  T('被拦的返回 = 普通需要确认局的返回（不带 detail）', J1.s === J0.s && JSON.stringify(J1.j) === JSON.stringify(J0.j), [J1, J0]);

  // ⑤ 申请照常；TA 的「我的球局」里同样显示需要确认
  const A1 = await call('POST', `/api/games/${GI}/requests`, tT, { message: '' }); T('TA 申请照常 → pending', A1.s === 200 && A1.j.status === 'pending', A1);
  const MT = await call('GET', '/api/games/mine', tT); T('TA 的「我的球局」：同一局也显示需要确认', byCode(MT, 'Ins1')?.join_mode === 'approve', MT.j);

  // ⑥ 约 H：返回与 H 自己关闭邀约时逐字相同
  const I1 = await call('POST', '/api/invites', tT, IV(H));
  await less(false); await admin.query(`update users set invite_from = 'none' where id = $1`, [H]);
  const I0 = await call('POST', '/api/invites', tT, IV(H));
  await admin.query(`update users set invite_from = 'all' where id = $1`, [H]);
  T('约 H 被拦：403 invite_closed', I1.s === 403 && I1.j.error === 'invite_closed', I1);
  T('被拦的返回 = H 自己关闭邀约时的返回（不带 detail）', I1.s === I0.s && JSON.stringify(I1.j) === JSON.stringify(I0.j), [I1, I0]);

  // ⑦ 改回随缘：恢复直接加入
  const L2 = await call('GET', '/api/games', tT); T('改回随缘后：TA 又看到直接加入', byCode(L2, 'Ins1')?.join_mode === 'instant', byCode(L2, 'Ins1'));
  // ⑧ 多遇到不影响加入方式
  await admin.query(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'more')`, [H, TA]);
  const L3 = await call('GET', '/api/games', tT); T('多遇到：加入方式不变', byCode(L3, 'Ins1')?.join_mode === 'instant');
  // ⑨ 没登录（匿名浏览）不受影响
  const LN = await call('GET', '/api/games'); T('匿名浏览：仍是直接加入', LN.s === 200 && byCode(LN, 'Ins1')?.join_mode === 'instant', LN.j);

  await new Promise(r => setTimeout(r, 200));
  const left = +(await admin.query(`select count(*) n from pg_stat_activity where usename = 'nbq_api'`)).rows[0].n;
  T('请求结束后 nbq_api 的连接全部关闭', left === 0, left);
} catch (e) { fail++; console.log('FAIL 异常', e.stack || e.message) }
finally { try { await admin?.end() } catch (_) { } c.stop() }
console.log(`pref_v2: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
