// 时刻动效（0512）：5 套逐帧定格都画得出东西、结束画面不是空白、play/stop 不留 DOM、减少动态效果直接给最终画面、两端无脚本错误。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const ctx = await b.newContext({ viewport: f.includes('Web') ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const frames = () => pg.evaluate(() => {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 290; const c = cv.getContext('2d');
      const ink = () => { const d = c.getImageData(0, 0, 320, 290).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; return n };
      const o = {};
      for (const [th, op] of [['start', {}], ['trail', { size: 1 }], ['trail', { size: 4 }], ['meet', {}], ['kind', { n: 1 }], ['kind', { n: 7 }], ['give', {}]]) {
        const k = th + (op.size || op.n || ''), D = nbqFx.DUR[th];
        nbqFx.frame(th, c, D * .45, 320, 290, op); const mid = ink(); nbqFx.frame(th, c, D, 320, 290, op); o[k] = [mid, ink()] }
      return o });
    const o = await frames();
    T(`${f} 每一套中途和结束都有画面`, Object.values(o).every(([m, e]) => m > 20 && e > 20), o);
    T(`${f} 量级越大彩带越多；善意几位就几颗`, o.trail4[0] > o.trail1[0] * 2 && o.kind7[1] > o.kind1[1] * 3, o);
    // 彩带落完后中间不能空着：有数字 / 没数字两种结束画面的中间区域都有东西
    const mid = await pg.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 320; cv.height = 210; const c = cv.getContext('2d');
      return [{ size: 2, n: 10 }, { size: 1 }, { size: 4, n: 100 }].map(op => { nbqFx.frame('trail', c, nbqFx.DUR.trail, 320, 210, op);
        const d = c.getImageData(110, 60, 100, 75).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 120) n++; return n }) });
    T(`${f} 彩带结束画面中间有数字或球`, mid.every(n => n > 200), mid);
    const p = await pg.evaluate(async () => { const h = document.createElement('div'); h.style.cssText = 'position:relative;width:300px;height:280px'; document.body.appendChild(h);
      const fx = nbqFx.play('meet', h, {}); const added = h.querySelectorAll('canvas.nbqfx').length; fx.stop(); const left = h.querySelectorAll('canvas').length;
      nbqFx.play('nope', h, {}).stop(); return { added, left, pe: getComputedStyle(fx.canvas).pointerEvents } });
    T(`${f} play 挂一张 canvas、stop 移除`, p.added === 1 && p.left === 0, p);
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    const still = await pg.evaluate(() => { const h = document.createElement('div'); h.style.cssText = 'position:relative;width:300px;height:280px'; document.body.appendChild(h);
      const fx = nbqFx.play('start', h, {}), c = fx.canvas.getContext('2d'), d = c.getImageData(0, 0, fx.canvas.width, fx.canvas.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; return n });
    T(`${f} 减少动态效果：立刻就是最终画面`, still > 100, still);
    T(`${f} 无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  // 原型页嵌的是正式版同一份代码：改了 0512 忘了同步原型就红
  const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0512-时刻动效.js'), 'utf8').trim();
  T('原型页嵌的动效代码与正式版一致', fs.readFileSync(path.join(DIR, 'docs/design/原型_时刻动效.html'), 'utf8').includes(src));
  await b.close(); console.log(`moment_fx: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
