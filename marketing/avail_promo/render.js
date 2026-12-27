// 出图：node marketing/avail_promo/render.js  → marketing/avail_promo/out/留个时间_N.jpg（1620×2160）
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1440 }, deviceScaleFactor: 1.5 });
  for (let i = 1; i <= 14; i++) {
    await p.goto(`file://${path.join(__dirname, 'poster.html')}?p=${i}`); await p.waitForLoadState('networkidle'); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(__dirname, 'out', `留个时间_${i}.jpg`), type: 'jpeg', quality: 90 });
  }
  await b.close();
})();
