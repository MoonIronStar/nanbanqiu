// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 5g 前台接入 Supabase 登录（两端）：用假的 Supabase 接口（浏览器里拦截）跑完整流程。
//   ① 没配置 = 演示登录照旧，不发任何 supabase 请求  ② 配置后：发码 → 验码 → 新号码填资料 → 刷新页面自动登录 → 退出后刷新不再登录
//   ③ 老用户（有资料）验码后直接进，不再填资料  ④ 发码失败 / 验证码错：有提示、不进下一步、能重试
const { chromium } = require('playwright'); const { fillProfile } = require('../lib/np_profile.js'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const SB = 'https://abc.supabase.co';
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = [], reqs = []; pg.on('pageerror', e => errs.push(e.message));
    const R = { otp: { s: 200, d: {} }, verify: null, refresh: null };   // 当前假接口的回复，每步前改
    const OKV = uid => ({ s: 200, d: { access_token: 'AT-' + uid, refresh_token: 'RT-' + uid, expires_in: 3600, user: { id: uid, phone: '61412345678' } } });
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    // 假接口故意晚 600ms 回（#884）：比 settle 的安静判定慢，让「验码页还没出来 / 验码结果还没回来就往下走」每次都暴露，不靠 CI 碰运气
    await pg.route(SB + '/**', async r => { const u = r.request().url(); reqs.push({ u, body: r.request().postData() }); const k = u.includes('/otp') ? 'otp' : u.includes('/verify') ? 'verify' : u.includes('/token') ? 'refresh' : 'logout';
      const x = R[k] || { s: 204, d: null }; await new Promise(z => setTimeout(z, 600));
      await r.fulfill({ status: x.s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: x.d == null ? '' : JSON.stringify(x.d) }).catch(() => { }) });   // 页面这时可能已刷新，请求作废
    const open = async () => { await pg.goto('https://nanbanqiu.test/'); await pg.settle(500) };
    const cfg = () => pg.evaluate(u => { SB_CFG.url = u; SB_CFG.key = 'sb_publishable_test' }, SB);
    const startLogin = async () => { await pg.evaluate(() => { openAuth(null) }); await pg.settle(400); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await sbDone(); await pg.settle(400) };
    // settle 不等网络请求（#884）：发码 / 验码要等页面处理完回复（SBA_BUSY 放开）
    const sbDone = () => pg.until(() => pg.evaluate(() => !SBA_BUSY));
    // 验码框出现后过一会儿才绑 oninput（PWA 旧弹层 350ms），绑上之前填的码没人收、不会发验码请求（#884）
    const typeCode = async c => { if (!(await pg.until(() => pg.evaluate(() => !!document.querySelector('#otp')?.oninput)))) throw new Error('等验码框绑上输入事件超时（R003）'); await pg.fill('#otp', c); await sbDone(); await pg.settle(500) };
    const meName = () => pg.evaluate(() => ME && ME.name);
    const tag = s => `${f} ${s}`;

    // ① 没配置：演示登录
    await open(); await startLogin();
    T(tag('没配置：直接进验证码页'), await pg.$('#otp') !== null);
    await typeCode('123456'); T(tag('没配置：任意 6 位码进填资料页，没有任何 supabase 请求'), await pg.$('#npName') !== null && reqs.length === 0, reqs);

    // 11-30 预览站真机：点「获取验证码」被后端拒了，红字提示在屏幕底部、被手机键盘盖住，用户只看到「按钮动一下」。
    //   手机上点按钮不会拿走输入框焦点（键盘留着），所以用 el.click() 模拟，不用 pg.click（它会把焦点移到按钮上，掩盖问题）
    await open(); await cfg(); R.otp = { s: 500, d: { error_code: 'sms_send_failed' } }; await pg.evaluate(() => { openAuth(null) }); await pg.settle(500); await pg.fill('#ph', '0412 345 678');
    await pg.evaluate(() => { document.querySelector('#ph').focus(); document.querySelector('[data-a="sendCode"]').click() }); await sbDone(); await pg.settle(300);
    const act = () => pg.evaluate(() => { const a = document.activeElement; return a ? a.tagName : '' });
    T(tag('旧弹层：发码被拒 → 提示可见（短信发不出去）且键盘已收起（焦点不在输入框）'), /短信暂时发不出去/.test(await pg.evaluate(() => (document.querySelector('#toast') || {}).textContent || '')) && !/^(INPUT|TEXTAREA|SELECT)$/.test(await act()), { act: await act() });
    if (!W) {   // 整页登录流程（PWA；预览站默认开，正式站开关 nbq_ff_flow）：错误要写在页内（#nfErr），按钮恢复，键盘收起
      await pg.evaluate(() => localStorage.setItem('nbq_ff_flow', '1')); await open(); await cfg();
      await pg.evaluate(() => { openAuth(null) }); await pg.settle(500); await pg.fill('#ph', '0412 345 678');
      await pg.evaluate(() => { document.querySelector('#ph').focus(); document.querySelector('[data-nf="cta"]').click() }); await sbDone(); await pg.settle(300);
      const fl = await pg.evaluate(() => ({ err: (document.querySelector('#nfErr') || {}).textContent || '', dis: !!(document.querySelector('.nf-cta') || {}).disabled, otp: !!document.querySelector('#otp'), act: document.activeElement ? document.activeElement.tagName : '' }));
      T(tag('整页流程：发码被拒 → 页内红字、按钮恢复可再点、没进验证码页、键盘已收起'), /短信暂时发不出去/.test(fl.err) && !fl.dis && !fl.otp && !/^(INPUT|TEXTAREA|SELECT)$/.test(fl.act), fl);
      R.otp = { s: 200, d: {} }; await pg.evaluate(() => { document.querySelector('[data-nf="cta"]').click() }); await sbDone(); await pg.settle(900);
      T(tag('整页流程：重试成功 → 进验证码页'), await pg.$('#otp') !== null);
      await pg.evaluate(() => localStorage.removeItem('nbq_ff_flow')) }
    // 整个项目每小时短信额度用完（后端同一个 error_code，原文 SMS rate limit exceeded）：等 60 秒没用，不能这么写；留在手机号页并说清楚
    await open(); await cfg(); R.otp = { s: 429, d: { error_code: 'over_sms_send_rate_limit', msg: 'SMS rate limit exceeded' } }; await pg.evaluate(() => { openAuth(null) }); await pg.settle(500); await pg.fill('#ph', '0412 345 678');
    await pg.evaluate(() => { document.querySelector('#ph').focus(); document.querySelector('[data-a="sendCode"]').click() }); await sbDone(); await pg.settle(300);
    const qt = await pg.evaluate(() => (document.querySelector('#toast') || {}).textContent || '');
    T(tag('短信额度用完：提示「暂时发不出去」，不写「60 秒后」，留在手机号页'), /暂时发不出去/.test(qt) && !/60 秒/.test(qt) && await pg.$('#otp') === null && await pg.$('#ph') !== null, qt);
    // ② 配置后：发码失败
    await open(); await cfg(); await pg.evaluate(() => { window.AN_LOG = [] }); R.otp = { s: 429, d: { error_code: 'over_sms_send_rate_limit', msg: 'For security purposes, you can only request this after 48 seconds.' } };
    await startLogin(); T(tag('同号 60 秒冷却：留在手机号页，有提示'), await pg.$('#otp') === null && await pg.$('#ph') !== null && /60 秒/.test(await pg.evaluate(() => document.body.innerText)));
    R.otp = { s: 200, d: {} }; await pg.click('[data-a="sendCode"]'); await sbDone(); await pg.settle(400);
    const sent = reqs.filter(r => r.u.endsWith('/auth/v1/otp')).pop();
    T(tag('发码成功：进验证码页，请求带 E.164 手机号'), await pg.$('#otp') !== null && JSON.parse(sent.body).phone === '+61412345678', sent);
    // 验证码错
    R.verify = { s: 403, d: { error_code: 'otp_expired' } }; await typeCode('111111');
    T(tag('验证码错：留在验证码页、清空输入框、没登录'), await pg.$('#otp') !== null && (await pg.inputValue('#otp')) === '' && await pg.$('#npName') === null && await meName() === null);
    // 登录漏斗埋点（#297）：发码失败 / 成功 / 重发 / 验证失败 / 放弃，都带固定枚举原因，不带手机号
    const evs = async n => pg.evaluate(x => window.AN_LOG.filter(e => e.ev === x).map(e => e.props), n);
    const sc = await evs('login_send_code'), rs = await evs('login_resend'), vf = await evs('login_verify');
    T(tag('埋点：发码失败 ok:false reason:rate_limited n:1，成功 ok:true n:2'), sc.length === 2 && sc[0].ok === false && sc[0].reason === 'rate_limited' && sc[0].n === 1 && sc[1].ok === true && sc[1].n === 2 && !('reason' in sc[1]), sc);
    T(tag('埋点：第 2 次发送记 login_resend{n:2}'), rs.length === 1 && rs[0].n === 2, rs);
    T(tag('埋点：验证失败 ok:false reason:wrong_code，带 secs'), vf.length === 1 && vf[0].ok === false && vf[0].reason === 'wrong_code' && typeof vf[0].secs === 'number', vf);
    T(tag('埋点：任何事件都不带手机号'), !JSON.stringify(await pg.evaluate(() => window.AN_LOG)).includes('412345678'));
    await pg.evaluate(() => sbaClosePrompt()); await pg.settle(300);
    const ab = await evs('login_abandon'); T(tag('埋点：停在验证码页关掉 = login_abandon{step:otp,n:2}'), ab.length === 1 && ab[0].step === 'otp' && ab[0].n === 2, ab);
    // login_open 的 trigger 不再 98% 是 other（#365）：没点击 / 点的不在白名单，用「为什么」文案归类
    const wt = await pg.evaluate(() => ['登录后才能聊天', '登录后才能打开设置', '登录后才能设置通知', '登录后才能设置性别', '举报前，先用手机号验证一下', '登录后就可以约 TA 打球', '登录后查看这场球局', '登录后查看你的球员卡', '随便一句'].map(AN_WHY_TRIG));
    T(tag('埋点：login_open trigger 按文案归类，不再一律 other'), JSON.stringify(wt) === JSON.stringify(['chat', 'settings', 'settings', 'create', 'report', 'invite', 'link', 'card', 'other']), wt);
    await startLogin();   // 关掉了：重新开登录、发码，回到验证码页继续下面的步骤
    // 验证码对：新号码 → 填资料
    R.verify = OKV('u-new'); await typeCode('222222');
    T(tag('验证码对（新号码）：进填资料页'), await pg.$('#npName') !== null);
    await fillProfile(pg, 'Sam'); await pg.settle(500);
    T(tag('填完资料：已登录'), await meName() === 'Sam');
    const stored = await pg.evaluate(() => JSON.parse(localStorage.getItem('nbq_sb') || 'null'));
    T(tag('登录态存在本机'), stored && stored.uid === 'u-new' && stored.refresh_token === 'RT-u-new', stored);

    // 刷新页面：自动登录（配置在页面里是常量，刷新后要重新填，这里模拟"部署后已写进 SB_CFG"）
    await pg.addInitScript(() => { }); await pg.reload(); await pg.settle(300); await cfg(); await pg.evaluate(() => sbaRestore()); await pg.settle(600);
    T(tag('刷新后自动登录，昵称还在'), await meName() === 'Sam');
    // 退出：本机清掉 + 通知 Supabase；再刷新不再登录
    reqs.length = 0; await pg.evaluate(() => { document.querySelector('[data-a="logout"]') ? document.querySelector('[data-a="logout"]').click() : (sbaLogout(), ME = null, render()) }); if (!(await pg.until(() => reqs.some(r => r.u.endsWith('/auth/v1/logout'))))) throw new Error('退出后等 logout 请求超时（R003）'); await pg.settle(500);
    T(tag('退出后 ME 为空，通知了 supabase /logout，本机登录态清空'), await meName() === null && reqs.some(r => r.u.endsWith('/auth/v1/logout')) && await pg.evaluate(() => localStorage.getItem('nbq_sb')) === null, reqs);
    await pg.reload(); await pg.settle(300); await cfg(); await pg.evaluate(() => sbaRestore()); await pg.settle(500);
    T(tag('退出后刷新：不会自动登录'), await meName() === null);

    // ③ 老用户：同一个 uid 再登录，直接进
    await open(); await cfg(); R.otp = { s: 200, d: {} }; await startLogin(); R.verify = OKV('u-new'); await typeCode('333333');
    T(tag('老用户验码后直接进，不再填资料'), await pg.$('#npName') === null && await meName() === 'Sam');
    // ④ 登录态被服务器撤销：刷新时续期被拒，清掉
    await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('nbq_sb')); s.expires_at = 1; localStorage.setItem('nbq_sb', JSON.stringify(s)) });
    R.refresh = { s: 400, d: { error_code: 'refresh_token_not_found' } };
    await pg.reload(); await pg.settle(300); await cfg(); await pg.evaluate(() => sbaRestore()); if (!(await pg.until(() => pg.evaluate(() => localStorage.getItem('nbq_sb') === null)))) throw new Error('等失效登录态被清掉超时（R003）'); await pg.settle(600);
    T(tag('登录态过期且续期被拒：不自动登录，本机清掉'), await meName() === null && await pg.evaluate(() => localStorage.getItem('nbq_sb')) === null);
    T(tag('没有页面报错'), errs.length === 0, errs);
    // ⑤ 多标签刷新锁（#732 2-6）：同一浏览器两个标签、假认证服务端有「令牌轮换 + 重用宽限（这里 1.5 秒，真实是 10 秒）超过就撤销整条会话」；B 的请求晚 2.5 秒到
    //    开关关（localStorage nbq_ff_loginsafe=0；正式站 11-29 起默认开）= 旧行为，B 被判重放、会话撤销；开关开（localStorage nbq_ff_loginsafe=1）= 只刷新一次，两个标签都保持登录
    for (const on of [false, true]) {
      const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }), S2 = 'https://lock.supabase.co', srv = { cur: 'RT0', prev: null, at: 0, n: 0, revoked: false, calls: 0 };
      await c2.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
      await c2.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await c2.route('https://basemaps.cartocdn.com/**', r => r.abort());
      // 开关关这条要的时序是「两个标签都拿旧令牌发出请求，B 的比 A 晚处理超过宽限」。只靠 B 慢 2.5 秒不够：机器忙时某个标签晚开始（#1287）——
      //   B 晚了会读到 A 已换好的令牌、A 晚了两次请求挨进宽限，都不撤销。所以 A 等 B 发出来才处理，B 从 A 处理完起再晚 2.5 秒
      let bSent, aDone; const gotB = new Promise(k => { bSent = k }), didA = new Promise(k => { aDone = k });
      await c2.route(S2 + '/**', async r => { const page = r.request().frame().page(); if (page.__slow) { bSent(); if (!on) await didA; await new Promise(k => setTimeout(k, 2500)) } else if (!on) await gotB;
        srv.calls++; const rt = JSON.parse(r.request().postData()).refresh_token; let x;
        if (srv.revoked) x = { s: 400, d: { error_code: 'refresh_token_not_found' } };
        else if (rt === srv.cur) { srv.prev = rt; srv.at = Date.now(); srv.cur = 'RT' + (++srv.n); x = { s: 200, d: { access_token: 'AT' + srv.n, refresh_token: srv.cur, expires_in: 3600, user: { id: 'u-lock' } } } }
        else if (rt === srv.prev && Date.now() - srv.at <= 1500) x = { s: 200, d: { access_token: 'AT' + srv.n, refresh_token: srv.cur, expires_in: 3600, user: { id: 'u-lock' } } };
        else { srv.revoked = true; x = { s: 400, d: { error_code: 'refresh_token_already_used' } } }
        if (!page.__slow) aDone();
        r.fulfill({ status: x.s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x.d) }) });
      const pa = await c2.newPage(), pb = await c2.newPage(), e2 = []; pa.on('pageerror', e => e2.push(e.message)); pb.on('pageerror', e => e2.push(e.message));
      await pa.goto('https://nanbanqiu.test/'); await pa.evaluate(flag => { localStorage.setItem('nbq_ff_loginsafe', flag ? '1' : '0'); localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT0', refresh_token: 'RT0', expires_at: Math.floor(Date.now() / 1000) + 20, uid: 'u-lock', phone: '61412345678' })) }, on);   // 过期时间用页面自己的时钟（测试预加载把页面时间固定了）
      await pa.reload(); await pb.goto('https://nanbanqiu.test/'); pb.__slow = true;
      for (const p of [pa, pb]) await p.evaluate(u => { SB_CFG.url = u; SB_CFG.key = 'sb_publishable_test' }, S2);
      const flagOn = await pb.evaluate(() => nbqLoginSafe());
      const [ra, rb] = await Promise.all([pa.evaluate(() => SBA.fresh().then(s => s && s.refresh_token)), pb.evaluate(() => SBA.fresh().then(s => s && s.refresh_token))]);
      const left = await pa.evaluate(() => { const v = localStorage.getItem('nbq_sb'); return v && JSON.parse(v).refresh_token });
      if (!on) T(tag('刷新锁开关关（现状）：不进锁；B 晚到被判重放，整条会话撤销、本机登录被清'), flagOn === false && srv.revoked === true && left === null, { flagOn, srv, ra, rb, left });
      else T(tag('刷新锁开关开：两个标签只向服务端刷新 1 次，会话没撤销，都拿到同一个新令牌，存储是新令牌'), flagOn === true && srv.calls === 1 && srv.revoked === false && ra === 'RT1' && rb === 'RT1' && left === 'RT1', { flagOn, srv, ra, rb, left });
      T(tag('刷新锁：没有页面报错'), e2.length === 0, e2); await c2.close() }
    // ⑥ 登录丢失事件 login_lost（#732 2-5）：开关开（nbq_ff_loginsafe=1）的设备上，丢失记原因码、不带账号标识；主动退出不算；开关关不记也不写标记
    {
      const c3 = await b.newContext({ viewport: { width: 390, height: 844 } }), S3 = 'https://lost.supabase.co'; await c3.addInitScript(() => { window.AN_LOG = [] });
      await c3.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
      await c3.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await c3.route('https://basemaps.cartocdn.com/**', r => r.abort());
      await c3.route(S3 + '/**', r => r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error_code: 'refresh_token_already_used' }) }));
      const q = await c3.newPage(), e3 = []; q.on('pageerror', e => e3.push(e.message));
      const sess = exp => JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: exp, uid: 'u-lost', phone: '61412345678' });
      const boot = async (flag, store) => { await q.goto('https://nanbanqiu.test/'); await q.evaluate(([flag, store]) => { localStorage.clear(); localStorage.setItem('nbq_ff_loginsafe', flag ? '1' : '0'); for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v === '@far' ? JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: Math.floor(Date.now() / 1000) + 7200, uid: 'u-lost', phone: '' }) : v) }, [flag, store]); await q.reload(); await q.settle(300) };
      const lost = () => q.evaluate(() => window.AN_LOG.filter(e => e.ev === 'login_lost').map(e => e.props)), had = () => q.evaluate(() => localStorage.getItem('nbq_had_session'));
      await boot(true, { nbq_sb: '@far' }); T(tag('login_lost：有效登录 → 写标记、不记事件'), await had() === '1' && (await lost()).length === 0);
      await q.evaluate(() => { localStorage.removeItem('nbq_sb'); localStorage.setItem('nbq_intro', '1') }); await q.reload(); await q.settle(300);
      let l = await lost(); T(tag('login_lost：标记在、nbq_sb 没了、别的 nbq_ 键还在 → partial_clear，且标记清掉'), l.length === 1 && l[0].reason === 'partial_clear' && Object.keys(l[0]).join() === 'reason' && await had() === null, l);
      await q.reload(); await q.settle(300); T(tag('login_lost：同一次丢失不重复记'), (await lost()).length === 0);   // 重载后 AN_LOG 是新页面的，没有第二次
      await boot(true, { nbq_sb: '@far' }); await q.evaluate(() => { localStorage.setItem('nbq_sb', '{坏掉') }); await q.reload(); await q.settle(300);
      l = await lost(); T(tag('login_lost：nbq_sb 在但读不了 → parse'), l.length === 1 && l[0].reason === 'parse', l);
      await boot(true, { nbq_sb: '@far' }); await q.evaluate(u => { SB_CFG.url = u; SB_CFG.key = 'k'; sbaLogout() }, S3); await q.settle(200); await q.reload(); await q.settle(300);
      T(tag('login_lost：主动退出不算丢失（标记清掉，之后不记）'), (await lost()).length === 0 && await had() === null);
      await boot(true, { nbq_sb: '@far' }); await q.evaluate(s => { SB_CFG.url = s; SB_CFG.key = 'k'; const v = JSON.parse(localStorage.getItem('nbq_sb')); v.expires_at = 1; localStorage.setItem('nbq_sb', JSON.stringify(v)) }, S3);
      await q.evaluate(() => SBA.fresh()); l = await lost();
      T(tag('login_lost：续期被服务端拒 → revoked，登录清掉，标记清掉'), l.length === 1 && l[0].reason === 'revoked' && await q.evaluate(() => localStorage.getItem('nbq_sb')) === null && await had() === null, l);
      await boot(false, { nbq_sb: '@far' }); T(tag('login_lost：开关关 → 不写标记'), await had() === null);
      await q.evaluate(() => { localStorage.removeItem('nbq_sb'); localStorage.setItem('nbq_had_session', '1'); localStorage.setItem('nbq_intro', '1') }); await q.reload(); await q.settle(300);
      T(tag('login_lost：开关关 → 即使有标记也不记事件'), (await lost()).length === 0);
      T(tag('login_lost：没有页面报错'), e3.length === 0, e3); await c3.close() }
    await ctx.close();
  }
  await b.close(); console.log(`sb_login: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
