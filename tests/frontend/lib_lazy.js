// 第三方库按需加载（0455）：地图 / 二维码 / 截图库首页不加载，用到才取，且只取一次；取不到有提示、点一下能再来；
//   取回来时用户已经走开就不动他的画面；分享图在浮层里先备好，点「分享」那一下手势还在（iOS 要求）。两端各走一遍。
const { chromium } = require('playwright'); const { openSeeded } = require('../lib/real_seeded.js'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 300))) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }), errs = [];
  const open = async web => {
    const ctx = await b.newContext(web ? { viewport: { width: 1360, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(); pg.setDefaultTimeout(8000); const V = { n: {}, mode: 'ok', held: [] }; pg.on('pageerror', e => errs.push((web ? 'Web ' : 'PWA ') + e.message));
    const send = r => { const p = path.join(DIR, new URL(r.request().url()).pathname); return r.fulfill({ status: 200, contentType: p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'image/png', body: fs.readFileSync(p) }) };
    pg.on('request', r => { const f = new URL(r.url()).pathname; if (/^\/vendor\/.*\.js$/.test(f)) V.n[f.split('/').pop()] = (V.n[f.split('/').pop()] || 0) + 1 });
    await openSeeded(pg, web);
    await pg.route('https://nanbanqiu.app/vendor/**', r => !r.request().url().endsWith('.js') ? send(r) : V.mode === 'fail' ? r.abort() : V.mode === 'hold' ? V.held.push(r) : send(r));
    V.release = async () => { V.mode = 'ok'; for (const r of V.held.splice(0)) await send(r) };
    await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    return { pg, V, ctx } };
  const wait = (pg, f) => pg.waitForFunction(f, null, { timeout: 15000, polling: 50 }).then(() => true, () => false);
  const toMap = pg => pg.evaluate(() => { UI.mode = 'map'; renderDisc() }), real = () => !!document.querySelector('#mapEl.leaflet-container .pin') && !document.querySelector('#mapEl.fmap');
  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA';
    let { pg, V, ctx } = await open(web);
    T(F + ' 首页：三个库一个都不请求', Object.keys(V.n).length === 0, V.n);
    V.mode = 'hold'; await toMap(pg); for (let i = 0; i < 3; i++) await toMap(pg); await pg.settle(300);
    T(F + ' 地图：库没到先画示意图，连画几次只取一次', await pg.evaluate(() => !!document.querySelector('#mapEl.fmap .pin')) && V.n['leaflet.js'] === 1, V.n);
    await V.release(); T(F + ' 地图：库到了换成真地图，示意图清干净', await wait(pg, real) && await pg.evaluate(() => !document.querySelector('#mapEl .deco'))); await ctx.close();

    ({ pg, V, ctx } = await open(web)); V.mode = 'fail'; await toMap(pg);
    T(F + ' 地图：取不到 → 有可点的提示', await wait(pg, () => /重试/.test(document.querySelector('#mapEl .lib-re')?.textContent || '')));
    V.mode = 'ok'; if (await pg.$('#mapEl .lib-re')) await pg.click('#mapEl .lib-re'); T(F + ' 地图：点提示 → 地图出来', await wait(pg, real)); await ctx.close();

    ({ pg, V, ctx } = await open(web)); V.mode = 'hold'; await toMap(pg); await pg.settle(200);
    await pg.evaluate(m => { UI.mode = m; renderDisc() }, web ? 'agenda' : 'cal'); await V.release(); const got = await wait(pg, () => !!window.L); await pg.settle(300);
    T(F + ' 等地图时切回列表：地图到了也不抢画面', got && await pg.evaluate(() => UI.mode !== 'map' && !MAP.lf));
    await toMap(pg); T(F + ' 再切到地图：直接是真地图', await wait(pg, real));

    V.mode = 'fail'; await pg.evaluate(() => openCommunity());
    T(F + ' 二维码：取不到 → 有可点的提示，不画假码', await wait(pg, () => /重试/.test(document.querySelector('#cqr .lib-re')?.textContent || '')) && await pg.evaluate(() => !document.querySelector('#cqr svg')));
    V.mode = 'ok'; if (await pg.$('#cqr .lib-re')) await pg.click('#cqr .lib-re'); T(F + ' 二维码：点提示 → 真二维码', await wait(pg, () => !!document.querySelector('#cqr canvas'))); await ctx.close();

    ({ pg, V, ctx } = await open(web));
    await pg.evaluate(() => { navigator.canShare = () => true; navigator.share = d => { window.__sh = { act: navigator.userActivation.isActive, n: d.files.length }; return Promise.resolve() } });
    T(F + ' 卡片二维码：库没到先占位，到了自己换成真的', await pg.evaluate(async () => { const d = document.createElement('div'); d.innerHTML = qrSVG('https://nanbanqiu.app/p/1'); document.body.append(d); const was = d.innerHTML;
      for (let i = 0; i < 100 && !window.QRCode; i++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 50)); const e = document.createElement('div'); e.innerHTML = qrSVG('https://nanbanqiu.app/p/1'); const ok = was !== d.innerHTML && d.innerHTML === e.innerHTML && !/data-qrw/.test(d.innerHTML); d.remove(); return ok }));
    V.mode = 'fail'; await pg.evaluate(() => { saveCard('han') });
    T(F + ' 分享图：取不到截图库 → 出「重试」', await wait(pg, () => !!document.querySelector('.nbqs-pane:not([hidden]) .nbqs-retry')));
    V.mode = 'ok'; if (await pg.$('.nbqs-retry')) await pg.click('.nbqs-pane:not([hidden]) .nbqs-retry');
    T(F + ' 分享图：点重试 → 图出来，按钮可点', await wait(pg, () => !!document.querySelector('.nbqs-m img') && !document.querySelector('[data-nbqs="go"]').disabled));
    await pg.click('[data-nbqs="go"]').catch(() => {}); T(F + ' 分享：点按钮的手势里直接调系统分享', await wait(pg, () => window.__sh && window.__sh.act && window.__sh.n === 1)); await ctx.close();
  }
  T('没有脚本错误', errs.length === 0, errs.slice(0, 3));
  await b.close(); console.log(`lib_lazy: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
