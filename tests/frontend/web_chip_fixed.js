// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// Web 端保存反馈胶囊固定在视口底部（#951 交接 12-04）：
//   web/style/0180-share.css 排在 shared/style/0345-保存反馈.css 前面，同优先级时 0345 的 position:absolute 赢，
//   Web 页里胶囊跟着页面滚，滚远了看不见。此测试锁住：页面下滚后胶囊仍贴视口底部（position:fixed、bottom 28px）；
//   球拍弹层内（.rk-pk）的胶囊位置不变（absolute、bottom 14px）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({}); const errs = [];
  const HTML = fs.readFileSync(path.join(DIR, '南伴球_Web.html'));
  const ctx = await b.newContext({ viewport: { width: 1360, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_intro', '1') } catch (_) { } });
  const p = await ctx.newPage(); p.on('pageerror', x => errs.push(x.message));
  await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
  await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort());
  await p.goto('https://nanbanqiu.test/'); await p.settle(900);

  // 先把页面撑高，保证真的能滚（不依赖首页内容多少）
  await p.evaluate(() => { const s = document.createElement('div'); s.id = 'chipSpacer'; s.style.cssText = 'height:4000px;width:1px'; document.body.appendChild(s) });
  await p.evaluate(() => { window.__end = nbqPend.begin('chip', {}) });
  await p.settle(400);
  const at = () => p.evaluate(() => { const e = document.querySelector('.nbq-st'); if (!e) return null; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return { pos: s.position, bottom: s.bottom, rBottom: Math.round(r.bottom), vh: innerHeight, y: Math.round(scrollY) } });
  const top = await at();
  T('胶囊已挂到页面', !!top, top);
  if (top) T('Web 端胶囊是 position:fixed', top.pos === 'fixed', top);
  await p.evaluate(() => window.scrollTo(0, 3000)); await p.settle(200);
  const far = await at();
  T('页面滚远（scrollY>0）', !!far && far.y > 1000, far);
  if (far) T('滚远后胶囊仍在视口内、贴底（bottom 28px）', far.rBottom <= far.vh && far.rBottom >= far.vh - 40, far);

  // 球拍弹层内：位置不变（absolute、bottom 14px）
  const rk = await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'rk-pk'; host.style.cssText = 'position:relative;height:200px'; document.body.appendChild(host);
    const e = document.createElement('div'); e.className = 'nbq-st'; host.appendChild(e);
    const s = getComputedStyle(e); return { pos: s.position, bottom: s.bottom };
  });
  T('球拍弹层内胶囊仍是 absolute、bottom 14px', rk.pos === 'absolute' && rk.bottom === '14px', rk);

  T('没有页面报错', errs.length === 0, errs);
  console.log(`web_chip_fixed: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
