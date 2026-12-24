// 打完之后 已定 3：徽章 / 升级的庆祝等球局结束满 48 小时再弹（48 小时内还能反馈没来、撤场次）；赛后卡里的「第 N 场」照常。开关关 = 原样。
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
(async () => {
  const b = await chromium.launch({});
  for (const f of ['PWA', 'Web']) for (const on of ['1', '0']) {
    const ctx = await b.newContext({ viewport: f === 'PWA' ? { width: 390, height: 844 } : { width: 1360, height: 860 } });
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_cel48', v) } catch (_) { } }, on);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', x => errs.push(x.message));
    await p.goto('file:///mnt/user-data/outputs/南伴球_' + f + '.html'); await p.settle(900);
    const r = await p.evaluate(() => {
      const { u, id } = uxDemo('badge'), g = GAMES.find(x => x.id === id), got = () => !!(BDG[u] && BDG[u].ten), o = {};
      o.soon = got(); o.n = rcHero(g, u).n;
      g.starts_at = new Date(Date.now() - 50 * 36e5).toISOString(); bdgCheck(true); o.later = got();
      return o;
    });
    if (on === '1') { T(f + ' 刚打完：十场徽章先不庆祝', r.soon === false, r); T(f + ' 结束满 48 小时后庆祝', r.later === true, r) }
    else T(f + ' 开关关：打完就庆祝（原样）', r.soon === true, r);
    T(f + ' ' + on + ' 赛后卡「第 N 场」照常', r.n === 10, r);
    T(f + ' ' + on + ' 没有页面错误', errs.length === 0, errs);
    await ctx.close();
  }
  console.log(`celebrate_48h: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
