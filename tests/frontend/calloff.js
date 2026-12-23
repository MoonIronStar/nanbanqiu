// 「这场没打成 / 我没去」（开关 NBQ_CALLOFF_ON）：入口只在开打后 48 小时内、回执带撤销、场次不计、关开关时没有
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), P = W ? 'Web ' : 'PWA ';
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_calloff', '1') } catch (_) {} });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const id = await pg.evaluate(() => { setWho('han', true); return uxDemo('recap') });
    const pass_ = () => pg.evaluate(i => passHTML(V(GAMES.find(x => x.id === i))), id);
    const stat = () => pg.evaluate(() => ({ n: grPlayed('han').length, el: null }));
    const n0 = (await stat()).n;
    T(P + '打完后有两个入口', /这场没打成/.test(await pass_()) && /我没去/.test(await pass_()));
    await pg.evaluate(i => NBQ_CALLOFF.open(i, 'rain'), id); await pg.settle(400);
    const sheet = () => pg.evaluate(() => [...document.querySelectorAll('.pv-sheet')].pop().textContent.replace(/\s+/g, ' '));
    T(P + '发起人有两个选项', /我这场没打成/.test(await sheet()) && /全场没打成/.test(await sheet()) && /不记任何人爽约/.test(await sheet()));
    await pg.locator('.pv-sheet [data-co="do"][data-v="rain"]').first().click(); await pg.settle(400);
    T(P + '回执带球局票根、写明撤销到期时刻', /前能撤销/.test(await sheet()) && await pg.evaluate(() => !!document.querySelector('.pv-sheet .uf-g')));
    T(P + '回执带撤销', /从你的记录里拿掉了/.test(await sheet()) && /撤销/.test(await sheet()));
    T(P + '场次不算、不再请你评', (await stat()).n === n0 - 1 && await pg.evaluate(i => !rcEligible(GAMES.find(x => x.id === i), 'han'), id));
    await pg.locator('.pv-sheet [data-co="undo"]').first().click(); await pg.settle(400);
    T(P + '撤销后算回来', (await stat()).n === n0);
    await pg.evaluate(i => { NBQ_CALLOFF.open(i, 'me') }, id); await pg.settle(400);
    T(P + '我没去：说清按临时退出算', /按临时退出算，不算爽约/.test(await sheet()));
    await pg.locator('.pv-sheet [data-co="do"]').first().click(); await pg.settle(400);
    T(P + '我没去：场次不算，详情里可撤销', (await stat()).n === n0 - 1 && /你说过这场没去/.test(await pass_()));
    await pg.evaluate(i => { const g = GAMES.find(x => x.id === i); g.starts_at = new Date(Date.now() - 80 * 36e5).toISOString() }, id);
    T(P + '48 小时后没有入口', !/这场没打成 ·|data-co="rain"/.test(await pass_()));
    T(P + '无页面错误', !errs.length, errs);
    await ctx.close();
    const c2 = await b.newContext(); await c2.addInitScript(() => localStorage.setItem('nbq_ff_calloff', '0'));
    const p2 = await c2.newPage();
    await p2.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await p2.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p2.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await p2.goto('https://nanbanqiu.test/'); await p2.settle(500);
    T(P + '开关关：没有入口、没有钩子', await p2.evaluate(() => { setWho('han', true); const i = uxDemo('recap'); return !passHTML(V(GAMES.find(x => x.id === i))).includes('data-co') && !NBQ_CALLOFF }));
    await c2.close();
  }
  await b.close();
  console.log(`calloff: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
