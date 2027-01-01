// 一个「加入」（#2181 原路走短，NBQ_QUICKJOIN_ON）两端 · 真实模式：群里的 /g/ 链接 → 点「加入」→ 发申请，发起人确认才算加入
//   ① 一起打过球的老用户也一样等确认（所有者 2027-01-01：「哪怕是一起打过的球友，也是要确认才能加入成功」）、只提交一次、刷新还在  ①b 只有发起人开了「不用我确认」才直接进，服务器不让就改发申请
//   ② 新用户资料页按钮写「加入」、建好账号自动加入、等确认  ③ iPhone Safari 登录前不弹「放到桌面」
//   ④ 开打后必选多久能到  ⑤ 《球友约定》没同意过的照旧先看  ⑥ 登录后发现已经在场：不重复提交  ⑦ 失败：说原因、能再点；连点只提交一次
//   ⑧ 开关关：按钮、申请弹层、「申请已发送」、资料页按钮、放到桌面都和原来一样
// 每条「没有出现 X」的断言，⑧ 都先证明同一套桩在开关关时 X 会出现
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), SHOT = process.env.NBQ_SHOT;
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', NOW = +new Date(process.env.NBQ_TS || '2026-10-14T15:10:00+11:00');
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), HOST = U('b'), G1 = U('c'), CODE = 'Ab3k', JOIN = `POST /api/games/${G1}/join`, REQ = `POST /api/games/${G1}/requests`, G0 = U('d');
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const host = { id: HOST, member_no: 1200, nickname: 'Han', last_initial: 'W', utr: 5.5, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', seal_roll: 3, card_theme: 'court', played: 4, hosted: 1, kudos: 2, level: 'fresh', gone: false };
const iso = m => new Date(NOW + m * 6e4).toISOString();

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  // o：on 开关 · played 和发起人打过一场 · instant 发起人开了「不用我确认」 · joinReply 直接加入接口怎么回 · at 几分钟后开打 · isNew 新号码 · pact 同意过约定 · mine 服务器上已有的状态 · reply 加入接口怎么回 · ios
  async function open(W, o) {
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1, ...(o.ios ? { userAgent: IOS, hasTouch: true, isMobile: true } : {}) });
    await ctx.addInitScript(on => { try { localStorage.setItem('nbq_ff_quickjoin', on ? '1' : '0'); localStorage.setItem('nbq_ff_avail', '0'); localStorage.setItem('nbq_ff_pn_bar', '0') } catch (_) { }
      // 全程看过的字：中途闪一下也算
      window.__seen = ''; const look = () => { if (document.body) { const t = document.body.innerText; if (!window.__seen.endsWith(t)) window.__seen += '\n' + t } };
      new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }) }, o.on !== false);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    const S = { log: [], bodies: {}, reg: !o.isNew, mine: o.mine || null, hold: null, reply: o.reply || (() => [200, { status: 'pending' }]), joinReply: o.joinReply || (() => [200, { status: 'approved' }]),
      me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: iso(-9999), gender: null, club_ids: [], pact_accepted_at: o.pact === false ? null : iso(-9999) } };
    const g = () => ({ id: G1, share_code: CODE, host_id: HOST, host_nickname: 'Han', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: iso(o.at || 1800), duration_min: 90, game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5,
      note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: o.instant ? 'instant' : 'approve', city: 'melb', approved_count: S.mine === 'approved' ? 2 : 1, pending_count: S.mine === 'pending' ? 1 : 0, spots_left: S.mine === 'approved' ? 2 : 3 });
    const old = () => ({ ...g(), id: G0, share_code: 'Zz9z', starts_at: iso(-4320), approved_count: 2, spots_left: 2, pending_count: 0 });
    const part = (u, role, status, id) => ({ game_id: id || G1, user_id: u, role, status, created_at: iso(-1), message: '' });
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, W ? '南伴球_Web.html' : '南伴球_PWA.html')) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null, J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (m === 'GET') {
        if (p === '/api/venues') return J(200, { venues: [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }] });
        if (p === '/api/me') return J(200, S.reg ? { registered: true, user: S.me } : { registered: false });
        if (p === '/api/games') return J(200, { games: [g()] });
        if (p === '/api/games/mine') return J(200, { games: [...(S.mine ? [g()] : []), ...(o.played ? [old()] : [])], participants: [...(S.mine ? [part(HOST, 'host', 'approved'), part(ME, 'player', S.mine)] : []), ...(o.played ? [part(HOST, 'host', 'approved', G0), part(ME, 'player', 'approved', G0)] : [])], profiles: { [HOST]: host, [ME]: S.me } });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
        if (p === '/api/profiles') return J(200, { profiles: { [HOST]: host } });
        return J(404, { error: 'not_found' }) }
      if (p === '/api/events') return J(200, { ok: true });
      const k = m + ' ' + p; S.log.push(k); (S.bodies[k] = S.bodies[k] || []).push(body);
      if (p === '/api/me/register') { S.reg = true; if (body.pact) S.me.pact_accepted_at = iso(0); S.me.nickname = body.nickname; return J(200, { user: S.me, created: true }) }
      if (p === '/api/me/pact') { S.me.pact_accepted_at = iso(0); return J(200, { ok: true }) }
      if (k === REQ || k === JOIN) { if (S.hold) await S.hold; const [s, d] = (k === JOIN ? S.joinReply : S.reply)(S.bodies[k].length); if (s === 0) return r.abort(); if (s === 200) S.mine = d.status; return J(s, d) }
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route(/cdnjs\.cloudflare\.com|basemaps\.cartocdn\.com/, r => r.abort());
    const s = { pg, S, errs, ctx, W,
      wait: async (fn, ms) => { const ok = await pg.until(fn, ms); if (!ok) throw Error('等不到 ' + fn + ' · 提示：' + await s.toast() + ' · 请求：' + S.log.join()) },   // 超时就红，不吞
      btns: sel => pg.evaluate(q => [...document.querySelectorAll(q)].filter(x => x.offsetParent).map(x => x.textContent.trim()), sel || '[data-a="apply"]'),
      tap: async sel => { await pg.evaluate(q => { const x = [...document.querySelectorAll(q)].filter(e => e.offsetParent)[0]; if (!x) throw Error('页面上没有 ' + q); x.click() }, sel || '[data-a="apply"]'); await pg.settle(900) },
      goto: async () => { await pg.goto('https://nanbanqiu.app/g/' + CODE); await s.wait(async () => /Test Tennis Club/.test(await s.txt()), 9000); await pg.settle(900) },
      txt: () => pg.evaluate(() => document.body.innerText), seen: () => pg.evaluate(() => window.__seen), toast: () => pg.evaluate(() => (document.querySelector('#toast') || {}).textContent || ''),
      n: k => S.log.filter(x => x === k).length,
      login: async () => { await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456') },
      shot: async n => { if (SHOT) { await pg.settle(1500); await pg.screenshot({ path: path.join(SHOT, `${W ? 'web' : 'pwa'}-${n}.png`) }) } } };
    await s.goto(); return s }
  const only = process.env.NBQ_QJ_ONLY;
  async function run(name, W, o, fn) { if (only && !name.startsWith(only)) return; const tag = x => `${W ? 'Web' : 'PWA'} ${name} ${x}`; let s;
    try { s = await open(W, o); await fn(s, (n, ok, x) => T(tag(n), ok, x)); T(tag('没有页面报错'), s.errs.length === 0, s.errs) }
    catch (e) { T(tag('跑完'), false, String(e.message).slice(0, 400)) } finally { if (s) await s.ctx.close() } }
  const WAIT = /等待 Han[^\n]*确认/, OLD = /申请已发送|发送申请|说一句/;

  for (const W of [false, true]) {
    await run('① 打过球也等确认', W, { played: true }, async (s, t) => {
      t('没登录：按钮只写「加入」', (await s.btns()).every(x => x === '加入') && (await s.btns()).length > 0, await s.btns()); await s.shot('1-点开链接');
      await s.tap(); t('先登录，说明是加入', /加入前，先用手机号验证一下/.test(await s.txt()) && s.S.log.length === 0, s.S.log);
      await s.login(); await s.wait(async () => WAIT.test(await s.txt()), 9000);
      t('夹具有效：页面知道两人打过球', await s.pg.evaluate(h => playedTogether(ME.id, h), HOST));
      t('登录后自动发出：写「等待 Han 确认」，全程没写过「你已加入」', WAIT.test(await s.txt()) && !/你已加入/.test(await s.seen()), await s.toast()); await s.shot('3-打过球等确认');
      await s.pg.settle(1500); const left = await s.pg.evaluate(() => { const x = document.querySelector('#sheet'); return x ? Math.round(x.getBoundingClientRect().bottom) : 0 });
      if (!W) t('登录弹层收干净，没有一截留在屏幕顶上（以前被申请弹层盖住）', left <= 0, left);
      t('只发一次申请，不带多久能到、不带留言', s.S.log.length === 1 && s.n(REQ) === 1 && !s.S.bodies[REQ][0].eta && !s.S.bodies[REQ][0].message, s.S.log);
      t('没出现自我介绍和「申请已发送」两屏', !OLD.test(await s.seen()), (await s.seen()).match(OLD));
      t('没提「打过球」，不露出少遇到', !/打过球的|少遇到/.test(await s.seen()));
      await s.goto(); await s.wait(async () => WAIT.test(await s.txt()), 6000); t('刷新还在、不再提交', WAIT.test(await s.txt()) && s.S.log.length === 1, s.S.log) });

    await run('①b 不用我确认', W, { instant: true }, async (s, t) => {
      await s.tap(); await s.login(); await s.wait(async () => /你已加入/.test(await s.txt()), 9000);
      t('发起人自己开了「不用我确认」：直接进，只走 /join 一次', s.S.log.join() === JOIN && !OLD.test(await s.seen()), s.S.log) });
    for (const code of ['join_not_allowed', 'level_mismatch']) await run('①b 刚被关掉 ' + code, W, { instant: true, joinReply: () => [409, { error: code }] }, async (s, t) => {
      await s.tap(); await s.login(); await s.wait(async () => WAIT.test(await s.txt()), 9000);
      t('服务器不让直接进：改发申请、等确认，不写「你已加入」，不露原因', s.S.log.join() === [JOIN, REQ].join() && !/你已加入|少遇到/.test(await s.seen()) && /^(欢迎回来)?$/.test(await s.toast()), [s.S.log, await s.toast()]) });
    await run('①b 满员', W, { instant: true, joinReply: () => [409, { error: 'game_full' }] }, async (s, t) => {
      await s.tap(); await s.login(); await s.wait(async () => /满员/.test(await s.toast()), 9000);
      t('别的失败不改发申请', s.S.log.join() === JOIN, s.S.log) });

    await run('② 新用户等确认', W, { isNew: true }, async (s, t) => {
      await s.tap(); await s.login(); await s.pg.waitForSelector('#npName'); await s.pg.settle(600);
      const cta = await s.btns('.nf-cta,[data-a="npDone"]'), body = await s.txt();
      t('资料页按钮和同意文字都写「加入」', cta.join() === '加入' && /点「加入」，即表示/.test(body) && !/开始约球/.test(body), cta); await s.shot('2-资料页');
      t('填资料前没有提交加入', s.n(REQ) === 0, s.S.log);
      await s.pg.fill('#npName', 'Tom'); await s.pg.fill('#npLast', 'Zhang'); await s.tap('.nf-cta,[data-a="npDone"]'); await s.wait(async () => /等待 Han/.test(await s.txt()), 9000);
      t('建好账号自动加入：页面写「等待 Han 确认」', /等待 Han[^\n]*确认/.test(await s.txt()), await s.toast()); await s.shot('3-等确认');
      t('先注册（带同意约定）再加入，各一次', s.S.log.join() === ['POST /api/me/register', REQ].join() && s.S.bodies['POST /api/me/register'][0].pact === true, s.S.log);
      t('没有多出来的屏', !OLD.test(await s.seen()), (await s.seen()).match(OLD));
      t('可以撤回', (await s.btns('[data-a="leave"]')).join() === '撤回申请', await s.btns('[data-a="leave"]')) });

    if (!W) await run('③ iPhone Safari', W, { ios: true }, async (s, t) => {
      await s.tap(); t('点加入直接到手机号，不先弹「放到桌面」', await s.pg.evaluate(() => { const x = document.querySelector('#ph'); return !!x && !!x.offsetParent }) && !(await s.pg.evaluate(() => !!PN_AUTH)), (await s.txt()).slice(0, 200)) });

    await run('④ 开打后', W, { at: -10 }, async (s, t) => {
      t('提示写「前还能加入」', /前还能加入/.test(await s.txt()) && !/还能申请/.test(await s.txt()));
      await s.tap(); await s.login(); await s.pg.waitForSelector('[data-qj]'); await s.pg.settle(900);
      t('登录后先问多久能到，还没提交', /大概多久能到/.test(await s.txt()) && s.n(REQ) === 0, s.S.log); await s.shot('4-多久能到');
      await s.tap('[data-qj]'); t('没选不能加入，给提示', s.n(REQ) === 0 && /多久能到/.test(await s.toast()), await s.toast());
      await s.tap('[data-eta="20"]'); await s.tap('[data-qj]'); await s.wait(async () => /等待 Han/.test(await s.txt()), 6000);
      t('选了再加入：带 eta 20，只一次，弹层收起、等确认', s.n(REQ) === 1 && s.S.bodies[REQ][0].eta === 20 && !(await s.pg.evaluate(() => nbqLayer.isOpen())) && /等待 Han[^\n]*确认/.test(await s.txt()), s.S.bodies) });

    await run('⑤ 球友约定', W, { pact: false }, async (s, t) => {
      await s.tap(); await s.login(); await s.pg.waitForSelector('[data-pact="ok"]'); await s.pg.settle(900);
      const b = await s.btns('[data-pact="ok"]'); t('没同意过：先看约定，没提交', /球友约定/.test(await s.txt()) && s.n(REQ) === 0 && b.length > 0, { b, log: s.S.log });
      await s.tap('[data-pact="ok"]'); await s.wait(async () => WAIT.test(await s.txt()), 9000);
      t('同意后接着发申请，一次', WAIT.test(await s.txt()) && s.n('POST /api/me/pact') === 1 && s.n(REQ) === 1, s.S.log) });

    for (const [st, band] of [['approved', /你已加入/], ['pending', /等待 Han[^\n]*确认/]]) await run('⑥ 已在场 ' + st, W, { mine: st }, async (s, t) => {
      await s.tap(); await s.login(); await s.wait(async () => band.test(await s.txt()), 9000); await s.pg.settle(1500);
      t('登录后直接显示现状，一次都不提交', band.test(await s.txt()) && s.S.log.length === 0, s.S.log) });

    await run('⑦ 失败', W, { reply: n => n === 1 ? [409, { error: 'game_full' }] : n === 2 ? [0] : [200, { status: 'pending' }] }, async (s, t) => {
      await s.tap(); await s.login(); await s.wait(async () => /满员/.test(await s.toast()), 9000);
      t('满员：说原因，没写成「已加入」', /刚刚满员了/.test(await s.toast()) && !/你已加入/.test(await s.txt()), await s.toast()); await s.pg.settle(900);
      t('按钮还在，可以再点', (await s.btns()).includes('加入'), await s.btns());
      await s.tap(); await s.wait(async () => s.n(REQ) === 2 && !/满员/.test(await s.toast()), 6000);
      t('断网：有提示、没写成「已加入」、按钮还在', (await s.toast()).length > 0 && !/满员/.test(await s.toast()) && !/你已加入/.test(await s.txt()) && (await s.btns()).includes('加入'), await s.toast());
      let go; s.S.hold = new Promise(r => go = r); await s.pg.evaluate(() => { const x = [...document.querySelectorAll('[data-a="apply"]')].filter(e => e.offsetParent)[0]; x.click(); x.click(); x.click() }); await s.pg.settle(600);
      const held = s.n(REQ); go(); await s.wait(async () => WAIT.test(await s.txt()), 6000);
      t('连点三下只提交一次，然后等确认', held === 3 && s.n(REQ) === 3 && WAIT.test(await s.txt()), s.S.log) });

    await run('⑧ 开关关', W, { on: false }, async (s, t) => {
      t('按钮还是「申请加入」', (await s.btns()).every(x => x === '申请加入') && (await s.btns()).length > 0, await s.btns());
      if (W) t('右栏三步说明还在', /发送申请，可以说一句/.test(await s.txt()));
      await s.tap(); t('登录说明没变', /发送申请前，先用手机号验证一下/.test(await s.txt())); await s.login(); await s.pg.waitForSelector('#applyMsg'); await s.pg.settle(600);
      await s.tap('[data-a="doApply"]'); await s.wait(async () => /申请已发送/.test(await s.txt()), 6000);
      t('写一句 → 发送申请 → 「申请已发送」，走旧接口', /申请已发送/.test(await s.txt()) && s.S.log.join() === REQ && OLD.test(await s.seen()), s.S.log) });
    await run('⑧ 开关关 新用户', W, { on: false, isNew: true }, async (s, t) => {
      await s.tap(); await s.login(); await s.pg.waitForSelector('#npName'); await s.pg.settle(600);
      t('资料页按钮还是「开始约球」', (await s.btns('.nf-cta,[data-a="npDone"]')).join() === '开始约球' && /点「开始约球」，即表示/.test(await s.txt()), await s.btns('.nf-cta,[data-a="npDone"]')) });
    await run('⑧ 开关关 开打后', W, { on: false, at: -10 }, async (s, t) => t('提示还是「前还能申请加入」', /前还能申请加入/.test(await s.txt())));
    if (!W) await run('⑧ 开关关 iPhone Safari', W, { on: false, ios: true }, async (s, t) => {
      await s.tap(); t('登录前照旧先弹「放到桌面」', await s.pg.evaluate(() => !!PN_AUTH && !(document.querySelector('#ph') || {}).offsetParent), (await s.txt()).slice(0, 200)) });
    await run('⑨ 开关开 从别处登录', W, { isNew: true }, async (s, t) => {
      await s.pg.evaluate(() => openAuth(null)); await s.pg.settle(600); await s.login(); await s.pg.waitForSelector('#npName'); await s.pg.settle(600);
      t('不是为了加入而登录：资料页按钮还是「开始约球」', (await s.btns('.nf-cta,[data-a="npDone"]')).join() === '开始约球', await s.btns('.nf-cta,[data-a="npDone"]')) });
  }
  await b.close(); console.log(`\nquick_join: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
