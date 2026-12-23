// 倒计时写明日期（Issue #1676 功能 3，开关 NBQ_AODATE_ON）：开 = 赛前入口数到正赛首日并写出日期、大卡眉标带日期；关 = 原样。
const { openApp, counter } = require('./helpers/ux.js');
(async () => {
  const { T, done } = counter('ux_aodate');
  for (const on of [true, false]) {
    const { b, pg, errs } = await openApp({ flags: { aodate: on } });
    const r = await pg.evaluate(() => { const doc = { event: { start: '2027-01-11', end: '2027-01-31', mainStart: '2027-01-17' }, cards: [] };
      const now = Date.parse('2027-01-01T03:00:00Z'); return { e: aoEntryInfo(now), live: aoEntryInfo(Date.parse('2027-01-12T03:00:00Z')), card: aoCards(doc, now, {})[0], c2: aoCards({ ...doc, cards: [{ id: 'x', eyebrow: '决赛', big: { kind: 'countdown', value: '2027-01-31' } }] }, now, {})[0], dom: document.querySelector('.ao-entry').textContent }; });
    if (on) {
      T('开：入口数到 1 月 17 日（16 天）并写明', r.e.big === '16' && r.e.sub === '距 1 月 17 日正赛开打', r.e);
      T('开：兜底大卡与内容大卡的眉标带日期', /1 月 17 日/.test(r.card.eyebrow) && r.c2.eyebrow === '决赛 · 1 月 31 日', [r.card.eyebrow, r.c2.eyebrow]);
      T('开：页面上的入口也写着日期', /1 月 17 日/.test(r.dom), r.dom);
    } else T('关：和原来一样（数到 1 月 11 日、没有日期）', r.e.big === '10' && !/月/.test(r.e.sub) && !/月.*日/.test(r.card.eyebrow), r);
    T('进行中阶段不受影响', r.live.k === 'live', r.live);
    T('没有页面报错', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
