// 首页按周列球局（Issue #1676 功能 1，开关 NBQ_WEEK_ON）：开 = 7 天按日期排、日期条收起、今天空着也能看到后面几天；关 = 和原来一样。
const { openApp, counter } = require('./helpers/ux.js');
(async () => {
  const { T, done } = counter('ux_week');
  const run = async on => {
    const { b, pg, errs } = await openApp({ flags: { week: on } });
    await pg.evaluate(() => { UI.tab = 'disc'; UI.mode = 'cal'; UI.day = 0; render() });
    const snap = () => pg.evaluate(() => ({ week: !document.querySelector('#week').hidden, heads: [...document.querySelectorAll('#calView [data-wkd]')].map(e => +e.dataset.wkd), rows: document.querySelectorAll('#calView [data-open]').length, text: document.querySelector('#calView').textContent, days: new Set(api.list().filter(c => !c.past && dOff(c.start) < 7).map(c => dOff(c.start))).size }));
    const s = await snap();
    if (on) {
      T('开：日期条收起', !s.week);
      T('开：有球局的每一天各一个标题、按日期升序', s.heads.length === s.days && s.days >= 2 && s.heads.every((v, i) => !i || v > s.heads[i - 1]), s);
      await pg.evaluate(() => { GAMES.forEach(g => { if (dOff(V(g).start) === 0) g.status = 'cancelled' }); render() });
      const e = await snap(); T('开：今天没有球局时直接看到后面几天', e.heads.length >= 1 && e.heads[0] > 0 && e.rows > 0, e);
      await pg.evaluate(() => { GAMES.forEach(g => g.status = 'cancelled'); render() });
      const z = await snap(); T('开：整周没有球局 → 一句话 + 发起一局', /这周还没有球局/.test(z.text) && /发起一局/.test(z.text), z);
      await pg.evaluate(() => { UI.mode = 'map'; render() });
      T('开：地图模式日期条同样收起', await pg.evaluate(() => document.querySelector('#week').hidden));
    } else {
      T('关：日期条照旧、没有按周标题', s.week && s.heads.length === 0, s);
    }
    T((on ? '开' : '关') + '：没有页面报错', errs.length === 0, errs);
    await b.close();
  };
  await run(true); await run(false); done();
})();
