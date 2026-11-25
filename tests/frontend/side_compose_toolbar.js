// 11-25 发布页工具条（#677 v5）：药丸换成安静的图标（对标 Threads / iOS 原生）。
// 查：照片 / 球场按钮没有底色、点按区 ≥ 44pt；没内容只显示图标（文字藏起来），选了球场才显示球场名；球场按钮有无障碍名。
// 查不到：iOS 系统菜单的黑方框大小，须真机（真机清单.md）。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await M.install(pg, { DIR, data: { posts: [], replies: {}, venues: [], profiles: {} } }); await M.signIn(pg);
  const W = ms => pg.waitForTimeout(ms), SR = 'document.querySelector("#sbHost").shadowRoot';
  await pg.click('#tabbar [data-tab="side"]'); await W(1500);
  await pg.evaluate(new Function(`${SR}.querySelector('[data-esay]').click()`)); await W(1200);
  const st = () => pg.evaluate(new Function(`const r=${SR},f=s=>{const c=r.querySelector('.compose '+s),cs=getComputedStyle(c),sp=c.querySelector('span'),bb=c.getBoundingClientRect();return {h:Math.round(bb.height),w:Math.round(bb.width),bg:cs.backgroundColor,sp:sp?getComputedStyle(sp).display:'none',txt:sp?sp.textContent:'',aria:c.getAttribute('aria-label')||''}};return {lib:f('.ctool [data-lib]'),cpl:f('.cwho [data-cpl]')}`));
  let s = await st();
  T('没内容：照片 / 球场按钮没有底色', /rgba\(0, 0, 0, 0\)|transparent/.test(s.lib.bg) && /rgba\(0, 0, 0, 0\)|transparent/.test(s.cpl.bg), s);
  T('点按区 ≥ 44pt', s.lib.h >= 44 && s.lib.w >= 44 && s.cpl.h >= 44 && s.cpl.w >= 44, s);
  T('没内容：照片只显示图标；球场标签挂在名字旁，默认就显示文字', s.lib.sp === 'none' && s.cpl.sp !== 'none' && s.cpl.txt.length > 0, s);
  T('#677 ③：球场标签用标准定位针图标（细线，不是 › ），工具条里不再有球场按钮', await pg.evaluate(new Function(`const r=${SR};return !!r.querySelector('.cwho [data-cpl] svg use[href=\"#pin\"]')&&!/›|>/.test(r.querySelector('.cwho').textContent)&&!r.querySelector('.ctool [data-cpl]')`)));
  T('#677 ③：可见范围是一行灰字「所有人可见」', await pg.evaluate(new Function(`const n=${SR}.querySelector('.compose .cnote');return !!n&&n.textContent.trim()==='所有人可见'`)));
  T('球场按钮有无障碍名、照片按钮有无障碍名', s.cpl.aria === '选择球场' && s.lib.aria === '添加照片', s);
  await pg.evaluate(new Function(`${SR}.querySelector('.compose [data-cpl]').click()`)); await W(400);
  await pg.evaluate(new Function(`const q=${SR}.querySelector('.compose [data-ql]:not([data-ql=none])');if(q)q.click()`)); await W(500);
  s = await st();
  T('选了球场：显示球场名', s.cpl.sp !== 'none' && s.cpl.txt.length > 0, s);
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`side_compose_toolbar: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
