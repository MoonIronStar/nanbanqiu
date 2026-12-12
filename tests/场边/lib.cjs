// T2：设计稿 v35 的 146 项场边测试，改测正式页面。
// 设计稿里每台手机是 #d0…#d5、电脑版是 #desk；正式页面里场边 App 放在 #sbHost 的 Shadow DOM 里（一个实例）。
// 做法：页面里加一层转接，document.querySelector('#d3 …') / ('#desk …') 指到那个实例，document.activeElement 穿过 Shadow DOM；
// 这样测试的断言原样保留（= 同样的行为要求），只换「测哪个页面」。Playwright 自己的选择器穿 Shadow DOM，用 PS。
const { chromium } = require('playwright');
const path = require('path');
const { SB_FIXTURE_JS } = require('../lib/side_fixture.js');
const ROOT = path.resolve(__dirname, '..', '..');
const FILES = { pwa: ROOT + '/南伴球_PWA.html', web: ROOT + '/南伴球_Web.html' };
let pass = 0, fail = 0; const fails = [];
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ✓', m, extra) } else { fail++; fails.push(m + ' ' + extra); console.log('  ✗', m, extra) } };
const SHIM = () => {
  const dev = () => { const h = document.getElementById('sbHost'), r = h && h.shadowRoot; return r && (r.querySelector('.dev') || r.querySelector('.wb>div')) };
  const RE = /^#(?:d\d|desk)(?![\w-])\s*(.*)$/;
  const q = Document.prototype.querySelector, qa = Document.prototype.querySelectorAll;
  Document.prototype.querySelector = function (s) { if (this === document && typeof s === 'string') { const m = RE.exec(s); if (m) { const d = dev(); if (!d) return null; return m[1] ? d.querySelector(m[1]) : d } } return q.call(this, s) };
  Document.prototype.querySelectorAll = function (s) { if (this === document && typeof s === 'string') { const m = RE.exec(s); if (m) { const d = dev(); if (!d) return []; return m[1] ? d.querySelectorAll(m[1]) : [d] } } return qa.call(this, s) };
  // el.click() 在点击还没处理完时再 click 同一个元素会被浏览器忽略；正式页面的登录拦截（sbGate → again）正好这样重放，所以用真实的点击事件代替
  HTMLElement.prototype.click = function () { this.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window })) };
  const ae = Object.getOwnPropertyDescriptor(Document.prototype, 'activeElement');
  Object.defineProperty(Document.prototype, 'activeElement', { get() { let a = ae.get.call(this); while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a } });
};
// opt.live：要看新动态冒出来（t1）。opt.real：真实模式（#369 D2c-2h，迁完的测试用；没迁的还走下面的演示夹具）。
// kind：'pwa'（手机端，390×844）或 'web'（网页端，1440×1000）。打开后已登录（Jason）并进入场边，新动态节奏调快。
async function open(kind = 'pwa', opt = {}) {
  if (opt.real) return openReal(kind, opt);
  const web = kind === 'web';
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: web ? { width: 1440, height: 1000 } : { width: 390, height: 844 } });
  await ctx.addInitScript(SB_FIXTURE_JS); await ctx.addInitScript(SHIM); await ctx.addInitScript(() => { window.AN_LOG = [] });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/TUNNEL|ERR_TUNNEL|net::|Failed to load resource/.test(m.text())) errs.push(m.text()) });
  await pg.goto('file://' + FILES[kind]);
  await pg.waitForFunction(() => document.querySelector('#sheet.show,#mbg.show'), null, { timeout: 8000, polling: 50 }).catch(() => { });   // 有意吞超时：位置询问没弹出也照常往下关
  await pg.evaluate(() => { LOC.asked = true; if (typeof closeSheet === 'function' && document.querySelector('#sheet.show')) closeSheet(); if (typeof closeModal === 'function') closeModal(); setWho('jason', true) });
  if (web) await pg.evaluate(() => sbGo()); else await pg.click('#tabbar [data-tab="side"]');
  await pg.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && r.querySelectorAll('[data-s="home"] .ln').length > 5 }, null, { timeout: 15000, polling: 50 });
  await pg.evaluate(o => { SBV.every = o.live ? 2000 : 1e9 }, opt);   // 默认不再冒新动态（设计稿里这几台手机也是静止的，位置和数字才测得准）；live = 测新动态，节奏调快（原来 5.2 秒一条）
  if (!opt.live) await W(2500);   // 等已经排好的那一次过去
  if (!web) await pg.evaluate(() => SBV.api.setHome('Kooyong,Glen Iris'));   // 设计稿默认的「我的球场」；正式页面按账号来，这里直接给
  return { b, pg, errs, PS: web ? '#sbHost .wb>div' : '#sbHost .dev' };
}
// 真实模式（nanbanqiu.app + 假接口 tests/lib/side_net_mock.js）：同一份夹具转成 feed 形状，走真实登录流程（Sam），数据从接口读。
//   夹具照片转成接口的「ok」照片（假图片地址，phMock 回一张小 JPEG），这样首页照片卡（.ln.pc）、详情大图、看大图都有。
//   返回多一个 MS = 假服务器状态（MS.log 写请求、MS.posts …）。真实模式首页没有相机（.real [data-cam]{display:none}），写页从输入框 / 发送箭头进。
async function openReal(kind, opt) {
  const web = kind === 'web', M = require('../lib/side_net_mock.js'), T0 = Date.now();   // 页面时钟从 M.NOW 起走（preload），新动态的发布时间按同一个钟算
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext(web ? { viewport: { width: 1440, height: 1000 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });   // 手机端要 isMobile + hasTouch，否则登不上（side_net_mock 头部 ①）
  await ctx.addInitScript(SHIM); await ctx.addInitScript(() => { window.AN_LOG = [] });
  const tmp = await ctx.newPage(), jpg = Buffer.from(await tmp.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#c60'; g.fillRect(0, 0, 600, 400); return c.toDataURL('image/jpeg', .9).split(',')[1] }), 'base64'); await tmp.close();
  const data = M.fixtureToApi(SB_FIXTURE_JS);
  data.posts.forEach(x => { x.photos = x.photos.map((q, k) => ({ idx: k, w: q.w, h: q.h, state: 'ok', t: `/api/sideline/photo/fx/${q.key}-t?x=1`, url: `/api/sideline/photo/fx/${q.key}-f?x=1`, b: '' })) });
  // 别人的新动态（opt.live）：演示是 INCOMING 定时插一条；真实模式 = 每读一次 feed 多一条（按 INCOMING 的顺序，只取帖子，网球 / 回复事件真实模式走数字），
  //   页面里按 SBV.every 把 SBV.lastPoll 清零，App 自己 3 秒一拍的轮询就去读（SBV.every 的用法和演示一样：300 快、5600 慢、1e9 停）
  const vid = n => { let v = data.venues.find(q => q.name === n); if (!v) data.venues.push(v = { ...data.venues[0], id: M.U('5').slice(0, 24) + String(data.venues.length + 1).padStart(12, '0'), name: n, short_name: n, suburb: n }); return v.id };
  const INC = new Function('window', SB_FIXTURE_JS + ';return window.NBQ_SB_FIXTURE.incoming')({}).filter(e => !e.ball && !e.reply);
  INC.forEach(e => { if (e.w) e.vid = vid(e.w) });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/TUNNEL|ERR_TUNNEL|net::|Failed to load resource/.test(m.text())) errs.push(m.text()) });
  const { S: MS } = await M.install(pg, { DIR: ROOT, html: web ? '南伴球_Web.html' : undefined, data }); MS.phMock = true; MS.jpg = jpg; MS.qi = 0; MS.inc = INC;
  MS.onFeed = S => { if (!S.live) return; const e = INC[S.qi++ % INC.length], n = 900 + S.qi, ph = e.pic ? [{ idx: 0, w: e.pic.w, h: e.pic.h, state: 'ok', t: `/api/sideline/photo/fx/in${n}-t?x=1`, url: `/api/sideline/photo/fx/in${n}-f?x=1`, b: '' }] : [];
    S.posts = [{ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, user_id: M.U('b'), city: 'melb', body: e.x, topic_id: e.topic || null, floor: e.topic ? 40 + S.qi : 0, venue_id: e.vid || null, photo_count: ph.length, photos: ph, tone: e.tone || '', replies_open: true, publish_at: new Date(M.NOW + Date.now() - T0).toISOString(), balls: 0, replies: 0, mine: false, my_ball: false }, ...S.posts] };
  if (web) await signInWeb(pg, M); else await M.signIn(pg);
  await pg.evaluate(ids => { ME.home_club_ids = ids }, MS.venues.filter(v => ['Kooyong', 'Glen Iris'].includes(v.name)).map(v => v.id));   // 设计稿默认的「我的球场」：真实模式来自账号的常驻球场
  if (web) await pg.evaluate(() => sbGo()); else await pg.click('#tabbar [data-tab="side"]');
  await pg.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && SBA.on() && SBV.api.real() && r.querySelectorAll('[data-s="home"] .ln').length > 5 }, null, { timeout: 15000, polling: 50 });
  if (!web) await pg.evaluate(() => SBV.api.setHome('Kooyong,Glen Iris'));
  await pg.evaluate(o => { SBV.every = o.live ? 2000 : 1e9; setInterval(() => { if (SBV && SBV.every < 1e8 && Date.now() - (SBV.lastPoll || 0) >= SBV.every) SBV.lastPoll = 0 }, 100) }, opt); MS.live = !!opt.live;
  return { b, pg, errs, MS, PS: web ? '#sbHost .wb>div' : '#sbHost .dev' };
}
// 网页端登录：同 M.signIn（假手机号 + 假验证码），只是它最后一步关手机端的定位底单（closeSheet），网页端没有这个函数——登上之后才会撞到，接住这一处，换成关网页端的弹层
async function signInWeb(pg, M) {
  try { await M.signIn(pg) } catch (e) { if (!/closeSheet is not defined/.test(e.message)) throw e }
  await pg.waitForFunction(() => ME && ME.name === 'Sam', null, { timeout: 5000 }); await pg.evaluate(() => { LOC.asked = true; if (typeof closeModal === 'function') closeModal() }); await pg.settle(300);
}
// 设计稿里把某台手机变成干净的首页（关掉发布页、详情等）；正式页面只有一个实例：关发布页，等动画结束
const lab = async (pg, i) => pg.evaluate(async () => { const el = document.querySelector('#d0'); const cx = el.querySelector('[data-cx]'); if (el.classList.contains('composing') && cx) cx.click(); await new Promise(r => setTimeout(r, 700)); return el.className });
const W = ms => new Promise(r => setTimeout(r, ms));
const done = async (b, errs, name) => { ok(errs.length === 0, name + '：没有脚本错误', errs.slice(0, 3).join(' | ')); await b.close(); console.log(`\n${name}：通过 ${pass}，失败 ${fail}`); if (fails.length) console.log('失败项：\n - ' + fails.join('\n - ')); if (fail) process.exitCode = 1; };
module.exports = { open, ok, lab, W, done };
