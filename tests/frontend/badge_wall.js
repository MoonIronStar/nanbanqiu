// 徽章墙分区与自绘图标（0514，游戏化 P3）：开 = 5 个主题分区、没有进度和百分比、没有 emoji；关 = 和原来一样（进度条还在）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const on of ['1', '0']) {
    const ctx = await b.newContext({ viewport: f.includes('Web') ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_moments', v) } catch (_) { } }, on);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const r = await pg.evaluate(() => { const uid = (ME || Object.values(USERS)[0]).id, d = document.createElement('div'); d.innerHTML = bdgWall(stats(uid), uid);
      return { zones: [...d.querySelectorAll('.bdz')].map(x => x.textContent).join(), cells: d.querySelectorAll('.bd').length, pg: d.querySelectorAll('.pg').length, svg: d.querySelectorAll('.bg-i').length, emoji: d.querySelectorAll('.bg-e').length, locked: d.querySelectorAll('.bd.lock').length, streak: d.textContent.includes('连着四周见到你') } });
    const tag = `${f}${on === '1' ? '' : ' 开关关'}`;
    if (on === '1') T(`${tag} 5 个主题分区、19 枚都在、无进度条、自绘图标`, r.zones === '起步,足迹,相遇,善意,贡献' && r.cells === 19 && r.pg === 0 && r.svg === 14 && r.emoji === 0 && r.streak, r);
    else T(`${tag} 和原来一样：不分区、有进度条、emoji`, r.zones === '' && r.cells === 12 && r.pg === r.locked && r.emoji === 7 && r.svg === 0 && !r.streak, r);
    T(`${tag} 无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`badge_wall: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
