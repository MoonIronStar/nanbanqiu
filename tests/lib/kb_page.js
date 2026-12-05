// 键盘类浏览器测试的公共起手式（Issue #951）：手机宽度 + iOS 键盘替身 + 打开「我的球拍」添加弹层（输入框 #rkQ）。
const fs = require('fs'); const path = require('path'); const { iosKbInit } = require('./ios_kb_model.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
const OPEN = `Object.assign(RK,{i:0,mode:'add',brand:null,ser:null,q:'',other:'',view:'brand',touched:false,keepNick:null,curKey:null});rkRender()`;
// b = chromium；model = 替身参数；query = 网址后缀（如 '?dbg&kbmode=native'）；ctx 可复用同一个（测持久化时要跨页面保留 localStorage）
async function openKbPage(b, model, query, ctx0) {
  const ctx = ctx0 || await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); if (!ctx0) await ctx.addInitScript(iosKbInit(model));
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  await pg.goto('https://nanbanqiu.test/' + (query || '?dbg')); await pg.waitForTimeout(700);
  return { ctx, pg, errs, E: f => pg.evaluate(f), W: ms => pg.waitForTimeout(ms), open: async () => { await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500); await pg.evaluate(j => (0, eval)(j), OPEN); await pg.waitForTimeout(500) } };
}
module.exports = { openKbPage };
