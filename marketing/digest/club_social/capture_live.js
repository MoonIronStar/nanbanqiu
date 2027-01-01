// Club Social 海报用的实屏截图（真实俱乐部版）：本地拼好的真实页面 + live/*.json，不改俱乐部名和数字。
// 场次：Carlton Gardens TC 周二晚混双（测试库 #67，正式站还没上线）。2027-01-01 对照俱乐部两个官网页面的搜索收录：19:30、会员 $5 / 非会员 $10 一致；
// 结束时间两页不一致（22:00 / 22:30），所以 end 置空。verified_at 保留库里原值，不在海报上露出。
// 用法（仓库根目录，先 node tools/build.mjs）：node marketing/digest/club_social/capture_live.js
// 页面时钟拨到 DAY（要是列表里有场次的那天）；球友局不带（避免把真实用户印上海报）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const M = require('../../../tests/lib/side_net_mock.js');
const DIR = path.join(__dirname, '../../..'), OUT = path.join(__dirname, 'live'), DAY = '2027-01-11T22:41:00Z';   // 墨尔本 1 月 12 日（周二）09:41
const J = n => fs.readFileSync(path.join(OUT, n + '.json'), 'utf8');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Australia/Melbourne', hasTouch: true, isMobile: true });
  await ctx.addInitScript(t => { localStorage.setItem('nbq_ff_social', '1'); localStorage.setItem('nbq_ff_avail', '0');
    const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } } window.Date = FD; }, Date.parse(DAY));
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', e.message));
  await M.install(pg, { DIR, html: '南伴球_PWA.html' });
  for (const f of ['leaflet.css', 'leaflet.js']) await pg.route('https://nanbanqiu.app/vendor/leaflet/' + f, r => r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(path.join(DIR, 'vendor/leaflet', f)) }));
  let tiles = 0; const cp = require('util').promisify(require('child_process').execFile);   // 瓦片用 curl 取（云端要走代理）
  await pg.route('https://basemaps.cartocdn.com/**', async r => { try { const { stdout } = await cp('curl', ['-sf', '-m', '15', '-e', 'https://www.nanbanqiu.app/', r.request().url()], { encoding: 'buffer', maxBuffer: 1e7 }); tiles++; return r.fulfill({ status: 200, contentType: 'image/png', body: stdout }); } catch (e) { console.log('瓦片没取到', e.code); return r.abort(); } });
  await pg.route('https://nanbanqiu.app/api/social**', r => { const no = (/social\/(\d+)/.exec(r.request().url()) || [])[1]; return r.fulfill({ status: 200, contentType: 'application/json', body: no ? J(no) : J('list') }); });
  await pg.goto('https://nanbanqiu.app/#/'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { LOC.asked = true; try { closeSheet(); } catch (_) {} try { closeModal(); } catch (_) {} api.list = () => []; if (typeof go === 'function') go('disc'); F.radius = 50; UI.day = 0; snLoad(true); render(); });
  await pg.addStyleTag({ content: '::-webkit-scrollbar{display:none}*{transition:none!important;animation:none!important}' });
  await pg.waitForTimeout(900);
  const shot = async n => { await pg.screenshot({ path: OUT + '/' + n + '.png' }); require('child_process').execFileSync('python3', ['-c', 'import sys,os;from PIL import Image;p=sys.argv[1];Image.open(p+".png").convert("RGB").save(p+".webp",quality=92);os.remove(p+".png")', OUT + '/' + n]); };
  // 看澳网横条、「这天还没有球友局」与本图无关：藏掉
  const hide = () => pg.evaluate(() => { for (const t of ['一起看澳网', '这天还没有球友局']) { const a = [...document.querySelectorAll('body *')].filter(e => e.offsetHeight && e.offsetHeight < 90 && e.textContent.includes(t)); if (a[0]) a[0].style.display = 'none'; } });
  await hide(); await shot('list');
  await pg.evaluate(() => { location.hash = '#/social/67'; }); await pg.waitForTimeout(900); await shot('detail');
  // 滚到俱乐部名在顶上，露出「接下来」
  await pg.evaluate(() => { const e = document.querySelector('#snDet .csn-club'); document.querySelector('#snDet .csn-dsc').style.paddingBottom = '500px'; let p = e; while (p && !(p.scrollHeight > p.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; (p || document.scrollingElement).scrollTop += e.getBoundingClientRect().top - 60; });
  await pg.waitForTimeout(300); await shot('detail_next'); await pg.evaluate(() => history.back()); await pg.waitForTimeout(600);
  // 地图：矮视口（带浏览器栏的手机），让底部场次卡露在海报弧线上方；下面补成 844 高，那一段被弧线盖住
  await pg.setViewportSize({ width: 390, height: 636 }); await pg.getByText('地图', { exact: true }).first().click(); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { MAP.lf.setView([-37.811, 144.972], 14, { animate: false }); }); await pg.waitForTimeout(5000); await hide(); await shot('map');
  require('child_process').execFileSync('python3', ['-c', 'import sys;from PIL import Image;p=sys.argv[1];m=Image.open(p);o=Image.new("RGB",(780,1688),(241,245,242));o.paste(m,(0,0));o.save(p,quality=92)', OUT + '/map.webp']);
  console.log('瓦片', tiles);
  await b.close();
})();
