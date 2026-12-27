// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 保存图片 imgSave（两端共用）：能系统分享就分享（iOS 存相册）；不能 / 被拒就弹大图长按保存；用户取消不弹；不再用 <a download> 跳走页面。
//   文案：小红书复制内容不带球局链接；普通分享文案仍带链接
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const run = (mode) => pg.evaluate(async mode => {
      document.getElementById('imgSaveBox')?.remove(); window.__shared = null; let dl = 0; const oc = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) dl++; return oc.call(this) };
      if (mode === 'none') { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }) }
      else { Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
        Object.defineProperty(navigator, 'share', { value: d => { window.__shared = d; return mode === 'ok' ? Promise.resolve() : Promise.reject(Object.assign(new Error('x'), { name: mode })) }, configurable: true }) }
      imgSave(new Blob(['x'], { type: 'image/png' }), 'a.png'); await new Promise(r => setTimeout(r, 200)); HTMLAnchorElement.prototype.click = oc;
      return { box: !!document.getElementById('imgSaveBox'), img: !!document.querySelector('#imgSaveBox img'), shared: window.__shared && window.__shared.files && window.__shared.files[0].name, dl } }, mode);
    let r = await run('ok'); T(`${f} 能分享：走系统分享带图片文件，不弹大图，不触发下载`, r.shared === 'a.png' && !r.box && r.dl === 0, r);
    r = await run('AbortError'); T(`${f} 用户取消分享：不弹大图`, !r.box, r);
    r = await run('NotAllowedError'); T(`${f} 分享被拒（点太久）：弹出大图，可长按保存`, r.box && r.img && r.dl === 0, r);
    r = await run('none'); T(`${f} 不支持分享：弹出大图，不触发下载`, r.box && r.img && r.dl === 0, r);
    await pg.click('#imgSaveBox button'); T(`${f} 关闭后大图消失`, await pg.$('#imgSaveBox') === null);
    // 提示文案（#206）：触屏说「长按」，电脑说「右键」，桌面不能出现「长按」
    const tip = coarse => pg.evaluate(coarse => { document.getElementById('imgSaveBox')?.remove(); const mm = window.matchMedia; window.matchMedia = q => /pointer:\s*coarse/.test(q) ? { matches: coarse, media: q } : mm.call(window, q);
      Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); imgSave(new Blob(['x'], { type: 'image/png' }), 'a.png'); const t = document.querySelector('#imgSaveBox p').textContent; document.getElementById('imgSaveBox').remove(); window.matchMedia = mm; return t }, coarse);
    let tp = await tip(false); T(`${f} 电脑（非触屏）：提示「右键…另存为」，不出现「长按」`, /右键/.test(tp) && !/长按/.test(tp), tp);
    tp = await tip(true); T(`${f} 触屏：提示「长按…存储到相册」`, /长按/.test(tp) && !/右键/.test(tp), tp);
    const x = await pg.evaluate(() => xhsText(api.get(GAMES.find(g => g.share_code).id)));
    T(`${f} 小红书文案不含球局链接`, !/(https?:\/\/|www\.|nanbanqiu\.app|\/g\/)/i.test(x), x);
    const otherText = await pg.evaluate(() => shareText(api.get(GAMES.find(g => g.share_code).id)));
    T(`${f} 非小红书分享文案仍保留球局链接`, /https:\/\/nanbanqiu\.app\/g\/\w+\?s=text/.test(otherText), otherText);
    if (!W) {   // 手机端小红书一键：点一下 = 复制文案 + 系统分享带图；面板里只有这一个按钮
      const y = await pg.evaluate(async () => {
        const cv = document.createElement('canvas'); window.html2canvas = (el, o) => { const r = el.getBoundingClientRect(); cv.width = Math.ceil(r.width * o.scale); cv.height = Math.ceil(r.height * o.scale); return Promise.resolve(cv) };
        window.__clip = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__clip = t; return Promise.resolve() } }, configurable: true });
        window.__shared = null; Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true }); Object.defineProperty(navigator, 'share', { value: d => { window.__shared = d; return Promise.resolve() }, configurable: true });
        openPoster(GAMES.find(g => g.share_code).id); for (let i = 0; i < 60 && (document.querySelector('[data-nbqs="go"]') || {}).disabled !== false; i++) await new Promise(r => setTimeout(r, 100));   // 图生成好，主按钮才放开
        const btns = [...document.querySelectorAll('[data-nbqs="go"]')], n = document.querySelectorAll('.xhs-steps').length; btns[0].click(); for (let i = 0; i < 60 && !window.__shared; i++) await new Promise(r => setTimeout(r, 100));   // 等分享被调用（最多 6 秒）
        return { btns: btns.length, steps: n, clip: window.__clip, file: window.__shared && window.__shared.files && window.__shared.files[0].type, text: window.__shared && window.__shared.text } });
      T(`${f} 小红书一键：只有一个按钮，没有三步`, y.btns === 1 && y.steps === 0, y);
      T(`${f} 小红书一键：文案已复制且无球局链接，系统分享带图片`, !/(https?:\/\/|www\.|nanbanqiu\.app|\/g\/)/i.test(y.clip || '') && y.file === 'image/png', y);
    }
    T(`${f} 无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`img_save: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
