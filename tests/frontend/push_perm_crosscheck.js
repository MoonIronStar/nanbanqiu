// 通知权限多路核对（11-30 真机：设置里「允许通知」是开的，页面却弹「通知被关掉了」、点「我已打开」提示「还没检测到」）
//   页面里 Notification.permission 读到 denied，但 permissions.query / pushManager.permissionState 说 granted：
//   以「任一路说 granted」为准，不再弹被拒指引；真的都不是 granted 才弹，且指引里要提示「完全关闭再重新打开」。
//   查不到：iPhone 真机上三路读数到底会不会不一致（真机清单里登记）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_a2hs2', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0') } catch (_) { } });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
  await pg.evaluate(() => { try { LOC.asked = true; openLocSheet = function () { } } catch (_) { } setWho(Object.keys(USERS)[0], true); setEnv('pwa'); PUSH.enabled = false });
  // 桩：Notification.permission 固定读 denied；permissions.query 的答案由 window.__q 决定；nbqPushSub 记录是否被调用
  const setup = q => pg.evaluate(q => {
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'denied' });
    window.__q = q; window.__sub = 0; window.__toasts = []; window.__ev = [];
    Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: async () => ({ state: window.__q }) } });
    if (!window.__stubbed) { window.__stubbed = 1; window.__ev = []; const ot = track; track = function (e, p) { window.__ev.push([e, p]); return ot.apply(this, arguments) }; nbqPushSub = async function () { window.__sub++; NBQ_PUSH_WHY = ''; PUSH.enabled = true; return true }; const o = toast; toast = function (m) { window.__toasts.push(m); return o.apply(this, arguments) } }
    closeSheet(); document.querySelector('#sheet').classList.remove('show'); PUSH.enabled = false }, q);
  const sheet = () => pg.evaluate(() => ({ shown: document.querySelector('#sheet').classList.contains('show'), t: document.querySelector('#sheet').innerText, denied: !!document.querySelector('#sheet.show [data-a="pushRecheck"]'), on: PUSH.enabled === true }));
  const tick = () => pg.evaluate(() => new Promise(r => setTimeout(r, 500)));

  // ① 页面读 denied、权限查询说 granted：点「开启通知」不弹被拒指引，接着往下开
  await setup('granted'); await pg.evaluate(() => enablePush()); await tick();
  const a = await sheet();
  T('页面读 denied、权限查询说 granted：不弹「通知被关掉了」', !a.denied && !/通知被关掉了/.test(a.t), a);
  T('页面读 denied、权限查询说 granted：接着开启（演示模式下 PUSH.enabled）', a.on, a);

  // ② 三路都不是 granted：照旧弹被拒指引，且提示「完全关闭再重新打开」
  await setup('denied'); await pg.evaluate(() => enablePush()); await tick();
  const c = await sheet();
  T('三路都不是 granted：弹被拒指引', c.denied && /通知被关掉了/.test(c.t), c);
  T('被拒指引提示「完全关闭南伴球再重新打开」', /完全关闭/.test(c.t) && /重新打开/.test(c.t), c.t);

  // 诊断：被拒时的埋点带三路原始读数，之后能直接看到真机到底是哪一路不一致
  const ev = await pg.evaluate(() => window.__ev.filter(x => x[0] === 'push_enable').map(x => x[1]));
  T('被拒埋点带三路原始读数 d（np / pq / ps / sa）', ev.length === 1 && ev[0].result === 'denied' && ev[0].d && ev[0].d.np === 'denied' && ev[0].d.pq === 'denied' && 'ps' in ev[0].d && 'sa' in ev[0].d, ev);
  await setup('granted'); await pg.evaluate(() => enablePush()); await tick();
  const ev2 = await pg.evaluate(() => window.__ev.filter(x => x[0] === 'push_enable').map(x => x[1]));
  T('读 denied 但权限查询 granted：埋点 denied_but_granted 也带读数', ev2.length === 1 && ev2[0].result === 'denied_but_granted' && ev2[0].d && ev2[0].d.pq === 'granted', ev2);

  // ③ 真实模式的「我已打开」（pnRecheckReal）：权限查询已是 granted → 接着订阅，不提示「还没检测到」
  await setup('granted'); await pg.evaluate(() => pnRecheckReal()); await tick();
  const d = await pg.evaluate(() => ({ sub: window.__sub, toasts: window.__toasts }));
  T('「我已打开」：权限查询已是 granted → 接着订阅，不提示「还没检测到」', d.sub === 1 && !d.toasts.some(t => /还没检测到/.test(t)), d);

  // ④ 仍然读不到：提示要完全关闭再重新打开，不订阅
  await setup('denied'); await pg.evaluate(() => pnRecheckReal()); await tick();
  const e = await pg.evaluate(() => ({ sub: window.__sub, toasts: window.__toasts }));
  T('「我已打开」仍读不到：提示完全关闭再重新打开，且不订阅', e.sub === 0 && e.toasts.some(t => /还没检测到/.test(t) && /完全关闭/.test(t)), e);

  T('没有脚本错误', !errs.length, errs); await ctx.close();
  await b.close(); console.log(`push_perm_crosscheck: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
