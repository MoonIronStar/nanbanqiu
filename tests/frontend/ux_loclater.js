// 定位弹窗延后（NBQ_LOCLATER_ON）：开着时首页不弹，切到地图才问、只问一次；关着时照旧。网页端本来就不弹窗。
const { openApp, counter } = require('./helpers/ux');
(async () => {
  const { T, done } = counter('ux_loclater');
  const asking = pg => pg.evaluate(() => { const s = document.querySelector('#sheet'); return !!(s && s.classList.contains('show') && s.querySelector('[data-a="locAllow"]')) });
  for (const on of [false, true]) {
    const { b, pg, errs } = await openApp({ flags: { loclater: on }, who: null });
    // 不手动重置：看的就是打开 App 这一刻（系统询问每次打开只给一个名额，重置后再走一遍会被名额挡住）
    T(on ? '开：首页不弹定位' : '关：首页照旧弹定位', (await asking(pg)) === !on);
    if (on) {
      T('开：没记成问过', await pg.evaluate(() => LOC.asked === false));
      await pg.evaluate(() => closeSheet()); await pg.settle(400);
      await pg.click('#scr-disc [data-mode="map"]'); await pg.settle(700);
      T('开：切到地图才问', await asking(pg));
      await pg.evaluate(() => closeSheet()); await pg.settle(400);
      await pg.click('#scr-disc [data-mode="cal"]'); await pg.click('#scr-disc [data-mode="map"]'); await pg.settle(700);
      T('开：关掉后不再问第二次', !(await asking(pg)));
    }
    T('无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
