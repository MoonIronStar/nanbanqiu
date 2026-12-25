// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 弹层进出动画跟随「减少动态效果」（#829 第 4 项）：开 → 淡入、不位移；关 → 不挡点击；没开 → 仍是底部滑入。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const rm of ['reduce', 'no-preference']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: rm });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(600);
    const o = await pg.evaluate(async () => {
      const cs = () => getComputedStyle(document.querySelector('#sheet')), r = {};
      closeSheet(); await new Promise(x => setTimeout(x, 700));
      r.closed = { o: cs().opacity, pe: cs().pointerEvents, ty: new DOMMatrix(cs().transform).m42 };
      openSheet('<div class="sh-t">x</div>');
      const seen = []; const t0 = performance.now();
      await new Promise(res => { const f = () => { seen.push({ o: +cs().opacity, ty: Math.round(new DOMMatrix(cs().transform).m42) }); performance.now() - t0 < 300 ? requestAnimationFrame(f) : res() }; requestAnimationFrame(f) });
      r.maxTy = Math.max(...seen.map(s => s.ty)); r.minO = Math.min(...seen.map(s => s.o));
      r.open = { o: cs().opacity, pe: cs().pointerEvents, ty: new DOMMatrix(cs().transform).m42 };
      return r });
    if (rm === 'reduce') {
      T('减少动态效果：关着时透明且不挡点击、不在屏幕外滑', o.closed.o === '0' && o.closed.pe === 'none' && o.closed.ty === 0, o.closed);
      T('减少动态效果：打开过程没有位移（只淡入）', o.maxTy === 0 && o.open.o === '1' && o.open.pe === 'auto', o);
    } else {
      T('没开减少动态效果：仍从底部滑入', o.maxTy > 0 && Math.abs(o.open.ty) < 1, o);
    }
    T(`${rm}：无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`sheet_reduced_motion: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
