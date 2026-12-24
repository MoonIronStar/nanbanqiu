// 开关 NBQ_PN_BAR_ON（#1676 引导解耦）：申请 / 邀约 / 分享的业务浮层里没有装桌面 / 开通知按钮，关掉浮层后底部出一条。
//   关开关时的旧行为由 push_onboarding / a2hs_* 守着。查不到：真机安装流程、系统权限弹窗。
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { localStorage.setItem('nbq_ff_pn_bar', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0') });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file:///mnt/user-data/outputs/南伴球_PWA.html'); await pg.settle(800);
    await pg.evaluate(() => { closeSheet(); setWho('jason', true); closeSheet(); pushState = () => 'ask' }); await pg.settle(400);
    const reset = () => pg.evaluate(() => { pnBarClose(); PN_BAR_SHOWN = false; localStorage.removeItem('nbq_pnbar'); NBQ_PROMPT.ctxUsed = false; NBQ_PROMPT_CTX = null });
    const buttons = () => pg.evaluate(() => document.querySelectorAll('#sheet [data-a="enablePush"],#sheet [data-a="a2hs"],#sheet [data-a="wxguide"],#sheet .pnudge').length);
    const gid = await pg.evaluate(() => GAMES.map(V).find(c => stateOf(c) === 'open').id);
    for (const [name, open] of [['申请已发送', 'openApplied'], ['分享球局', 'openShare'], ['邀约已发送', 'invite']]) {
      await reset();
      await pg.evaluate(([o, g]) => { o === 'invite' ? INV_OPEN(invSentHTML(Object.keys(USERS).find(k => k !== ME.id), '周六 09:00', '某球场')) : window[o](g) }, [open, gid]); await pg.settle(500);
      T(name + '：浮层里没有引导按钮', await buttons() === 0);
      T(name + '：浮层开着时不出底部条', !(await pg.$('#pnbar')));
      await pg.evaluate(() => closeSheet()); await pg.settle(400);
      T(name + '：关掉浮层后出底部条', !!(await pg.$('#pnbar [data-a="enablePush"]')), await pg.evaluate(() => (document.getElementById('pnbar') || {}).textContent));
    }
    await reset(); await pg.evaluate(() => { openSheet('<div class="sh-t">别的浮层</div>'); closeSheet() }); await pg.settle(300);
    T('别的浮层关掉不出', !(await pg.$('#pnbar')));
    await reset(); await pg.evaluate(() => { pushState = () => 'subscribed' }); await pg.evaluate(g => openShare(g), gid); await pg.settle(400); await pg.evaluate(() => closeSheet()); await pg.settle(300);
    T('已经开着通知：不出', !(await pg.$('#pnbar')));
    T('页面没有报错', !errs.length, errs.slice(0, 3));
  } catch (e) { T('脚本异常', false, e.message) }
  await b.close();
  console.log(`pn_bar: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
