// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 添加到桌面引导 v2 第 2 个 PR：所有相关入口的说法统一（开关 NBQ_A2HS2_ON）。
//   为什么：用户在不同地方看到「放到主屏幕」「添加到主屏幕」「像 App 一样收提醒」三种叫法，会以为是不同的东西；
//           登录前的拦截弹层是技术语言（「浏览器和桌面图标不共用登录」）；微信遮罩还写着「在桌面图标里登录一次」，和登录交接对不上；
//           「我已添加」是用户自己说的、Safari 没法核实，点错了 45 天都不再提醒。
//   查什么（开关开 vs 关各一份，关时一个字都不变）：
//     ① 邀约 / 分享球局后的小卡片  ② 通知页顶部卡片  ③ 「申请已发送」弹层的按钮  ④ 微信「用 Safari 打开」遮罩
//     ⑤ 登录前拦截：换成新引导的第一屏，下面是「先在浏览器里用」，点它直接进登录；hoGuide 和 a2hs_open 各一次
//     ⑥ 「我已添加」有效期 14 天（开关关仍 45 天）
//   查不到什么：真机上用户看懂没有（真机清单 + PR 4 的漏斗）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  // ---------- 演示模式：各个入口的文案 ----------
  for (const flag of [true, false]) {
    const L = flag ? '开关开' : '开关关';
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });   // 演示数据只在非 iPhone UA 下加载（和 push_onboarding 一样）；这里只看各入口的文案，不看 UA
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_pn_bar', '0'); localStorage.setItem('nbq_ff_a2hs2', v); localStorage.setItem('nbq_ff_journey', v); localStorage.setItem('nbq_ff_a2hs_policy', '0') } catch (_) { } }, flag ? '1' : '0');   // 2026-11-27 起正式站默认开：「开关关」要显式写 0
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(600);
    const o = await pg.evaluate(async () => { const o = {}; setWho(Object.keys(USERS)[0], true); setEnv('safari'); PUSH.enabled = false; localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_at');
      const gid = (GAMES.find(g => g.host === ME.id) || GAMES[0]).id;
      o.nudge = pushNudgeHTML('game').replace(/<[^>]+>/g, ' '); o.card = pushCardHTML().replace(/<[^>]+>/g, ' ');
      openApplied(gid); await new Promise(r => setTimeout(r, 300)); o.applied = document.querySelector('#sheet').innerText; closeSheet();
      setEnv('wechat'); openWxGuide(); o.wx = document.querySelector('#wxg').innerText; setEnv('safari');
      const day = 864e5; o.ok = {}; for (const d of [10, 20, 50]) { localStorage.setItem('nbq_a2hs_ok', String(Date.now() - d * day)); o.ok[d] = a2hsAdded() }
      return o });
    if (flag) {
      T(`① ${L}：邀约 / 分享后的小卡片：一句标题 +「放到桌面」按钮，不配副文案（12-23 浮层瘦身）`, /有人申请，马上知道/.test(o.nudge) && /放到桌面/.test(o.nudge) && !/主屏幕|球友回复/.test(o.nudge), o.nudge);
      T(`② ${L}：通知页顶部卡片：一句标题 +「放到桌面」按钮，不配副文案`, /有人申请，马上知道/.test(o.card) && /放到桌面/.test(o.card) && !/主屏幕|球友回复/.test(o.card), o.card);
      T(`③ ${L}：「申请已发送」弹层的按钮：「放到桌面，回复马上知道」`, /放到桌面，回复马上知道/.test(o.applied) && !/添加到主屏幕，接收通知/.test(o.applied), o.applied);
      T(`④ ${L}：微信遮罩：一句说明 + 两步换浏览器，不再讲登录`, /请在 Safari 中打开[\s\S]*可接收球局提醒/.test(o.wx) && /在 Safari 中打开/.test(o.wx) && !/登录|主屏幕|所有球局/.test(o.wx), o.wx);
      T(`⑥ ${L}：「我已添加」14 天内有效、20 天后失效`, o.ok[10] === true && o.ok[20] === false && o.ok[50] === false, o.ok);
    } else {
      T(`① ${L}：小卡片仍是旧说法`, /放到主屏幕后，才能像 App 一样收提醒/.test(o.nudge) && /放到主屏幕/.test(o.nudge), o.nudge);
      T(`② ${L}：通知页顶部卡片仍是旧说法`, /放到主屏幕，像 App 一样收提醒/.test(o.card), o.card);
      T(`③ ${L}：「申请已发送」仍是「添加到主屏幕，接收通知」`, /添加到主屏幕，接收通知/.test(o.applied), o.applied);
      T(`④ ${L}：微信遮罩仍是旧文案`, /不再弹提示/.test(o.wx) && /在桌面图标里登录一次即可/.test(o.wx), o.wx);
      T(`⑥ ${L}：「我已添加」仍是 45 天（20 天后还有效、50 天后失效）`, o.ok[10] === true && o.ok[20] === true && o.ok[50] === false, o.ok);
    }
    T(`${L}：演示模式无脚本错误`, errs.length === 0, errs); await ctx.close();
  }

  // ---------- 真实模式（nanbanqiu.app，iPhone Safari）：登录前拦截 ----------
  for (const flag of [true, false]) {
    const L = flag ? '开关开' : '开关关';
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IOS, hasTouch: true, isMobile: true });
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_pn_bar', '0'); localStorage.setItem('nbq_ff_a2hs2', v); localStorage.setItem('nbq_ff_journey', v); localStorage.setItem('nbq_ff_a2hs_policy', '0') } catch (_) { } }, flag ? '1' : '0');   // 2026-11-27 起正式站默认开：「开关关」要显式写 0
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) });
      if (u.pathname === '/api/me') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ registered: false }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ games: [], venues: [], notifications: [], invites: [], participants: [] }) }) });
    await pg.route(SB + '/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.app/'); await pg.settle(800);
    await pg.evaluate(() => { window.__tr = []; window.__hg = 0; const o = track; track = function (n) { window.__tr.push(n); return o.apply(this, arguments) }; const g = hoGuide; hoGuide = function () { window.__hg++; return g.apply(this, arguments) } });
    await pg.evaluate(() => openAuth(null)); await pg.settle(500);
    const g = await pg.evaluate(() => ({ txt: document.querySelector('#sheet').innerText, any: !!document.querySelector('[data-a="authAnyway"]'), tr: window.__tr.filter(x => x === 'a2hs_open').length, hg: window.__hg, net: !!NBQ_NET, env: ENV }));
    if (flag) {
      T(`⑤ ${L}：登录前拦截换成新引导第一屏（放到桌面 + 球友回复，马上知道），不再是「先添加到主屏幕，再登录」`, g.net && g.env === 'safari' && /球友回复，马上知道/.test(g.txt) && /放到桌面/.test(g.txt) && !/先添加到主屏幕，再登录/.test(g.txt) && !/请从桌面图标打开后登录/.test(g.txt), g);
      T(`⑤ ${L}：第一屏只有底部一个「先在浏览器里登录」文字链（11-27 起；没有「先在浏览器里用」「以后再说」「桌面上已经有了」），hoGuide 和 a2hs_open 各一次`, g.any && /先在浏览器里登录/.test(g.txt) && !/先在浏览器里用|以后再说|桌面上已经有了/.test(g.txt) && g.tr === 1 && g.hg === 1, g);
      // 下滑 / 点遮罩 = 「先在浏览器里用」：记一次「以后再说」、记本次不再拦，并且直接接着进登录（用户本来就是要登录）
      const d0 = await pg.evaluate(() => { const f = (() => { try { return JSON.parse(localStorage.getItem('nbq_a2hs_v2') || '{}') } catch (_) { return {} } })(); return { n: f.dismiss_count || 0, back: typeof UI.sheetBack === 'function' } });
      await pg.evaluate(() => document.querySelector('#sbg').click()); await pg.settle(600);
      const d1 = await pg.evaluate(() => { const f = (() => { try { return JSON.parse(localStorage.getItem('nbq_a2hs_v2') || '{}') } catch (_) { return {} } })(); return { n: f.dismiss_count || 0, login: !!document.querySelector('#ph'), guide: !!document.querySelector('.a2d'), first: sessionStorage.getItem('nbq_a2hs_first') } });
      T(`⑤ ${L}：下滑 / 点遮罩 = 先在浏览器里用：记一次「以后再说」，直接进登录（有手机号输入框），同一次打开里不再问`, d0.back && d1.login && !d1.guide && d1.first === '1' && d1.n >= d0.n, { d0, d1 });
      await pg.evaluate(() => { closeSheet(); openAuth(null) }); await pg.settle(400);
      T(`⑤ ${L}：同一次打开里再点登录，不再出引导`, await pg.evaluate(() => !document.querySelector('.a2d')));
    } else {
      T(`⑤ ${L}：登录前拦截仍是旧弹层`, /先添加到主屏幕，再登录/.test(g.txt) && /请从桌面图标打开后登录/.test(g.txt) && !/比下载 App 更简单/.test(g.txt), g.txt);
    }
    T(`⑤ ${L}：真实模式无脚本错误`, errs.length === 0, errs); await ctx.close();
  }

  // ---------- 登录前拦截：每换一屏都要重新挂「划掉 = 以后再说」（openSheet 每次清掉 sheetBack；11-27 复核补）----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IOS, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_pn_bar', '0'); localStorage.setItem('nbq_ff_a2hs2', '1'); localStorage.setItem('nbq_ff_journey', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0') } catch (_) { } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) });
      if (u.pathname === '/api/me') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ registered: false }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ games: [], venues: [], notifications: [], invites: [], participants: [] }) }) });
    await pg.route(SB + '/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.app/'); await pg.settle(800);
    const vis = v => pg.evaluate(v => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, v);
    const hasBack = () => pg.evaluate(() => typeof UI.sheetBack === 'function'), txt = () => pg.evaluate(() => document.querySelector('#sheet').innerText);
    await pg.evaluate(() => openAuth(null)); await pg.settle(500);
    const b1 = await hasBack();
    await vis('hidden'); await vis('visible'); await pg.settle(300); const goShown = /放好了吗/.test(await txt()), b2 = await hasBack();
    await pg.evaluate(() => document.querySelector('[data-a="a2hsBack"]').click()); await pg.settle(300); const b3 = await hasBack() && !!(await pg.evaluate(() => document.querySelector('.a2d')));
    await vis('hidden'); await vis('visible'); await pg.settle(300);
    await pg.evaluate(() => document.querySelector('#sbg').click()); await pg.settle(500);
    const gone = await pg.evaluate(() => !document.querySelector('#sheet').classList.contains('show') && sessionStorage.getItem('nbq_a2hs_first') === '1');
    await pg.evaluate(() => openAuth(null)); await pg.settle(500);
    T('⑩ 拦截流程：演示屏 / 自动换成的「放好了吗」/ 点「再看一遍」回到的演示屏，都挂着「划掉 = 以后再说」', b1 && goShown && b2 && b3, { b1, goShown, b2, b3 });
    T('⑩ 在「放好了吗」划掉弹层：记「本次不再拦」，之后再点登录直接进登录、不再弹引导', gone && await pg.evaluate(() => !!document.querySelector('#ph') && !document.querySelector('.a2d')), { gone });
    // 「好的」/「桌面上已经有了」是确认，不能被「划掉=以后再说」再记一次（复核：拦截流程里 sheetBack 挂着，closeSheet 会走到 gateDismiss）
    const cnt = await pg.evaluate(async () => { window.__lt = 0; gateDismiss = function () { window.__lt++; UI.sheetBack = null; closeSheet() }; closeSheet(); document.querySelector('#sheet').classList.remove('show'); sessionStorage.removeItem('nbq_a2hs_first'); localStorage.removeItem('nbq_a2hs_ok');
      openA2HS(true); await new Promise(r => setTimeout(r, 400)); a2hsScreen('go'); await new Promise(r => setTimeout(r, 400)); const r = { hasBack: typeof UI.sheetBack === 'function' };
      document.querySelector('[data-a="a2hsDone"]').click(); await new Promise(r => setTimeout(r, 400)); r.afterDone = window.__lt; r.ok = !!localStorage.getItem('nbq_a2hs_ok');
      document.querySelector('#sheet').classList.remove('show'); openA2HS(true); await new Promise(r => setTimeout(r, 400)); a2hsScreen('go'); await new Promise(r => setTimeout(r, 400)); document.querySelector('#sbg').click(); await new Promise(r => setTimeout(r, 400)); r.afterSwipe = window.__lt; return r });
    T('⑩ 拦截流程：点「好的」不记「以后再说」（只记自述已添加）；在「放好了吗」划掉才记一次', cnt.hasBack && cnt.afterDone === 0 && cnt.ok && cnt.afterSwipe === 1, cnt);
    T('⑩ 没有脚本错误', errs.length === 0, errs); await ctx.close();
  }
  // ---------- 登录前拦截：登录整页（nbq_ff_flow=1）开在 #sheet 上面：点「先在浏览器里登录」后下面的引导弹层必须收起，登录整页关掉后不能再露出来（11-27 真机）----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IOS, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_pn_bar', '0'); localStorage.setItem('nbq_ff_a2hs2', '1'); localStorage.setItem('nbq_ff_journey', '1'); localStorage.setItem('nbq_ff_flow', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0') } catch (_) { } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) });
      if (u.pathname === '/api/me') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ registered: false }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ games: [], venues: [], notifications: [], invites: [], participants: [] }) }) });
    await pg.route(SB + '/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.app/'); await pg.settle(800);
    await pg.evaluate(() => openAuth(null)); await pg.settle(500);
    await pg.evaluate(() => { a2hsScreen('go') }); await pg.settle(400);
    await pg.evaluate(() => document.querySelector('[data-a="authAnyway"]').click()); await pg.settle(700);
    const st1 = await pg.evaluate(() => ({ flow: typeof NbqFlow !== 'undefined' && NbqFlow.isOpen(), sheetShown: document.querySelector('#sheet').classList.contains('show'), ph: !!document.querySelector('#ph') }));
    await pg.evaluate(() => { NbqFlow.close(true) }); await pg.settle(600);
    const st2 = await pg.evaluate(() => ({ flow: NbqFlow.isOpen(), sheetShown: document.querySelector('#sheet').classList.contains('show') }));
    T('⑯ 点「先在浏览器里登录」：登录整页打开、引导弹层已收起；整页关掉后引导不再露出来', st1.flow && st1.ph && !st1.sheetShown && !st2.flow && !st2.sheetShown, { st1, st2 });
    T('⑯ 没有脚本错误', errs.length === 0, errs); await ctx.close();
  }

  await b.close(); console.log(`a2hs_entries: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
