// 场边首页空状态（11-24 用户：没有球局时，上边白框里的「今日推荐」卡和下面的邀请完全重复，去掉；页面布局 / 字体颜色再优化）。
// 查：① 一条都没有（真实模式、已读入）：列表里没有话题卡（.tpc / .itc），只有一张邀请（.sbe），邀请在标题与输入栏之间垂直居中、不压住输入栏；
//    ② 邀请里的文字对比度 ≥ 4.5:1（小标题 / 话题名 / 提问 / 芯片 / 按钮）；③ 计数是 0 时小圆点不闪绿（.quiet，静态灰色）；
//    ④ 有帖子时话题卡照旧在列表里（没有误删）、不是空状态居中布局；⑤ 点「说一句」照常进写页；⑦ 点「发照片」弹系统选图、不出现空相册格子（11-30 正式站缺陷）。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }); return .2126 * r + .7152 * g + .0722 * b };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const empty of [true, false]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    const d = M.fixtureToApi(SB_FIXTURE_JS); if (empty) d.posts = [];
    await M.install(pg, { DIR, data: d }); await M.signIn(pg);
    await pg.evaluate(() => { ME.home_club_ids = [Object.keys(VEN)[0]] });
    await pg.click('#tabbar [data-tab="side"]'); await pg.evaluate(() => { Object.defineProperty(SBV, 'hintAt', { get: () => Date.now() + 1e9, set() { } }) }); await pg.settle(1200);
    const N = empty ? '空' : '有帖子';
    const m = await pg.evaluate(() => { const r = document.querySelector('#sbHost').shadowRoot, l = r.querySelector('[data-s=home]'), e = r.querySelector('.sbe'), hd = r.querySelector('.hd').getBoundingClientRect(), bar = r.querySelector('.bar .box').getBoundingClientRect(), eb = e && e.getBoundingClientRect();
      const col = s => { const x = r.querySelector(s); if (!x) return null; return getComputedStyle(x).color.match(/[\d.]+/g).slice(0, 3).map(Number) }, bg = getComputedStyle(r.host.ownerDocument.body).backgroundColor;
      const bgc = getComputedStyle(r.querySelector('.view.home')).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number);
      return { emp: l.classList.contains('emp'), tpc: r.querySelectorAll('.tpc').length, itc: r.querySelectorAll('.itc').length, sbe: !!e, top: eb && Math.round(eb.top - hd.bottom), bottom: eb && Math.round(bar.top - eb.bottom), bgc,
        cols: { k: col('.sbe .k'), b: col('.sbe b'), p: col('.sbe p'), st: col('.sbe .st'), go: col('.sbe .ebt .go'), ghost: col('.sbe .ebt button:not(.go)') }, quiet: r.querySelector('.hd .sub').classList.contains('quiet'), posts: r.querySelectorAll('[data-s=home] .it:not(.itc)').length } });
    if (empty) {
      T(`${N}：没有话题卡（.tpc / .itc），只有一张邀请`, m.tpc === 0 && m.itc === 0 && m.sbe && m.emp, m);
      T(`${N}：邀请在标题与输入栏之间居中（视觉重心略高于正中：上留白占 30%–50%），没压住输入栏`, m.top > 20 && m.bottom > 20 && m.top / (m.top + m.bottom) >= .3 && m.top / (m.top + m.bottom) <= .5, { top: m.top, bottom: m.bottom });
      const low = Object.entries(m.cols).filter(([k, c]) => c && k !== 'go' && ratio(c, m.bgc) < 4.5).map(([k, c]) => [k, c, ratio(c, m.bgc).toFixed(2)]);
      T(`${N}：邀请里的文字对比度 ≥ 4.5:1`, Object.values(m.cols).every(Boolean) && low.length === 0, { low, cols: m.cols });
      T(`${N}：计数是 0，小圆点不闪绿（.quiet）`, m.quiet);
      // ⑦ 11-30 用户正式站：空状态点「发照片」，写页中间一个 5 格的空预览框、没有图（旧示意图相册 .lib 早已不再内置图片，格子全空）。
      //    真实模式下这个入口必须和写页相机按钮一样：直接弹系统选图，不展开 .lib，写页里也没有 .pkb 空格子。
      const fcP = pg.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null);
      await pg.locator('#sbHost').locator('[data-esay="pic"]').click(); const chooser = await fcP; await pg.settle(700);
      const lb = await pg.evaluate(() => { const r = document.querySelector('#sbHost').shadowRoot; return { compose: !!r.querySelector('.compose [data-ctext]'), lib: r.querySelectorAll('.compose .lib').length, pkb: r.querySelectorAll('.compose .pkb').length } });
      T(`${N}：点「发照片」= 弹系统选图，写页里没有 5 格空相册（.lib / .pkb）`, !!chooser && lb.compose && lb.lib === 0 && lb.pkb === 0, { chooser: !!chooser, lb });
      await pg.evaluate(() => document.querySelector('#sbHost').shadowRoot.querySelector('.compose [data-cx]').click()); await pg.settle(700);
      await pg.evaluate(() => document.querySelector('#sbHost').shadowRoot.querySelector('[data-esay]:not([data-esay="pic"])').click()); await pg.settle(700);
      T(`${N}：点「说一句」进写页`, await pg.evaluate(() => document.querySelector('#sbHost').shadowRoot.querySelector('.compose').getBoundingClientRect().top < 300));
      // ⑥ 11-27 用户真机：一条都没有时发了第一条，上面还停着话题邀请（说一句 / 发照片），应该变成有内容的列表
      await pg.fill('#sbHost >> [data-ctext]', '第一条动态'); await pg.click('#sbHost >> .compose [data-cgo]'); await pg.settle(1500);
      const a = await pg.evaluate(() => { const r = document.querySelector('#sbHost').shadowRoot, l = r.querySelector('[data-s=home]'); return { emp: l.classList.contains('emp'), sbe: r.querySelectorAll('.sbe').length, empty: r.querySelectorAll('[data-s=home] .empty').length, mine: [...r.querySelectorAll('[data-s=home] [data-ln]')].some(n => /第一条动态/.test(n.textContent)) } });
      T(`${N}：发出第一条后，空状态邀请消失、列表居中样式去掉、新动态在列表里`, !a.emp && a.sbe === 0 && a.empty === 0 && a.mine, a);
    } else {
      T(`${N}：话题卡照旧在列表里、不是空状态布局`, m.itc === 1 && m.tpc >= 1 && !m.emp && !m.sbe && m.posts >= 2, m);
      T(`${N}：有帖子时计数小圆点照常（不是 .quiet）`, !m.quiet, m);
    }
    T(`${N}：无脚本错误`, errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`side_empty: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
