// 场景清单示例：「我的网球手帐」v66 / v67（#992）。新页面复制一份改选择器，放在会话笔记目录或原型旁边。
// 一份清单三处用：proto.mjs test（自测）、diff（合并样式验收）、--shots（只截 shots 里点名的状态）。
// states 是异步生成器：做完一串动作就 yield 一个标签，跑器在每个标签处等 wait 毫秒再查 / 比 / 截。
// 写法要点（v61–v66 踩过）：每次按选择器重新找元素，别先拿一组句柄再挨个点（重画后失效）；
// 同一选择器在别处也有（网页窄栏里也有 data-tab）要限定父级；关弹层调页面函数，别点被盖住的遮罩。
const Y = String(new Date().getFullYear());
export default {
  widths: [320, 375, 1280],
  hashes: ['', '#nogame', '#empty'],
  viewport: w => ({ width: w, height: w > 900 ? 820 : 740 }),
  settle: 1200, wait: 450,
  banned: /练成|作业|正在练|再写一条|存下/,
  shots: ['375# load', '375# card pending', '375# sheet lesson', '1280# load'],
  // 性质断言（README）：网页问候行与「2026 / 全部」顶部对齐（v68）、问候里不带数字（v64 所有者原则）；其余按需打开
  props: ({ w }) => ({ align: w > 900 ? [['.hi', '#top .yr']] : [], noDigit: '.hi small', oneSolid: true, contrast: true, tap: false, dupClass: true, rawColor: false }),
  async check() { return [] },   // 性质断言覆盖不到的，在这里写；返回问题数组
  async *states(p, { w, h, W }) {
    const close = async () => { await p.evaluate(() => window.closeSheet && closeSheet()); await W(300) };
    yield 'load';
    if (w < 900 && h !== '#empty') { await p.click('.cvt'); yield 'cover min'; await p.click('.cvt') }
    for (const k of ['pending', 'pendL', 'check1', 'checkN', 'first', 'none']) {
      await close(); await p.click('#demo'); await W(400); await p.click(`#sheet [data-fcf="${k}"]`); await W(1000);
      yield 'card ' + k;
    }
    await close(); await p.click('#demo'); await W(400); await p.click('#sheet [data-fcf=""]'); await W(600);
    for (const [sc, fm] of [['play', 'double'], ['play', 'solo'], ['lesson', '']]) {
      await close(); await p.click(w > 900 ? '#fab2' : '#fab'); await W(500);
      await p.click(`#sheet [data-sc="${sc}"]`); if (fm) await p.click(`#sheet [data-chv="${fm}"]`);
      yield 'sheet ' + sc + fm;
    }
    await close();
    for (const tb of ['log', 'grow', 'trail']) for (const r of [Y, 'all']) {
      await p.click(`#seg [data-tab="${tb}"]`);
      if (await p.$(`#top .yr [data-r="${r}"]`)) await p.click(`#top .yr [data-r="${r}"]`);
      yield tb + ' ' + (r === Y ? 'year' : r);
    }
    if (h === '#empty') return;
    await p.click(`#top .yr [data-r="${Y}"]`); await p.click('#seg [data-tab="grow"]');
    await p.click('[data-skv="serve"]'); yield 'skill serve';
    await p.click('[data-skf="fix"]'); yield 'skill serve fix';
    await p.click('.sv-back');
    await p.click('#seg [data-tab="log"]'); await p.click('.ent'); yield 'detail';
  },
};
