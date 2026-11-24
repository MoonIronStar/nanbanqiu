// 场边「写动态」页关闭 / 打开时和键盘的配合（11-24 真机：点「取消」，浮层下滑很卡，上半张卡和下半截灰块像「分开下滑」）。
// 根因：点取消只开始下滑，输入框没失焦，键盘还在、外壳（.device.kb）还缩在键盘上方；滑完后键盘才收、外壳才恢复高度 →
//   卡片被外壳下沿裁住（下面露出一块灰底），之后整页重排再跳一下。打开时同理：卡片上滑中途外壳被缩小。
// 现在：关闭 / 发布 / 回主页的同一帧输入框失焦、外壳立刻放开键盘模式，并在键盘收起这段时间里不再缩回去（nbqKbHold）；
//       打开时让卡片先滑完再缩外壳。
// 查：① 点取消后第一帧起 .kb 就不在、输入框已失焦，整个下滑过程中 .kb 没有再冒出来；② 发布同理；③ 打开：滑动期间 .kb 不出现，滑完后（键盘还开着）恢复；
//    ④ 关了再开、键盘模式照常（hold 不会残留）。查不到：真机 iOS 键盘的真实时序，须真机看（真机清单.md）。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await M.install(pg, { DIR, data: M.fixtureToApi(SB_FIXTURE_JS) }); await M.signIn(pg);
  await pg.evaluate(() => { ME.home_club_ids = [Object.keys(VEN)[0]]; window.acctGuard = () => false });   // 账号状态闸门不是这里要测的
  await pg.click('#tabbar [data-tab="side"]'); await pg.evaluate(() => { Object.defineProperty(SBV, 'hintAt', { get: () => Date.now() + 1e9, set() { } }) }); await pg.settle(500);
  const SAMPLE = `window.__f=[];const t0=performance.now();(function s(){const d=document.querySelector('.device'),r=document.querySelector('#sbHost').shadowRoot,c=r.querySelector('.compose'),a=r.activeElement;
    __f.push({t:Math.round(performance.now()-t0),kb:d.classList.contains('kb'),vvh:d.style.getPropertyValue('--vvh'),top:Math.round(c.getBoundingClientRect().top),foc:!!a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)});if(performance.now()-t0<900)requestAnimationFrame(s)})()`;
  const SR = `document.querySelector('#sbHost').shadowRoot`;
  const tapIn = async sel => { const r = await pg.evaluate(`(()=>{const e=${SR}.querySelector('${sel}').getBoundingClientRect();return {x:e.left+e.width/2,y:e.top+e.height/2}})()`); await pg.evaluate(`${SR}.addEventListener('click',()=>__f.push({click:true}),{capture:true,once:true})`); await pg.touchscreen.tap(r.x, r.y) };   // 记下「点击真正到达」的那一刻，之后的帧才算   // 真实手指点：JS 的 click() 在「正在处理的点击」里重入会被吞掉（发布要过一道闸门，会重入）
  const KB = () => pg.evaluate(() => document.querySelector('.device').classList.contains('kb'));
  const open = async () => { await pg.setViewportSize({ width: 390, height: 844 }); await pg.settle(300);
    await pg.evaluate(SAMPLE); await pg.evaluate(`${SR}.querySelector('[data-open]').click()`);
    await pg.setViewportSize({ width: 390, height: 470 });   // 键盘随点击一起升起（先聚焦、后缩视口，和真机一致）
    await pg.waitForTimeout(1000); return pg.evaluate(() => window.__f) };
  for (const how of ['cancel', 'publish']) {
    const N = how === 'cancel' ? '点「取消」' : '点「发布」';
    const fo = await open();
    const early = fo.filter(f => f.t < 330), late = fo[fo.length - 1];
    T(`打开：卡片还在上滑的前 330ms，外壳不缩（没有 .kb）`, early.length > 3 && early.every(f => !f.kb), early.filter(f => f.kb).slice(0, 2));
    T(`打开：滑完后键盘还开着，外壳照常缩到键盘上方（.kb 回来了、有 --vvh）`, late.kb && !!late.vvh && late.foc, late);
    if (how === 'publish') await pg.locator('#sbHost >> [data-ctext]').fill('关闭测试');
    await pg.evaluate(SAMPLE);
    await tapIn(how === 'cancel' ? '[data-cx]' : '[data-cgo]'); await pg.waitForTimeout(1000);
    const all = await pg.evaluate(() => window.__f), ci = all.findIndex(f => f.click), fc = all.slice(ci + 1), f0 = fc.slice(0, 2);
    T(`${N}：头几帧起输入框已失焦、外壳已放开键盘模式`, f0.length > 0 && f0.every(f => !f.foc) && f0.some(f => !f.kb), f0);
    const slide = fc.filter(f => f.t < fc[0].t + 400);
    T(`${N}：下滑过程中外壳没有再缩回去（没有 .kb、没有 --vvh）`, slide.length > 5 && slide.every(f => !f.kb && !f.vvh), slide.filter(f => f.kb || f.vvh).slice(0, 3));
    T(`${N}：卡片确实滑出屏幕`, fc[fc.length - 1].top >= 400, fc[fc.length - 1]);
    // 键盘收起后（视口恢复）一切回到静止；再开一次，键盘模式照常
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(700);
    T(`${N}：视口恢复后没有残留的键盘模式`, !(await KB()) && !(await pg.evaluate(() => document.querySelector('.device').style.getPropertyValue('--vvh'))));
    if (how === 'publish') { await pg.waitForTimeout(800); await pg.click('#tabbar [data-tab="side"]').catch(() => { }) }
  }
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`side_compose_close: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
