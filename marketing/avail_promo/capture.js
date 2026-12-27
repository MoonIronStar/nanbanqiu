// 截「留个时间」的真实页面（真实模式代码 + 假接口 + 演示数据，昵称和区名是虚构的）。
// 用法（仓库根目录，先 node tools/build.mjs）：NBQ_TS=2027-01-11T10:00:00+11:00 node -r ./tests/lib/preload.js marketing/avail_promo/capture.js
const path = require('path');
const { chromium } = require('playwright');
const { openSeeded } = require('../../tests/lib/real_seeded.js');
const OUT = path.join(__dirname, 'screens');
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { localStorage.setItem('nbq_ff_avail', '1'); localStorage.setItem('nbq_ff_a2hs_policy', '0'); });
  const pg = await ctx.newPage();
  await openSeeded(pg, false);
  await pg.evaluate(() => {
    const st = { off: false, slots: [], last: [], intro: null, gone: null, notify: true };
    AV.net = { get: async () => ({ ok: true, status: 200, data: JSON.parse(JSON.stringify(st)) }),
      post: async () => ({ ok: true, data: { peers: [] } }), put: async () => ({ ok: true, data: { matched: 0 } }) };
    window.ST = st;
  });
  const shot = async name => { await pg.addStyleTag({ content: '::-webkit-scrollbar{display:none}*{transition:none!important;animation:none!important}#toast{display:none!important}' }); await pg.settle(600); await pg.screenshot({ path: `${OUT}/${name}.png` }); };
  // 1 选时间：点上几格
  await pg.evaluate(async () => { await avLoad(true); render(); avPick('me'); }); await pg.settle(700);
  await pg.evaluate(() => { const c = [...document.querySelectorAll('.av-sheet .av-cell:not([disabled])')]; const want = (o, r) => { const k = nbqAvailKey(avDay(o), r); return c.find(e => e.dataset.k === k); };
    [[1, 3], [1, 4], [3, 4], [5, 1], [5, 2], [6, 1]].forEach(([o, r]) => { const e = want(o, r); if (e) e.click(); }); });
  await shot('1_pick');
  // 2 匹配到一位球友
  await pg.evaluate(async () => { avClose(); const other = Object.keys(USERS).find(k => k !== ME.id); const day = avDay(2);
    ST.intro = { id: 'i1', day, part: 1, starts_at: new Date(+dayAt(2, '09:00')).toISOString(), game_id: null, mine: null, area: 'Glen Iris', courts: [], other: { id: other, nickname: '阿明', utr: ME.ntrp } };
    ST.slots = [{ day, part: 1 }]; await avLoad(true); render(); });
  await pg.settle(500); await pg.evaluate(() => document.querySelector('[data-av="intro"]').click()); await pg.settle(600);
  await shot('2_intro');
  await b.close();
})();
