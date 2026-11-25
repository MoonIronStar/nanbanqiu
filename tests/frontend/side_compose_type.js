// 11-25 发布页字体与点按（#677 ④）：正文 17/400 行高 1.4（和占位文字同大，打第一个字不跳）、取消 17 且点按区 ≥ 44pt、发布 15/600；
// 按下有 120ms 反馈（取消变淡、发布微缩）。查不到：手指按下时的手感，须真机。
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
  const s = await pg.evaluate(new Function(`const r=${SR},g=x=>{const e=r.querySelector(x),c=getComputedStyle(e),b=e.getBoundingClientRect();return {fs:c.fontSize,fw:c.fontWeight,lh:c.lineHeight,h:Math.round(b.height)}};return {t:g('.compose [data-ctext]'),x:g('.compose [data-cx]'),go:g('.compose [data-cgo]'),ph:getComputedStyle(r.querySelector('.compose [data-ctext]'),'::placeholder').fontSize}`));
  T('正文 17px / 400，行高 1.4（23.8px）', s.t.fs === '17px' && s.t.fw === '400' && Math.abs(parseFloat(s.t.lh) - 23.8) < 0.5, s.t);
  T('占位文字和正文同大（打第一个字不跳）', s.ph === s.t.fs, s);
  T('取消 17px，点按区 ≥ 44pt', s.x.fs === '17px' && s.x.h >= 44, s.x);
  T('发布 15px / 600', s.go.fs === '15px' && s.go.fw === '600', s.go);
  const css = await pg.evaluate(new Function(`return [...${SR}.querySelectorAll('style')].map(s=>s.textContent).join('')`));
  T('按下有反馈：取消变淡、发布微缩，时长 120ms', /\.cmp-top \[data-cx\]:active\{opacity:\.5\}/.test(css) && /\.cmp-top \.go:active\{transform:scale\(\.96\);transition:transform \.12s\}/.test(css));
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`side_compose_type: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
