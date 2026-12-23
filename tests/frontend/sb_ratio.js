// 场边照片按比例出框（#1676 二期方案 §二，NBQ_SBRATIO_ON）：方图 / 横图 / 超宽 / 竖图 / 缺宽高，手机 / 电脑量首页卡片框的宽高比；开关关 = 和原来一样。
//   查不到：真机上模糊底的观感、线上有多少照片缺宽高。
const { chromium } = require('playwright'); const path = require('path'); const M = require('../lib/side_net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const CASES = { square: [1000, 1000], four3: [1200, 900], wide: [1600, 900], tooWide: [2400, 800], portrait: [900, 1200], none: [0, 0] };

async function run(web, flag) {
  const E = (web ? '网页端' : '手机端') + (flag ? ' 开' : ' 关');
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: web ? { width: 1440, height: 900 } : { width: 390, height: 844 }, hasTouch: !web, isMobile: !web });
  await ctx.addInitScript(f => { window.AN_LOG = []; localStorage.setItem('nbq_ff_sbratio', f) }, flag ? '1' : '0');
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const { S, ids } = await M.install(pg, { DIR, html: web ? '南伴球_Web.html' : '南伴球_PWA.html' });
  S.phMock = true;
  S.posts = Object.entries(CASES).map(([k, [w, h]], i) => ({ id: M.U(String(i + 1)), user_id: ids.MIA, city: 'melb', body: 'ratio-' + k, topic_id: null, floor: 0, venue_id: null, photo_count: 1,
    photos: [{ idx: 0, ...(w ? { w, h } : {}), state: 'ok', t: '/api/sideline/photo/u9/a' + i + '-t?x=1', url: '/api/sideline/photo/u9/a' + i + '-f?x=1' }], tone: '', replies_open: true, publish_at: new Date(M.NOW - (i + 1) * 60e3).toISOString(), balls: 0, replies: 0, mine: false, my_ball: false }));
  await M.signIn(pg);
  await pg.evaluate(w => { if (w) document.querySelector('[data-tab="side"],[data-a="side"]').click(); else document.querySelector('#tabbar [data-tab="side"]').click() }, web);
  await pg.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && r.querySelectorAll('.ln.pc').length >= 5 }, null, { timeout: 20000 });
  await pg.settle(600);
  const got = await pg.evaluate(() => [...document.querySelector('#sbHost').shadowRoot.querySelectorAll('.ln.pc')].filter(e => e.offsetWidth).map(e => ({ k: (e.textContent.match(/ratio-([a-zA-Z0-9]+?)(?=Mia|刚|\d+ ?分|$|\s)/) || [])[1], t: e.textContent.slice(0, 40), r: +(e.offsetWidth / e.offsetHeight).toFixed(2), sbr: e.classList.contains('sbr') })));
  const by = k => got.find(x => x.t.includes('ratio-' + k));
  if (flag) {
    const want = { square: 1, four3: 1.33, wide: 1.78, tooWide: 1.91, none: 1.33 };
    if (!web) want.portrait = .8;
    else {   // 电脑端：最高 560，偏高的整张缩进去不裁（方图也会被限高，比例不再是 1）
      delete want.square;
      const desk = await pg.evaluate(() => [...document.querySelector('#sbHost').shadowRoot.querySelectorAll('.ln.pc')].filter(e => e.offsetWidth).map(e => ({ t: e.textContent.slice(0, 60), h: e.offsetHeight, w: e.offsetWidth, fit: e.querySelector('img.mi') && getComputedStyle(e.querySelector('img.mi')).objectFit })));
      const d = k => desk.find(x => x.t.includes('ratio-' + k));
      T(E + ' 没有一张超过 560 高', desk.every(x => x.h <= 561), desk);
      T(E + ' 限高后卡片仍和别的一样宽', new Set(desk.map(x => x.w)).size === 1, desk);
      T(E + ' 竖图和方图整张缩放、横图照旧铺满', d('portrait')?.fit === 'contain' && d('square')?.fit === 'contain' && d('wide')?.fit === 'cover', desk);
    }
    for (const [k, r] of Object.entries(want)) T(`${E} ${k}：框 ${r}`, !!by(k) && Math.abs(by(k).r - r) < .03, by(k) || got);
  } else {
    T(E + ' 开关关：没有一张带新样式', got.length >= 5 && got.every(x => !x.sbr), got);
    if (!web) T(E + ' 开关关：方图还是原来的长条', by('square')?.r > 1.8, by('square'));
  }
  if (flag) {   // 缺宽高：图载入后按真实尺寸改框（假图是 600×900 竖图）；多图：比例不同的后几张整张显示
    const jpg = Buffer.from((await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 900; c.getContext('2d').fillRect(0, 0, 300, 450); return c.toDataURL('image/png') })).split(',')[1], 'base64');
    S.jpg = jpg;
    const photo = (idx, k, size) => ({ idx, ...size, state: 'ok', t: `/api/sideline/photo/u9/${k}-t?x=1`, url: `/api/sideline/photo/u9/${k}-f?x=1` });
    const post = (i, body, photos) => ({ ...S.posts[0], id: M.U(String(i)), body, photo_count: photos.length, photos, publish_at: new Date(M.NOW - 1e3).toISOString() });
    S.posts = [post(8, 'late-size', [photo(0, 'z1', {})]), post(9, 'many', [photo(0, 'z2', { w: 1600, h: 900 }), photo(1, 'z3', { w: 900, h: 1600 }), photo(2, 'z4', { w: 1600, h: 900 })])];
    await pg.reload(); await M.signIn(pg);
    await pg.evaluate(w => { if (w) document.querySelector('[data-tab="side"],[data-a="side"]').click(); else document.querySelector('#tabbar [data-tab="side"]').click() }, web);
    const card = () => pg.evaluate(() => { const e = [...document.querySelector('#sbHost').shadowRoot.querySelectorAll('.ln.pc')].find(x => x.offsetWidth && x.textContent.includes('late-size')); return e && { ar: e.style.getPropertyValue('--ar'), arx: e.classList.contains('arx'), h: e.offsetHeight, w: e.offsetWidth } });
    await pg.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return !!r && [...r.querySelectorAll('.ln.pc')].some(x => x.textContent.includes('late-size') && !x.classList.contains('arx')) }, null, { timeout: 15000 });
    const late = await card(); T(E + ' 缺宽高：载入后按真实尺寸出框', !!late && !late.arx && +late.ar === .8, late);
    await pg.evaluate(id => { const r = document.querySelector('#sbHost').shadowRoot; r.querySelector(`[data-ln="${id}"]`).click() }, M.U('9'));
    await pg.waitForFunction(() => document.querySelector('#sbHost').shadowRoot.querySelectorAll('.hero .hp').length === 3, null, { timeout: 15000 });
    const hp = await pg.evaluate(() => [...document.querySelector('#sbHost').shadowRoot.querySelectorAll('.hero .hp')].map(e => e.classList.contains('fit')));
    T(E + ' 多图：只有比例不同的那张整张显示', JSON.stringify(hp) === '[false,true,false]', hp);
  }
  T(E + ' 页面没有报错', !errs.length, errs.slice(0, 3));
  await b.close();
}
(async () => {
  for (const web of [false, true]) for (const flag of [true, false]) try { await run(web, flag) } catch (e) { T((web ? '网页端' : '手机端') + ' 脚本异常', false, e.message) }
  console.log(`sb_ratio: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
