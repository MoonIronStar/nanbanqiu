// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 开启提醒页 / 被拒后指引的新风格（开关 NBQ_A2HS2_ON，11-15）。查：开关开 = 通知样例「Sam 同意了一起打球，周六 9:00 见」+ 开启通知 / 以后再说，只问一次；
//   被拒指引多一句「为什么要开」且仍是 3 步 + 我已打开；开关关 = 完全是旧文案。查不到：iOS 真机上的实际样子。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const flag of [true, false]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(()=>{try{localStorage.setItem('nbq_ff_me2','0')}catch(_){}});   // 本测试查的是旧版「我的」页（新版默认开，见 pwa_me / web_me 的开关开段）
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_a2hs2', v); localStorage.setItem('nbq_ff_a2hs_policy', '0'); localStorage.setItem('nbq_ff_pn_noretry', '0'); localStorage.setItem('nbq_ff_sys_budget', '0') } catch (_) { } }, flag ? '1' : '0');   // 2026-11-27 起正式站默认开：「开关关」要显式写 0
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500); await pg.evaluate(() => { try { LOC.asked = true; openLocSheet = function () { } } catch (_) { } });   // 演示账号会自己弹定位面板，与本测试无关
    const L = flag ? '开' : '关';
    const ask = async () => { await pg.evaluate(() => { try { localStorage.removeItem('nbq_push_asked') } catch (_) { } Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'default' }); setWho(Object.keys(USERS)[0], true); setEnv('pwa'); PUSH.enabled = false }); await pg.settle(400);
      for (let i = 0; i < 6; i++) {   // 演示账号会自己弹别的面板（定位 / 徽章等）：pnAfterLogin 按设计不打断，所以关掉再试
        await pg.evaluate(() => { document.querySelector('#sheet').classList.remove('show'); try { localStorage.removeItem('nbq_push_asked') } catch (_) { } pnAfterLogin() });
        if (await pg.waitForFunction(() => !!document.querySelector('#sheet.show [data-a="enablePush"]'), null, { timeout: 1500 }).then(() => true, () => false)) break } };
    await ask();
    const t = await pg.evaluate(() => (document.querySelector('#sheet') || document.body).innerText);
    T(`开关${L}：有开启通知 / 以后再说`, /开启通知/.test(t) && /以后再说/.test(t), t);
    T(`开关${L}：${flag ? '有通知样例，没有旧文案' : '旧文案，没有样例'}`, flag ? /Sam 同意了一起打球，周六 9:00 见/.test(t) && /球友回复，马上知道/.test(t) && !/第一时间告诉你/.test(t) : /第一时间告诉你/.test(t) && !/Sam 同意/.test(t), t);
    await pg.evaluate(() => document.querySelector('#sheet').classList.remove('show')); await pg.settle(400);
    await pg.evaluate(() => pnAfterLogin()); await pg.settle(300);
    T(`开关${L}：只问一次`, await pg.evaluate(() => !document.querySelector('#sheet.show [data-a="enablePush"]')));
    await pg.evaluate(() => { closeSheet(); openPushDenied() }); await pg.settle(400);
    const d = await pg.evaluate(() => ({ t: (document.querySelector('#sheet') || document.body).innerText, n: document.querySelectorAll('.pdsteps li').length, r: !!document.querySelector('[data-a="pushRecheck"]') }));
    T(`开关${L}：被拒指引仍是 3 步 + 我已打开`, d.n === 3 && d.r, d);
    T(`开关${L}：被拒指引${flag ? '是新版（标题 + 一句话，三步各有图标）' : '是旧文案'}`, flag ? /通知被关掉了/.test(d.t) && /去手机里打开，回来就好/.test(d.t) : /需要通知才能第一时间告诉你/.test(d.t), d.t);
    // 11-27 复核：新开关下的闭环。关着时一字不变（旧规则：问一次就不再问；挡住 = 丢掉）
    const pol = await pg.evaluate(() => {
      const r = {}, set = (n, at) => { localStorage.setItem('nbq_push_asked', '1'); localStorage.setItem('nbq_push_ask', JSON.stringify({ n, at })) };
      set(1, Date.now() - 4 * 864e5); r.after4d = pnAskDue();   // 上次「以后再说」4 天前
      set(1, Date.now() - 1 * 864e5); r.after1d = pnAskDue();   // 才隔 1 天
      set(3, Date.now() - 30 * 864e5); r.third = pnAskDue();    // 已经问过 3 次：不再问
      localStorage.removeItem('nbq_push_ask'); localStorage.setItem('nbq_push_asked', '1'); r.legacy = pnAskDue();   // 旧版留下的「问过了」：当作 1 次、时间未知 → 新版可再问一次
      localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked'); r.fresh = pnAskDue();
      pnAskMark(); r.marked = pnAskState().n === 1 && localStorage.getItem('nbq_push_asked') === '1'; pnAskMark(); r.twice = pnAskState().n;
      localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked');
      return r });
    T(`开关${L}：再问的节奏${flag ? '（隔 3 天、最多 3 次；旧版标记当 1 次）' : '（旧规则：问过一次就不再问）'}`, (flag ? pol.after4d && !pol.after1d && !pol.third && pol.legacy : !pol.after4d && !pol.after1d && !pol.third && !pol.legacy) && pol.fresh && pol.marked && pol.twice === 2, pol);
    await pg.evaluate(() => { closeSheet(); document.querySelector('#sheet').classList.remove('show') }); await pg.settle(300);
    await pg.evaluate(() => { localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked'); openSheet('<div id="other">别的弹层</div>') }); await pg.settle(400);
    const blk = await pg.evaluate(() => { const caps = []; const st = window.setTimeout; window.setTimeout = function (f, ms) { caps.push(ms); return st.apply(this, arguments) }; PN_RT = 0; PN_RT_T = null; pnAfterLogin(); window.setTimeout = st; const r = { asked: localStorage.getItem('nbq_push_asked'), timer: caps.includes(15000), sheet: !!document.querySelector('#other'), st: pushState() }; PN_RT_T = null; return r });
    T(`开关${L}：被别的弹层挡住${flag ? '：不算问过，15 秒后重试' : '：丢掉（旧行为）'}`, flag ? blk.asked === null && blk.timer && blk.sheet : blk.asked === null && !blk.timer && blk.sheet, blk);
    const rt = await pg.evaluate(() => { PN_RT = 0; PN_RT_T = null; const r = []; const st = window.setTimeout; window.setTimeout = function (f, ms) { if (ms === 15000) r.push(1); return st.call(this, () => { }, 0) }; for (let i = 0; i < 9; i++) { PN_RT_T = null; pnRetry() } window.setTimeout = st; PN_RT_T = null; closeSheet(); return r.length });
    T(`开关${L}：重试最多 6 次，不会一直挂着`, rt === 6, rt);
    // 正在输入时不弹（新版：不算问过、稍后重试；旧版不管）
    await pg.evaluate(() => { closeSheet(); document.querySelector('#sheet').classList.remove('show'); localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked'); const i = document.createElement('input'); i.id = 'tmpIn'; document.body.appendChild(i); i.focus() }); await pg.settle(300);
    const ty = await pg.evaluate(() => { PN_RT = 0; PN_RT_T = null; pnAfterLogin(); const r = { asked: localStorage.getItem('nbq_push_asked'), shown: !!document.querySelector('#sheet.show [data-a="enablePush"]'), timer: !!PN_RT_T }; PN_RT_T = null; document.getElementById('tmpIn').remove(); document.querySelector('#sheet').classList.remove('show'); return r });
    T(`开关${L}：正在输入时${flag ? '不弹、不算问过、稍后重试' : '（旧行为，不检查）'}`, flag ? !ty.shown && ty.asked === null && ty.timer : true, ty);
    // 权限已经是「允许」：不再弹询问（订阅有没有连上交给启动时的静默补订阅）
    const gr = await pg.evaluate(async () => { closeSheet(); document.querySelector('#sheet').classList.remove('show'); localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked'); const g = Object.getOwnPropertyDescriptor(Notification, 'permission'); Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'granted' }); PUSH.enabled = false;
      pnAfterLogin(); await new Promise(r => setTimeout(r, 400)); const r = { shown: !!document.querySelector('#sheet.show [data-a="enablePush"]'), asked: localStorage.getItem('nbq_push_asked') }; Object.defineProperty(Notification, 'permission', g); return r });
    T(`开关${L}：权限已允许${flag ? '：不弹询问、不记问过' : '（旧行为，不检查）'}`, flag ? !gr.shown && gr.asked === null : true, gr);
    // 「我」页底部那行：开关开 = 引导式文案（「打开通知，不错过球友消息」），关 = 原来的「通知未开启」；已开启时没有这行
    const me = await pg.evaluate(async () => { closeSheet(); document.querySelector('#sheet').classList.remove('show'); setEnv('pwa'); PUSH.enabled = false; go('me'); await new Promise(r => setTimeout(r, 500)); const off = document.body.innerText; PUSH.enabled = true; render(); await new Promise(r => setTimeout(r, 300)); const on = document.body.innerText; PUSH.enabled = false; return { off: /打开通知，不错过球友消息/.test(off), old: /通知未开启/.test(off), on: /打开通知，不错过球友消息|通知未开启/.test(on) } });
    T(`开关${L}：「我」页底部${flag ? '写「打开通知，不错过球友消息」' : '仍是「通知未开启」'}；已开启时没有这行`, flag ? me.off && !me.old && !me.on : !me.off && me.old && !me.on, me);
    // 放到桌面后回来点「好的」的那条提示：新版留 4 秒（旧版默认时长）
    const tm = await pg.evaluate(() => { closeSheet(); const seen = []; const o = toast; toast = function (m, op) { seen.push([m, op && op.ms]); return o.apply(this, arguments) }; openSheet('<button data-a="a2hsDone" id="dn">好的</button>'); document.getElementById('dn').click(); toast = o; return seen });
    T(`开关${L}：「好的，以后从桌面的南伴球图标打开」${flag ? '留 4 秒' : '用默认时长'}`, tm.length >= 1 && /从桌面的南伴球图标打开/.test(tm[0][0]) && (flag ? tm[0][1] === 4000 : tm[0][1] === undefined), tm);
    // 被拒指引：从系统设置回来，权限已是「允许」→ 自动接着开（新版）；旧版要自己点「我已打开」
    const dn = await pg.evaluate(async () => { closeSheet(); document.querySelector('#sheet').classList.remove('show'); PUSH.enabled = false; openPushDenied(); await new Promise(r => setTimeout(r, 400)); const g = Object.getOwnPropertyDescriptor(Notification, 'permission'); Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'granted' });
      Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 400));
      const r = { closed: !document.querySelector('#sheet').classList.contains('show'), on: PUSH.enabled === true }; Object.defineProperty(Notification, 'permission', g); PUSH.enabled = false; return r });
    T(`开关${L}：从设置回来${flag ? '：权限已允许就自动接着开' : '：不自动检测'}`, flag ? dn.closed && dn.on : !dn.on, dn);
    T(`开关${L}：没有脚本错误`, !errs.length, errs); await ctx.close();
  }
  {   // 提示话术 / 预览 / 减少动态效果
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    await ctx.addInitScript(()=>{try{localStorage.setItem('nbq_ff_me2','0')}catch(_){}});   // 本测试查的是旧版「我的」页（新版默认开，见 pwa_me / web_me 的开关开段）
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_a2hs2', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0') } catch (_) { } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const w = await pg.evaluate(() => ({ a: pnWhyText('subscribe'), b: pnWhyText('api:500'), c: pnWhyText('sw'), d: pnWhyText('unsupported'), t: NBQ_NOTIF_UI.unsupported.nrmob.t }));
    T('开通知没成功：话术不含内部原因（subscribe / api / sw），说清「已允许但没连上，再点一次」', ['a', 'b', 'c'].every(k => /还没连上/.test(w[k]) && !/subscribe|api|sw/.test(w[k])) && w.d === w.t && /系统太旧/.test(w.d), w);
    await pg.evaluate(() => { openSheet(pnSampleHTML()); openSheet('<div class="a2v">' + pnSampleHTML() + '</div>') }); await pg.settle(300);
    const rm = await pg.evaluate(() => ({ ban: getComputedStyle(document.querySelector('.pn-b1')).animationName, hasIcon: document.querySelector('.pn-b1 img').getAttribute('src') === '/icons/icon-180.png', txt: document.querySelector('.pn-b1').innerText }));
    await pg.evaluate(() => { closeSheet(); openPushDenied() }); await pg.settle(300);
    const rm2 = await pg.evaluate(() => ({ tg: getComputedStyle(document.querySelector('.pd-tg'), '::before').animationName, on: getComputedStyle(document.querySelector('.pd-tg'), '::before').opacity, knob: getComputedStyle(document.querySelector('.pd-tg i')).transform, steps: document.querySelectorAll('.pd2 li .g svg').length }));
    T('减少动态效果：通知预览不动、被拒指引的开关直接画成「已打开」；三步都有图标；预览用真图标', rm.ban === 'none' && rm.hasIcon && /Sam 同意了一起打球，周六 9:00 见/.test(rm.txt) && rm2.tg === 'none' && rm2.on === '1' && rm2.knob !== 'none' && rm2.steps === 3, { rm, rm2 });
    T('通知引导（减少动态效果）没有脚本错误', !errs.length, errs); await ctx.close();
  }
  {   // N3：开关 NBQ_PN_NORETRY_ON（12-13 起默认开；这里本机强制开）：被别的弹层挡住 = 放弃当次，不挂 15 秒重试，也不算问过；关 = 上面循环已查旧行为
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_me2', '0'); localStorage.setItem('nbq_ff_a2hs2', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0'); localStorage.setItem('nbq_ff_pn_noretry', '1') } catch (_) { } });
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500); await pg.evaluate(() => { try { LOC.asked = true; openLocSheet = function () { } } catch (_) { } });
    await pg.evaluate(() => { setWho(Object.keys(USERS)[0], true); setEnv('pwa'); PUSH.enabled = false; Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'default' }) }); await pg.settle(400);   // 要真的走到「被挡住」那一支，不能因为没登录就提前返回
    await pg.evaluate(() => { localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked'); openSheet('<div id="other">别的弹层</div>') }); await pg.settle(400);
    const nr = await pg.evaluate(() => { const caps = []; const st = window.setTimeout; window.setTimeout = function (f, ms) { caps.push(ms); return st.apply(this, arguments) }; PN_RT = 0; PN_RT_T = null; pnAfterLogin(); pnRetry(); window.setTimeout = st; return { asked: localStorage.getItem('nbq_push_asked'), timer: caps.includes(15000), rt: PN_RT, t: !!PN_RT_T, on: NBQ_PN_NORETRY_ON } });
    T('N3 开：被别的弹层挡住 = 放弃当次（不挂重试、不算问过）', nr.on === true && nr.asked === null && !nr.timer && !nr.t && nr.rt === 0, nr);
    await pg.evaluate(() => closeSheet()); await pg.settle(300);
    T('N3 开：挡住它的弹层关掉后，不会补位弹出推送引导', await pg.evaluate(() => !document.querySelector('#sheet.show [data-a="enablePush"]')));
    await ctx.close();
  }
  {   // N4：开关 NBQ_SYS_BUDGET_ON（12-13 起默认开；这里本机强制开）：一次打开最多 1 个自动弹出的系统权限引导
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_me2', '0'); localStorage.setItem('nbq_ff_a2hs2', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0'); localStorage.setItem('nbq_ff_sys_budget', '1') } catch (_) { } });
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500); await pg.evaluate(() => { try { LOC.asked = true; openLocSheet = function () { } } catch (_) { } });
    const clear = () => pg.evaluate(() => { document.querySelector('#sheet').classList.remove('show'); localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked'); Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'default' }) });
    await pg.evaluate(() => { setWho(Object.keys(USERS)[0], true); setEnv('pwa'); PUSH.enabled = false; NBQ_SYS_ASKED = false }); await pg.settle(400); await clear();
    const a = await pg.evaluate(() => ({ first: nbqSysTake(), second: nbqSysTake(), on: NBQ_SYS_BUDGET_ON }));
    T('N4 开：额度只有 1 个（先到先得，后到的当次放弃）', a.on === true && a.first === true && a.second === false, a);
    await pg.evaluate(() => { pnAfterLogin() }); await pg.settle(300);
    const b1 = await pg.evaluate(() => ({ shown: !!document.querySelector('#sheet.show [data-a="enablePush"]'), asked: localStorage.getItem('nbq_push_asked'), t: !!PN_RT_T }));
    T('N4 开：这次打开已放过一个系统权限引导 → 推送引导放弃，不算问过、不挂重试', !b1.shown && b1.asked === null && !b1.t, b1);
    await pg.evaluate(() => { NBQ_SYS_ASKED = false }); await clear();
    for (let i = 0; i < 6; i++) {   // 演示账号会自己弹别的面板：按设计不打断，关掉再试
      await pg.evaluate(() => { document.querySelector('#sheet').classList.remove('show'); NBQ_SYS_ASKED = false; localStorage.removeItem('nbq_push_ask'); localStorage.removeItem('nbq_push_asked'); pnAfterLogin() }); await pg.settle(300);
      if (await pg.evaluate(() => !!document.querySelector('#sheet.show [data-a="enablePush"]'))) break }
    const b2 = await pg.evaluate(() => ({ shown: !!document.querySelector('#sheet.show [data-a="enablePush"]'), used: NBQ_SYS_ASKED }));
    T('N4 开：额度没用过时推送引导照常弹，并占用额度', b2.shown && b2.used, b2);
    await ctx.close();
  }
  await b.close(); console.log(`push_v2: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
