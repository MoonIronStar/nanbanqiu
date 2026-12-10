// #1223 第 2 步：手帐「写一条」弹层里，键盘弹出后正在填的框必须整个看得见。
// 走真实路径：像 iOS Safari 那样只缩小可视视口（布局高度不变）→ 0285 视口守卫自己加 .kb 与 --vvh。
// 不能用 setViewportSize 缩高：高小于宽会触发 orientationchange，守卫把基准清零。聚焦用 preventScroll（不让无头浏览器代劳滚动，iOS 弹层里它不可靠）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const PLAY = ['#szPlace', '#szDur', '#szPartner', '#szOpp', '#szScore', '.sz-sh .sz-ci'], LESSON = ['#szCoach', '#szFee', '#szPlace', '#szDur', '#szPts'];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 699 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { localStorage.setItem('nbq_ff_growth', '1'); Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => window.__kbh || innerHeight }) });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://nanbanqiu.test/**', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }) : r.fulfill({ status: 404, body: '' }));
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(700);
  await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(400);
  const kbd = h => pg.evaluate(h => { window.__kbh = h; visualViewport.dispatchEvent(new Event('resize')) }, h);   // 0 = 键盘收起
  for (const [full, vis] of [[699, 369], [699, 323], [560, 300], [844, 460]]) {
    for (const [kind, sels] of [['play', PLAY], ['lesson', LESSON]]) for (const sel of sels) for (const from of ['顶', '底', '贴下沿']) {
      await kbd(0); await pg.setViewportSize({ width: 390, height: full });
      const ok = await pg.evaluate(async ([kind, sel, from]) => {
        try { document.activeElement.blur() } catch (_) { } closeSheet(); await new Promise(r => setTimeout(r, 120));
        SZ.nd = {}; SZ.last = kind; szOpenSheet(null); await new Promise(r => setTimeout(r, 320));
        if (kind === 'play') document.querySelector('.sz-sh [data-zc="double"]').click();
        const el = document.querySelector(sel), sh = document.querySelector('#sheet'); if (!el) return false;
        if (from === '底') sh.scrollTop = 1e5; else if (from === '贴下沿') sh.scrollTop += el.getBoundingClientRect().bottom - sh.getBoundingClientRect().bottom; else sh.scrollTop = 0;
        el.focus({ preventScroll: true }); return true }, [kind, sel, from]);
      await kbd(vis); await pg.waitForTimeout(260);
      const r = await pg.evaluate(([sel, vis]) => { const el = document.querySelector(sel); if (!el) return null; const c = el.getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect(),
        hit = document.elementFromPoint(c.left + 4, c.top + 4), low = document.elementFromPoint(c.left + 4, c.bottom - 4);
        return { top: Math.round(c.top), bottom: Math.round(c.bottom), sheet: [Math.round(s.top), Math.round(s.bottom)], vis, kb: document.querySelector('.device').classList.contains('kb'), focus: document.activeElement === el,
          seen: c.top >= s.top - 1 && c.bottom <= Math.min(s.bottom, vis) + 1 && hit === el && low === el } }, [sel, vis]);
      T(`${full}→${vis} ${kind} ${sel} 从${from}：键盘弹出后整个看得见`, ok && r && r.kb && r.focus && r.seen, r);
    }
  }
  // 键盘已经开着时换到另一个框（不再有高度变化）也要露出来
  await kbd(0); await pg.setViewportSize({ width: 390, height: 699 });
  await pg.evaluate(async () => { try { document.activeElement.blur() } catch (_) { } closeSheet(); await new Promise(r => setTimeout(r, 120)); SZ.nd = {}; SZ.last = 'play'; szOpenSheet(null); await new Promise(r => setTimeout(r, 320)); document.querySelector('#szPlace').focus({ preventScroll: true }) });
  await kbd(369); await pg.waitForTimeout(260);
  const sw = await pg.evaluate(async () => { const el = document.querySelector('#szDur'); el.focus({ preventScroll: true }); await new Promise(r => setTimeout(r, 120)); const c = el.getBoundingClientRect(); return { b: Math.round(c.bottom), seen: document.elementFromPoint(c.left + 4, c.bottom - 4) === el } });
  T('键盘开着时换框：新框看得见', sw.seen, sw);
  // 收起键盘后「记下」回到吸底
  await pg.evaluate(() => document.activeElement.blur()); await kbd(0); await pg.waitForTimeout(300);
  T('键盘收起后「记下」重新吸底', await pg.evaluate(() => getComputedStyle(document.querySelector('.sz-sh .sz-act')).position === 'sticky'));
  T('页面没有报错', !errs.length, errs);
  console.log(`growth_kb: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
