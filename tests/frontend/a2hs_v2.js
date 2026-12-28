// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 添加到桌面引导 v2（开关 NBQ_A2HS2_ON，11-15；11-27 改一屏）：打开即演示屏（图标 + 一句好处 + 循环演示 + 三个短词）→ 去桌面。
//   没有「我已添加」按钮：用户一点「添加」系统就把他带回桌面，不会回来点；回到页面时才显示「放好了吗？」（用页面可见性模拟）。
//   为什么：旧引导是三行文字，用户要自己把文字对到屏幕上；真机上第一次添加最容易卡在「分享按钮在哪」。
//   查什么：① 开关开 + iPhone Safari：三屏能往前 / 往回走，文案是新的，没有旧的三行步骤  ② iPhone 其他浏览器 / App 内置浏览器：先让换 Safari（只有「复制链接」「以后再说」两个选项，没有「桌面上已经有了」）
//           ③ 点「好的」才记「我已添加」，点「以后再说」不记  ④ 开关关 / 安卓：完全是旧界面  ⑤ 埋点 a2hs_open 只在打开时发一次，翻页不重复；hoGuide 照常调用
//           ⑥ 演示自动轮播，点步骤 / 画面立即切换、之后不再自己跳，开了「减少动态效果」就不动  ⑦ 小屏（320×568）不横向溢出  ⑧ 「好的」屏的文案随登录交接是否就绪变化
//   查不到什么：iOS 真机上 Safari 的实际样子、用户看懂没有（真机清单 + 之后的埋点漏斗）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const UAS = { ios_safari: IOS + 'Version/18.0 Mobile/15E148 Safari/604.1', ios_other: IOS + 'CriOS/130.0 Mobile/15E148 Safari/604.1', inapp: IOS + 'Mobile/15E148 MicroMessenger/8.0',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const mk = async (ua, flag, size = { width: 390, height: 844 }, reduce = false) => {
    const ctx = await b.newContext({ viewport: size, userAgent: ua, hasTouch: true, isMobile: true, reducedMotion: reduce ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_a2hs2', v); localStorage.setItem('nbq_ff_journey', v); localStorage.setItem('nbq_ff_a2hs_policy', '0') } catch (_) { } }, flag ? '1' : '0');   // 2026-11-27 起正式站默认开：「开关关」要显式写 0
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    await pg.evaluate(() => { window.__tr = []; window.__hg = 0; const o = track; track = function (n) { window.__tr.push(n); return o.apply(this, arguments) }; const g = hoGuide; hoGuide = function () { window.__hg++; return g.apply(this, arguments) } });
    const txt = () => pg.evaluate(() => (document.querySelector('#sheet') || document.body).innerText);
    const click = async sel => { await pg.evaluate(s => document.querySelector(s).click(), sel); await pg.settle(300) };
    const open = async () => { await pg.evaluate(() => openA2HS()); await pg.settle(400) };
    return { ctx, pg, errs, txt, click, open } };

  // ① iPhone Safari，开关开：一屏（11-27 起，原「为什么」屏删了）
  let s = await mk(UAS.ios_safari, true); await s.open();
  let t = await s.txt();
  T('① 打开就是演示屏：标题「放到桌面」+ 一句好处，没有「比下载 App 更简单」、三条好处、「放到桌面」大按钮', /放到桌面/.test(t) && /球友回复，马上知道/.test(t) && !/比下载 App 更简单/.test(t) && !/不用下载|附近球局，一眼看到/.test(t) && await s.pg.evaluate(() => !document.querySelector('[data-a="a2hsNext"]')), t);
  T('① 两个短词步骤（点「≡」或「分享」/ 点「添加到主屏幕」；11-27 去掉多余的第三步「点添加」）、演示、真图标；没有任何按钮（以后再说 / 桌面上已经有了 / 先在浏览器里用 / 返回 / 我已添加）、没有「点上面的步骤」那行字', /点「≡」或「分享」/.test(t) && /点「添加到主屏幕」/.test(t) && !/以后再说|桌面上已经有了|先在浏览器里用|返回|我已添加|看不到|点上面的步骤/.test(t) && await s.pg.evaluate(() => !!document.querySelector('.a2d') && document.querySelectorAll('.a2v-c li').length === 2 && !document.querySelector('#sheet [data-a="a2hsLater"],#sheet [data-a="a2hsHave"],#sheet [data-a="authAnyway"],#sheet [data-a="a2hsBack"]') && !document.querySelector('.a2s') && document.querySelector('.a2v-ic').getAttribute('src') === '/icons/icon-180.png' && typeof UI.sheetBack === 'function'), t);
  T('⑤ 打开时埋点 a2hs_open 一次、hoGuide 调用一次；a2hs_go 不再发（打开即演示，没有点击，再发漏斗就是假的）；还没有 a2hs_back', await s.pg.evaluate(() => window.__tr.filter(x => x === 'a2hs_open').length === 1 && window.__hg === 1 && !window.__tr.includes('a2hs_go') && !window.__tr.includes('a2hs_back')), await s.pg.evaluate(() => [window.__tr, window.__hg]));
  const dm = () => s.pg.evaluate(() => { const o = q => getComputedStyle(document.querySelector(q)).opacity; return { step: document.querySelector('.a2d').dataset.step, auto: document.querySelector('.a2v-c').classList.contains('auto'), prog: getComputedStyle(document.querySelector('.a2v-c li.cur'), '::after').animationName, pop: o('.a2d-pop'), shs: o('.a2d-shs'), cur: [...document.querySelectorAll('.a2v-c li')].map(x => x.classList.contains('cur')).join() } });
  const d0 = await dm();
  T('⑥ 自动轮播：停在第一步、当前步骤底下走进度线', d0.step === '0' && d0.auto && d0.prog === 'a2prog' && d0.pop === '1' && d0.shs === '0' && d0.cur === 'true,false', d0);
  await s.pg.evaluate(() => document.getAnimations().filter(a => a.animationName === 'a2prog').forEach(a => a.finish())); await s.pg.waitForTimeout(500); const d1 = await dm();
  T('⑥ 进度线走完换到第二步，演示、步骤条一起换，继续轮播', d1.step === '1' && d1.auto && d1.pop === '0' && d1.shs === '1' && d1.cur === 'false,true', d1);
  await s.click('.a2v-c li[data-i="0"]'); await s.pg.waitForTimeout(200); const d2 = await dm();
  T('⑥ 正常模式点步骤立刻切过去，之后不再自动跳（12-22 所有者：点了不流畅 = 原来点了没反应）', d2.step === '0' && !d2.auto && d2.prog === 'none' && d2.pop === '1' && d2.shs === '0' && d2.cur === 'true,false', d2);
  await s.click('.a2d'); await s.pg.waitForTimeout(200); const d3 = await dm();
  T('⑥ 点演示画面本身也换步', d3.step === '1' && d3.shs === '1' && d3.cur === 'false,true', d3);
  // 离开页面（去分享、添加、被带回桌面）再回来 → 「放好了吗？」
  const vis = v => s.pg.evaluate(v => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, v);
  await vis('hidden'); await vis('visible'); await s.pg.settle(300); t = await s.txt();
  T('⑤ 「放好了吗」出现时发 a2hs_back 一次', await s.pg.evaluate(() => window.__tr.filter(x => x === 'a2hs_back').length === 1), await s.pg.evaluate(() => window.__tr));
  T('⑨ /api/me 说从桌面图标打开过：永久算已添加（不看 14 天）；没说 / 说 false 仍走 14 天', await s.pg.evaluate(() => { const k = 'nbq_a2hs_ok'; try { localStorage.removeItem(k) } catch (_) { } const m = ME; ME = { installed: true }; const a = a2hsAdded(); ME = { installed: false }; const b = a2hsAdded(); ME = m; return a === true && b === false }));
  T('① 在演示屏离开页面再回来：显示「放好了吗？」，有桌面示意和「好的」', /放好了吗/.test(t) && /点桌面图标打开/.test(t) && /好的/.test(t) && await s.pg.evaluate(() => !!document.querySelector('.a2v-home .me img')), t);
  T('⑧ 登录交接没就绪：写「登录一次」', /点桌面图标打开，登录一次/.test(t) && !/自动登录/.test(t), t);
  await s.pg.evaluate(() => { HO_READY = true; a2hsScreen('go') }); await s.pg.settle(300); t = await s.txt();
  T('⑧ 登录交接就绪：写「自动登录」', /点桌面图标打开，自动登录/.test(t), t);
  await s.click('[data-a="a2hsBack"]'); t = await s.txt();
  T('① 在「放好了吗」点「还没添加？再看一遍」：回到演示屏', /点「添加到主屏幕」/.test(t) && !/放好了吗/.test(t));
  // 弹层已关：离开再回来不弹「放好了吗」
  await s.pg.evaluate(() => { closeSheet(); a2hsScreen('how') }); await s.pg.settle(300); await s.pg.evaluate(() => closeSheet()); await s.pg.settle(300); await vis('hidden'); await vis('visible'); await s.pg.settle(300);
  T('① 演示屏时弹层已关：离开再回来不重新打开弹层', await s.pg.evaluate(() => !document.querySelector('#sheet').classList.contains('show')));
  // 复核反例：看完演示关掉、再开别的弹层，离开再回来，别的弹层不能被换成「放好了吗」
  await s.pg.evaluate(() => { a2hsScreen('how'); closeSheet() }); await s.pg.settle(300);
  await s.pg.evaluate(() => openSheet('<div id="other">别的弹层</div>')); await s.pg.settle(300);
  await vis('hidden'); await vis('visible'); await s.pg.settle(300);
  T('① 演示屏关掉后开了别的弹层：离开再回来，别的弹层原样，不出现「放好了吗」', await s.pg.evaluate(() => !!document.querySelector('#sheet #other') && !/放好了吗/.test(document.querySelector('#sheet').innerText)), await s.txt());
  await s.pg.evaluate(() => { closeSheet(); a2hsScreen('how'); openSheet('<div id="other2">直接换成别的弹层</div>') }); await s.pg.settle(300);
  await vis('hidden'); await vis('visible'); await s.pg.settle(300);
  T('① 演示屏没关、被直接换成别的弹层：离开再回来，同样不出现「放好了吗」', await s.pg.evaluate(() => !!document.querySelector('#sheet #other2') && !/放好了吗/.test(document.querySelector('#sheet').innerText)));
  await s.pg.evaluate(() => { closeSheet(); a2hsScreen('how') }); await s.pg.settle(300);
  await vis('hidden'); await s.pg.evaluate(() => openSheet('<div id="other3">离开期间被换掉</div>')); await vis('visible'); await s.pg.settle(300);
  T('① 离开期间演示屏被换成别的弹层：回来也不出现「放好了吗」', await s.pg.evaluate(() => !!document.querySelector('#sheet #other3') && !/放好了吗/.test(document.querySelector('#sheet').innerText)));
  await s.pg.evaluate(() => a2hsScreen('go')); await s.pg.settle(300); await s.click('[data-a="a2hsDone"]');
  T('③ 点「好的」：记下「我已添加」、弹层收起', await s.pg.evaluate(() => !!localStorage.getItem('nbq_a2hs_ok') && !document.querySelector('#sheet').classList.contains('show')));
  T('① 没有脚本错误', s.errs.length === 0, s.errs); await s.ctx.close();

  // ③ 「以后再说」不记「我已添加」
  s = await mk(UAS.ios_safari, true); await s.open(); await s.click('#sbg');
  T('③ 下滑 / 点遮罩（= 以后再说）：弹层收起，不记「我已添加」', await s.pg.evaluate(() => !localStorage.getItem('nbq_a2hs_ok') && !document.querySelector('#sheet').classList.contains('show')));
  await s.ctx.close();

  // ② 其他浏览器 / App 内置浏览器：先换 Safari
  for (const [k, re] of [['ios_other', /复制链接，到 Safari 粘贴/]]) {
    s = await mk(UAS[k], true); await s.open(); t = await s.txt();
    T(`② ${k}：「用 Safari 打开」+ 一句说明 + 复制链接，不进三步`, /用 Safari 打开/.test(t) && re.test(t) && await s.pg.evaluate(() => !!document.querySelector('[data-a="a2hsLink"]') && !!document.querySelector('#sheet [data-a="a2hsLater"]') && !document.querySelector('#sheet [data-a="a2hsHave"]') && !document.querySelector('.a2s')), t);
    T(`② ${k}：没有脚本错误`, s.errs.length === 0, s.errs); await s.ctx.close() }

  // ② / ②b 微信内置浏览器：整屏指向右上角（12-22「B1 留白」），两步 + 复制链接 / 暂不；安卓说「浏览器」不说 Safari
  const AWX = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 MicroMessenger/8.0.50';
  for (const [k, ua, re, no] of [['② iPhone 微信', UAS.inapp, /请在 Safari 中打开[\s\S]*···[\s\S]*在 Safari 中打开/, /桌面上已经有了/], ['②b 安卓微信', AWX, /请在浏览器中打开[\s\S]*···[\s\S]*在浏览器打开/, /Safari|iPhone|桌面上已经有了/]]) {
    s = await mk(ua, true); await s.open(); t = await s.pg.evaluate(() => document.querySelector('#wxg').innerText);
    T(`${k}：整屏两步 + 复制链接 + 暂不，不开底部弹层`, re.test(t) && !no.test(t) && await s.pg.evaluate(() => !document.querySelector('#wxg').hidden && !!document.querySelector('#wxg [data-a="a2hsLink"]') && !document.querySelector('#sheet').classList.contains('show')), t);
    await s.click('#wxg [data-a="a2hsLink"]'); await s.pg.settle(300);
    T(`${k}：「已复制」提示盖在整屏上面`, await s.pg.evaluate(() => +getComputedStyle(document.querySelector('#toast')).zIndex > +getComputedStyle(document.querySelector('#wxg')).zIndex));
    await s.click('#wxg [data-a="a2hsLater"]');
    T(`${k}：「暂不」收起整屏`, await s.pg.evaluate(() => document.querySelector('#wxg').hidden));
    T(`${k}：没有脚本错误`, s.errs.length === 0, s.errs); await s.ctx.close() }
  s = await mk(IOS + 'Mobile/15E148 xhsdiscover/8.0', true); await s.open(); t = await s.txt();
  T('②c iPhone 内置浏览器（非微信）：一句「复制链接，到 Safari 粘贴」，没有菜单示意', /复制链接，到 Safari 粘贴/.test(t) && await s.pg.evaluate(() => document.querySelector('#wxg').hidden), t); await s.ctx.close();
  // ②d 书签图标屏：三步用同一套序号样式，不再是一堵小字
  s = await mk(UAS.ios_safari, true); await s.pg.evaluate(() => a2hsBookmark()); await s.pg.settle(300); t = await s.txt();
  T('②d 书签图标屏：默认只说「从桌面图标打开」+ 桌面示意，重装三步收起', /从桌面图标打开/.test(t) && !/删除书签/.test(t) && await s.pg.evaluate(() => !!document.querySelector('#sheet .a2v-home') && !document.querySelector('#sheet details').open), t);
  await s.click('#sheet summary'); t = await s.txt();
  T('②d 点开后三步序号（删书签 → 重新添加 → 打开作为网页 App），桌面示意让位', /删除书签/.test(t) && /作为网页 App 打开/.test(t) && await s.pg.evaluate(() => document.querySelectorAll('#sheet .gd .gd-n').length === 3 && !document.querySelector('#sheet .a2v-home').offsetParent), t); await s.ctx.close();
  // ②e 320 宽：步骤条两条都单行、「≡」的圈不压住网址
  s = await mk(UAS.ios_safari, true, { width: 320, height: 568 }); await s.open();
  const nar = await s.pg.evaluate(() => { const hs = [...document.querySelectorAll('.a2v-c b')].map(b => b.getClientRects().length && b.offsetHeight), ring = document.querySelector('.a2d-mb').getBoundingClientRect(), em = document.querySelector('.a2d-url em'), r = document.createRange(); r.selectNodeContents(em); const txt = r.getBoundingClientRect(); return { hs, gap: Math.round(txt.left - ring.right), cut: em.scrollWidth > em.clientWidth } });
  T('②e 320 宽：两条步骤单行、网址不被圈压住也不截断', nar.hs.every(h => h <= 20) && nar.gap >= 1 && !nar.cut, nar); await s.ctx.close();

  // ④ 开关关 / 安卓：旧界面
  s = await mk(UAS.ios_safari, false); await s.open(); t = await s.txt();
  T('④ 开关关：iPhone Safari 仍是旧界面（三行步骤、「点屏幕底部的分享」）', await s.pg.evaluate(() => document.querySelectorAll('.a2s').length === 3 && !document.querySelector('.a2v')) && /点屏幕底部的「分享」/.test(t) && !/比下载 App 更简单/.test(t), t); await s.ctx.close();
  s = await mk(UAS.android, true); await s.open(); t = await s.txt();
  T('④ 安卓（开关开）：同一套新样式——放到桌面 + 三步序号（⋮ → 添加到主屏幕 / 安装应用 → 添加），没有旧三行卡片', await s.pg.evaluate(() => document.querySelectorAll('.a2s').length === 0 && document.querySelectorAll('#sheet .gd li').length === 3 && !!document.querySelector('#sheet .a2v-app em')) && /放到桌面/.test(t) && /⋮/.test(t) && /安装应用/.test(t) && !/登录/.test(t), t);
  await s.pg.evaluate(() => { closeSheet(); A2HS_EV = { prompt() { window.__p = 1 }, userChoice: Promise.resolve({ outcome: 'accepted' }) }; openA2HS() }); await s.pg.settle(400);
  T('④ 安卓有安装事件：一个「放到桌面」按钮 +「以后再说」，没有步骤', await s.pg.evaluate(() => !!document.querySelector('#sheet [data-a="a2hsGo"]') && !!document.querySelector('#sheet [data-a="a2hsLater"]') && !document.querySelector('#sheet .gd')), await s.txt());
  await s.click('#sheet [data-a="a2hsGo"]'); T('④ 点「放到桌面」触发系统安装框', await s.pg.evaluate(() => window.__p === 1)); await s.ctx.close();

  // ⑥ 减少动态效果：演示不动
  s = await mk(UAS.ios_safari, true, { width: 390, height: 844 }, true); await s.open();
  const rm = await s.pg.evaluate(() => ({ shs: getComputedStyle(document.querySelector('.a2d-shs')).animationName, pop: getComputedStyle(document.querySelector('.a2d-pop')).opacity, li: getComputedStyle(document.querySelector('.a2v-c li')).animationName, liop: getComputedStyle(document.querySelector('.a2v-c li')).opacity }));
  T('⑥ 开了「减少动态效果」：演示不自动播放，默认停在第一步（菜单显示、第一条高亮）', rm.shs === 'none' && rm.pop === '1' && rm.li === 'none' && rm.liop === '1', rm);
  const st = async i => { await s.click(`.a2v-c li[data-i="${i}"]`); return s.pg.evaluate(() => { const g = (q, k) => getComputedStyle(document.querySelector(q))[k]; return { step: document.querySelector('.a2d').dataset.step, pop: g('.a2d-pop', 'opacity'), shs: g('.a2d-shs', 'transform'), cur: [...document.querySelectorAll('.a2v-c li')].map(x => x.classList.contains('cur')) } }) };
  const s1 = await st(1), s0 = await st(0);
  T('⑥ 减少动态效果：点第 2 条 → 分享面板出现、菜单收起；点第 1 条回到菜单（两步都看得到）', s1.step === '1' && s1.pop === '0' && s1.shs === 'none' && JSON.stringify(s1.cur) === '[false,true]' && s0.step === '0' && s0.pop === '1' && s0.shs !== 'none', [s1, s0]);
  await st(1); const th1 = await s.pg.evaluate(() => getComputedStyle(document.querySelector('.a2v-c'), '::before').transform); await st(0);
  T('⑥ 减少动态效果：点第 2 条，滑块滑到右边', th1 !== 'none', th1);
  const rm2 = await s.pg.evaluate(() => ({ ring: getComputedStyle(document.querySelector('.a2d-mb'), '::after').opacity, box: getComputedStyle(document.querySelector('.a2v-c li')).boxShadow, track: getComputedStyle(document.querySelector('.a2v-c')).backgroundColor, tap: getComputedStyle(document.querySelector('.a2v-c li')).cursor, thumb: getComputedStyle(document.querySelector('.a2v-c'), '::before').transform, nx: !!document.querySelector('.a2d-nx'), hint: /点上面的步骤|下一步/.test(document.querySelector('#sheet').innerText) }));
  T('⑥ 减少动态效果：第一步静态也圈出「≡」；步骤条是一条分段开关（12-01 共同所有者：两个方框像原型），滑块停在第一步；没有「下一步」按钮、没有说明文字（11-27 真机反馈：按钮会挡内容）', rm2.ring === '1' && rm2.box === 'none' && rm2.track !== 'rgba(0, 0, 0, 0)' && rm2.tap === 'pointer' && rm2.thumb === 'none' && !rm2.nx && !rm2.hint, rm2);
  const same = []; for (const i of [0, 1]) { await st(i); same.push(await s.pg.evaluate(i => { const r = document.querySelector(i ? '.a2d-shs' : '.a2d-pop'); return [r.offsetLeft, r.offsetTop, r.offsetWidth, r.offsetHeight] }, i)) }
  T('⑥ 两步的演示浮层同宽、同高、同位置（12-01 共同所有者）', JSON.stringify(same[0]) === JSON.stringify(same[1]) && same[0][2] > 0, same);
  T('① 图标右上角有消息数字红圈', await s.pg.evaluate(() => { const e = document.querySelector('.a2v-app em'); return !!e && e.textContent === '1' && getComputedStyle(e).backgroundColor === 'rgb(209, 67, 67)' }));
  await s.ctx.close();
  // ⑥ 弹层收起后演示动画必须暂停（无限循环的动画留在屏外会一直耗电）；正常模式不显示点步骤的提示
  s = await mk(UAS.ios_safari, true); await s.open();
  const run = () => s.pg.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#sheet')).length);
  const on = await run(); await s.pg.evaluate(() => closeSheet()); await s.pg.waitForTimeout(500); const off = await run();
  const hint = await s.pg.evaluate(() => { openA2HS(); return document.querySelector('.a2d-nx') ? 'block' : 'none' });
  T('⑥ 弹层收起后演示动画全部暂停；重新打开又在动；正常模式不显示「下一步」', on > 0 && off === 0 && hint === 'none' && await (async () => { await s.pg.waitForTimeout(400); return (await run()) > 0 })(), { on, off, hint });
  await s.ctx.close();

  // ⑤ 登录前拦截的埋点与出口：a2hs_open / a2hs_go / a2hs_back 带 via；「先在浏览器里用 / 登录」之后的 login_open 带 gate:skip（不新增事件名，免迁移）
  s = await mk(UAS.ios_safari, true); await s.pg.evaluate(() => { window.__tp = []; const o = track; track = function (n, p) { window.__tp.push([n, p]); return o.apply(this, arguments) } });
  const ev = n => s.pg.evaluate(n => window.__tp.filter(x => x[0] === n).map(x => x[1]), n);
  await s.pg.evaluate(() => openA2HS(true)); await s.pg.waitForTimeout(300);
  const howTxt = await s.txt(); const howSkip = await s.pg.evaluate(() => !!document.querySelector('#sheet .a2v-end ~ [data-a="authAnyway"]')); await s.pg.evaluate(() => a2hsScreen('go')); const goTxt = await s.txt();
  const gSkip = await s.pg.evaluate(() => !!document.querySelector('#sheet [data-a="authAnyway"]'));
  await s.click('[data-a="authAnyway"]'); await s.pg.waitForTimeout(300);
  const lo = await ev('login_open'), op = await ev('a2hs_open'), go = await ev('a2hs_go'), bk = await ev('a2hs_back');
  T('⑤ 登录前拦截：a2hs_open / a2hs_go / a2hs_back 都带 via=gate；跳过后的 login_open 带 gate=skip', op.length === 1 && op[0].via === 'gate' && go.length === 0 && bk[0] && bk[0].via === 'gate' && lo.length === 1 && lo[0].gate === 'skip', { op, go, bk, lo });
  T('⑤ 拦截流程：演示屏底部有可见的「先在浏览器里登录」文字链（11-27 起；下滑 / 点遮罩仍等于它），无「以后再说」；「放好了吗」屏也有同一出口', !/先在浏览器里用|以后再说/.test(howTxt) && howSkip && /先在浏览器里登录/.test(howTxt) && gSkip && /先在浏览器里登录/.test(goTxt), { howTxt, goTxt, howSkip });
  await s.pg.evaluate(() => { closeSheet(); openAuth(null, '测试') }); await s.pg.waitForTimeout(300);
  T('⑤ 之后普通打开登录：login_open 不带 gate（标记读完即清）', (await ev('login_open')).length === 2 && (await ev('login_open'))[1].gate === undefined, await ev('login_open'));
  await s.pg.evaluate(() => { closeSheet(); window.__tp.length = 0; openA2HS(); a2hsScreen('go') }); await s.pg.waitForTimeout(300);
  T('⑤ 非拦截入口：via=other，「放好了吗」屏没有「先在浏览器里登录」', (await ev('a2hs_open'))[0].via === 'other' && (await ev('a2hs_back'))[0].via === 'other' && !/先在浏览器里登录/.test(await s.txt()), { o: await ev('a2hs_open'), b: await ev('a2hs_back') });
  await s.ctx.close();

  // ⑦ 小屏不横向溢出
  s = await mk(UAS.ios_safari, true, { width: 320, height: 568 }); await s.open();
  for (const step of ['how', 'open', 'go']) {
    await s.pg.evaluate(k => a2hsScreen(k), step); await s.pg.settle(300)
    const o = await s.pg.evaluate(() => { const e = document.querySelector('#sheet'); return { sw: e.scrollWidth, cw: e.clientWidth, over: [...e.querySelectorAll('*')].filter(x => x.getBoundingClientRect().right > e.getBoundingClientRect().right + 1).length } });
    T(`⑦ 320 宽小屏「${step}」屏：不横向溢出`, o.sw <= o.cw && o.over === 0, o) }
  T('⑦ 小屏没有脚本错误', s.errs.length === 0, s.errs); await s.ctx.close();


  // ⑪ 省电 / 窄屏：演示不用 backdrop-filter（每帧重算模糊，节能模式 / 旧机型掉帧）；演示零网络（只用已缓存的同源图标）；280 宽（Safari 放大文字）菜单不被裁掉
  s = await mk(UAS.ios_safari, true, { width: 280, height: 560 }); await s.open();
  const pf = await s.pg.evaluate(() => { const e = document.querySelector('#sheet'); const bf = [...e.querySelectorAll('.a2d *')].filter(x => { const c = getComputedStyle(x); return (c.backdropFilter && c.backdropFilter !== 'none') || (c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none') }).length; const d = document.querySelector('.a2d').getBoundingClientRect(), p = document.querySelector('.a2d-pop').getBoundingClientRect(); const imgs = [...e.querySelectorAll('img')].map(i => new URL(i.src).origin === location.origin); return { bf, popInside: p.right <= d.right + 1 && p.left >= d.left - 1, sameOrigin: imgs.every(Boolean), over: e.scrollWidth > e.clientWidth } });
  T('⑪ 演示里没有 backdrop-filter；图片全是同源（不额外耗流量）；280 宽菜单在演示框里、不横向溢出', pf.bf === 0 && pf.sameOrigin && pf.popInside && !pf.over, pf);
  await s.ctx.close();


  // ⑫ 非拦截入口：下滑 / 点遮罩 = 「以后再说」，记一次（策略据此退避），不进登录
  s = await mk(UAS.ios_safari, true);
  await s.pg.evaluate(() => { window.__lt = 0; window.a2hsDismiss0 = a2hsDismiss; a2hsDismiss = function () { window.__lt++; return window.a2hsDismiss0.apply(this, arguments) } });
  await s.pg.evaluate(() => { openA2HS(); }); await s.pg.settle(400); await s.click('#sbg');
  T('⑫ 非拦截入口：下滑 / 点遮罩 = 以后再说（挂了处理函数、弹层收起、不记「我已添加」）', await s.pg.evaluate(() => !document.querySelector('#sheet').classList.contains('show') && !localStorage.getItem('nbq_a2hs_ok')), await s.txt());
  await s.ctx.close();

  // ⑬ 演示只有两屏（菜单 → 分享面板）：没有第三屏的「添加到主屏幕」确认页，也没有「作为网页 App 打开」开关（11-27 所有者：第三步多余）
  s = await mk(IOS + 'Version/26.0 Mobile/15E148 Safari/604.1', true); await s.open();
  T('⑬ iOS 26 也只有两屏：没有确认页 / 开关', await s.pg.evaluate(() => !document.querySelector('.a2d-dlg') && !document.querySelector('.a2d-wa') && document.querySelectorAll('.a2v-c li').length === 2));
  T('⑬b iOS 26 第 2 步补半句「作为网页 App 打开」保持开着（关了只存成书签，#1375 第 2 条）', await s.pg.evaluate(() => { const n = document.querySelector('.a2v-26'), o = () => getComputedStyle(n).opacity; if (!n || !/作为网页 App 打开/.test(n.textContent)) return false; const a = o(); document.querySelector('.a2v-c li[data-i="1"]').click(); n.getAnimations().forEach(x => x.finish()); return a === '0' && o() === '1' }), await s.txt());
  await s.ctx.close();

  // ⑭ 多机型：常见 iPhone / 安卓尺寸下，引导各屏不横向溢出、各块不互相压住、按钮不大（≤ 48px）、「放好了吗」里南伴球图标完整露出（11-27 iPhone SE 真机：示意图被截断、和按钮挤在一起）
  const SIZES = [[320, 568], [360, 640], [375, 667], [390, 844], [414, 736], [430, 932]];
  for (const [w, h] of SIZES) {
    s = await mk(UAS.ios_safari, true, { width: w, height: h });
    const res = {};
    for (const k of ['how', 'go', 'open']) {
      await s.pg.evaluate(k => { closeSheet(); document.querySelector('#sheet').classList.remove('show'); a2hsScreen(k) }, k); await s.pg.settle(350);
      res[k] = await s.pg.evaluate(() => {
        const e = document.querySelector('#sheet'), R = x => x.getBoundingClientRect(), er = R(e);
        const kids = [...e.querySelectorAll('.a2v,.a2d,.a2v-c,.a2v-home,.btn,.a2v-l')].filter(x => R(x).height > 0).map(R).sort((a, b) => a.top - b.top);
        let overlap = 0; for (let i = 1; i < kids.length; i++) if (kids[i].top < kids[i - 1].bottom - 1 && !(kids[i].top >= kids[i - 1].top && kids[i].bottom <= kids[i - 1].bottom)) overlap++;
        const home = e.querySelector('.a2v-home'), me = e.querySelector('.a2v-home .me'), btns = [...e.querySelectorAll('.btn')].map(x => Math.round(R(x).height));
        return { over: e.scrollWidth > e.clientWidth || [...e.querySelectorAll('*')].some(x => R(x).right > er.right + 1), overlap, meOk: !home || (R(me).bottom <= R(home).bottom + 1 && R(me).top >= R(home).top - 1), maxBtn: Math.max(0, ...btns) } }) }
    const bad = Object.entries(res).filter(([, r]) => r.over || r.overlap || !r.meOk || r.maxBtn > 48);
    T(`⑭ ${w}×${h}：演示屏 / 放好了吗 / 先用 Safari 打开 三屏都不溢出、不重叠、按钮 ≤ 48px、图标完整`, bad.length === 0, bad);
    await s.ctx.close() }

  // ⑮ 正式站默认值（2026-11-27 所有者决定）：什么都不写 = 两个开关都开；localStorage 写 0 = 各自关掉（出事预案之一）；iPhone Safari 默认就是新引导
  for (const [init, want] of [[null, [true, true]], [['0', '0'], [false, false]], [['0', null], [false, true]], [[null, '0'], [true, false]]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UAS.ios_safari, hasTouch: true, isMobile: true });
    if (init) await ctx.addInitScript(([a, p]) => { try { if (a !== null) localStorage.setItem('nbq_ff_a2hs2', a); if (p !== null) localStorage.setItem('nbq_ff_a2hs_policy', p) } catch (_) { } }, init);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const r = await pg.evaluate(() => { openA2HS(); return { v2: NBQ_A2HS2_ON, policy: NBQ_A2HS_POLICY_ON, env: typeof NBQ_ENV === 'undefined' ? '' : NBQ_ENV } }); await pg.settle(400);
    const ui = await pg.evaluate(() => ({ nu: !!document.querySelector('.a2d'), old: document.querySelectorAll('.a2s').length === 3 }));
    T(`⑮ 默认值 ${JSON.stringify(init)}：新引导 ${want[0] ? '开' : '关'}、规则 ${want[1] ? '开' : '关'}，界面是${want[0] ? '新的' : '旧的'}`, r.v2 === want[0] && r.policy === want[1] && r.env !== 'staging' && (want[0] ? ui.nu && !ui.old : ui.old && !ui.nu) && errs.length === 0, { r, ui, errs });
    await ctx.close() }
  await b.close(); console.log(`a2hs_v2: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
