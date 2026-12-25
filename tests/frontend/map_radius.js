// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// #705 ②（逃逸缺陷 11-24）：筛选距离变了，地图视野要跟着变到刚好装下筛选半径（原来写死 12 级）。
// 提供本站 /vendor/ 里真的 Leaflet（别的测试都拦掉了它，所以视野断言一直没覆盖到）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }); let bad = 0, n = 0;
  const ck = (ok, m) => { n++; if (!ok) { bad++; console.log('FAIL', m) } };
  for (const [f, vw, demo] of [['南伴球_PWA.html', { width: 390, height: 844 }], ['南伴球_Web.html', { width: 1360, height: 860 }]]) {
    const pg = await (await b.newContext({ viewport: vw })).newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/vendor/**', r => { const p = path.join(DIR, new URL(r.request().url()).pathname);
      fs.existsSync(p) ? r.fulfill({ status: 200, body: fs.readFileSync(p), contentType: p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'image/png' }) : r.fulfill({ status: 404, body: '' }) });
    await pg.route('https://nanbanqiu.test/', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route(u => !u.href.startsWith('https://nanbanqiu.test/'), r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(800);
    const hasL = await pg.evaluate(() => typeof L === 'object' && !!L.map); ck(hasL, f + ' Leaflet 没加载，测试等于没测');
    await pg.evaluate(() => { const e = document.querySelector('[data-demo="dense"]'); e ? e.click() : runDemo('dense') }); await pg.settle(600); await pg.evaluate(() => { UI.mode = 'map'; render() }); await pg.settle(800);
    for (const km of [5, 20, 50]) {
      await pg.evaluate(k => { F.radius = k; render() }, km); await pg.settle(800);
      const r = await pg.evaluate(() => { const m = MAP.lf; if (!m) return null; const c = L.latLng(LOC.lat, LOC.lng), bd = m.getBounds(), sz = m.getSize();
        const ew = c.distanceTo(L.latLng(c.lat, bd.getEast())) * 2, ns = c.distanceTo(L.latLng(bd.getNorth(), c.lng)) * 2;
        return { km: F.radius, z: m.getZoom(), halfMin: Math.min(ew, ns) / 2000, halfMax: Math.max(ew, ns) / 2000 } });
      ck(r, f + ' ' + km + ' km：地图没建出来');
      if (r) { ck(r.halfMin >= km * 0.95, `${f} ${km} km：视野半宽 ${r.halfMin.toFixed(1)} km 装不下筛选圈（缩放 ${r.z}）`);
        ck(r.halfMin <= km * 2.2, `${f} ${km} km：视野较窄一边半宽 ${r.halfMin.toFixed(1)} km 比筛选圈大太多（缩放 ${r.z}）`);
        (global.Z = global.Z || {})[f + km] = r.z } }
    ck(Z[f + 5] > Z[f + 50], f + ' 5 km 的缩放应比 50 km 大'); ck(!errs.length, f + ' 页面报错 ' + errs[0]);
  }
  await b.close(); console.log(bad ? `FAIL map_radius ${bad}/${n}` : `map_radius: ${n} 通过, 0 失败`); process.exit(bad ? 1 : 0);
})();
