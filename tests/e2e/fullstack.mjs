// 全栈端到端（11-04）：浏览器里的真实前台 ↔ 真实的 server/api/handler.mjs ↔ 真实的 PostgreSQL（schema.sql）。
//   不是手写的假服务器：假服务器按我们自己写的规则回答，漏接的入口、和真服务器的差异都测不出来（6d 印象 / 徽章就是这样漏的）。
//   每个场景：在页面里做一次操作 → 重新加载页面（模拟刷新 / 换设备重新登录）→ 断言页面状态还在。
//   登录：只把 Supabase 换成假的（发码 / 验码直接给一个签好名的令牌）；其余全是真的。
//   加场景：在 SCENARIOS 里加一项 { name, act(page, ctx), check(page, ctx) }；操作用前台自己的函数 / 点击，不要直接改内存。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url), requirePg = require; const pg = requirePg('pg'), { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
// N-1 兼容（ADR 0013 / 0016）：NBQ_FRONT_DIR 指向「旧版本」已拼好页面的目录；前台页面取自那里，服务端处理程序和 schema 仍用当前代码 = 旧前台 × 新接口 × 新库
const FRONT = process.env.NBQ_FRONT_DIR || DIR, N1 = FRONT !== DIR;
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0, lastT = ''; const T = (n, ok, x) => { lastT = n; ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
// 点击：和用户点一样走前台真实的事件处理（这些入口正是 6d 漏掉的地方），不直接调函数
const clickAttrs = (pg, a) => pg.evaluate(a => { const el = document.createElement('button'); Object.entries(a).forEach(([k, v]) => el.setAttribute(k, v)); (typeof DEV !== 'undefined' ? DEV : document.body).appendChild(el); el.click(); el.remove() }, a);
// 前台不等写入返回的入口（改完本机先变）：等服务器回了再往下走，不然刷新会把请求掐掉
const saved = async (pg, act) => { const r = pg.waitForResponse(x => x.request().method() === 'PATCH' && x.url().endsWith('/api/me'), { timeout: 15000 }); await act(); await r };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, n = 40) => { for (let i = 0; i < n; i++) { try { if (await fn()) return true } catch (_) { } await sleep(250) } return false };

const c = startCluster(); let admin, br;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, ISS = SB + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 3000 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const deps = { verify: makeVerifier({ url: SB, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) }),
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };

  // ---- 数据：我（H）、另一位球友（P）、一个球场、一场别人发的未来球局 ----
  const AH = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', AP = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await admin.query(`insert into users(auth_id, phone_e164, nickname, last_initial, utr, pact_accepted_at) values ($1,'+61412345678','Sam','L',5.5, now()), ($2,'+61400000002','Pat','W',5.5, now())`, [AH, AP]);
  const H = (await admin.query('select id from users where auth_id=$1', [AH])).rows[0].id, P = (await admin.query('select id from users where auth_id=$1', [AP])).rows[0].id;
  await admin.query(`insert into suburbs(name, postcode, centroid) values ('Glen Iris','3146','POINT(145.05 -37.86)')`);
  const V = (await admin.query(`insert into venues(name, short_name, suburb, postcode, location, surfaces, status) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris','3146', st_makepoint(145.05, -37.86)::geography, '{hard}', 'active') returning id`)).rows[0].id;
  const V2 = (await admin.query(`insert into venues(name, short_name, suburb, postcode, location, surfaces, status) values ('Kooyong Lawn Tennis Club','Kooyong','Glen Iris','3146', st_makepoint(145.04, -37.84)::geography, '{grass}', 'active') returning id`)).rows[0].id;   // 申请 / 打过球会自动把那个球场算进「我的 Club」，所以保存 Club 单独用另一个球场
  const G = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('e2e001',$1,$2, now()+interval '2 days', 90,'singles',2,3,8,'approve','public') returning id`, [P, V])).rows[0].id;
  const GF = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('e2e002',$1,$2, now()-interval '5 hours', 90,'singles',2,3,8,'approve','public') returning id`, [P, V])).rows[0].id;
  await admin.query(`insert into game_participants(game_id, user_id, status, approved_at, created_at) values ($1,$2,'approved', now()-interval '1 day', now()-interval '2 days')`, [GF, H]);   // 5 小时前开打、1.5 小时前结束：我和 P 打过
  if (process.env.E2E_DEBUG) console.log('DBG', JSON.stringify((await admin.query('select p.user_id=$2 as me, p.status, p.role, g.status gs, g.starts_at < now() past from game_participants p join games g on g.id=p.game_id where g.id=$1', [GF, H])).rows));
  // ---- 后台（11-06 #27 第 2 步）：用真实的 server/admin/api.mjs 处理前台刚提交的举报，验证「前台举报 → 后台处理 → 前台刷新不再显示 → 可重新举报」整条链 ----
  const AU = await import(path.join(DIR, 'server/admin/auth.mjs')), ADM = await import(path.join(DIR, 'server/admin/api.mjs'));
  await admin.query(`alter role nbq_admin_api login`);
  const APW = 'correct horse battery', ASEC = AU.newTotpSecret();
  await admin.query(`insert into admin_users(email,name,role,password_hash,totp_secret,recovery_hashes) values ('ops@e2e.test','Amy','operator',$1,$2,'{}')`, [AU.hashPassword(APW), ASEC]);
  const adeps = { connect: async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_admin_api', database: 'nbq' }); await cl.connect(); return cl }, now: () => aClock };   // 虚拟时钟：同一个 30 秒的验证码只能用一次，两个页面文件各登录一次，每次前进 30 秒
  let aClock = 1_800_000_000_000;
  const aCall = async (method, p, body, cookie) => { const O = 'https://admin.e2e.test'; const r = await ADM.handleAdmin(new Request(O + p, { method, headers: { 'X-NBQ-Admin': '1', ...(method !== 'GET' ? { Origin: O, 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) }), adeps); return { s: r.status, j: await r.json().catch(() => null), ck: r.headers.get('Set-Cookie') } };
  const adminHandleReport = async (reporter, target, action) => {
    aClock += 30e3; const lg = await aCall('POST', '/admin/api/login', { email: 'ops@e2e.test', password: APW, code: AU.totp(ASEC, aClock) }), ck = 'nbq_admin=' + ((lg.ck || '').match(/nbq_admin=([^;]+)/) || [])[1];
    const list = await aCall('GET', '/admin/api/reports', null, ck), row = (list.j?.reports || []).find(x => x.status === 'open' && x.target_type === 'user');
    const id = (await admin.query(`select id from reports where reporter_id=$1 and target_id=$2 and status='open'`, [reporter, String(target)])).rows[0]?.id;
    const h = id ? await aCall('POST', '/admin/api/reports/handle', { id, action }, ck) : { s: 0 };
    return { listed: !!row, handled: h.s === 200 } };
  // ---- 球场 social 活动（ADR 0034）：一场上线的活动；后台用真实的 /admin/api/social/* 处理前台提交的更正 ----
  await admin.query(`select svc_social_import($1::jsonb)`, [JSON.stringify({ venue_id: V, sources: [{ url: 'https://e2e.example.org/social', kind: 'club_site' }],
    sessions: [{ title: 'E2E Social', kind: 'social', access: 'drop_in', visitors: 'yes', fee_visitor: 10, source_url: 'https://e2e.example.org/social', times: [{ repeat: 'weekly', dow: [3], start: '19:00', end: '21:00' }] }] })]);
  const SN = +(await admin.query(`select no from venue_sessions where title = 'E2E Social'`)).rows[0].no;
  const adminLogin = async () => { aClock += 30e3; const lg = await aCall('POST', '/admin/api/login', { email: 'ops@e2e.test', password: APW, code: AU.totp(ASEC, aClock) }); return 'nbq_admin=' + ((lg.ck || '').match(/nbq_admin=([^;]+)/) || [])[1] };
  const socialReset = async () => { await admin.query(`delete from venue_suggestions`); await admin.query(`delete from notifications where kind = 'social_fixed'`); await admin.query(`update venue_sessions set status = 'draft', fee_visitor = 10, fee_note = null, verified_at = null where no = $1`, [SN]);
    await admin.query(`update venue_sources set url = 'https://e2e.example.org/social' where id = (select source_id from venue_sessions where no = $1)`, [SN]);
    const r = await aCall('POST', '/admin/api/social/verify', { no: SN, status: 'active' }, await adminLogin()); T('后台把活动上线', r.s === 200, r.j) };
  const ctx0 = { H, P, V, V2, G, GF, SN, adminHandleReport, adminLogin, aCall };
  // ---- 一起看澳网（C1，#216）：一份已发布的看球内容（场次在 2099 年 = 永远没过去）；约看由第三个人 Quinn 走真实接口发起（每个页面文件重发一次）----
  const AOS1 = '2099-01-18:d', AOS2 = '2099-01-19:d';
  const AQ = '33333333-cccc-4ccc-8ccc-cccccccccccc';   // 约看发起人用第三个人：后面「屏蔽一位球友」屏蔽的是 P，换设备读回时 P 的帖子就看不到了
  await admin.query(`insert into users(auth_id, phone_e164, nickname, last_initial, utr, pact_accepted_at) values ($1,'+61400000003','Quinn','Q',5.5, now())`, [AQ]);
  await admin.query(`insert into watch_content(event_id, version, doc, note) values ('ao27', 1, $1, 'e2e')`, [{ event: { id: 'ao27', start: '2099-01-11', mainStart: '2099-01-17', end: '2099-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }],
    sessions: [{ key: AOS1, dayTime: '11:00' }, { key: AOS2, dayTime: '11:00' }], slots: [{ player: 'zqw', sure: 'likely', dates: ['2099-01-19'] }] }]);
  const aoMeetByQ = async () => { const r = await handleApi(new Request('https://nanbanqiu.app/api/watch/posts', { method: 'POST', headers: { Authorization: 'Bearer ' + await token(AQ), 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'e2e 约看', session: AOS2, meet: { at: '10:45', place: 'Garden Square 入口', capacity: 4 } }) }), deps), j = await r.json().catch(() => null); T('Quinn 发起约看（真实接口）', r.status === 200 && !!j?.id, j); return j?.id };
  // 看球页里的真实按钮：先等按钮出来，点下去，等这次写入的响应回来（不然刷新会把请求掐掉）
  const aoHash = (pg, h) => pg.evaluate(h => { if (location.hash !== h) location.hash = h }, h);
  // 徽章庆祝（#bdgFx）随时可能盖满屏：和用户一样先点「收下了」再点下面的按钮
  const aoClear = async pg => { for (let i = 0; i < 3 && await pg.$('#bdgFx'); i++) { await pg.evaluate(() => { const b = document.querySelector('#bdgFx [data-bfx="close"]'); if (b) b.click() }); await until(async () => !(await pg.$('#bdgFx')), 12) } };
  const aoSeen = pg => pg.evaluate(() => ({ hash: location.hash, top: (document.elementFromPoint(innerWidth / 2, innerHeight - 30) || {}).id || '', toast: (document.querySelector('#toast') || {}).textContent, st: typeof AOV !== 'undefined' && AOV.state,
    meet: typeof AOV !== 'undefined' && AOV.post && AOV.post.meet, view: ((document.getElementById('aoView') || {}).innerText || '').slice(0, 300) }));
  const aoWait = async (pg, sel) => { try { await pg.waitForSelector(sel, { timeout: 15000 }); return true } catch (_) { T('看球页出现 ' + sel, false, await aoSeen(pg)); return false } };
  const aoTap = async (pg, sel, m, re) => { if (!await aoWait(pg, sel)) return; const r = pg.waitForResponse(x => x.request().method() === m && re.test(new URL(x.url()).pathname), { timeout: 15000 }).catch(e => ({ err: e.message }));
    for (let i = 0; i < 3; i++) { await aoClear(pg); if (await pg.click(sel, { timeout: 4000 }).then(() => true, () => false)) break }
    if ((await r).err) T('看球按钮点下去发出了写入 ' + sel, false, await aoSeen(pg)) };

  // ---- 场景：做一次 → 刷新（重新加载 + 重新登录读回）→ 页面状态还在 ----
  const SCENARIOS = [
    { name: '申请加入别人的球局', act: (pg, x) => pg.evaluate(g => nbqApplyReq(g, '你好，想一起打'), x.G), check: (pg, x) => pg.evaluate(([g, me]) => PARTS.some(p => p.game_id === g && p.user_id === me && p.status === 'pending'), [x.G, x.H]) },
    { name: '保存我的 Club', act: (pg, x) => pg.evaluate(v => nbqSetClubs([v]), x.V2), check: (pg, x) => pg.evaluate(v => (ME.home_club_ids || []).includes(v), x.V2) },
    // ---- 赛后：每个入口各一项（6d 就是漏了其中几个）----
    { name: '赛后卡片 · 多遇到', act: (pg, x) => clickAttrs(pg, { 'data-rc': 'more', 'data-g': x.GF, 'data-u': x.P }), check: (pg, x) => pg.evaluate(([me, p]) => (OPIN[me + '>' + p] || {}).v === 'more', [x.H, x.P]) },
    { name: '赛后卡片 · 印象标签（守时）', act: (pg, x) => clickAttrs(pg, { 'data-rcx': 'tag', 'data-g': x.GF, 'data-u': x.P, 'data-v': 'ontime' }), check: (pg, x) => pg.evaluate(([me, p, g]) => (KUDOS.get(me + '|' + p + '|' + g) || []).includes('ontime'), [x.H, x.P, x.GF]) },
    { name: '球员卡 · 给 TA 留个印象（友善）', act: (pg, x) => clickAttrs(pg, { 'data-sx': 'impPick', 'data-u': x.P, 'data-g': x.GF, 'data-v': 'kind' }), check: (pg, x) => pg.evaluate(([me, p, g]) => { const k = KUDOS.get(me + '|' + p + '|' + g) || []; return k.includes('kind') && k.includes('ontime') }, [x.H, x.P, x.GF]) },
    { name: '赛后卡片 · 确认没来', act: (pg, x) => clickAttrs(pg, { 'data-rcx': 'nsok', 'data-g': x.GF, 'data-u': x.P }), check: (pg, x) => pg.evaluate(([me, p, g]) => !!(NS[g + '|' + p] && NS[g + '|' + p].has(me)), [x.H, x.P, x.GF]) },
    { name: '爽约申诉的补充说明存进库', pre: () => admin.query('delete from noshow_appeals where game_id = $1', [ctx0.GF]), act: async (pg, x) => { await admin.query(`insert into noshow_reports(game_id, reporter_id, target_id) values ($1,$2,$3) on conflict do nothing`, [x.GF, x.P, x.H]); await pg.evaluate(g => NBQ_NET.call('POST', '/api/games/' + g + '/appeal', { body: { reason: 'came', note: 'e2e 说明' } }), x.GF) }, check: async (pg, x) => ((await admin.query('select note from noshow_appeals where game_id = $1 and user_id = $2', [x.GF, x.H])).rows[0] || {}).note === 'e2e 说明' },
    { name: '爽约申诉（被反馈后提交）', act: async (pg, x) => { const id = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('e2e004',$1,$2, now()-interval '8 hours', 90,'singles',2,3,8,'approve','public') returning id`, [x.P, x.V])).rows[0].id; await admin.query(`insert into game_participants(game_id, user_id, status, approved_at, created_at) values ($1,$2,'approved', now()-interval '1 day', now()-interval '2 days')`, [id, x.H]); await admin.query(`insert into noshow_reports(game_id, reporter_id, target_id) values ($1,$2,$3)`, [id, x.P, x.H]); await pg.evaluate(g => nbqNoshowAppeal(g, 'told', 'e2e 说明'), id) }, check: async (pg, x) => { const r = (await admin.query(`select id from games where share_code = 'e2e004'`)).rows[0]; return !!r && pg.evaluate(([me, g]) => !!NS_APPEAL[nsKey(g, me)], [x.H, r.id]) } },
    { name: '退出已通过的球局', act: async (pg, x) => { const id = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('e2e003',$1,$2, now()+interval '3 days', 90,'singles',2,3,8,'approve','public') returning id`, [x.P, x.V])).rows[0].id; await admin.query(`insert into game_participants(game_id, user_id, status, approved_at) values ($1,$2,'approved', now())`, [id, x.H]); await pg.evaluate(g => nbqLeave(g), id) }, check: async (pg, x) => { const r = (await admin.query(`select p.status from game_participants p join games g on g.id = p.game_id where g.share_code = 'e2e003' and p.user_id = $1`, [x.H])).rows[0]; return !!r && r.status !== 'approved' } },
    { name: '徽章 · 已庆祝（百场）', act: pg => pg.evaluate(() => { bdgSync(['hundred'], ['hundred']) }), check: pg => pg.evaluate(async () => { const r = await NBQ_NET.get('/api/me/badges'); return !!(r.ok && (r.data.badges || []).some(b => b.code === 'hundred' && b.seen_at)) }) },
    { name: '赛后卡片 · 感受（偏难）', act: (pg, x) => clickAttrs(pg, { 'data-rc': 'feel', 'data-g': x.GF, 'data-v': 'hard' }), check: (pg, x) => pg.evaluate(([me, g]) => (AFTER[g + '|' + me] || {}).feel === 'hard', [x.H, x.GF]) },
    // ---- 举报（11-05 已举报标记刷新后丢）：走前台真实入口——球员卡「举报」打开面板 → 点原因提交；刷新后必须仍认得出「已举报」----
    { name: '球员卡 · 举报一位球友（骚扰）', act: async (pg, x) => { await clickAttrs(pg, { 'data-a': 'report', 'data-u': x.P }); await pg.waitForSelector('[data-rp="harass"]', { state: 'attached', timeout: 15000 }); await clickAttrs(pg, { 'data-rp': 'harass' }) }, check: (pg, x) => pg.evaluate(p => !!repOpenOf('user', p), x.P) },
    { name: '后台处理这条举报后，前台刷新不再显示「已举报」', undone: true,   // 下一个场景又重新举报了：换设备那一遍不查它
      act: async (pg, x) => { const r = await x.adminHandleReport(x.H, x.P, 'actioned'); T('后台列表里看得到这条举报、处理成功', r.listed && r.handled, r); await pg.reload() }, check: (pg, x) => pg.evaluate(p => typeof NBQ_STALE !== 'undefined' && !NBQ_STALE && !!ME && Object.keys(VEN).length > 0 && !repOpenOf('user', p), x.P) },
    { name: '后台处理后可以重新举报同一位球友', act: async (pg, x) => { await clickAttrs(pg, { 'data-a': 'report', 'data-u': x.P }); await pg.waitForSelector('[data-rp="harass"]', { state: 'attached', timeout: 15000 }); await clickAttrs(pg, { 'data-rp': 'harass' }) }, check: (pg, x) => pg.evaluate(p => !!repOpenOf('user', p), x.P) },
    // ---- 我的球拍（#389 PR2b，ADR 0014）：选择列表来自真服务器的品牌 → 系列库；点选发 {brand_id, series_id}；老写法「head  speed」由服务器按名字对回库里（记 id）----
    { name: '我的球拍 · 点选 Wilson Blade（点到系列就保存）', act: async pg => {
        await clickAttrs(pg, { 'data-a': 'rkSlot', 'data-i': '0' });
        await pg.waitForFunction(() => typeof RK_LIB !== 'undefined' && !!RK_LIB.groups && !!document.querySelector('.rk-pk [data-a="rkBrand"][data-b="Wilson"]'), null, { timeout: 15000 });
        await pg.evaluate(() => document.querySelector('.rk-pk [data-a="rkBrand"][data-b="Wilson"]').click());
        await pg.waitForSelector('.rk-pk [data-a="rkSeries"][data-s="Blade"]', { state: 'attached', timeout: 15000 });
        await pg.evaluate(() => document.querySelector('.rk-pk [data-a="rkSeries"][data-s="Blade"]').click());
        await pg.waitForFunction(() => (ME.rackets || []).length === 1, null, { timeout: 15000 }); await pg.evaluate(() => anFlush()) },   // 埋点先发出去（无头浏览器刷新时不会补发队列里的）
      check: async (pg, x) => { const db = (await admin.query(`select u.brand_id, u.series_id, u.nickname, b.name bn, s.name sn from user_rackets u join brands b on b.id = u.brand_id join racket_series s on s.id = u.series_id where u.user_id = $1 and u.slot = 1`, [x.H])).rows[0];
        return !!db && db.bn === 'Wilson' && db.sn === 'Blade' && db.nickname === null && await pg.evaluate(() => { const r = (ME.rackets || [])[0]; return !!r && r.series === 'Blade' && !!r.brand_id && !!r.series_id && !r.nickname }) } },
    { name: '我的球拍 · 其他系列（Head · Pro Test 9）', act: async pg => {
        await clickAttrs(pg, { 'data-a': 'rkSlot', 'data-i': '1' });
        await pg.waitForSelector('.rk-pk [data-a="rkBrand"][data-b="Head"]', { state: 'attached', timeout: 15000 }); await pg.evaluate(() => document.querySelector('.rk-pk [data-a="rkBrand"][data-b="Head"]').click());
        await pg.waitForSelector('.rk-pk [data-a="rkSeries"][data-s="其他系列"]', { state: 'attached', timeout: 15000 }); await pg.evaluate(() => document.querySelector('.rk-pk [data-a="rkSeries"][data-s="其他系列"]').click());
        await pg.waitForSelector('#rkName', { state: 'visible', timeout: 15000 });
        await pg.evaluate(() => { const i = document.getElementById('rkName'); i.value = 'Pro Test 9'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-a="rkSave"]').click() });   // 「完成」
        await pg.waitForFunction(() => (ME.rackets || []).length === 2, null, { timeout: 15000 }); await pg.evaluate(() => anFlush()) },
      check: async (pg, x) => { const db = (await admin.query(`select u.brand_id, u.series_id, u.other_text, b.name bn from user_rackets u join brands b on b.id = u.brand_id where u.user_id = $1 and u.slot = 2`, [x.H])).rows[0];
        return !!db && db.bn === 'Head' && db.series_id === null && db.other_text === 'Pro Test 9' && await pg.evaluate(() => { const r = (ME.rackets || [])[1]; return !!r && r.brand === 'Head' && r.series === 'Pro Test 9' && !!r.brand_id && !r.series_id && r.other_text === 'Pro Test 9' }) } },
    // ---- 12-22 常改的资料 / 发局 / 邀约（描述里写「持久化自动覆盖：场景名」即可顶替真机刷新项，名字别改）----
    { name: '改我的性别', act: pg => saved(pg, () => pg.evaluate(() => setGender('f'))), check: pg => pg.evaluate(() => ME.gender === 'f') },
    { name: '改「谁可以约我打球」', act: pg => saved(pg, async () => { await clickAttrs(pg, { 'data-ivset': 'open' }); await clickAttrs(pg, { 'data-ivset': 'played' }) }), check: pg => pg.evaluate(() => ME.invite_from === 'played') },
    { name: '改我的微信号', act: pg => saved(pg, () => pg.evaluate(() => { const i = document.createElement('input'); i.id = 'wxId'; i.value = 'sam_e2e'; const b = document.createElement('button'); b.setAttribute('data-iv', 'wxSave'); document.body.append(i, b); b.click(); i.remove(); b.remove() })), check: pg => pg.evaluate(() => ME.wechat === 'sam_e2e') },
    { name: '开邮件提醒', act: pg => saved(pg, async () => { await pg.evaluate(() => emSettings()); await pg.waitForSelector('#emSet', { state: 'attached', timeout: 15000 }); await pg.evaluate(() => { document.getElementById('emSet').value = 'sam@e2e.test'; document.querySelector('[data-em="setSave"]').click() }) }), check: pg => pg.evaluate(() => !!ME.email) },
    { name: '发一场球局', act: (pg, x) => pg.evaluate(v => nbqCreate({ venue_id: v, o: 4, t: '10:00', dur: 120, type: 'singles', mn: 4, mx: 7, note: 'e2e 发局', tags: [] }), x.V), check: (pg, x) => pg.evaluate(me => GAMES.some(g => g.host_id === me && g.duration_min === 120), x.H) },
    { name: '改我发的球局（备注）', act: (pg, x) => pg.evaluate(me => nbqEdit(GAMES.find(g => g.host_id === me && g.duration_min === 120).id, { note: 'e2e 改过' }), x.H), check: (pg, x) => pg.evaluate(me => GAMES.some(g => g.host_id === me && g.note === 'e2e 改过'), x.H) },
    { name: '取消我发的球局', act: (pg, x) => pg.evaluate(me => nbqCancel(GAMES.find(g => g.host_id === me && g.duration_min === 120).id), x.H), check: (pg, x) => pg.evaluate(me => GAMES.some(g => g.host_id === me && g.duration_min === 120 && g.status === 'cancelled'), x.H) },
    { name: '给球友发邀约', act: (pg, x) => pg.evaluate(([p, v]) => nbqInviteSend({ to: p, o: 5, t: '09:00', e: '10:30', venue_id: v, game_type: 'singles', note: 'e2e 邀约' }, ''), [x.P, x.V]), check: (pg, x) => pg.evaluate(p => INVITES.some(i => i.to === p && i.note === 'e2e 邀约'), x.P) },
    // 现场墙（ADR 0035）：前台界面还没接，直接走页面里的接口层发一张，再用同一接口层读回（换设备 = 全新登录读回）
    { name: '现场墙发一张照片', act: (pg, x) => pg.evaluate(u => NBQ_NET.call('POST', '/api/watch/posts', { body: { wall: true, text: 'e2e 墙帖', photos: [{ key: `sb/${u}/wallphoto0.jpg`, w: 900, h: 1200 }] } }), x.H), check: async (pg, x) => { const id = (await admin.query(`select id from sb_posts where user_id = $1 and body = 'e2e 墙帖'`, [x.H])).rows[0]?.id; return !!id && pg.evaluate(async i => { const r = await NBQ_NET.get('/api/watch/posts/' + i); return !!(r.ok && r.data.post && r.data.post.mine && (r.data.post.photos || []).length === 1) }, id) } },
    // 留个时间（#1676）：走页面自己的入口——打开选时间弹层 → 点格子 → 保存。选后天：墨尔本 21:00 以后当天没有可选时段
    // 偶遇浮层 →「下班以后」一点就存（走真实接口）
    { name: '留个时间：偶遇浮层一点就存', undone: true, act: async (pg) => {
        const tap = sel => pg.waitForFunction(s => { const b = document.querySelector(s); if (b) b.click(); return !!b }, sel, { timeout: 15000 })
        await pg.evaluate(async () => { await avLoad(true); avMeetOpen() }); await tap('.av-sheet [data-av="meetGo"]'); await tap('.av-sheet [data-p="after"]')
        await pg.waitForFunction(() => !AV.saving && AV.sel.size > 0, null, { timeout: 15000 }); await pg.evaluate(() => avClose()) },
      check: (pg) => pg.evaluate(() => AV.sel.size > 0 && [...AV.sel].every(k => nbqAvailUnkey(k).part >= 3)) },
    { name: '留个时间：保存时段', act: async (pg, x) => {
        await pg.evaluate(() => avPick('status')); await pg.waitForSelector('.av-sheet [data-av="save"]', { state: 'attached', timeout: 15000 });
        x.av = await pg.evaluate(() => [0, 2].map(p => nbqAvailKey(avDay(2), p)));
        await pg.evaluate(keys => { keys.forEach(k => document.querySelector(`.av-sheet .av-cell[data-k="${k}"]`).click()); document.querySelector('.av-sheet [data-av="save"]').click() }, x.av) },
      check: (pg, x) => pg.evaluate(keys => !!keys && keys.every(k => AV.sel.has(k)), x.av || null) },
    // 留个时间双人撮合：两个浏览器、两个账号各走自己的页面——我留时间 → 对方留同一个时间（配上）→ 对方看揭晓点「想打」→ 我也点「想打」→ 建出私人单打局
    // 选第 6 天：第 3 天上午会被「退出已通过的球局」插的局（现在 +3 天、对方发起）占住，墨尔本 9–12 点跑必红
    { name: '留个时间：双人撮合约成一局', undone: true, act: async (pg, x) => {
        const save = async q => { await q.evaluate(() => avPick('status')); await q.waitForSelector('.av-sheet [data-av="save"]', { state: 'attached', timeout: 15000 })
          await q.evaluate(k => { const c = document.querySelector(`.av-sheet .av-cell[data-k="${k}"]`); if (!c.classList.contains('on')) c.click(); document.querySelector('.av-sheet [data-av="save"]').click() }, await q.evaluate(() => nbqAvailKey(avDay(6), 1)))
          await q.waitForFunction(() => !AV.saving && AV.sel.has(nbqAvailKey(avDay(6), 1)), null, { timeout: 15000 }) }
        // 弹层会随读入重画：找到按钮和点它放在同一次页面执行里
        const tap = (q, sel) => q.waitForFunction(s => { const b = document.querySelector(s); if (b) b.click(); return !!b }, sel, { timeout: 15000 })
        const yes = async q => { await q.evaluate(async () => { avClose(); await avLoad(true); avOpenIntro() }); /* 保存时就配上的话揭晓已经弹过，再打开直接是认识页 */ await q.waitForFunction(() => { const s = document.querySelector('.av-sheet [data-av="see"]'); if (s) s.click(); return !!(s || document.querySelector('.av-sheet [data-av="yes"]')) }, null, { timeout: 15000 }); await tap(q, '.av-sheet [data-av="yes"]') }
        await admin.query(`update users set invite_from = 'all' where id = $1`, [x.H])   // 前面的场景把我改成「只限打过球的」并确认对方没来：按规则不该配上，这里改回默认
        // #1676：反馈过对方爽约 / 举报过的两人永久不配——撮合期间先挪开，做完原样放回（前面场景的「换设备还在」要查它们）
        const held = {}; for (const t of ['reports', 'noshow_reports']) { held[t] = (await admin.query(`select coalesce(json_agg(r), '[]') j from ${t} r`)).rows[0].j; await admin.query(`delete from ${t}`) }
        const came = (await admin.query('select game_id, user_id, attendance from game_participants where attendance is not null')).rows
        await admin.query('update game_participants set attendance = null')
        await admin.query(`update users set main_club_id = (select id from venues where status = 'active' and city = 'melb' order by name limit 1)`)   // 无头浏览器没有定位：两人用同一个主 Club 判距离（#1676 过滤③）
        await save(pg)
        const p = await x.partner(); try {
          await save(p.pg); await yes(p.pg)
          await p.pg.waitForFunction(() => AV.st && AV.st.intro && AV.st.intro.mine === 'yes', null, { timeout: 15000 })
          T('只有对方点了「想打」时还没有局，也看不出对方的回答', await pg.evaluate(async () => { avClose(); await avLoad(true); const i = AV.st.intro; return !!i && !i.game_id && !i.mine }))
          await yes(pg)
          T('第二个点想打的人看到「已约好」', await until(() => pg.evaluate(() => !!document.querySelector('.av-sheet [data-av="chat"]'))))
          await tap(pg, '.av-sheet [data-av="chat"]')
          await tap(pg, '.cx-quick button[data-v^="嗨"]')
          T('开场白点一下就发出去了', await until(async () => (await admin.query(`select 1 from messages where sender_id = $1 and body like '嗨，%'`, [x.H])).rows.length === 1), (await admin.query('select column_name from information_schema.columns where table_name = $1', ['messages'])).rows.map(r => r.column_name))
          await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal(); typeof closeDetail === 'function' && UI.detail && closeDetail() })
          T('对方刷新后也看到约好的这一局', await until(() => p.pg.evaluate(async () => { await avLoad(true); return !!(AV.st.intro && AV.st.intro.game_id) })))
          T('对方页面无脚本错误', !p.perr.length, p.perr) } finally { await p.close(); for (const t of ['reports', 'noshow_reports']) await admin.query(`insert into ${t} select * from json_populate_recordset(null::${t}, $1)`, [JSON.stringify(held[t])]); for (const c of came) await admin.query('update game_participants set attendance = $3 where game_id = $1 and user_id = $2', [c.game_id, c.user_id, c.attendance]); await admin.query(`update users set invite_from = 'played' where id = $1`, [x.H]) } },
      check: (pg, x) => pg.evaluate(async () => { await avLoad(true); const i = AV.st && AV.st.intro; return !!(i && i.game_id) }) },
    // 接上一条：发起人（先点想打的对方）订到原场 → 参加的人看到真实场名 → 参加的人退出 → 发起人那边引荐消失
    { name: '留个时间：定场地后一人退出', act: async (pg, x) => {
        x.avGame = await pg.evaluate(async () => { await nbqRefresh(); await avLoad(true); return AV.st.intro.game_id })
        const tbd = q => q.evaluate(g => V(GAMES.find(x => x.id === g)).v.tbd === true, x.avGame)
        T('定场地前两边都是「场地待定」', await tbd(pg))
        const p = await x.partner(); try {
          await p.pg.evaluate(async g => { await avLoad(true); avOpenGame(g) }, x.avGame)
          await p.pg.waitForFunction(() => { const b = document.querySelector('[data-av="booked"]'); if (b) b.click(); return !!b }, null, { timeout: 15000 })
          T('发起人点「订的就是」后库里不再是占位说明', await until(async () => (await admin.query('select note from games where id = $1', [x.avGame])).rows[0].note === null))
          await pg.evaluate(() => nbqRefresh()); T('参加的人刷新后看到真实场名', !(await tbd(pg)))
          await pg.evaluate(g => nbqLeave(g), x.avGame)
          T('对方退出后发起人那边引荐消失', await until(() => p.pg.evaluate(async () => { await nbqRefresh(); await avLoad(true); return !AV.st.intro })))
          T('发起人页面无脚本错误', !p.perr.length, p.perr) } finally { await p.close() } },
      check: async (pg, x) => !!x.avGame && (await admin.query('select status from game_participants where game_id = $1 and user_id = $2', [x.avGame, x.H])).rows[0]?.status !== 'approved'
        && pg.evaluate(async g => { await avLoad(true); const y = GAMES.find(z => z.id === g); return !(AV.st.intro && AV.st.intro.game_id === g) && (!y || y.note !== GAME_TBD) }, x.avGame) },
    // 一起看澳网（C1）：都点看球页里的真按钮 / 输入框；读回用页面自己的读法（aoMine / aoRead / aoApi），换设备那一遍是全新登录读回
    { name: '看球 · 关注球员', act: async pg => { await aoHash(pg, '#/ao/c/zqw'); await aoTap(pg, '#aoView .ao-follow[data-k="zqw"]', 'PUT', /\/api\/watch\/follow$/) }, check: pg => pg.evaluate(async () => { await aoMine(); return AOM.follows.includes('zqw') }) },
    { name: '看球 · 我要去这场', act: async pg => { await aoHash(pg, '#/ao/s/' + AOS1); await aoTap(pg, '#aoView [data-ao="attend"]', 'PUT', /\/api\/watch\/attend$/) }, check: pg => pg.evaluate(async k => { await aoMine(); return AOM.attend.includes(k) }, AOS1) },
    { name: '看球 · 发帖并回复', act: async (pg, x) => { await aoHash(pg, '#/ao/s/' + AOS1); if (!await aoWait(pg, '#aoView [data-ao="compose"]')) return; await aoClear(pg); await pg.click('#aoView [data-ao="compose"]');
        if (!await aoWait(pg, '#aoText')) return; await pg.fill('#aoText', 'e2e 看球帖'); await aoTap(pg, '[data-aop="pub"]:not([disabled])', 'POST', /^\/api\/watch\/posts$/);
        const id = (await admin.query(`select id from sb_posts where user_id = $1 and body = 'e2e 看球帖'`, [x.H])).rows[0]?.id; await aoHash(pg, '#/ao/t/' + id);
        if (!await aoWait(pg, '#aoSayIn')) return; await pg.fill('#aoSayIn', 'e2e 看球回复'); await aoTap(pg, '#aoView [data-ao-say] button:not([disabled])', 'POST', /\/replies$/) },
      check: pg => pg.evaluate(async () => { const l = await aoRead('/api/watch/posts', { limit: 50 }), p = l.ok && (l.data.posts || []).find(q => q.body === 'e2e 看球帖' && q.user_id === ME.id); if (!p) return false;
        const d = await aoRead('/api/watch/posts/' + p.id, {}); return !!(d.ok && (d.data.replies || []).some(r => r.body === 'e2e 看球回复' && r.mine)) }) },
    { name: '看球 · 加入约看', act: async (pg, x) => { await aoHash(pg, '#/ao/t/' + x.MP); if (!await aoWait(pg, '#aoView [data-ao="join"]:not([disabled])')) return; await aoClear(pg); await pg.click('#aoView [data-ao="join"]'); await aoTap(pg, '[data-aoj="do"]', 'POST', /\/join$/) },
      check: (pg, x) => pg.evaluate(async id => { const d = await aoRead('/api/watch/posts/' + id, {}); return !!(d.ok && d.data.post && d.data.post.meet && d.data.post.meet.joined) }, x.MP) },
    { name: '看球 · 搭子组聊天发一句', act: async (pg, x) => { await aoHash(pg, '#/ao/t/' + x.MP); if (!await aoWait(pg, '#aoChatIn')) return; await pg.fill('#aoChatIn', 'e2e 搭子组一句');
        await aoTap(pg, '[data-ao-chat] button:not([disabled])', 'POST', /^\/api\/threads\/[^/]+\/messages$/); await aoHash(pg, '#/') },   // 回首页：后面的场景不在看球页上做
      check: (pg, x) => pg.evaluate(async id => { const d = await aoRead('/api/watch/posts/' + id, {}), t = d.ok && d.data.post && d.data.post.meet && d.data.post.meet.thread; if (!t) return false;
        const r = await aoApi('GET', '/api/threads/' + t + '/messages'); return !!(r.ok && ((r.data && r.data.messages) || []).some(m => m.body === 'e2e 搭子组一句' && m.sender_id === ME.id)) }, x.MP) },
    // ---- 球场 social 的更正（持久化：提交进审核队列；后台改过再通过后，任何设备读到新值）。前台表单还没接，直接走页面里的接口层 ----
    { name: '球场活动：提交一条更正', act: async (pg, x) => { await admin.query(`update users set created_at = now() - interval '3 days' where id = $1`, [x.H]);   // 注册 24 小时内不收更正
        const r = await pg.evaluate(([v, no]) => NBQ_NET.call('POST', '/api/venues/suggest', { body: { venue_id: v, target: 'session', op: 'flag', session_no: no, changes: {}, evidence: { kind: 'club_confirmed', note: 'e2e 非会员现在 12 元' } } }), [x.V, x.SN]); T('更正提交成功', r.ok, r) },
      check: async (pg, x) => { const l = await x.aCall('GET', '/admin/api/social/queue', null, await x.adminLogin()); return (l.j?.items || []).some(i => i.evidence?.note === 'e2e 非会员现在 12 元' && i.evidence?.kind === 'club_confirmed') }, undone: true },   // 下一个场景会处理掉它
    { name: '球场活动：后台改过再通过后费用更新、提交人收到通知', act: async (pg, x) => { const id = (await admin.query(`select id from venue_suggestions where user_id = $1 and status = 'pending'`, [x.H])).rows[0]?.id;
        const r = await x.aCall('POST', '/admin/api/social/review', { id, action: 'apply', changes: { fee_visitor: 12 }, verified: true }, await x.adminLogin()); T('后台改后通过', r.s === 200, r.j) },
      // 通过后提交人还会收到「已经改好了」（social_fixed，迁移 20270216）
      check: (pg, x) => pg.evaluate(async no => { const r = await NBQ_NET.get('/api/social/' + no), m = await NBQ_NET.get('/api/notifications');
        return !!(r.ok && +r.data.session?.fee_visitor === 12 && m.ok && (m.data.notifications || []).some(n => n.kind === 'social_fixed' && +n.social_no === no)) }, x.SN) },
    { name: '时刻卡看过后记在账号上', pre: () => admin.query(`insert into user_moments(user_id, kind, key) values ($1,'first_game','e2e') on conflict do nothing`, [ctx0.H]).then(() => admin.query(`update user_moments set seen_at = null where user_id = $1 and key = 'e2e'`, [ctx0.H])),
      act: async (pg, x) => { const id = +(await admin.query(`select id from user_moments where user_id = $1 and key = 'e2e'`, [x.H])).rows[0].id; await pg.evaluate(i => momSeen([i]), id) },
      check: async (pg, x) => !!(await admin.query(`select 1 from user_moments where user_id = $1 and key = 'e2e' and seen_at is not null`, [x.H])).rows.length && pg.evaluate(async () => { const r = await NBQ_NET.get('/api/me/moments'); return !!r.ok && !(r.data.moments || []).some(m => m.key === 'e2e' && !m.seen_at) && momPending().length === 0 }) },
    { name: '赛后「我没去」', act: async (pg, x) => { const id = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('e2e005',$1,$2, now()-interval '3 hours', 90,'singles',2,3,8,'approve','public') returning id`, [x.P, x.V])).rows[0].id;
        await admin.query(`insert into game_participants(game_id, user_id, role, status) values ($1,$2,'host','approved'), ($1,$3,'player','approved') on conflict (game_id, user_id) do update set status = 'approved'`, [id, x.P, x.H]); x.OG = id;
        await pg.reload(); await until(() => pg.evaluate(g => GAMES.some(z => z.id === g), id), 160); await pg.evaluate(g => coSave(g, 'me'), id) },
      check: (pg, x) => pg.evaluate(([g, me]) => !!g && coOf(g, me) === 'me', [x.OG || null, x.H]) },
    { name: '球场活动：后台直接改费用说明', act: async (pg, x) => { const rev = (await admin.query(`select rev from venue_sessions where no = $1`, [x.SN])).rows[0].rev;
        const r = await x.aCall('POST', '/admin/api/social/session', { no: x.SN, rev, changes: { fee_note: 'e2e 含球和灯' } }, await x.adminLogin()); T('后台直接改场次成功', r.s === 200, r.j) },
      check: (pg, x) => pg.evaluate(async no => { const r = await NBQ_NET.get('/api/social/' + no); return !!(r.ok && r.data.session?.fee_note === 'e2e 含球和灯') }, x.SN) },
    { name: '球场活动：TA 来源声明看过原页后上线', act: async (pg, x) => { await admin.query(`update venue_sessions set status = 'draft', verified_at = null where no = $1`, [x.SN]);
        await admin.query(`update venue_sources set url = 'https://play.tennis.com.au/e2e/social' where id = (select source_id from venue_sessions where no = $1)`, [x.SN]);
        const no = await x.aCall('POST', '/admin/api/social/verify', { no: x.SN, status: 'active' }, await x.adminLogin()); T('不声明看过原页不能上线', no.s !== 200, no.j);
        const r = await x.aCall('POST', '/admin/api/social/verify', { no: x.SN, status: 'active', seen: true }, await x.adminLogin()); T('声明后上线', r.s === 200, r.j) },
      check: (pg, x) => pg.evaluate(async no => { const r = await NBQ_NET.get('/api/social/' + no); return !!(r.ok && /tennis\.com\.au/.test(r.data.session?.source_url || '')) }, x.SN) },
    // 程序读到一致 → 整批上线（迁移 20270225，所有者 12-31「可以」）：抓取作业记下的逐场证据由核对人整批通过
    { name: '球场活动：程序读到一致整批上线', act: async (pg, x) => { await admin.query(`update venue_sessions set status = 'draft', verified_at = null where no = $1`, [x.SN]);
        await admin.query(`update venue_sources set url = 'https://play.tennis.com.au/e2e/batch' where id = (select source_id from venue_sessions where no = $1)`, [x.SN]);
        await admin.query(`insert into venue_session_reads(session_id, source_id, rev, rule, level, line) select id, source_id, rev, social_read_rule(), 'match', 'e2e line' from venue_sessions where no = $1
          on conflict (session_id) do update set rev = excluded.rev, rule = excluded.rule, level = 'match', read_at = now(), source_id = excluded.source_id`, [x.SN]);
        const l = await x.aCall('GET', '/admin/api/social/read_matches', null, await x.adminLogin()); T('后台列出程序读到一致的草稿', l.s === 200 && l.j.some(i => i.no === x.SN), l.j);
        const r = await x.aCall('POST', '/admin/api/social/verify_batch', { nos: [x.SN] }, await x.adminLogin()); T('整批上线', r.s === 200 && (r.j.applied || []).includes(x.SN), r.j) },
      check: (pg, x) => pg.evaluate(async no => { const r = await NBQ_NET.get('/api/social/' + no); return !!(r.ok && /e2e\/batch/.test(r.data.session?.source_url || '')) }, x.SN) },
    // 金标准最后一步（ClubSocial_数据与运营方案 §9d）：去后一问两位球友都说「没开」→ 每日检查自动暂停 → 列表不再出（迁移 20270185，开关默认不生效，这里打开）
    //   一条经页面真实的 track → /api/events 写进 events（带登录身份），另一位直接写库
    { name: '球场活动：两位球友都说没开后自动暂停', act: async (pg, x) => {
        await admin.query(`update app_switches set is_on = false where key = 'off_social_autopause'`); await admin.query(`update users set created_at = now() - interval '3 days' where id = any($1)`, [[x.H, x.P]]);
        await admin.query(`insert into events(occurred_at, user_id, anon_id, session_id, build, event, props) values (now(), $1, 'e2eP', 'e2eP', 'pwa', 'social_feedback', jsonb_build_object('no', $2::int, 'ans', 'closed'))`, [x.P, x.SN]);
        await pg.evaluate(no => { track('social_feedback', { no, ans: 'closed' }); anFlush() }, x.SN);
        T('页面的回答经 /api/events 入库、带登录身份', await until(async () => (await admin.query(`select 1 from events e join venue_sessions s on s.no = $2 where e.event = 'social_feedback' and e.user_id = $1 and e.occurred_at > s.updated_at`, [x.H, x.SN])).rows.length > 0));
        const r = (await admin.query(`select svc_social_autopause() as r`)).rows[0].r; T('每日检查自动暂停了这一场', (r.paused || []).includes(x.SN), r) },
      check: (pg, x) => pg.evaluate(async no => { const r = await NBQ_NET.get('/api/social', { days: 7, all: 1 }); return !!(r.ok && Array.isArray(r.data.items) && !r.data.items.some(i => i.no === no)) }, x.SN) },
    // 定位 S2（#1563）：退出登录清掉本机位置（不分开关）→ 同一台手机重新登录照常用，账号里的数据不受影响
    { name: '退出登录清掉本机位置、重新登录账号数据还在', act: async (pg, x) => {
        await pg.evaluate(ids => nbqSetClubs(ids), [x.V2, x.V]);
        await pg.evaluate(() => setLoc(-37.878312, 145.164789, 'Glen Waverley', 'gps', 20));
        await clickAttrs(pg, { 'data-a': 'logout' });
        const out = await pg.evaluate(() => ({ me: !!ME, src: LOC.source, saved: localStorage.getItem('nbq_loc') }));
        T('退出后：未登录、位置回城市默认、本机不留定位', !out.me && out.src === 'default' && !/Glen Waverley/.test(out.saved || ''), out);
        await pg.reload(); const after = await pg.evaluate(() => ({ src: LOC.source, saved: localStorage.getItem('nbq_loc') }));
        T('退出后刷新：没有把定位带回来', after.src === 'default' && !/Glen Waverley/.test(after.saved || ''), after);
        await x.relogin() },
      check: (pg, x) => pg.evaluate(([a, b]) => !!ME && [a, b].every(v => (ME.home_club_ids || []).includes(v)) && LOC.label !== 'Glen Waverley', [x.V, x.V2]) },
    // 屏蔽放最后：屏蔽后和对方的球局、赛后都不再可见
    { name: '屏蔽一位球友', act: (pg, x) => pg.evaluate(p => nbqBlock(p, true), x.P), check: (pg, x) => pg.evaluate(p => !!ME.blocked && ME.blocked.has(p), x.P) },
    // 自检：只改内存的动作，刷新后必须「丢」——证明这套检查真能发现「没写服务器」
    // 11-05：标记放在 window 上（同样只在内存、刷新就丢）。原来放在 ME 上：后台读入把 ME 整个换掉时标记跟着丢，「做完立刻成立」偶发红（PR #42 CI）
    { name: '（自检）只改内存的动作', lost: true, act: pg => pg.evaluate(() => { window.__e2eMem = 1; localStorage.removeItem('e2e_mem') }), check: pg => pg.evaluate(() => window.__e2eMem === 1) },
    // 只和女生匹配开关：只存服务器，换设备读同一接口
    { name: '留个时间：只和女生匹配', act: async (pg, x) => {
        await admin.query(`update users set gender = 'f', gender_review = false where id = $1`, [x.H])
        await pg.evaluate(() => AV.net.put('/api/avail/women', { on: true })) },
      check: pg => pg.evaluate(async () => { const r = await AV.net.get('/api/avail', { city: CITY.key }); return !!(r.ok && r.data.women_only) }) },
    // 本周球局单（#2125）：Quinn 的清单码（Pat 在前面的场景里被我屏蔽了） → 我从清单直接加入（这局要申请才能进，走清单接口不用确认）
    { name: '本周球局单：清单直接加入',
      pre: async () => { const Q = (await admin.query('select id from users where auth_id=$1', [AQ])).rows[0].id; await admin.query(`delete from game_participants where game_id in (select id from games where share_code = 'e2ebd1')`); await admin.query(`delete from games where share_code = 'e2ebd1'`);
        ctx0.BG = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('e2ebd1',$1,$2, date_trunc('day', now()) + interval '5 days 3 hours', 90,'singles',2,3,8,'approve','public') returning id`, [Q, V])).rows[0].id;
        await admin.query(`insert into game_participants(game_id, user_id, role, status, approved_at) values ($1,$2,'host','approved',now()) on conflict do nothing`, [ctx0.BG, Q]);
        await admin.query(`insert into host_boards(host_id, code) values ($1,'e2eboard0001') on conflict (host_id) do nothing`, [Q]) },
      act: (pg, x) => pg.evaluate(g => NBQ_NET.post('/api/board/e2eboard0001/join', { game_id: g }).then(() => nbqRefresh()), x.BG),
      check: (pg, x) => pg.evaluate(([g, me]) => PARTS.some(p => p.game_id === g && p.user_id === me && p.status === 'approved'), [x.BG || '', x.H]) },
  ];

  if (N1) for (let i = SCENARIOS.length - 1; i >= 0; i--) if (/^(我的球拍|时刻卡|赛后「我没去」|留个时间)/.test(SCENARIOS[i].name)) SCENARIOS.splice(i, 1);   // N-1 模式：旧版可能没有这个功能，不算不兼容
  const exe = [process.env.NBQ_CHROMIUM, '/opt/pw-browsers/chromium'].find(x => x && fs.existsSync(x));   // 本机有固定路径就用，CI 里用 playwright 自带的
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    await admin.query('delete from blocks'); await admin.query('delete from user_clubs'); for (const t of ['impressions', 'noshow_reports', 'game_feel', 'player_prefs', 'player_pref_mutes', 'user_badges', 'reports']) await admin.query(`delete from ${t}`); await admin.query('delete from game_participants where user_id = $1 and game_id = $2', [H, G]);   // 两个文件各自从干净状态开始
    await admin.query('delete from user_rackets'); await admin.query('delete from invites'); await admin.query('delete from games where id <> all($1)', [[G, GF]]); await admin.query(`update users set avail_women_only = false, gender = null, invite_from = 'all', wechat_id = null, email = null where id = $1`, [H]); await admin.query(`delete from events where event like 'racket_%'`);
    await admin.query(`delete from sb_posts where scene = 'ao27'`); await admin.query(`update app_switches set is_on = false where key = 'off_ao_wall'`); await admin.query('delete from rate_hits'); await socialReset(); await admin.query('delete from avail_intros'); await admin.query('delete from avail_slots'); delete ctx0.av; delete ctx0.avGame;
    await admin.query('delete from watch_follow'); await admin.query('delete from watch_attend'); ctx0.MP = await aoMeetByQ();   // 看球：从没关注 / 没要去开始，Quinn 新发一个约看
    const W = f.includes('Web'), ctx = await br.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const open = async (ctx, who = { sub: AH, e164: '61412345678', local: '0412 345 678' }) => {
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_avail', '1') } catch (_) { } });   // 「留个时间」的本机开关：页面脚本加载前就要在
    const pg = await ctx.newPage(), perr = []; pg.on('pageerror', e => perr.push(e.message));
    const AT = await token(who.sub);
    await pg.route('https://nanbanqiu.app/**', async r => { const rq = r.request(), u = new URL(rq.url());
      if (u.pathname.startsWith('/vendor/')) return r.abort();   // 本站托管的库（L5）：等同离线，和原来拦 cdnjs 一样
      if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(FRONT, f)) });
      const init = { method: rq.method(), headers: rq.headers() }; const pd = rq.postData(); if (pd) init.body = pd;
      const res = await handleApi(new Request(u.toString(), init), deps), body = Buffer.from(await res.arrayBuffer());
      if (process.env.E2E_DEBUG && rq.method() !== 'GET') console.log('API', rq.method(), u.pathname, pd || '', '→', res.status, body.toString().slice(0, 120));
      r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: AT, refresh_token: 'RT', expires_in: 3000, user: { id: who.sub, phone: who.e164 } }) : '' }) });
    await pg.route(url => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(url.toString()), r => r.abort());
    const dbg = () => pg.evaluate(() => ({ me: !!ME, stale: typeof NBQ_STALE !== 'undefined' && NBQ_STALE, games: GAMES.length, toast: (document.querySelector('#toast') || {}).textContent, url: location.href,
      reports: typeof REPORTS !== 'undefined' && REPORTS.map(r => `${r.id} ${r.target_type} ${r.status}`), sheet: !!document.querySelector('[data-rp]') }));   // #1676：举报场景偶发红，失败时留下本机举报记录和面板在不在
    const loggedIn = () => pg.evaluate(() => !!ME && !(typeof NBQ_STALE !== 'undefined' && NBQ_STALE) && Object.keys(VEN).length > 0);
    // 11-05（#40）：固定 sleep 换成条件重试——页面脚本就绪后，开登录框 → 填手机号 → 发码 → 等验证码框（#otp 在发送成功后才画出来，输入监听再过 350ms 才挂上，所以等 oninput 就绪）；
    //   页面启动完成时会重画登录框（原来靠 sleep(600) 躲过），重画把元素换掉就整段重来，最多 10 次，不再靠猜时间
    await pg.goto('https://nanbanqiu.app/'); await pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function', null, { timeout: 30000 });
    const login = async () => {
    let otpOk = false;
    for (let i = 0; i < 10 && !otpOk; i++) {
      try { await pg.evaluate(() => { openAuth(null) }); await pg.fill('#ph', who.local, { timeout: 3000 }); await pg.click('[data-a="sendCode"]', { timeout: 3000 }); await pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }, null, { timeout: 5000 }); await pg.fill('#otp', '123456', { timeout: 3000 }); otpOk = true } catch (_) { await sleep(300) }
    }
    T(`${f} 验证码已填入`, otpOk);
    T(`${f} 登录（真实接口读入）`, await until(loggedIn, 160), await pg.evaluate(() => !!ME));   // 40 秒（原 10 秒：CI 里这个文件整体要 48 秒，负载下读入会超过 10 秒）
    };
    await login();
    return { pg, perr, dbg, loggedIn, login };
    };
    const { pg, perr, dbg, loggedIn, login } = await open(ctx);
    ctx0.relogin = login;
    ctx0.partner = async () => { const c2 = await br.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } }); return { ...(await open(c2, { sub: AP, e164: '61400000002', local: '0400 000 002' })), close: () => c2.close() } };
    for (const s of SCENARIOS) {
      if (s.pre) await s.pre();   // 手机端那一遍写过的行还在库里，网页端开做前清掉
      T(`${f} ${s.name}：做之前不成立`, !(await s.check(pg, ctx0)));
      await s.act(pg, ctx0);
      T(`${f} ${s.name}：做完立刻成立`, await until(() => s.check(pg, ctx0)), await dbg());
      await pg.reload(); T(`${f} ${s.name}：刷新后重新读入`, await until(loggedIn, 160), await dbg());
      if (s.lost) T(`${f} ${s.name}：刷新后丢失（检查能发现没写服务器）`, !(await s.check(pg, ctx0)));
      else T(`${f} ${s.name}：刷新后还在`, await until(() => s.check(pg, ctx0)), await dbg());
    }
    // 换设备：全新的浏览器环境（没有任何本机数据）重新登录，上面每一项仍要在（顶替真机「换设备登录还在」，见 tools/pr_body_check.mjs）
    const ctx2 = await br.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const d2 = await open(ctx2);
    for (const s of SCENARIOS) if (!s.lost && !s.undone) T(`${f} ${s.name}：换设备登录还在`, await until(() => s.check(d2.pg, ctx0)), await s.check(d2.pg, ctx0));
    T(`${f} 换设备无脚本错误`, d2.perr.length === 0, d2.perr); await ctx2.close();
    if (!N1) {
    // 球拍埋点经真实的 /api/events 写进 events 表：两次保存各一条、props 与字典一致、不含手写文字
    await pg.evaluate(() => anFlush());
    const rkSaves = async () => (await admin.query(`select props from events where event = 'racket_save' and build = $1 order by occurred_at`, [W ? 'web' : 'pwa'])).rows.map(r => r.props);
    T(`${f} 球拍埋点入库：racket_save = [add/catalog/1, add/other/2]`, await until(async () => JSON.stringify(await rkSaves()) === JSON.stringify([{ action: 'add', source: 'catalog', n_after: 1 }, { action: 'add', source: 'other', n_after: 2 }])), await rkSaves());
    const rkAll = (await admin.query(`select event, props from events where event like 'racket_%' and build = $1`, [W ? 'web' : 'pwa'])).rows;
    T(`${f} 球拍埋点入库：打开、选品牌（Wilson / Head）都在，不含手写文字`, rkAll.some(r => r.event === 'racket_picker_open') && rkAll.some(r => r.event === 'racket_brand_pick' && r.props.brand === 'Wilson') && rkAll.some(r => r.event === 'racket_brand_pick' && r.props.brand === 'Head') && !/head  speed|head speed/.test(JSON.stringify(rkAll)), rkAll);
    }
    T(`${f} 无脚本错误`, perr.length === 0, perr); await ctx.close();
  }
} catch (e) { fail++; console.log('FAIL 异常 （上一条断言：' + lastT + '） ' + String((e && (e.stack || e.message)) || JSON.stringify(e)).slice(0, 1500)) } finally { try { await br?.close() } catch (_) { } try { await admin?.end() } catch (_) { } c.stop() }
console.log(`\nfullstack: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
