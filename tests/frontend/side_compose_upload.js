// （点发布要用真点击：element.click() 里再 click() 同一个按钮会被浏览器忽略，过不了登录闸门）
// 11-25 发布页上传状态（#677 ④b）：失败 = 卡片角上红点 + 「N 张未上传 · 重试」，发布按钮文字不变；
// 点「发布」时还在传 = 排队「发布中，传完自动发」，按钮不灰，传完自动发出；传失败则取消排队、留在发布页。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const { S } = await M.install(pg, { DIR, data: { posts: [], replies: {}, venues: [], profiles: {} } }); await M.signIn(pg);
  const W = ms => pg.waitForTimeout(ms), SR = 'document.querySelector("#sbHost").shadowRoot';
  const Q = (sel, js) => pg.evaluate(`(()=>{const r=${SR}.querySelector(${JSON.stringify(sel)});return r?(${js}):null})()`);
  const jpg = Buffer.from(await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#c60'; g.fillRect(0, 0, 600, 400); return c.toDataURL('image/jpeg', .9).split(',')[1] }), 'base64');
  await pg.evaluate(() => { window.NBQ_SB_PHOTO_POST = true });
  await pg.click('#tabbar [data-tab="side"]'); await W(1500);
  // 发完第一条后空状态邀请（[data-esay]）会消失（11-27 修），之后从输入栏的相机进发布页
  const open = async () => { await pg.evaluate(new Function(`${SR}.querySelector('[data-esay],[data-cam]').click()`)); await W(1000) };
  await open();
  // ① 上传失败：红点 + 一行重试，发布按钮仍是「发布」
  S.putFail = true; await pg.setInputFiles('#sbHost >> [data-cfile]', [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpg }]); await W(4500);
  T('失败：卡片上有红点（没有黑条、没有卡内「重试」按钮）', await Q('.compose', "!!r.querySelector('.ph1 .phst.bad') && !r.querySelector('.ph1 button[data-pr]') && !r.querySelector('.ph1 .phst:not(.bad)')"));
  T('失败：照片行下有「1 张未上传 · 重试」', await Q('.compose', "(r.querySelector('.phfw [data-prall]')||{}).textContent==='1 张未上传 · 重试'"), await Q('.compose', "r.querySelector('.phfw').innerHTML"));
  T('失败：发布按钮文字仍是「发布」、不灰', await Q('.compose', "r.querySelector('[data-cgo]').textContent==='发布' && !r.querySelector('[data-cgo]').classList.contains('dis')"));
  // ② 重试成功：红点和那一行都消失
  S.putFail = false; await pg.evaluate(new Function(`${SR}.querySelector('[data-prall]').click()`)); await W(2500);
  T('重试成功：红点和重试行消失', await Q('.compose', "!r.querySelector('.phst') && !r.querySelector('[data-prall]')"));
  // ③ 点发布时还在传：排队，按钮不灰，传完自动发
  await pg.fill('#sbHost >> [data-ctext]', '排队测试');
  S.putDelay = 1500; await pg.setInputFiles('#sbHost >> [data-cfile]', [{ name: 'b.jpg', mimeType: 'image/jpeg', buffer: jpg }]); await W(800);
  const posts0 = (S.log || []).filter(x => x === 'POST /api/sideline/posts').length;
  await pg.click('#sbHost >> .compose [data-cgo]'); await W(200);
  T('排队：按钮写「发布中，传完自动发」且不灰，还没发出', await Q('.compose', "r.querySelector('[data-cgo]').textContent==='发布中，传完自动发' && !r.querySelector('[data-cgo]').classList.contains('dis')") && (S.log || []).filter(x => x === 'POST /api/sideline/posts').length === posts0, [S.log]);
  for (let i = 0; i < 30 && (S.log || []).filter(x => x === 'POST /api/sideline/posts').length === posts0; i++) await W(500); await W(800);
  T('排队：传完自动发出（发布页关闭、发了一条）', (await pg.evaluate(new Function(`return !${SR}.querySelector('.compose.on, .compose[style*="block"]')||!${SR}.querySelector('.compose [data-cgo]')`))) && (S.log || []).filter(x => x === 'POST /api/sideline/posts').length === posts0 + 1, [S.log.filter(x => !x.startsWith('PUT')), await Q('.compose','r.querySelector("[data-cgo]").textContent+"|"+r.querySelector("[data-ctext]").value'), await pg.evaluate(`(()=>{const t=${SR}.querySelector('.toast');return t&&t.textContent})()`)]);
  // ④ 排队中传失败：取消排队，留在发布页，按钮回「发布」
  S.putDelay = 800; S.putFail = true; await open();
  await pg.fill('#sbHost >> [data-ctext]', '失败测试');
  await pg.setInputFiles('#sbHost >> [data-cfile]', [{ name: 'c.jpg', mimeType: 'image/jpeg', buffer: jpg }]); await W(500);
  const posts1 = (S.log || []).filter(x => x === 'POST /api/sideline/posts').length;
  await pg.click('#sbHost >> .compose [data-cgo]'); await W(6000);
  T('排队中传失败：没发出，按钮回「发布」，红点 + 重试行出现', (S.log || []).filter(x => x === 'POST /api/sideline/posts').length === posts1 && await Q('.compose', "r.querySelector('[data-cgo]').textContent==='发布' && !!r.querySelector('.phst.bad') && !!r.querySelector('[data-prall]')"), [await Q('.compose', "r.querySelector('[data-cgo]').textContent")]);
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`side_compose_upload: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
