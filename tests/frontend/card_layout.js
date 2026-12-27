// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 球员卡版式（11-26 逃逸缺陷）：用「量尺寸」代替看截图——统计块 .pc-stats 必须整个落在卡片里、在底栏 .pc-foot 上面、不超过两行；
// 名字 / 俱乐部 / 统计块自上而下不重叠。手机端「我的」页的卡片和弹层里的卡片都量；网页端也量（两端样式是两份，改一份漏一份）。
// 起因：e44c42f3 想把按钮行改两列，顺手把 .pc-stats 的 3 列也改成 2 列，6 项统计变 3 行压到底栏，旧截图基准随后被重拍成坏图，CI 一直绿。
const { chromium } = require('playwright');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const measure = () => [...document.querySelectorAll('.pc')].filter(c => c.getBoundingClientRect().width > 0 && c.querySelector('.pc-stats')).map(c => {
  const R = s => { const e = c.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right } };
  const k = c.getBoundingClientRect(), st = R('.pc-stats'), ft = R('.pc-foot'), nm = R('.pc-name'), cl = R('.pc-club');
  const cells = [...c.querySelectorAll('.pc-stats > div')].map(d => Math.round(d.getBoundingClientRect().top));
  return { card: { t: k.top, b: k.bottom, l: k.left, r: k.right }, st, ft, nm, cl, rows: new Set(cells).size, n: cells.length, exp: c.classList.contains('exp') };
});
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const [f, vp] of [['南伴球_PWA.html', { width: 390, height: 844 }], ['南伴球_Web.html', { width: 1440, height: 900 }]]) {
    const W = f.includes('Web'), tag = s => (W ? 'Web ' : 'PWA ') + s;
    const ctx = await b.newContext({ viewport: vp, hasTouch: !W, isMobile: !W }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await ctx.addInitScript(()=>{try{localStorage.setItem('nbq_ff_me2','0')}catch(_){}});   // 本测试查的是旧版「我的」页（新版默认开，见 pwa_me / web_me 的开关开段）
    await pg.goto('file:///mnt/user-data/outputs/' + f); await pg.settle(800);
    await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); setWho('jason', true); typeof closeSheet === 'function' && closeSheet() }); await pg.settle(300);
    const views = [];
    if (!W) { await pg.evaluate(() => go('me')); await pg.settle(300); views.push(['我的页', await pg.evaluate(measure)]) }
    await pg.evaluate(() => { const el = document.querySelector('[data-demo="card"]'); el ? el.click() : runDemo('card') }); await pg.settle(500);
    views.push(['弹层', await pg.evaluate(measure)]);
    // 最坏情况：长名字、长俱乐部名，6 项统计都有数
    await pg.evaluate(() => { document.querySelectorAll('.pc-name').forEach(e => e.textContent = 'WWWWWWWWWWWWWWWWWWWW'); document.querySelectorAll('.pc-club span').forEach(e => e.textContent = 'Glendearg All Saints Malvern Tennis Club Extra Long') });
    views.push(['长名字', await pg.evaluate(measure)]);
    for (const [vn, cards] of views) {
      T(tag(vn + '：页面里量得到球员卡'), cards.length > 0);
      for (const c of cards) {
        const n = tag(vn + (c.exp ? '（分享图版）' : ''));
        T(n + '：6 项统计都在', c.n === 6, c.n);
        T(n + '：统计块不超过 2 行（3 列 × 2 行）', c.rows <= 2, c.rows);
        T(n + '：统计块整个在卡片里', c.st && c.st.t >= c.card.t && c.st.b <= c.card.b + 0.5 && c.st.l >= c.card.l && c.st.r <= c.card.r, [c.st, c.card]);
        if (!c.exp) T(n + '：统计块在底栏上面（不压 NO. / 徽章）', c.st && c.ft && c.st.b <= c.ft.t + 0.5, [c.st, c.ft]);
        T(n + '：名字 → 俱乐部 → 统计块自上而下不重叠（名字框的行高留白允许 4px）', c.nm && c.cl && c.st && c.nm.b <= c.cl.t + 4 && c.cl.b <= c.st.t + 0.5, [c.nm, c.cl, c.st]);
      }
    }
    T(tag('没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`card_layout: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
