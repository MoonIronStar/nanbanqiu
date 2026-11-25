// 11-25 更新：真实模式只有一个入口「照片」(data-lib)，点开直接弹系统菜单；下面查这个按钮。
// 发布页「拍照」按钮（11-25 真机：点下去 iOS 系统弹出「Photo Library / Take Photo」菜单，并给来源按钮画一块方形灰衬底；
//   按钮是黑底时，黑药丸压在灰块上 = 「按钮闪黑」。系统菜单与高亮 CSS 去不掉，所以：① 按钮不用黑底（黑色只留给唯一主操作「发布」）；
//   ② 点下去输入框失焦时工具栏不能位移（iOS 按点击瞬间的位置画衬底，位移 = 衬底和按钮错位）。
// 查：没选照片时「拍照」按钮浅底深字、相机图标是强调色，不是黑底；输入框聚焦 → 失焦，工具栏纵向位置不变。
// 查不到：iOS 系统菜单本身，须真机（真机清单.md）。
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
  const info = await pg.evaluate(new Function(`const r=${SR},c=r.querySelector('.compose [data-lib]'),cs=getComputedStyle(c),rgb=x=>x.match(/[\\d.]+/g).map(Number),bg=rgb(cs.backgroundColor),a=bg[3]===undefined?1:bg[3],lum=(.2126*bg[0]+.7152*bg[1]+.0722*bg[2])/255,top=r.querySelector('.compose [data-lib]').getBoundingClientRect().top,ta=r.querySelector('[data-ctext]');ta.focus();const t1=r.querySelector('.compose [data-lib]').getBoundingClientRect().top;ta.blur();const t2=r.querySelector('.compose [data-lib]').getBoundingClientRect().top;const bb=c.getBoundingClientRect(),hits=[[.1,.15],[.5,.5],[.9,.85],[.3,.8],[.75,.2]].map(([fx,fy])=>{const e=r.elementFromPoint(bb.left+bb.width*fx,bb.top+bb.height*fy),q=e&&e.getBoundingClientRect();return e?e.tagName+':'+Math.round(q.width)+'x'+Math.round(q.height):'none'});return {bw:Math.round(bb.width),bh:Math.round(bb.height),cols:getComputedStyle(c.querySelector('.tg')).gridTemplateColumns,hits,pri:c.classList.contains('pri'),bg:cs.backgroundColor,lum:a<.5?1:lum,ico:getComputedStyle(c.querySelector('svg')).color,t1,t2}`));
  T('没选照片：「拍照」按钮是 pri 状态', info.pri, info);
  T('没选照片：按钮浅底（不是黑底）', info.lum > 0.85, info);
  T('相机图标用强调色', info.ico === 'rgb(23, 107, 77)', info);
  T('输入框聚焦 → 失焦：工具栏纵向位置不变（点「照片」时不位移）', info.t1 === info.t2, info);
  T('11-25 黑框缩小：按钮表面各处被点中的都是 ≤16px 的小格（iOS 方框 = 被点元素外框），不是整个按钮', info.hits.every(h=>/^I:(\d+)x(\d+)$/.test(h)&&RegExp.$1<=16&&RegExp.$2<=16), info);
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`side_photo_chip: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
