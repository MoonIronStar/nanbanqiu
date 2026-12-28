// 盘查场景 10：过了 7 天点赛后提醒，提示里补一句去处；还没过期的照常打开赛后卡。
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
(async () => {
  const b = await chromium.launch({});
  for (const f of ['PWA', 'Web']) {
    const ctx = await b.newContext({ viewport: f === 'PWA' ? { width: 390, height: 844 } : { width: 1360, height: 860 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', x => errs.push(x.message));
    await p.goto('file:///mnt/user-data/outputs/南伴球_' + f + '.html'); await p.settle(900);
    const r = await p.evaluate(async () => {
      const t = []; const _to = toast; toast = function (m) { t.push(m); return _to.apply(this, arguments) };
      setWho('han', true); const gid = uxDemo('recap'), g = GAMES.find(x => x.id === gid);
      rcOpen(gid); const open = !!document.querySelector('.uf.rc'); UF_CLOSE();
      g.starts_at = new Date(Date.now() - 9 * 864e5).toISOString(); rcOpen(gid);
      await new Promise(r => setTimeout(r, 600));
      const el = [...document.querySelectorAll('.toast, #toast')].find(e => e.textContent.includes('赛后记录')), b = el && el.getBoundingClientRect();
      return { open, old: t.slice(-1)[0], box: b && [Math.round(b.left), Math.round(b.right), innerWidth], clip: el && el.scrollWidth > el.clientWidth + 1 };
    });
    T(f + ' 7 天内照常打开赛后卡', r.open, r);
    T(f + ' 过期提示写清原因和去处', r.old === '赛后记录只留 7 天。想再约 TA，去球员卡', r);
    T(f + ' 提示整句在屏幕里，没被切掉', !!r.box && r.box[0] >= 0 && r.box[1] <= r.box[2] && !r.clip, r);
    T(f + ' 没有页面错误', errs.length === 0, errs);
    await ctx.close();
  }
  console.log(`recap_expired: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
