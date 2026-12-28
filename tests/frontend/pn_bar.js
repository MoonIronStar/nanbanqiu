// 开关 NBQ_PN_BAR_ON（#1676 引导解耦）：申请 / 邀约 / 分享的业务浮层里没有装桌面 / 开通知按钮，关掉浮层后底部出一条。
//   关开关时的旧行为由 push_onboarding / a2hs_* 守着。查不到：真机安装流程、系统权限弹窗。
const { chromium } = require('playwright');
const { openSeeded } = require('../lib/real_seeded.js');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { localStorage.setItem('nbq_ff_pn_bar', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0') });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await openSeeded(pg);
    await pg.evaluate(() => { pushState = () => 'ask' }); await pg.settle(400);
    const reset = () => pg.evaluate(() => { pnBarClose(); PN_BAR_SHOWN = false; localStorage.removeItem('nbq_pnbar'); NBQ_PROMPT.ctxUsed = false; NBQ_PROMPT_CTX = null });
    const buttons = () => pg.evaluate(() => document.querySelectorAll('#sheet [data-a="enablePush"],#sheet [data-a="a2hs"],#sheet [data-a="wxguide"],#sheet .pnudge').length);
    const gid = await pg.evaluate(() => GAMES.map(V).find(c => stateOf(c) === 'open').id);
    for (const [name, open] of [['申请已发送', 'openApplied'], ['分享球局', 'openShare'], ['邀约已发送', 'invite']]) {
      await reset();
      await pg.evaluate(([o, g]) => { o === 'invite' ? INV_OPEN(invSentHTML(Object.keys(USERS).find(k => k !== ME.id), '周六 09:00', '某球场')) : window[o](g) }, [open, gid]); await pg.settle(500);
      T(name + '：浮层里没有引导按钮', await buttons() === 0);
      T(name + '：浮层开着时不出底部条', !(await pg.$('#pnbar')));
      await pg.evaluate(() => closeSheet()); await pg.settle(400);
      T(name + '：底部条只有一行标题 + 动作按钮，没有副标题', await pg.evaluate(() => { const e = document.getElementById('pnbar'); return !!e && !e.querySelector('span') && e.querySelector('.pc-go').innerText === '开启通知' }));
      T(name + '：关掉浮层后出底部条', !!(await pg.$('#pnbar [data-a="enablePush"]')), await pg.evaluate(() => (document.getElementById('pnbar') || {}).textContent));
    }
    await reset(); await pg.evaluate(() => { openSheet('<div class="sh-t">别的浮层</div>'); closeSheet() }); await pg.settle(300);
    T('别的浮层关掉不出', !(await pg.$('#pnbar')));
    // 提示条在首页出来以后再打开球局详情：不能压住底部操作（发起人的「分享球局」），列表末尾也能滚出来
    const hid = await pg.evaluate(() => { const c = GAMES.map(V).find(c => stateOf(c) === 'open'); GAMES.find(g => g.id === c.id).host_id = ME.id; render(); return c.id });
    const over = () => pg.evaluate(() => { const bar = document.getElementById('pnbar'), act = document.getElementById('dAct'); if (!bar || !act) return null;
      const a = bar.getBoundingClientRect(), d = act.getBoundingClientRect(), btns = [...act.querySelectorAll('button,a.btn')].filter(e => e.offsetParent !== null);
      const hit = btns.filter(e => { const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(top === e || e.contains(top)) }).map(e => e.textContent.trim());
      const sc = document.getElementById('dBody'); sc.scrollTop = sc.scrollHeight; const last = sc.lastElementChild.getBoundingClientRect();
      return { barTop: a.top, barBottom: a.bottom, actTop: d.top, hit, n: btns.length, lastBottom: last.bottom } });
    await reset(); await pg.evaluate(() => pnBar('share')); await pg.settle(300);
    const home = await pg.evaluate(() => { const a = document.getElementById('pnbar').getBoundingClientRect(), t = document.getElementById('tabbar').getBoundingClientRect(); return { bottom: a.bottom, tab: t.top } });
    T('首页：提示条在底栏上方', home.bottom <= home.tab + 1, home);
    await pg.evaluate(id => openDetail(id), hid); await pg.settle(600);
    let o = await over();
    T('详情：提示条在底部操作上方，按钮都点得到', !!o && o.n > 0 && !o.hit.length && o.barBottom <= o.actTop + 1, o);
    T('详情：滚到底，最后一块内容不被提示条盖住', !!o && o.lastBottom <= o.barTop + 1, o);
    await pg.evaluate(() => toast('已保存')); await pg.settle(400);
    T('详情：轻提示不压提示条', await pg.evaluate(() => { const a = document.querySelector('#toast').getBoundingClientRect(), b = document.querySelector('#pnbar').getBoundingClientRect(); return a.bottom <= b.top + 1 || a.top >= b.bottom - 1 }));
    await pg.evaluate(() => closeDetail()); await pg.settle(600);
    T('回到首页：提示条回到底栏上方原位', await pg.evaluate(() => document.getElementById('pnbar').getBoundingClientRect().bottom) === home.bottom);
    await pg.evaluate(() => pnBarClose());

    await reset(); await pg.evaluate(() => { pushState = () => 'subscribed' }); await pg.evaluate(g => openShare(g), gid); await pg.settle(400); await pg.evaluate(() => closeSheet()); await pg.settle(300);
    T('已经开着通知：不出', !(await pg.$('#pnbar')));
    T('页面没有报错', !errs.length, errs.slice(0, 3));
  } catch (e) { T('脚本异常', false, e.message) }
  await b.close();
  console.log(`pn_bar: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
