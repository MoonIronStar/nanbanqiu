// Club Social 海报用的实屏截图：真实页面 + 页面自带演示数据（?sndemo=1），俱乐部名换成泛称。
// 用法（仓库根目录，先 node tools/build.mjs）：node marketing/digest/club_social/capture.js
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const M = require('../../../tests/lib/side_net_mock.js');
const DIR = path.join(__dirname, '../../..'), OUT = __dirname;
(async () => {
  const b = await chromium.launch(); 
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Australia/Melbourne', hasTouch: true, isMobile: true });
  await ctx.clock?.setFixedTime?.(new Date('2027-02-11T04:00:00Z'));
  await ctx.addInitScript(() => localStorage.setItem('nbq_ff_social', '1'));
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', e.message));
  await M.install(pg, { DIR, html: '南伴球_PWA.html' });
  for (const f of ['leaflet.css', 'leaflet.js']) await pg.route('**/vendor/leaflet/' + f, r => r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(path.join(DIR, 'vendor/leaflet', f)) }));
  await pg.route('https://preview.nanbanqiu.test/**', r => { const u = new URL(r.request().url()).pathname;
    if (u.startsWith('/vendor/')) { const f = path.join(DIR, u); return r.fulfill({ status: 200, contentType: u.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); }
    if (u.startsWith('/api/')) return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }); });
  await pg.goto('https://preview.nanbanqiu.test/?sndemo=1&snnow=15:00#/'); await pg.waitForTimeout(1200);
  // 泛称俱乐部名；不带球友局；藏掉「演示数据」字样（海报上另标「示例」）
  await pg.evaluate(() => {
    const names = { A: '海湾', B: '湖畔', C: '北园', D: '南湖', E: '松林', F: '河畔', G: '公园', H: '东丘', J: '花园' };
    const raw = snDemo; snDemo = c => { const d = raw(c); d.items.forEach(x => { const k = x.venue.id.slice(5); x.venue.name = names[k] + '网球俱乐部'; x.venue.short_name = names[k] + ' TC';
      x.venue.surfaces = ['synthetic']; x.km = Math.round(km({ lat: x.venue.lat, lng: x.venue.lng }, LOC) * 10) / 10; }); return d; };
    api.list = () => []; SN.data = null; SN.at = 0; LOC.asked = true; try { closeSheet(); } catch (_) {} try { closeModal(); } catch (_) {}
    F.radius = 50; UI.day = 0; snLoad(true); render(); });
  await pg.addStyleTag({ content: '.csn-stale,.csn-note,#calView .csn-box~*,#calView .csn-none{display:none!important}::-webkit-scrollbar{display:none}*{transition:none!important;animation:none!important}' });
  await pg.waitForTimeout(800);
  const more = await pg.$('#calView [data-csn-fold][aria-expanded="false"]'); if (more) await more.click(); await pg.waitForTimeout(500);
  // 首页的看澳网横条和「这天还没有球友局」与本图无关：藏掉，让列表多露几场
  await pg.evaluate(() => { for (const t of ['一起看澳网', '这天还没有球友局']) { const all = [...document.querySelectorAll('body *')].filter(e => e.offsetHeight && e.offsetHeight < 80 && e.textContent.includes(t)); if (all[0]) all[0].style.display = 'none'; else console.log('没找到', t); } });
  await pg.evaluate(() => { const e = document.querySelector('#calView .csn-hd'); scrollBy(0, e.getBoundingClientRect().top - 190); }); await pg.waitForTimeout(500);
  const shot = async n => { await pg.screenshot({ path: OUT + '/' + n + '.png' }); require('child_process').execFileSync('python3', ['-c', 'import sys,os;from PIL import Image;p=sys.argv[1];Image.open(p+".png").convert("RGB").save(p+".webp",quality=90);os.remove(p+".png")', OUT + '/' + n]); };
  await shot('list');
  for (const [n, no] of [['detail_go', 1], ['detail_book', 3]]) { await pg.evaluate(k => { location.hash = '#/social/' + k; }, no); await pg.waitForTimeout(900); await shot(n);
    await pg.evaluate(() => history.back()); await pg.waitForTimeout(600); }
  await b.close();
})();
