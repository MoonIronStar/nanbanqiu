// 看澳网收成一行（Issue #1676 功能 2，开关 NBQ_AOROW_ON）：开 = 赛前入口变一行（高度 ≤ 48px、点了照样打开看球页）；关 = 原大卡。
const { openApp, counter } = require('./helpers/ux.js');
(async () => {
  const { T, done } = counter('ux_aorow');
  for (const on of [true, false]) {
    const { b, pg, errs } = await openApp({ flags: { aorow: on } });
    const r = await pg.evaluate(() => { const e = document.querySelector('.ao-entry'); return e && { row: e.classList.contains('ao-row'), h: e.getBoundingClientRect().height, text: e.textContent, data: e.dataset.ao } });
    T('入口存在且仍是 data-ao="open"', r && r.data === 'open', r);
    if (on) { T('开：一行（高 ≤ 48px），写着天数和 ›', r.row && r.h <= 48 && /一起看澳网/.test(r.text) && /天 ›/.test(r.text), r);
      await pg.click('.ao-entry'); await pg.settle(600); T('开：点一下进看球页', await pg.evaluate(() => /#\/ao/.test(location.hash))); }
    else T('关：原来的大卡', !r.row && r.h > 60, r);
    T('没有页面报错', errs.length === 0, errs);
    await b.close();
  }
  // 后台开关：远程熄灭（nbq_off）回到大卡，恢复后又是一行
  for (const [off, row] of [['["off_aorow"]', false], ['[]', true]]) {
    const { b, pg } = await openApp({ storage: { nbq_off: off } });
    T('后台' + (row ? '恢复：默认一行' : '关掉：回到大卡'), await pg.evaluate(() => document.querySelector('.ao-entry').classList.contains('ao-row')) === row);
    await b.close();
  }
  done();
})();
