// 触达监控端到端：真实前台页面 ↔ 真实 server/api/handler.mjs ↔ 真实 PostgreSQL（schema.sql）。
//   每个浮层 / 条 / 卡至少一条：用页面自己的函数或点击把它弄出来 → 事件经真接口入库 → 用看板同一个统计函数核对「出现 / 点主按钮 / 暂不 / 真正达成」。
//   假的只有：Supabase 发码验码、浏览器推送订阅和通知权限框（无头浏览器没有）。查不到：真机上的系统权限框、真实推送送达（真机清单）。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url), pg = require('pg'), { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok || process.env.E2E_DEBUG) console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, n = 40) => { for (let i = 0; i < n; i++) { try { if (await fn()) return true } catch (_) { } await sleep(250) } return false };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const UA = { ios: IOS + 'Version/18.0 Mobile/15E148 Safari/604.1', wx: IOS + 'Mobile/15E148 MicroMessenger/8.0' };

const c = startCluster(); let admin, br;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, ISS = SB + '/auth/v1', b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 3000 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const vapid = b64(await crypto.subtle.exportKey('raw', kp.publicKey));
  const deps = { vapid, verify: makeVerifier({ url: SB, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) }),
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };

  await admin.query(`insert into suburbs(name, postcode, centroid) values ('Glen Iris','3146','POINT(145.05 -37.86)')`);
  const V = (await admin.query(`insert into venues(name, short_name, suburb, postcode, location, surfaces, status) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris','3146', st_makepoint(145.05, -37.86)::geography, '{hard}', 'active') returning id`)).rows[0].id;
  let seq = 0;
  const newUser = async () => { seq++; const auth = `11111111-aaaa-4aaa-8aaa-${String(seq).padStart(12, '0')}`;
    const id = (await admin.query(`insert into users(auth_id, phone_e164, nickname, last_initial, utr, pact_accepted_at) values ($1,$2,$3,'L',5.5, now()) returning id`, [auth, '+614000000' + String(10 + seq), 'U' + seq])).rows[0].id;
    return { auth, id } };
  const HOST = await newUser();
  const GAME = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('rch001',$1,$2, now()+interval '2 days', 90,'singles',2,3,8,'approve','public') returning id`, [HOST.id, V])).rows[0].id;

  const exe = [process.env.NBQ_CHROMIUM, '/opt/pw-browsers/chromium'].find(x => x && fs.existsSync(x));
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  const HTML = fs.readFileSync(path.join(DIR, '南伴球_PWA.html')), WEB = fs.readFileSync(path.join(DIR, '南伴球_Web.html'));
  // o: user（要登录的账号）, ua, app（桌面图标打开）, ls, geo（授予定位）
  const open = async (o = {}) => {
    const ctx = await br.newContext({ ...(o.web ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, userAgent: o.ua || UA.ios, hasTouch: true, isMobile: true }), ...(o.geo ? { permissions: ['geolocation'], geolocation: { latitude: -37.86, longitude: 145.05 } } : {}) });
    await ctx.addInitScript(([ls, app]) => {
      try { if (!sessionStorage.getItem('t_init')) { sessionStorage.setItem('t_init', '1'); for (const [k, v] of Object.entries({ nbq_ff_reach: '1', ...ls })) localStorage.setItem(k, v) } } catch (_) { }
      if (app) Object.defineProperty(navigator, 'standalone', { get: () => true });
      // 推送：权限框和订阅用替身，订阅上报走真接口
      const perm = () => localStorage.getItem('t_perm') || 'default';
      window.Notification = class { static get permission() { return perm() } static async requestPermission() { localStorage.setItem('t_perm', 'granted'); return 'granted' } };
      const sub = () => ({ endpoint: 'https://push.example/' + localStorage.getItem('t_ep'), toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BPx', auth: 'ax' } } } });
      const reg = { pushManager: { getSubscription: async () => localStorage.getItem('t_ep') ? sub() : null, subscribe: async () => { localStorage.setItem('t_ep', String(Math.random()).slice(2)); return sub() }, permissionState: async () => perm() === 'default' ? 'prompt' : perm() } };
      window.PushManager = window.PushManager || function () { };
      Object.defineProperty(navigator, 'serviceWorker', { get: () => ({ register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener() { }, controller: null }) });
    }, [o.ls || {}, !!o.app]);
    const pg = await ctx.newPage(), perr = []; pg.on('pageerror', e => perr.push(e.message));
    const u = o.user, AT = u ? await token(u.auth) : '';
    await pg.route(url => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(url.toString()), r => r.abort());
    await pg.route('https://nanbanqiu.app/**', async r => { const rq = r.request(), url = new URL(rq.url());
      if (url.pathname.startsWith('/vendor/')) return r.abort();
      if (!url.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: o.web ? WEB : HTML });
      const init = { method: rq.method(), headers: rq.headers() }, pd = rq.postData(); if (pd) init.body = pd;
      const res = await handleApi(new Request(url.toString(), init), deps), body = Buffer.from(await res.arrayBuffer());
      r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: AT, refresh_token: 'RT', expires_in: 3000, user: { id: u?.auth, phone: '61400000000' } }) : '' }) });
    await pg.goto('https://nanbanqiu.app/'); await pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function', null, { timeout: 30000 });
    if (u) {
      for (let i = 0; i < 10; i++) {
        try { await pg.evaluate(() => { (typeof closeSheet === 'function' ? closeSheet : closeModal)(); openAuth(null) }); await pg.fill('#ph', '0412 345 678', { timeout: 3000 }); await pg.click('[data-a="sendCode"]', { timeout: 3000 }); await pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }, null, { timeout: 5000 }); await pg.fill('#otp', '123456', { timeout: 3000 }); break } catch (_) { await sleep(300) }
      }
      T('登录', await until(() => pg.evaluate(() => !!ME && !(typeof NBQ_STALE !== 'undefined' && NBQ_STALE) && Object.keys(VEN).length > 0), 160));
    }
    await sleep(500);
    const flush = async () => { await sleep(600); await pg.evaluate(() => anFlush()) };
    // 这台浏览器报过的某个触达编号的动作
    const got = async (t, s) => { await flush(); const anon = await pg.evaluate(() => AN.anon); return (await admin.query(`select props from events where event = 'touch' and anon_id = $1 and props->>'t' = $2 and props->>'s' = $3`, [anon, t, s])).rows.map(x => x.props) };
    const has = (t, s) => until(async () => (await got(t, s)).length > 0, 16);
    const click = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('没有 ' + s); e.click() }, sel);
    const done = async () => { T('页面没有脚本错误', !perr.length, perr); await ctx.close() };
    return { pg, ctx, flush, got, has, click, done };
  };
  const report = async () => Object.fromEntries((await admin.query(`select touch, sum(shown)::int shown, sum(primary_tap)::int primary_tap, sum(dismissed)::int dismissed, sum(achieved)::int achieved, sum(already)::int already, sum(blocked)::int blocked from reach_touch_report(now() - interval '1 day', now() + interval '1 minute') where env = '全部' group by touch`)).rows.map(r => [r.touch, r]));
  const appear = async (s, id, act, label) => { await act(); T(`${id} 出现并入库（${label}）`, await s.has(id, 'shown'), await s.got(id, 'shown')) };

  // ① 定位软提示：点「允许」，系统权限是允许 → 达成
  let u = await newUser(), s = await open({ user: u });
  await appear(s, 'geo_sheet', () => s.pg.evaluate(() => { closeSheet(); openLocSheet() }), '定位软提示弹层');
  await s.ctx.setGeolocation({ latitude: -37.86, longitude: 145.05 }); await s.ctx.grantPermissions(['geolocation']);   // 用户在系统框里点了允许
  await s.click('#sheet [data-a="locAllow"]'); T('geo_sheet 点主按钮入库', await s.has('geo_sheet', 'primary'));
  T('geo_sheet 达成 = 系统定位权限真的允许', await until(async () => { await s.flush(); return (await report()).geo_sheet?.achieved === 1 }, 30), (await report()).geo_sheet);
  await s.done();

  // ② 定位被拒指引、通知被拒指引：出现 + 暂不
  u = await newUser(); s = await open({ user: u });
  await appear(s, 'geo_denied', () => s.pg.evaluate(() => { closeSheet(); openGeoDenied() }), '定位被拒指引');
  await s.pg.evaluate(() => closeSheet()); T('geo_denied 关掉记「暂不」', await s.has('geo_denied', 'dismiss'));
  await appear(s, 'push_denied', () => s.pg.evaluate(() => openPushDenied()), '通知被拒指引');
  await s.click('#sheet [data-a="pushRecheck"]'); T('push_denied 点「重新检查」入库', await s.has('push_denied', 'primary'));
  await s.done();

  // ③ 通知软提示（桌面图标打开、第 3 次）：点「开启通知」→ 订阅上报服务器 → 达成
  u = await newUser(); s = await open({ user: u, app: true, ls: { nbq_ff_journey: '1', nbq_jn_opens: '3' } });
  await appear(s, 'push_sheet', () => s.pg.evaluate(() => { closeSheet(); nbqJnPushSheet() }), '开通知弹层');
  await s.click('#sheet [data-a="enablePush"]'); T('push_sheet 点主按钮入库', await s.has('push_sheet', 'primary'));
  T('push_sheet 达成 = 服务器里有了有效订阅（不是点了按钮）', await until(async () => (await report()).push_sheet?.achieved === 1, 40), [(await report()).push_sheet, (await admin.query('select push_endpoint from user_devices where user_id = $1', [u.id])).rows]);
  // 回执：真接口 + 真库（通知是这个人的、地址是他刚订上的）
  const ep = (await admin.query('select push_endpoint from user_devices where user_id = $1 and push_endpoint is not null', [u.id])).rows[0].push_endpoint;
  const nid = (await admin.query(`insert into notifications(user_id, kind, game_id) values ($1, 'approved', $2) returning id`, [u.id, GAME])).rows[0].id;
  await admin.query(`insert into notification_deliveries(notification_id, device_id, channel) select $1, id, 'push_mobile' from user_devices where user_id = $2 and push_endpoint = $3`, [nid, u.id, ep]);   // 发送程序发出后记的那一行
  for (const event of ['shown', 'click']) await s.pg.evaluate(b => fetch('/api/push/ack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), { notif_id: Number(nid), endpoint: ep, event });
  const dl = (await admin.query('select acked_at, clicked_at from notification_deliveries where notification_id = $1', [nid])).rows[0];
  T('推送回执经接口入库（弹出 + 点开）', !!dl?.acked_at && !!dl?.clicked_at, dl);
  await s.done();

  // ④ 同样点了按钮但系统里没订上（权限拒绝）→ 不算达成
  u = await newUser(); s = await open({ user: u, app: true, ls: { nbq_ff_journey: '1' } });
  await s.pg.evaluate(() => { window.Notification.requestPermission = async () => { localStorage.setItem('t_perm', 'denied'); return 'denied' } });
  await appear(s, 'push_sheet', () => s.pg.evaluate(() => { closeSheet(); nbqJnPushSheet() }), '被拒场景');
  await s.click('#sheet [data-a="enablePush"]'); await s.has('push_sheet', 'primary'); await sleep(1500); await s.flush();
  const r4 = await report();
  T('点了「开启通知」但系统拒绝：主按钮 +1，达成不增加', r4.push_sheet.primary_tap === 2 && r4.push_sheet.achieved === 1, r4.push_sheet);
  await s.done();

  // ⑤ 「我的」细条、通知页顶部卡
  u = await newUser(); s = await open({ user: u });
  await appear(s, 'me_strip', () => s.pg.evaluate(() => { closeSheet(); document.querySelector('[data-tab="me"]').click() }), '我的页细条');
  await s.click('.me2-sb'); T('me_strip 点了入库', await s.has('me_strip', 'primary'));
  await s.done();
  u = await newUser(); s = await open({ user: u, app: true });
  await appear(s, 'notif_card', () => s.pg.evaluate(() => { closeSheet(); document.querySelector('[data-tab="notif"]').click() }), '通知页卡');
  await s.done();

  // ⑥ 申请发出后：弹层里的按钮（applied_cta）和嵌进页面的提醒卡（push_nudge）
  u = await newUser(); s = await open({ user: u, app: true, ls: { nbq_ff_pn_bar: '0' } });   // 弹层按钮只在底部条开关关着时出现
  await appear(s, 'applied_cta', () => s.pg.evaluate(g => { closeSheet(); openApplied(g) }, GAME), '申请已发送');
  await s.pg.evaluate(() => closeSheet()); T('applied_cta 关掉记「暂不」', await s.has('applied_cta', 'dismiss'));
  await appear(s, 'push_nudge', () => s.pg.evaluate(() => { const d = document.createElement('div'); d.id = 't_nudge'; d.style.cssText = 'position:fixed;top:60px;left:0;right:0;z-index:999'; d.innerHTML = pushNudgeHTML('apply'); document.body.append(d) }), '提醒卡');
  await s.done();

  // 开关默认开：申请后是底部提示条（push_nudge）
  u = await newUser(); s = await open({ user: u, app: true });
  await appear(s, 'push_nudge', () => s.pg.evaluate(g => { closeSheet(); openApplied(g); setTimeout(closeSheet, 100) }, GAME), '申请后的底部提示条');
  await s.done();

  u = await newUser(); s = await open({ user: u });
  await s.pg.evaluate(() => closeSheet());
  T('留个时间数据读到了', await until(() => s.pg.evaluate(() => avReady()), 40));
  await appear(s, 'avail_nudge', () => s.pg.evaluate(() => { NBQ_PROMPT.any = false; NBQ_PROMPT.held = null; AV.seen = new Set([0, 1, 2]); UI.tab = 'disc'; UI.day = 2; AV.nudgeDay = null; render() }), '留个时间提示条');
  await s.click('.av-nudge .av-x'); T('avail_nudge 点 × 记暂不', await s.has('avail_nudge', 'dismiss'));
  await s.done();

  // ⑦ 放到桌面：浏览器里出现 → 之后从桌面图标打开 → 达成
  u = await newUser(); s = await open({ user: u });
  await appear(s, 'a2hs_sheet', () => s.pg.evaluate(() => { closeSheet(); openA2HS() }), '放到桌面引导');
  await s.pg.evaluate(() => closeSheet()); T('a2hs_sheet 划掉记「暂不」', await s.has('a2hs_sheet', 'dismiss'));
  T('a2hs_sheet 看过 / 划掉不算达成', !(await report()).a2hs_sheet.achieved, (await report()).a2hs_sheet);
  await s.done();
  s = await open({ user: u, app: true }); await s.flush();
  T('a2hs_sheet 达成 = 同一个人之后从桌面图标打开（换了浏览器环境也归得上）', await until(async () => (await report()).a2hs_sheet?.achieved === 1, 30), (await report()).a2hs_sheet);
  await s.done();

  // ⑧ 登录前先放到桌面（未登录）
  s = await open();
  await appear(s, 'a2hs_gate', () => s.pg.evaluate(() => { closeSheet(); openA2HS(true) }), '登录前拦一下');
  await s.pg.evaluate(() => closeSheet()); T('a2hs_gate 划掉演示屏记「暂不」', await s.has('a2hs_gate', 'dismiss'));
  await s.done();

  // ⑨ 首页引导条（新访客）
  s = await open({ ls: { nbq_ff_intro: '1' } });   // 正式默认值 12-23 起澳网期间暂停到 2027-01-31
  T('intro_bar 出现并入库（首页引导条）', await s.has('intro_bar', 'shown'), await s.pg.evaluate(() => !!document.getElementById('nbqIntro')));
  await s.click('#nbqIntro [data-a="introX"]'); T('intro_bar 点 × 记暂不', await s.has('intro_bar', 'dismiss'));
  await s.done();

  // ⑩ 微信里：顶部黄条 → 换浏览器整屏
  s = await open({ ua: UA.wx });
  await appear(s, 'a2hs_wxbar', () => s.pg.evaluate(() => closeSheet()), '微信黄条');
  await appear(s, 'wx_guide', () => s.pg.evaluate(() => [...document.querySelectorAll('.wxtip')].find(e => e.getBoundingClientRect().width > 0).click()), '换浏览器整屏');
  T('a2hs_wxbar 点了入库', await s.has('a2hs_wxbar', 'primary'));
  await s.done();

  // ⑪ 账号状态拦截
  u = await newUser(); s = await open({ user: u });
  await appear(s, 'acct_block', () => s.pg.evaluate(() => { closeSheet(); acctBlock('limited', 'apply') }), '账号状态拦截');
  await s.done();

  // ⑫ 发现页「用我的位置排序」
  u = await newUser(); s = await open({ user: u, ls: { nbq_ff_journey: '1' } });
  await appear(s, 'geo_row', () => s.pg.evaluate(() => { closeSheet(); render() }), '发现页定位行');
  await s.click('.jn-geo'); T('geo_row 点了入库', await s.has('geo_row', 'primary'));
  await s.done();

  // ⑬ 该出没出：原因入库并进看板
  u = await newUser(); s = await open({ user: u });
  await s.pg.evaluate(() => nbqPromptEv(false, 'push_auto', 'busy'));
  T('该出没出带原因入库', await s.has('push_sheet', 'blocked'), await s.got('push_sheet', 'blocked'));
  T('看板「该出现但没出现」看得到', (await admin.query(`select * from reach_blocked(now() - interval '1 day', now() + interval '1 minute')`)).rows.some(r => r.reason === 'busy'));
  await s.done();

  // ⑬b 页面里的行 / 卡画的时候决定不放：原因入库
  const why = async (s2, t, r) => until(async () => (await s2.got(t, 'blocked')).some(p => p.r === r), 16);
  u = await newUser(); s = await open({ user: u, app: true, ls: { nbq_ff_journey: '1' } });
  await s.pg.evaluate(() => { closeSheet(); delete NBQ_REACH.once.geo_row; delete NBQ_REACH.open.geo_row; nbqGeoRow({ geo: 'denied', source: 'default' }) });   // 本次打开里没出现过的情形
  T('定位行没放（系统拒绝过定位）记原因', await why(s, 'geo_row', 'geo_denied'), await s.got('geo_row', 'blocked'));
  await s.pg.evaluate(() => { localStorage.setItem('nbq_me2_nr_x', String(Date.now())); me2Strip() });
  T('「我的」细条没放（点过关闭）记原因', await why(s, 'me_strip', 'closed_7d'), await s.got('me_strip', 'blocked'));
  await s.pg.evaluate(() => { localStorage.setItem('t_perm', 'denied'); pushNudgeHTML('apply') });
  T('提醒卡没嵌进去（通知被系统拒绝）记原因', await why(s, 'push_nudge', 'push_denied'), await s.got('push_nudge', 'blocked'));
  await s.pg.evaluate(() => { const o = window.openSheet; window.openSheet = () => { }; openPushDenied(); window.openSheet = o });   // 叫它打开了，弹层没画出来
  T('叫它打开却没出现 → not_visible', await why(s, 'push_denied', 'not_visible'), await s.got('push_denied', 'blocked'));
  await s.pg.evaluate(() => openGeoDenied()); await s.has('geo_denied', 'shown'); await sleep(1800); await s.flush();
  T('正常出现的不记 not_visible', !(await s.got('geo_denied', 'blocked')).length, await s.got('geo_denied', 'blocked'));
  await s.done();

  // ⑬c 微信里的分享引导借用同一个整屏层：不算「换浏览器」
  s = await open({ ua: UA.wx });
  await s.pg.evaluate(() => { closeSheet(); openWxShareGuide() }); await sleep(900); await s.flush();
  T('分享引导不记成换浏览器整屏', !(await s.got('wx_guide', 'shown')).length, await s.got('wx_guide', 'shown'));
  await s.pg.evaluate(() => { document.getElementById('wxg').hidden = true }); await sleep(400);
  await appear(s, 'wx_guide', () => s.pg.evaluate(() => openWxGuide()), '之后打开换浏览器整屏照常记');
  await s.done();

  // ⑬d 电脑网页端：定位提示卡、「在手机上接收提醒」卡
  u = await newUser(); s = await open({ user: u, web: true });
  await appear(s, 'geo_row', () => s.pg.evaluate(() => { closeModal(); LOC.asked = false; UI.tab = 'disc'; render() }), '电脑端定位提示卡');
  await s.click('.locprompt [data-a="locDismiss"]'); T('电脑端定位提示卡点「暂不」入库', await s.has('geo_row', 'dismiss'));
  await appear(s, 'web_phone_card', () => s.pg.evaluate(g => openApplied(g), GAME), '电脑端申请后的手机提醒卡');
  await s.done();

  // ⑭ 关了「使用数据」：一条都不记
  u = await newUser(); await admin.query('update users set analytics_opt_out = true where id = $1', [u.id]);
  s = await open({ user: u, ls: { nbq_analytics_off: '1' } });
  await s.pg.evaluate(() => { closeSheet(); openLocSheet() }); await sleep(800); await s.flush(); await sleep(800);
  T('关了使用数据：没有任何触达事件', (await s.got('geo_sheet', 'shown')).length === 0);
  await s.done();

  // ⑮ 开关关：不记
  u = await newUser(); s = await open({ user: u, ls: { nbq_ff_reach: '0' } });
  await s.pg.evaluate(() => { closeSheet(); openLocSheet() }); await sleep(800); await s.flush(); await sleep(800);
  T('监控开关关：没有任何触达事件', (await s.got('geo_sheet', 'shown')).length === 0);
  await s.done();

  const final = await report(), ids = (await admin.query(`select id from reach_touch_defs where kind = 'surface' order by id`)).rows.map(r => r.id);
  T('每个浮层 / 条 / 卡在看板里都有出现记录', ids.every(id => final[id]?.shown > 0), ids.filter(id => !(final[id]?.shown > 0)));
  const health = (await admin.query('select code, level, value, note from reach_health(now())')).rows.filter(r => r.level === 'crit');
  T('跑完一遍，监控自检没有红项', !health.length, health);
  if (process.env.REACH_DUMP) {   // 给看板截图用：REACH_DUMP=路径 时把看板五张表的结果写出来
    const q = async sql => (await admin.query(sql)).rows, W = "now() - interval '1 day', now() + interval '1 minute'", out = { reach_health: await q('select * from reach_health(now())') };
    for (const fn of ['reach_touch_report', 'reach_blocked', 'reach_notif_report', 'reach_missing']) out[fn] = await q(`select * from ${fn}(${W})`);
    fs.writeFileSync(process.env.REACH_DUMP, JSON.stringify(out, (k, v) => typeof v === 'string' && /^\d+(\.\d+)?$/.test(v) ? Number(v) : v));
  }
} catch (e) { fail++; console.log('FAIL 异常 ' + String((e && (e.stack || e.message)) || e).slice(0, 1500)) } finally { try { await br?.close() } catch (_) { } try { await admin?.end() } catch (_) { } c.stop() }
console.log(`\nreach_e2e: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
