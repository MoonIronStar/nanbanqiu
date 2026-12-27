// 通知全流程场景（真 PostgreSQL + 真定时任务 job_* + 真发送程序 dispatch + 假推送）：
//   把「球局生命周期 × 各种意外」串起来：取消的局、没凑齐的局、有人中途退出、被确认爽约、发送程序停摆后恢复、
//   账号注销 / 封禁、同一台手机换账号、推送服务临时故障。每个场景断言「该收到的收到、不该收到的一条都没有（含推送）」。
//   单条规则的细节在 notify.mjs / jobs.mjs；这里只管「串起来之后」的行为。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { dispatch } = await import(pathToFileURL(path.join(DIR, 'server/notify/sender.mjs')));
const R = await import(pathToFileURL(path.join(DIR, 'server/notify/rules.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// ---------- 纯规则（不用数据库） ----------
{
  const now = Date.parse('2027-03-10T03:00:00Z'), g = { status: 'open', starts_at: new Date(now + 5 * 36e5) }, n = (kind, o = {}) => ({ id: 1, user_id: 'u', kind, created_at: new Date(now - 60e3), ...o });
  const st = (kind, ctx = {}, o = {}) => R.staleReason(n(kind, o), { game: g, spotsLeft: 2, myStatus: 'approved', user: { status: 'active' }, ...ctx }, now);
  T('规则：注销的人什么都不推', st('badge', { user: { status: 'deleted' } }) === 'user_gone' && st('account_status', { user: { status: 'deleted' } }) === 'user_gone');
  T('规则：封禁的人只收账号状态', st('chat', { user: { status: 'banned' } }) === 'user_gone' && st('account_status', { user: { status: 'banned' } }) === null);
  T('规则：暂停 / 审核中的人照常收', st('chat', { user: { status: 'suspended' } }) === null && st('soon', { user: { status: 'review' } }) === null);
  T('规则：到期超过 24 小时不补推；账号状态 / 爽约反馈不受限', st('badge', {}, { created_at: new Date(now - 25 * 36e5) }) === 'too_old' && st('account_status', {}, { created_at: new Date(now - 72 * 36e5) }) === null && st('noshow', {}, { created_at: new Date(now - 72 * 36e5) }) === null && st('noshow_result', {}, { created_at: new Date(now - 72 * 36e5) }) === null);
  T('规则：夜间顺延过的按「顺延到的时间」算年龄，不按创建时间', st('badge', {}, { created_at: new Date(now - 14 * 36e5), send_after: new Date(now - 60e3) }) === null);
  T('规则：还缺人 → 已满 / 已不是招募中 不推', st('unfilled', { spotsLeft: 0 }) === 'full_or_joined' && R.staleReason(n('unfilled'), { game: { ...g, status: 'full' }, spotsLeft: 1, user: { status: 'active' } }, now) === 'full_or_joined' && st('unfilled') === null);
  T('规则：评价提醒只给还在名单里的人', st('recap', { myStatus: 'left' }) === 'not_in_game' && st('recap', { myStatus: null }) === 'not_in_game');
  T('规则：推送服务 5xx / 429 / 网络错误算临时故障，其他 4xx 不算', [0, 408, 429, 500, 503].every(R.transientStatus) && ![400, 401, 403, 404, 410, 413].some(R.transientStatus));
  T('规则：「30 分钟后开打」在推送服务那边只留 25 分钟，其余默认 6 小时', R.ttlFor('soon') === 1500 && R.ttlFor('approved') === 21600 && R.ttlFor('unfilled') === 3600);
}

const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const M = 60e3, H = 36e5;
  const BASE = Date.now(), iso = t => new Date(t).toISOString();
  // 夜间不打扰对测试没意义（真实时钟随时可能是夜里）：把城市的静音时段改成空，夜间顺延另有 notify.mjs 测
  await q(`update cities set quiet_start='00:00', quiet_end='00:00'`);
  const job = async (name, at) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query('set local role nbq_service'); const r = await cl.query(`select ${name}($1::timestamptz) as n`, [iso(at)]); await cl.query('commit'); return r.rows[0].n }
    catch (e) { await cl.query('rollback').catch(() => { }); return 'ERR ' + e.message } finally { cl.release() } };
  const JOBS = ['job_expire_applications', 'job_start_checks', 'job_soon_reminders', 'job_unfilled_reminders', 'job_recap_notices'];
  // 任务写的通知 created_at 是数据库真时钟；模拟「那一刻」要把还没发的新通知对齐到 at，否则发送程序（now = at）认为它还没到期
  const jobsAt = async at => { for (const j of JOBS) { const r = await job(j, at); if (typeof r === 'string') T('任务不报错 ' + j, false, r) }
    await q(`update notifications set created_at=$1 where pushed_at is null and created_at > $1`, [iso(at)]) };
  const calls = []; let pushStatus = {};
  const push = { async send(sub, p) { calls.push({ ep: sub.endpoint, kind: p.data.kind, gid: p.data.game_id, title: p.title }); return { status: pushStatus[sub.endpoint] ?? 201 } } };
  const run = at => dispatch(pool, { push, now: at });
  const pushed = (ep, kind, gid) => calls.filter(x => x.ep === ep && (!kind || x.kind === kind) && (!gid || x.gid === gid)).length;
  const nn = async (uid, kind, gid) => +(await one(`select count(*) from notifications where user_id=$1 and kind=$2 and ($3::uuid is null or game_id=$3)`, [uid, kind, gid || null])).count;

  let un = 0;
  const user = async (name, ep = true) => { const id = (await one(`insert into users(phone_e164,nickname,utr,pact_accepted_at,wechat_id) values ($1,$2,5,now(),'wx'||$2) returning id`, ['+6140100' + String(++un).padStart(4, '0'), name])).id;
    if (ep) await q(`insert into user_devices(user_id,platform,push_endpoint,push_p256dh,push_auth) values ($1,'mobile',$2,'p','a')`, [id, 'ep-' + name]); return id };
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status) values ('Brighton TC','Brighton TC','Brighton','3186','POINT(145 -37.9)','{hard}','active') returning id`)).id;
  let gn = 0;
  // 球局开在「现在之前」：v_counted_games 用数据库真时钟，只有已结束的局才算数；各任务用 p_now 参数模拟「那一刻」
  const game = async (host, { startAgo = 4 * H, cap = 4, vis = 'public' } = {}) => (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,created_at,time_set_at,visibility)
      values ($1,$2,$3,$4,90,'doubles',$5,3,7,$6,$6,$7) returning id,starts_at`, ['sc' + (++gn), host, V, iso(BASE - startAgo), cap, iso(BASE - startAgo - 3 * 24 * H), vis]));
  const join = (g, u, status = 'approved') => q(`insert into game_participants(game_id,user_id,status,approved_at,decided_at,created_at) values ($1,$2,$3,$4,$4,$5)`, [g.id, u, status, iso(+g.starts_at - 2 * 24 * H), iso(+g.starts_at - 2 * 24 * H - H)]);
  const S = g => +g.starts_at;

  // ============ 场景 1：发起人取消的局——取消之后不会再有任何「这局」的提醒 ============
  {
    const H1 = await user('H1'), A1 = await user('A1'), B1 = await user('B1'), P1 = await user('P1'); const g = await game(H1);
    await join(g, A1); await join(g, B1); await join(g, P1, 'pending');
    await q(`update notifications set pushed_at=now()`);   // 建数据产生的通知不算
    // 取消发生在开打前 3 小时（与 api_game_cancel 同一写法）
    await q(`update games set status='cancelled', cancelled_at=$2 where id=$1`, [g.id, iso(S(g) - 3 * H)]);
    await q(`insert into notifications(user_id,kind,game_id,actor_id,created_at) select user_id,'game_cancelled',$1,$2,$3 from game_participants where game_id=$1 and role='player' and status in ('approved','rejected')`, [g.id, H1, iso(S(g) - 3 * H)]);
    // 取消前已经排在队里、还没推出去的提醒（发送程序刚好慢了一步）
    const queued = [];
    for (const [u, k] of [[H1, 'request'], [A1, 'soon'], [H1, 'unfilled'], [A1, 'reopen'], [B1, 'changed']]) queued.push((await one(`insert into notifications(user_id,kind,game_id,actor_id,created_at) values ($1,$2,$3,$4,$5) returning id`, [u, k, g.id, B1, iso(S(g) - 3 * H)])).id);
    await run(S(g) - 3 * H);
    T('1 取消前排队的 request / soon / unfilled / reopen / changed：全部作废不推', calls.filter(x => ['request', 'soon', 'unfilled', 'reopen', 'changed'].includes(x.kind) && x.gid === g.id).length === 0
      && (await q(`select 1 from notifications where id = any($1) and pushed_at is null`, [queued])).rows.length === 0, calls);
    T('1 取消时：已确认的球友各收到一条取消推送', pushed('ep-A1', 'game_cancelled') === 1 && pushed('ep-B1', 'game_cancelled') === 1, calls);
    const before = calls.length;
    // 时间一路走到赛后：每个任务都跑，每一刻都发送
    for (const d of [-2 * H - 5 * M, -25 * M, 5 * M, 40 * M, 3 * H, 6 * H, 26 * H]) { await jobsAt(S(g) + d); await run(S(g) + d) }
    const left = (await q(`select kind::text, user_id from notifications where game_id=$1 and kind in ('soon','unfilled','unfilled_end','recap','expired','reopen') and id <> all($2)`, [g.id, queued])).rows;   // 排除上面手工塞进队列的
    T('1 取消的局：没有生成 soon / unfilled / unfilled_end / recap / expired', left.length === 0, left);
    T('1 取消的局：取消之后一条推送都没有', calls.length === before, calls.slice(before));
  }

  // ============ 场景 2：没凑齐的局（只有发起人）——发起人收「还缺人」「没凑齐」，没有「打得怎么样」 ============
  {
    const H2 = await user('H2'); const g = await game(H2, { startAgo: 6 * H });
    await q(`update notifications set pushed_at=now()`);
    for (const d of [-2 * H + 5 * M, -25 * M, 5 * M, 40 * M, 3 * H, 8 * H]) { await jobsAt(S(g) + d); await run(S(g) + d) }
    T('2 没凑齐：开打前 2 小时提醒一次、开打后 30 分钟「没凑齐」一次', await nn(H2, 'unfilled', g.id) === 1 && await nn(H2, 'unfilled_end', g.id) === 1, [await nn(H2, 'unfilled', g.id), await nn(H2, 'unfilled_end', g.id)]);
    T('2 没凑齐：只发起人一个人，不发「30 分钟后开打」和「打得怎么样」', await nn(H2, 'soon', g.id) === 0 && await nn(H2, 'recap', g.id) === 0);
    T('2 没凑齐：推送各一次', pushed('ep-H2', 'unfilled', g.id) === 1 && pushed('ep-H2', 'unfilled_end', g.id) === 1, calls.filter(x => x.ep === 'ep-H2'));
  }

  // ============ 场景 3：正常打完——开打前提醒一次、赛后 1 小时评价提醒一次，之后不再重复 ============
  {
    const H3 = await user('H3'), A3 = await user('A3'), L3 = await user('L3'), N3 = await user('N3'); const g = await game(H3, { cap: 4 });
    await join(g, A3); await join(g, L3); await join(g, N3);
    await q(`update notifications set pushed_at=now()`);
    // L3 在开打前 1 小时退出；N3 打完后被发起人确认爽约
    await q(`update game_participants set status='left', left_at=$3 where game_id=$1 and user_id=$2`, [g.id, L3, iso(S(g) - H)]);
    await q(`insert into noshow_reports(game_id,reporter_id,target_id) values ($1,$2,$3)`, [g.id, H3, N3]);
    for (const d of [-25 * M, 40 * M, 2 * H + 5 * M, 3 * H, 20 * H]) { await jobsAt(S(g) + d); await run(S(g) + d) }
    T('3 正常打完：留下的人开打前各收到一条、赛后各收到一条评价提醒', [['ep-H3'], ['ep-A3']].every(([e]) => pushed(e, 'soon', g.id) === 1 && pushed(e, 'recap', g.id) === 1), calls.filter(x => x.gid === g.id));
    T('3 中途退出的人：不收「开打」「评价」提醒', pushed('ep-L3', 'soon') === 0 && pushed('ep-L3', 'recap') === 0 && await nn(L3, 'recap', g.id) === 0);
    T('3 被确认爽约的人：不收「评价」提醒（只会收到爽约反馈）', pushed('ep-N3', 'recap') === 0 && await nn(N3, 'recap', g.id) === 0, await nn(N3, 'recap', g.id));
  }

  // ============ 场景 4：发送程序停摆后恢复——过期的提醒不再补推 ============
  {
    const H4 = await user('H4'), A4 = await user('A4'); const g = await game(H4, { startAgo: 40 * H, cap: 2 });
    await join(g, A4); await q(`update notifications set pushed_at=now()`);
    const old = async kind => (await one(`insert into notifications(user_id,kind,game_id,actor_id,created_at) values ($1,$2,$3,$4,$5) returning id`, [A4, kind, g.id, H4, iso(BASE - 30 * H)])).id;
    const nRecap = await old('recap');
    const nBadge = (await one(`insert into notifications(user_id,kind,created_at) values ($1,'badge',$2) returning id`, [A4, iso(BASE - 30 * H)])).id;
    const nFresh = (await one(`insert into notifications(user_id,kind,created_at) values ($1,'badge',$2) returning id`, [A4, iso(BASE - 5 * M)])).id;
    await run(BASE);
    const done = async id => (await one(`select pushed_at is not null p, (select string_agg(channel||'/'||reason, ',') from notification_deliveries where notification_id=$1) d from notifications where id=$1`, [id]));
    T('4 积压 30 小时的「打得怎么样」：不再推送（收件箱保留）', pushed('ep-A4', 'recap') === 0 && (await done(nRecap)).d === 'none/stale:too_old', await done(nRecap));
    T('4 积压 30 小时的徽章通知：也不推', (await done(nBadge)).d === 'none/stale:too_old', await done(nBadge));
    T('4 5 分钟前的徽章通知：照常推', pushed('ep-A4', 'badge') === 1 && /push_mobile/.test((await done(nFresh)).d || ''), await done(nFresh));
  }

  // ============ 场景 5：开打前 2 小时的「还缺人」，推送前已经凑齐 → 不推 ============
  {
    const H5 = await user('H5'), A5 = await user('A5'), B5 = await user('B5'); const g = await game(H5, { startAgo: -3 * H, cap: 2 });   // 3 小时后开打
    await q(`update notifications set pushed_at=now()`);
    await job('job_unfilled_reminders', S(g) - 2 * H + 5 * M);
    await join(g, A5); await q(`update games set status='full' where id=$1`, [g.id]);   // 通知排队期间凑齐了
    await run(S(g) - 2 * H + 6 * M);
    T('5 「还缺人」排队期间已凑齐：不推', await nn(H5, 'unfilled', g.id) === 1 && pushed('ep-H5', 'unfilled') === 0, calls.filter(x => x.ep === 'ep-H5'));
    void B5;
  }

  // ============ 场景 6：账号状态——注销 / 封禁的人不收球局提醒；封禁的人仍收到账号状态通知 ============
  {
    const D6 = await user('D6'), B6 = await user('B6'), O6 = await user('O6'); const g = await game(O6, { startAgo: -3 * H });
    await q(`update notifications set pushed_at=now()`);
    await q(`update users set status='deleted', status_since=now() where id=$1`, [D6]);
    await q(`update users set status='banned', status_since=now() where id=$1`, [B6]);
    for (const [u, k] of [[D6, 'request'], [D6, 'chat'], [D6, 'badge'], [B6, 'approved'], [B6, 'chat'], [B6, 'account_status']]) await q(`insert into notifications(user_id,kind,game_id,actor_id,created_at) values ($1,$2,$3,$4,$5)`, [u, k, ['request', 'approved'].includes(k) ? g.id : null, ['request', 'approved', 'chat'].includes(k) ? O6 : null, iso(BASE - M)]);
    await run(BASE);
    T('6 已注销的人：不推送', calls.filter(x => x.ep === 'ep-D6').length === 0, calls.filter(x => x.ep === 'ep-D6'));
    T('6 被封禁的人：只收账号状态通知', calls.filter(x => x.ep === 'ep-B6').map(x => x.kind).join() === 'account_status', calls.filter(x => x.ep === 'ep-B6'));
  }

  // ============ 场景 7：同一台手机换账号——上一个账号的提醒不会推到这台手机 ============
  {
    const X7 = await user('X7', false), Y7 = await user('Y7', false);
    // X7 在这台手机订阅过推送，没来得及退订（离线 / 登录过期）；之后 Y7 在同一浏览器登录并订阅（同一个 endpoint）
    await q(`insert into user_devices(user_id,platform,push_endpoint,push_p256dh,push_auth,created_at) values ($1,'mobile','ep-shared','p','a',$2)`, [X7, iso(BASE - 3 * 24 * H)]);
    await q(`insert into user_devices(user_id,platform,push_endpoint,push_p256dh,push_auth,created_at) values ($1,'mobile','ep-shared','p','a',$2)`, [Y7, iso(BASE - H)]);
    await q(`update notifications set pushed_at=now()`);
    await q(`insert into notifications(user_id,kind,created_at) values ($1,'badge',$3), ($2,'badge',$3)`, [X7, Y7, iso(BASE - M)]);
    await run(BASE);
    T('7 同一个推送地址只推给最近登记的账号（一条，且不是上一个账号的）', pushed('ep-shared') === 1, calls.filter(x => x.ep === 'ep-shared'));
    T('7 上一个账号的通知记为「推不到」，不丢（收件箱仍在）', (await one(`select count(*)::int c from notifications where user_id=$1 and pushed_at is not null`, [X7])).c === 1);
  }

  // ============ 场景 8：推送服务临时故障（5xx / 429 / 网络）——短时间内重试，不直接放弃 ============
  {
    const U8 = await user('U8'), V8 = await user('V8'); await q(`update notifications set pushed_at=now()`);
    pushStatus['ep-U8'] = 503; pushStatus['ep-V8'] = 410;
    const a = (await one(`insert into notifications(user_id,kind,created_at) values ($1,'game_cancelled',$2) returning id`, [U8, iso(BASE - M)])).id;
    const b = (await one(`insert into notifications(user_id,kind,created_at) values ($1,'game_cancelled',$2) returning id`, [V8, iso(BASE - M)])).id;
    await run(BASE);
    T('8 推送 503：这一轮没送出，通知留在队列里（没标已处理）', pushed('ep-U8') === 1 && (await one(`select pushed_at is null p from notifications where id=$1`, [a])).p === true);
    T('8 推送 410（订阅失效）：不重试，订阅被清掉', (await one(`select pushed_at is not null p from notifications where id=$1`, [b])).p === true && (await one(`select push_endpoint is null e from user_devices where user_id=$1`, [V8])).e === true);
    await run(BASE + 30 * 1000); T('8 重试有间隔（30 秒后不重发）', pushed('ep-U8') === 1);
    pushStatus['ep-U8'] = 201; await run(BASE + 2 * M);
    T('8 服务恢复后下一分钟补推成功，且只推一次', pushed('ep-U8') === 2 && (await one(`select pushed_at is not null p from notifications where id=$1`, [a])).p === true && await one(`select count(*)::int c from notification_deliveries where notification_id=$1 and channel='push_mobile'`, [a]).then(r => r.c) === 1);
    // 一直故障：超过 10 分钟就放弃，不无限重试
    const W8 = await user('W8'); pushStatus['ep-W8'] = 500; await q(`update notifications set pushed_at=now() where user_id=$1`, [W8]);
    const w = (await one(`insert into notifications(user_id,kind,created_at) values ($1,'game_cancelled',$2) returning id`, [W8, iso(BASE + 3 * M)])).id;
    for (let i = 4; i <= 16; i++) await run(BASE + i * M);
    T('8 一直故障：最多重试到 10 分钟，之后放弃（记「推不到」）', (await one(`select pushed_at is not null p from notifications where id=$1`, [w])).p === true && pushed('ep-W8') >= 2 && pushed('ep-W8') <= 12, pushed('ep-W8'));
  }

  // ============ 场景 9：管理员取消球局——发起人自己收到的文字不能写成「某某取消了球局」（某某就是他自己） ============
  {
    const t = R.pushText({ id: 1, kind: 'game_cancelled', user_id: 'u1', actor_id: 'u1' }, { actorName: '小明', game: null });
    const t2 = R.pushText({ id: 1, kind: 'game_cancelled', user_id: 'u2', actor_id: 'u1' }, { actorName: '小明', game: null });
    T('9 管理员取消：发起人本人看到的不是「小明取消了球局」', !/小明/.test(t.title), t.title);
    T('9 发起人取消：别人看到「小明取消了球局」', /小明/.test(t2.title), t2.title);
  }
  // ============ 场景 10：顺延 1 小时——「30 分钟后开打」按新时间再提醒一次、不重复；评价提醒按新的结束时间算 ============
  {
    const H0 = await user('H10'), A0 = await user('A10'); const g = await game(H0, { startAgo: 6 * H, cap: 2 }); await join(g, A0);
    await q(`update notifications set pushed_at=now()`);
    const S0 = S(g); await jobsAt(S0 - 25 * M); await run(S0 - 25 * M); await jobsAt(S0 - 24 * M); await run(S0 - 24 * M);
    T('10 顺延前：开打提醒各一条，重复跑不重复', pushed('ep-A10', 'soon') === 1 && pushed('ep-H10', 'soon') === 1);
    await q(`update games set starts_at=starts_at + interval '1 hour', time_set_at=$2 where id=$1`, [g.id, iso(S0 - 20 * M)]);   // api_game_postpone 的效果
    await jobsAt(S0 + 1 * H - 25 * M); await run(S0 + 1 * H - 25 * M); await jobsAt(S0 + 1 * H - 20 * M); await run(S0 + 1 * H - 20 * M);
    T('10 顺延后：按新时间再提醒一次（共两次，不多）', pushed('ep-A10', 'soon') === 2 && pushed('ep-H10', 'soon') === 2, calls.filter(x => x.ep === 'ep-A10'));
    await jobsAt(S0 + 90 * M + 65 * M); await run(S0 + 90 * M + 65 * M);   // 旧结束时间 +1 小时：新的局还没结束
    T('10 顺延后：旧结束时间过了也不发评价提醒', await nn(A0, 'recap', g.id) === 0);
    await jobsAt(S0 + H + 90 * M + 65 * M); await run(S0 + H + 90 * M + 65 * M);
    await jobsAt(S0 + H + 90 * M + 75 * M); await run(S0 + H + 90 * M + 75 * M);
    T('10 顺延后：新结束时间 +1 小时才发评价提醒，各一次', pushed('ep-A10', 'recap') === 1 && pushed('ep-H10', 'recap') === 1, calls.filter(x => x.kind === 'recap' && x.gid === g.id));
  }
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e)) }
finally { if (pool) await pool.end().catch(() => { }); c.stop() }
console.log(`notify_scenarios: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
