// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 网页版两处版面（11-26 所有者点名）：
//   ① 首页引导条整宽：外层是纵向 flex，容器靠 margin:auto 会被压成内容宽度，引导条变成居中一小块（此测试锁住：宽度 = 页面内容区宽度）
//   ② 「我的球局」未登录：登录卡水平居中、垂直偏上（中心在可视区上半部），示例列表和淡出层位置不动（仍贴中栏左侧、宽 ≤ 780）
//   ③ 登录弹窗头部用线条图标（.auth-ic），不再放网站 logo
// 三种宽度各走一遍：宽屏 1360 / 中屏 1100（左栏 260）/ 窄屏 800（单栏，左栏叠在上面）
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({}); const errs = [];
  const HTML = fs.readFileSync(path.join(DIR, '南伴球_Web.html'));
  for (const [w, h] of [[1360, 860], [1100, 800], [800, 700]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_intro', '1') } catch (_) { } });
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await p.goto('https://nanbanqiu.test/'); await p.settle(900);
    const tag = `${w}px：`;
    // ①
    const ib = await p.evaluate(() => { const e = document.querySelector('#nbqIntro .ni-box'), hst = document.getElementById('introHost'); if (!e || !hst) return null; const a = e.getBoundingClientRect(), c = hst.getBoundingClientRect(); return { bw: a.width, hw: c.width, vw: innerWidth } });
    T(tag + '引导条存在', !!ib, ib);
    if (ib) T(tag + '引导条撑满页面内容区（容器 = 视口或 1600，引导条 = 容器减两侧 20px；不被压成内容宽度）', Math.abs(ib.hw - Math.min(ib.vw, 1600)) <= 1 && ib.bw >= ib.hw - 41, ib);
    // ③ + ②
    await p.click('[data-tab="mine"]'); await p.settle(600);
    const g = await p.evaluate(() => { const c = document.querySelector('.pv-card'), pv = document.querySelector('.pv'), cc = document.getElementById('colC'); if (!c || !pv) return null; const a = c.getBoundingClientRect(), v = pv.getBoundingClientRect(), k = cc.getBoundingClientRect(); return { cx: a.left + a.width / 2, cy: a.top + a.height / 2, pvL: v.left, pvW: v.width, ccL: k.left, vw: innerWidth, vh: innerHeight, nav: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav')) || 0 } });
    T(tag + '未登录卡片存在', !!g, g);
    if (g) {
      T(tag + '登录卡水平居中（±2px）', Math.abs(g.cx - g.vw / 2) <= 2, g);
      T(tag + '登录卡垂直在视口内（不被导航盖住、不出屏）', g.cy > g.nav && g.cy < g.vh, g);
      T(tag + '登录卡垂直偏上（中心不低于可视区中线）', g.cy <= g.nav + (g.vh - g.nav) / 2, g);
      T(tag + '示例列表仍贴中栏左侧、宽 ≤ 780（没被居中）', Math.abs(g.pvL - g.ccL) <= 1 && g.pvW <= 780.5, g);
    }
    // ③ 登录弹窗图标
    await p.click('.pv-card [data-a="login"]'); await p.settle(400);
    const m = await p.evaluate(() => ({ ic: !!document.querySelector('.m-b .auth-ic svg use[href="#i-phone"]'), logo: !!document.querySelector('.m-b use[href="#logo"]') }));
    T(tag + '登录弹窗用线条图标、不放网站 logo', m.ic && !m.logo, m);
    await ctx.close();
  }
  T('没有页面报错', errs.length === 0, errs);
  console.log(`web_login_layout: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
