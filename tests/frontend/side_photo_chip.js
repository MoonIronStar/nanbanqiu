// 11-25 真机：iOS 点「照片」会在被点元素上画纯黑方形框（方角）。方案：药丸近黑底、可点区比药丸小（四周留白 ≥4px）→ 黑框落在药丸里，与底色融为一体。查这些尺寸/颜色关系 + 输入框聚焦→失焦工具栏不位移。系统菜单本身须真机。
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
  const info = await pg.evaluate(new Function(`const r=${SR},c=r.querySelector('.compose .chip.phb'),h=c.querySelector('[data-lib]'),cb=c.getBoundingClientRect(),hb=h.getBoundingClientRect(),inset=Math.min(hb.left-cb.left,cb.right-hb.right,hb.top-cb.top,cb.bottom-hb.bottom),cs=getComputedStyle(c),rgb=x=>x.match(/[\\d.]+/g).map(Number),bg=rgb(cs.backgroundColor),a=bg[3]===undefined?1:bg[3],lum=(.2126*bg[0]+.7152*bg[1]+.0722*bg[2])/255,top=r.querySelector('.compose [data-lib]').getBoundingClientRect().top,ta=r.querySelector('[data-ctext]');ta.focus();const t1=r.querySelector('.compose [data-lib]').getBoundingClientRect().top;ta.blur();const t2=r.querySelector('.compose [data-lib]').getBoundingClientRect().top;return {pri:c.classList.contains('pri'),bg:cs.backgroundColor,lum:a<.5?1:lum,inset,hit:getComputedStyle(h).pointerEvents,btnPe:cs.pointerEvents,ico:getComputedStyle(c.querySelector('svg')).color,t1,t2}`));
  T('没选照片：「拍照」按钮是 pri 状态', info.pri, info);
  T('11-25 方案：药丸近黑底，和 iOS 画的纯黑方框同色（黑框落在药丸里看不出来）', info.lum < 0.08, info);
  T('11-25 方案：可点区（iOS 方框 = 被点元素的外框）比药丸小，四周都留 ≥4px，方框方角不会戳出药丸圆角；药丸本身不接点击', info.inset >= 4 && info.hit === 'auto' && info.btnPe === 'none', info);
  T('相机图标用亮柠檬绿', info.ico === 'rgb(198, 234, 61)', info);
  T('输入框聚焦 → 失焦：工具栏纵向位置不变（点「照片」时不位移）', info.t1 === info.t2, info);
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`side_photo_chip: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
