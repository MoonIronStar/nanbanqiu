// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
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
  // 桩：Notification.permission 固定读 denied；permissions.query 的答案由 q 决定（'hang' 永不返回、'throw' 抛错，slow = 延迟毫秒）；
  //     reg 是 getRegistration 的结果（可带 pushManager.permissionState；'hang' 永不返回、'throw' 抛错）；nbqPushSub / openPushDenied 记录被调次数
  const setup = (q, slow = 0, reg) => pg.evaluate(([q, slow, reg]) => {
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'denied' });
    window.__q = q; window.__sub = 0; window.__den = 0; window.__toasts = []; window.__ev = []; try { PN_TMO = 1500 } catch (_) { }   // 1500 = 正式的单路超时
    Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: () => new Promise((res, rej) => { if (window.__q === 'hang') return; if (window.__q === 'throw') return rej(new Error('x')); setTimeout(() => res({ state: window.__q }), slow) }) } });
    navigator.serviceWorker.getRegistration = () => reg === 'hang' ? new Promise(() => { }) : reg === 'throw' ? Promise.reject(new Error('x')) : Promise.resolve(reg && { pushManager: reg.ps ? { permissionState: async () => reg.ps } : {} });
    if (!window.__stubbed) { window.__stubbed = 1; window.__ev = []; const ot = track; track = function (e, p) { window.__ev.push([e, p]); return ot.apply(this, arguments) }; nbqPushSub = async function () { window.__sub++; NBQ_PUSH_WHY = ''; PUSH.enabled = true; return true }; const o = toast; toast = function (m) { window.__toasts.push(m); return o.apply(this, arguments) }; const od = openPushDenied; openPushDenied = function () { window.__den++; return od.apply(this, arguments) } }
    closeSheet(); document.querySelector('#sheet').classList.remove('show'); PUSH.enabled = false }, [q, slow, reg]);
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

  // ⑤ 防重入：核对要等一会儿，期间连点不能并发跑多次（重复订阅 / 重复弹指引）
  await setup('granted', 300); await pg.evaluate(() => { pnRecheckReal(); pnRecheckReal(); pnRecheckReal() }); await tick(); await tick();
  const f = await pg.evaluate(() => ({ sub: window.__sub, ok: window.__toasts.filter(t => /通知已开启/.test(t)).length }));
  T('连点「我已打开」三次：只订阅一次、只提示一次', f.sub === 1 && f.ok === 1, f);
  await setup('granted', 300); await pg.evaluate(() => { enablePush(); enablePush(); enablePush() }); await tick(); await tick();
  const g = await pg.evaluate(() => ({ on: PUSH.enabled, ev: window.__ev.filter(x => x[0] === 'push_enable').map(x => x[1].result) }));   // 演示模式下 pushRecheck 不走订阅，只看埋点条数和结果
  T('读 denied、查询 granted 时连点「开启通知」三次：只记一条 denied_but_granted 埋点', g.on && g.ev.length === 1 && g.ev[0] === 'denied_but_granted', g);
  await setup('denied', 300); await pg.evaluate(() => { enablePush(); enablePush() }); await tick(); await tick();
  const h = await pg.evaluate(() => ({ den: window.__den, ev: window.__ev.filter(x => x[0] === 'push_enable').length }));
  T('真被拒时连点「开启通知」两次：指引只弹一次、只记一条埋点', h.den === 1 && h.ev === 1, h);

  // ⑥ 超时：某一路永不返回，也要在几百毫秒内给出结果（被拒指引 / 「还没检测到」），不能点了没反应
  await setup('hang', 0, 'hang'); await pg.evaluate(() => { try { PN_TMO = 100 } catch (_) { } enablePush() }); await pg.evaluate(() => new Promise(r => setTimeout(r, 800)));
  const i = await sheet(), ev3 = await pg.evaluate(() => window.__ev.filter(x => x[0] === 'push_enable').map(x => x[1]));
  T('两路都挂起：超时后照常弹被拒指引', i.denied, i);
  T('两路都挂起：埋点记下 pq / ps 超时（to）', ev3.length === 1 && ev3[0].d && ev3[0].d.pq === 'to' && ev3[0].d.ps === 'to', ev3);
  await setup('hang', 0, 'hang'); await pg.evaluate(() => { try { PN_TMO = 100 } catch (_) { } pnRecheckReal() }); await pg.evaluate(() => new Promise(r => setTimeout(r, 800)));
  const j = await pg.evaluate(() => ({ sub: window.__sub, toasts: window.__toasts }));
  T('两路都挂起时点「我已打开」：超时后提示还没检测到，不订阅', j.sub === 0 && j.toasts.some(t => /还没检测到/.test(t)), j);

  // ⑥b 订阅挂起：nbqPushSub 永不返回（sw 注册 / subscribe 偶发挂起）也不能把「我已打开」永久锁死：超时后放锁、提示没连上，再点能重新来
  await setup('granted'); await pg.evaluate(() => { try { PN_SUB_TMO = 100 } catch (_) { } nbqPushSub = async function () { window.__sub++; return new Promise(() => { }) }; pnRecheckReal() }); await pg.evaluate(() => new Promise(r => setTimeout(r, 600)));
  await pg.evaluate(() => pnRecheckReal()); await pg.evaluate(() => new Promise(r => setTimeout(r, 600)));
  const n = await pg.evaluate(() => ({ sub: window.__sub, toasts: window.__toasts.length }));
  T('订阅挂起：超时后放锁，再点一次能重新订阅，两次都有提示', n.sub === 2 && n.toasts === 2, n);
  await pg.evaluate(() => { nbqPushSub = async function () { window.__sub++; NBQ_PUSH_WHY = ''; PUSH.enabled = true; return true }; try { PN_SUB_TMO = 20000 } catch (_) { } });

  // ⑦ 另外两路读数：permissionState 说 granted 也算；没注册 / 抛错 / 不支持都按没读到，不报脚本错误
  await setup('denied', 0, { ps: 'granted' }); await pg.evaluate(() => pnRecheckReal()); await tick();
  T('只有 pushManager.permissionState 说 granted：接着订阅', (await pg.evaluate(() => window.__sub)) === 1);
  await setup('throw', 0, 'throw'); await pg.evaluate(() => pnRecheckReal()); await tick();
  const k = await pg.evaluate(() => ({ sub: window.__sub, d: PN_LAST, toasts: window.__toasts }));
  T('查询与取注册都抛错：不订阅、读数记 err、提示还没检测到', k.sub === 0 && k.d.pq === 'err' && k.d.ps === 'err' && k.toasts.some(t => /还没检测到/.test(t)), k);
  await setup('denied', 0, undefined); await pg.evaluate(() => pnRecheckReal()); await tick();
  T('没有 Service Worker 注册：读数 ps=noreg，不订阅', (await pg.evaluate(() => ({ sub: window.__sub, ps: PN_LAST.ps }))).sub === 0 && (await pg.evaluate(() => PN_LAST.ps)) === 'noreg');

  // ⑧ 只关自己的弹层：「我已打开」核对完成时，别的弹层（用户已切走看的）不能被关掉；自己的指引弹层要关
  await setup('granted'); await pg.evaluate(() => openSheet('<div class="center">别的弹层</div><button class="btn btn-s" data-a="close">好</button>')); await pg.evaluate(() => new Promise(r => setTimeout(r, 100)));
  await pg.evaluate(() => pnRecheckReal()); await tick();
  const l = await sheet();
  T('核对完成时别的弹层还开着：不被关掉', l.shown && /别的弹层/.test(l.t), l);
  await setup('granted'); await pg.evaluate(() => openPushDenied()); await pg.evaluate(() => new Promise(r => setTimeout(r, 100)));
  await pg.evaluate(() => pnRecheckReal()); await tick();
  const m = await sheet();
  T('自己的被拒指引弹层：核对通过后关掉', !m.denied && !m.shown, m);

  T('没有脚本错误', !errs.length, errs); await ctx.close();
  await b.close(); console.log(`push_perm_crosscheck: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
