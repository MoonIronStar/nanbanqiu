// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 定位只问一次（11-03）：选过位置存本机，下次启动（含 iPhone 桌面 App）不再弹「允许使用位置」、不自动调定位；
// Club 列表按拼音字母排序、不按距离。起因：每次从桌面打开都要求允许定位。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  for (const [name, file] of [['pwa', '南伴球_PWA.html'], ['web', '南伴球_Web.html']]) {
    const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
    const ctx = await b.newContext({ viewport: name === 'pwa' ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: name === 'pwa', isMobile: name === 'pwa' });
    await ctx.addInitScript(() => { window.__geo = 0; try { Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition() { window.__geo++ } }, configurable: true }) } catch (e) {} });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, file)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const wait = ms => pg.waitForTimeout(ms);
    await pg.goto('https://nanbanqiu.test/'); await wait(900);
    T(name + ' 首次：没存过位置，会询问一次', await pg.evaluate(() => (!!document.querySelector('#sheet.show') || !!document.querySelector('.locprompt'))));
    await pg.evaluate(() => setLoc(-37.845, 145.01, 'Malvern', 'manual')); await wait(200);
    T(name + ' 选过位置后写入本机', await pg.evaluate(() => { try { return JSON.parse(localStorage.getItem('nbq_loc')).label === 'Malvern' } catch (e) { return false } }));
    await pg.reload(); await wait(1900);
    const s = await pg.evaluate(() => ({ asked: LOC.asked, label: LOC.label, geo: window.__geo, sheet: !!document.querySelector('#sheet.show'), prompt: !!document.querySelector('.locprompt') }));
    T(name + ' 重开：位置还在、不再询问', s.asked === true && s.label === 'Malvern', s);
    T(name + ' 重开：没有弹位置弹层 / 提示条', !s.sheet && !s.prompt, s);
    T(name + ' 重开：没有自动调用定位', s.geo === 0, s);
    const names = await pg.evaluate(() => { CL = []; const d = document.createElement('div'); d.innerHTML = clubRows(); return [...d.querySelectorAll('.cp .v b')].map(e => e.textContent) });
    const sorted = [...names].sort(new Intl.Collator(['zh-Hans-u-co-pinyin', 'en'], { sensitivity: 'base', numeric: true }).compare);
    T(name + ' Club 列表有内容且按字母排序', names.length > 3 && JSON.stringify(names) === JSON.stringify(sorted), names.slice(0, 5));
    const km = await pg.evaluate(() => { const d = document.createElement('div'); d.innerHTML = clubRows(); return /\bkm\b/.test(d.textContent) });
    T(name + ' Club 列表不显示距离', !km);
    T(name + ' 无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  // 12-04（所有者真机）：没问过位置时发布球局，发布成功切回首页，定位卡闪一下又被分享卡盖掉，还把这次询问机会记成「已问过」
  {
    const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
    const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(1500);
    await pg.evaluate(() => { setWho('jason', true); closeSheet(); LOC.asked = false; NBQ_SYS_ASKED = false; openCreate() });   // NBQ_SYS_ASKED 也清掉：不然 N4 本来就不弹，下面「定位卡没出现」证明不了 quiet 生效 await pg.waitForTimeout(600);
    await pg.evaluate(() => {
      window.__locShown = false; const sh = document.querySelector('#sheet');
      new MutationObserver(() => { if (sh.querySelector('[data-a="locAllow"]')) window.__locShown = true }).observe(sh, { subtree: true, childList: true });
      NG.venue_id = NG.venue_id || Object.keys(VEN)[0]; NG.o = 2; document.querySelector('[data-ng="publish"]').click();
    });
    await pg.waitForTimeout(1500);
    const r = await pg.evaluate(() => ({ locShown: window.__locShown, asked: LOC.asked, share: /分享球局/.test(document.querySelector('#sheet.show')?.innerText || '') }));
    T('pwa 发布后：分享卡照常出现', r.share, r);
    T('pwa 发布后：定位卡一次都没出现过', !r.locShown, r);
    T('pwa 发布后：没有记成「已问过位置」', r.asked === false, r);
    // NBQ_SYS_ASKED=false：N4（一次打开最多自动弹 1 个系统权限引导）12-13 起默认开，这一页刚打开时已弹过定位；这里模拟下一次打开再回首页
    await pg.evaluate(() => { NBQ_SYS_ASKED = false; closeSheet(); closeDetail(); go('me'); go('disc') }); await pg.waitForTimeout(700);
    T('pwa 之后正常回首页：照常询问位置', await pg.evaluate(() => !!document.querySelector('#sheet.show [data-a="locAllow"]')));
    T('pwa 发布后：无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  console.log(`loc_persist: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
