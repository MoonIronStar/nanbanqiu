// 场边照片文字移到图下（Issue #1676 功能 4，开关 NBQ_SBBELOW_ON）：开 = 文字区顶部不高于照片底部；关 = 照旧压在照片上。手机、网页各一遍。
const { openApp, counter } = require('./helpers/ux.js');
(async () => {
  const { T, done } = counter('ux_sbbelow');
  for (const web of [false, true]) for (const on of [true, false]) {
    const tag = (web ? '网页' : '手机') + (on ? '开' : '关');
    const { b, pg, errs } = await openApp({ flags: { sbbelow: on }, web, sideDemo: true });
    await pg.evaluate(() => { const t = document.querySelector('#tabbar [data-tab="side"], [data-tab="side"]'); t && t.click(); if (typeof sbBoot === 'function') sbBoot() }); await pg.settle(2000);
    const r = await pg.evaluate(() => { const root = document.querySelector('#sbHost') && document.querySelector('#sbHost').shadowRoot; if (!root) return null;
      return [...root.querySelectorAll('.ln.pc')].filter(c => c.getBoundingClientRect().height > 0).slice(0, 4).map(c => { const g = c.querySelector('.bg').getBoundingClientRect(), d = c.querySelector('.bd').getBoundingClientRect(); return { pic: g.height, gap: d.top - g.bottom, cut: d.bottom - c.getBoundingClientRect().bottom, pt: c.classList.contains('pt') } }) });
    T(tag + '：能看到带图卡片', r && r.length > 0, r);
    if (r && r.length) T(tag + (on ? '：照片有高度、文字在图下' : '：文字仍压在图上'), r.every(x => x.pic > 80 && x.cut <= 1 && (on ? x.gap >= -1 : x.gap < -20)), r);
    T(tag + '：没有页面报错', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
