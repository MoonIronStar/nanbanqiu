// 网球墙地图（ADR 0033，0620 / 0621 / 0622）：真实模式（nanbanqiu.app）+ 假接口，两端各走一遍。
// 要证明的事：① 开关关 = 没有地图页，#/map 链接不起作用；② 对外链接 /melbourne/walls、/w/<编号> 能直接进（不登录也能看），
// 已合并的点跳到新编号，下线的点说「不在了」；③ 详情：感受列表、导航用坐标；④ 登录后标新点：准星 → 查附近 → 弹层 → 提交带幂等键、
// 感受必填、字数上限跟场边配置；附近有同一个点 → 先问；⑤ 写感受；⑥ 审核结果通知的文案和点开去向；⑦ 没有脚本错误。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))) };
const iso = d => new Date(M.NOW - d * 864e5).toISOString();
const P = {
  1: { id: 'p1', no: 1, kind: 'wall', name: 'Princes Park 练习墙', suburb: 'Carlton North', lat: -37.7835, lng: 144.9615, attrs: {}, status: 'verified', mine: false, created_at: iso(9), reject_reason: null, feels: 2, last: { body: '墙很宽，两个人同时打也够', at: iso(2) }, cover: null },
  2: { id: 'p2', no: 2, kind: 'spot', name: null, suburb: 'Fitzroy', lat: -37.7990, lng: 144.9780, attrs: {}, status: 'verified', mine: false, created_at: iso(5), reject_reason: null, feels: 0, last: null, cover: null },
  3: { id: 'p3', no: 3, kind: 'wall', name: '我标的墙', suburb: 'Brunswick', lat: -37.7670, lng: 144.9610, attrs: {}, status: 'pending', mine: true, created_at: iso(1), reject_reason: null, feels: 1, last: null, cover: null } };
const LAYER = { key: 'wall', title: '墨尔本网球墙', city: 'melb', topic_id: 'walls', kinds: [{ k: 'wall' }, { k: 'spot' }], attrs: [], photo_max: 1, dup_m: 30, active: true };
// 第二层公共球场（20261230_map_court）：只有一种类型、5 项客观信息
const CP = { 1: { id: 'c1', no: 1, kind: 'court', name: 'Edinburgh Gardens 球场', suburb: 'Fitzroy North', lat: -37.7865, lng: 144.983, attrs: { fee: 'free', book: 'walkin', light: 'yes', courts: '2', surface: 'syn' }, status: 'verified', mine: false, created_at: iso(3), reject_reason: null, feels: 2, last: { body: '晚上八点以后基本没人', at: iso(2) }, cover: null },
  2: { id: 'c2', no: 2, kind: 'court', name: null, suburb: 'Carlton North', lat: -37.7905, lng: 144.9707, attrs: { fee: 'zzz', courts: '1' }, status: 'verified', mine: false, created_at: iso(4), reject_reason: null, feels: 0, last: null, cover: null } };
const CLAYER = { key: 'court', title: '墨尔本公共网球场', city: 'melb', topic_id: 'courts', kinds: [{ k: 'court' }], attrs: [], photo_max: 1, dup_m: 100, active: true };
const POST = (id, body) => ({ id, user_id: M.ids.MIA, body, photo_count: 0, photos: [], status: 'visible', balls: 3, replies: 1, publish_at: iso(2), mine: false });

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const errs = [];
  const open = async ({ web = false, flag = '1', signIn = false, url = 'https://nanbanqiu.app/' } = {}) => {
    const ctx = await b.newContext(web ? { viewport: { width: 1360, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    if (flag) await ctx.addInitScript(v => localStorage.setItem('nbq_ff_map', v), flag);
    await ctx.addInitScript(() => { window.AN_LOG = []; localStorage.setItem('nbq_ff_avail', '0') });   // 空日偶遇浮层（#1676）另有 avail.js 测，这里关掉免得盖住地图   // 埋点事件旁路（0210 anPush）：断言地图事件
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push((web ? 'Web ' : 'PWA ') + e.message));
    await M.install(pg, { DIR, html: web ? '南伴球_Web.html' : '南伴球_PWA.html' });
    const S = { log: [], near: [], made: null };
    await pg.route('https://nanbanqiu.app/vendor/leaflet/leaflet.css', r => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(DIR, 'vendor/leaflet/leaflet.css')) }));
    await pg.route('https://nanbanqiu.app/vendor/leaflet/leaflet.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(DIR, 'vendor/leaflet/leaflet.js')) }));
    await pg.route('https://nanbanqiu.app/api/map/**', async r => {
      const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method(), h = q.headers(), body = q.postData() ? JSON.parse(q.postData()) : null, J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      S.log.push({ m, p, body, idk: h['idempotency-key'] || null, auth: !!h.authorization });
      if (m === 'GET' && p === '/api/map/court') return J(200, { layer: CLAYER, places: [CP[1], CP[2], ...(S.cmade ? [S.cmade] : [])] });
      if (m === 'GET' && p === '/api/map/court/1') return J(200, { place: CP[1], posts: [POST('cf1', '晚上八点以后基本没人')], next: null, topics: {}, profiles: {} });
      if (m === 'POST' && p === '/api/map/court/nearby') return J(200, { places: [] });
      if (m === 'POST' && p === '/api/map/court') { S.cmade = { ...CP[2], id: 'c9', no: 9, name: body.name, attrs: body.attrs, status: 'pending', mine: true }; return J(200, { id: 'c9', no: 9, status: 'pending', suburb: 'Carlton North', post_id: 'cf9' }) }
      if (m === 'GET' && p === '/api/map/wall') return J(200, { layer: LAYER, places: [P[1], P[2], ...(h.authorization ? [P[3]] : []), ...(S.made ? [S.made] : [])] });
      let mm = p.match(/^\/api\/map\/wall\/(\d+)$/);
      if (m === 'GET' && mm) { const no = +mm[1];
        if (no === 7) return J(200, { moved_to: 1 });
        const x = no === 4 ? S.made : P[no]; if (!x || (x.status !== 'verified' && !h.authorization)) return J(404, { error: 'not_found' });
        return J(200, { place: x, posts: no === 1 ? [POST('f1', '墙很宽，两个人同时打也够'), POST('f2', '早上七点前基本没人')] : [], next: null, topics: {}, profiles: {} }) }
      if (m === 'POST' && p === '/api/map/wall/nearby') return J(200, { places: S.near });
      if (m === 'POST' && p === '/api/map/wall') { S.made = { ...P[3], id: 'p4', no: 4, name: body.name, kind: body.kind, lat: body.lat, lng: body.lng, last: null }; return J(200, { id: 'p4', no: 4, status: 'pending', suburb: 'Brunswick', post_id: 'f9' }) }
      if (m === 'POST' && p === '/api/map/place/1/feel') return J(200, { id: 'f10', no: 1 });
      return J(404, { error: 'not_found' }) });
    await pg.goto(url); await pg.settle(900);
    if (signIn) {   // 两端同一套真实登录（M.signIn 收尾用的 closeSheet 只有手机端有）
      await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]');
      if (!await pg.until(() => pg.evaluate(() => typeof document.querySelector('#otp')?.oninput === 'function'), 20000)) throw new Error('验码框没出现');
      await pg.fill('#otp', '123456'); await pg.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.name === 'Sam', null, { timeout: 20000 }); await pg.settle(300);
      await pg.evaluate(() => { LOC.asked = true; try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } }); await pg.settle(300) }
    return { pg, S, ctx } };
  const E = (pg, f, a) => pg.evaluate(f, a);
  const shown = pg => E(pg, () => { const e = document.getElementById('mpPage'); return !!(e && !e.hidden && e.offsetHeight > 200) });
  const wait = (pg, f, a) => pg.waitForFunction(f, a, { timeout: 8000, polling: 50 }).then(() => true, () => false);
  const evs = (pg, n) => E(pg, n => (window.AN_LOG || []).filter(e => e.ev === n).map(e => ({ ...e.props, scr: e.scr })), n);
  const sheet = pg => E(pg, () => (document.getElementById('mpSheet') || {}).innerText || '');

  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA';
    // ① 开关关（正式站默认关）
    let { pg, ctx } = await open({ web, flag: '0', url: 'https://nanbanqiu.app/#/map/wall' });
    T(F + ' 开关关：没有地图页，打开 #/map/wall 也不出现', await E(pg, () => !document.getElementById('mpPage')));
    T(F + ' 开关关：没有 mpOpen 之外的地图节点', await E(pg, () => document.querySelectorAll('.mp-page,.mp-sheetbox').length === 0)); await ctx.close();

    // ② 对外链接：不登录直接打开 /melbourne/walls
    ({ pg, ctx } = await open({ web, url: 'https://nanbanqiu.app/melbourne/walls' }));
    await wait(pg, () => document.querySelectorAll('#mpPage .mp-card').length >= 2);
    T(F + ' /melbourne/walls：换成站内地址 /melbourne/#/map/wall，地图页打开', (await shown(pg)) && await E(pg, () => location.pathname === '/melbourne/' && location.hash === '#/map/wall'), await E(pg, () => location.href));
    T(F + ' 标题 = 城市名 + 网球墙', await E(pg, () => document.getElementById('mpTitle').textContent === '墨尔本网球墙'));
    { const o = await evs(pg, 'map_open'), pv = await evs(pg, 'page_view');
      T(F + ' 埋点：对外链接进来 → map_open{layer:wall, via:share}，只记一次', o.length === 1 && o[0].layer === 'wall' && o[0].via === 'share', o);
      T(F + ' 埋点：整个地图页的 page_view 记成 screen=map_wall（不混进 disc）', pv.some(x => x.screen === 'map_wall'), pv); }
    if (web) T(F + ' 宽屏版面：顶栏在最上面，地图在左、列表在右，地图有高度', await E(pg, () => { const g = id => document.querySelector(id).getBoundingClientRect(), t = g('#mpPage .mp-top'), m = g('#mpMap'), sh = g('#mpSheet'), pg0 = g('#mpPage');
      return Math.abs(t.top - pg0.top) < 2 && m.top >= t.bottom - 1 && m.height > 300 && m.width > 500 && sh.left >= m.right - 1 && Math.abs(sh.width - 400) < 2 && sh.top >= t.bottom - 1 }), await E(pg, () => ['#mpPage', '#mpPage .mp-top', '#mpMap', '#mpSheet'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })));
    T(F + ' 没登录：只看到已验证的点，没有说明性的登录提示（点「标一个」才要登录）', await E(pg, () => document.querySelectorAll('#mpPage .mp-card').length === 2 && !document.querySelector('#mpPage [data-mp="login"]') && !/不用登录/.test(document.getElementById('mpSheet').innerText)));
    T(F + ' 卡片：没名字的点显示类型，没感受写「还没有人写感受」', /适合对墙打/.test(await sheet(pg)) && /还没有人写感受/.test(await sheet(pg)) && /墙很宽/.test(await sheet(pg)));
    T(F + ' 地图上有图钉（Leaflet 画出来）', await wait(pg, () => document.querySelectorAll('#mpMap .mp-pin').length === 2));
    // 图钉：Leaflet 自己处理图钉上的点击（不冒泡到页面），点击挂在 marker 上；这里直接让 marker 收到点击
    await pg.settle(2000); await E(pg, () => MP.grp.eachLayer(m => { if (Math.abs(m.getLatLng().lat + 37.799) < 1e-6) m.fire('click') })); await pg.settle(300);
    T(F + ' 点图钉：选中那个点（不进详情）', await E(pg, () => MP.sel === 2 && location.hash === '#/map/wall'), await E(pg, () => [MP.sel, location.hash]));
    // #1280：点图钉后卡片平滑滚过去；机器卡时滚动中途停顿超过 120ms，滑动选中不能把选中改回别的卡
    if (!web) { await E(pg, () => { const c = document.getElementById('mpCar'); mpSelect(1, false); c.scrollLeft = 0; window._siv = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = () => {}; mpSelect(2, true); c.dispatchEvent(new Event('scroll')) });
      await pg.waitForTimeout(400);
      T(F + ' 点图钉后滚动半路停住：选中仍是点的那个', await E(pg, () => MP.sel === 2), await E(pg, () => MP.sel));
      await E(pg, () => { const c = document.getElementById('mpCar'); c.dispatchEvent(new Event('pointerdown')); c.dispatchEvent(new Event('scroll')) }); await pg.waitForTimeout(400);
      T(F + ' 手指一碰就恢复「滑到哪张选哪张」', await E(pg, () => MP.sel === 1), await E(pg, () => MP.sel));
      await E(pg, () => { Element.prototype.scrollIntoView = window._siv; mpSelect(2, false) }) }
    // 12-19 HAN 选的方向一：图钉只露砖墙图标、选中才出名字；没照片的卡片用砖墙占位；选中只加品牌绿描边，不用深色底；有位置就写距离并按远近排
    T(F + ' 图钉：都有砖墙图标，只有选中的露名字', await E(pg, () => { const v = n => { const b = document.querySelector('#mpMap .mp-pin[data-no="' + n + '"] b'); return !!b && getComputedStyle(b).display !== 'none' }; return document.querySelectorAll('#mpMap .mp-pin svg.mp-ic').length === 2 && v(2) && !v(1) }));
    T(F + ' 卡片：没照片用砖墙占位；列表头有「＋ 标一个」；选中的图钉不是深色底', await E(pg, () => !!document.querySelector('#mpSheet .mp-card .mp-ph.none svg') && !!document.querySelector('#mpSheet .mp-lh [data-mp="add"]') && getComputedStyle(document.querySelector('#mpMap .mp-pin.sel')).backgroundColor === getComputedStyle(document.querySelector('#mpMap .mp-pin:not(.sel)')).backgroundColor));
    await E(pg, () => { MP.me = { lat: -37.7990, lng: 144.9790 }; mpDraw() });
    T(F + ' 有位置：卡片按远近排、写距离，列表头写「离你最近」', await E(pg, () => { const c = [...document.querySelectorAll('#mpSheet .mp-card')]; return c[0].dataset.no === '2' && /\d+ m|km/.test(c[0].textContent) && /离你最近/.test(document.querySelector('#mpSheet .mp-lh').textContent) }), await E(pg, () => document.getElementById('mpSheet').innerText.slice(0, 200)));
    await E(pg, () => { MP.me = null; mpDraw() });
    await pg.click('#mpPage .mp-card[data-no="1"]'); await wait(pg, () => /早上七点前/.test(document.getElementById('mpSheet').innerText));
    T(F + ' 点卡片：进详情 #/map/wall/1，感受列表出来', await E(pg, () => location.hash === '#/map/wall/1') && /早上七点前基本没人/.test(await sheet(pg)) && /大家的感受 · 2/.test(await sheet(pg)), await E(pg, () => location.hash));
    { const o = await evs(pg, 'map_pin_open');
      T(F + ' 埋点：点卡片进详情 → map_pin_open{place_no:1, via:card}', o.length === 1 && o[0].place_no === 1 && o[0].via === 'card' && o[0].layer === 'wall', o); }
    T(F + ' 导航链接用坐标（Google 地图 daddr=纬度,经度）', await E(pg, () => { const a = [...document.querySelectorAll('#mpSheet a.mp-btn')].find(x => /导航/.test(x.textContent)); return !!a && a.href === 'https://maps.google.com/?daddr=' + encodeURIComponent('-37.783500,144.961500') && a.target === '_blank' }));
    T(F + ' 详情标题 = 点的名字', await E(pg, () => document.getElementById('mpTitle').textContent === 'Princes Park 练习墙'));
    await pg.click('#mpPage [data-mp="back"]'); await pg.settle(300);
    T(F + ' 详情里返回：回到整张地图', await E(pg, () => location.hash === '#/map/wall') && await shown(pg));
    await ctx.close();

    ({ pg, ctx } = await open({ web, url: 'https://nanbanqiu.app/w/7' }));
    T(F + ' /w/7（已合并）：跳到新编号 #/map/wall/1', await wait(pg, () => location.hash === '#/map/wall/1' && /Princes Park/.test(document.getElementById('mpTitle').textContent)), await E(pg, () => location.href)); await ctx.close();
    ({ pg, ctx } = await open({ web, url: 'https://nanbanqiu.app/w/99' }));
    T(F + ' /w/99（不存在 / 下线）：写「这个地点不在了」，能去看别的', await wait(pg, () => /这个地点不在了/.test(document.getElementById('mpSheet').innerText) && !!document.querySelector('#mpSheet [data-mp="list"]'))); await ctx.close();
  }

  // ④⑤⑥ 登录后（手机端走一遍写入；两端写入代码相同，外壳只差弹层）
  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA';
    const { pg, S, ctx } = await open({ web, signIn: true });
    // 入口：场边首页固定一行「墨尔本网球墙」（不等话题上线），点了进地图
    await E(pg, () => { const b = document.querySelector('#tabbar [data-tab="side"]') || document.querySelector('#tabs [data-tab="side"]'); b.click() });
    const ent = await wait(pg, () => { const r = document.querySelector('#sbHost') && document.querySelector('#sbHost').shadowRoot; return !!r && !!r.querySelector('[data-mapopen]') });
    T(F + ' 场边首页有「墨尔本网球墙」入口', ent && await E(pg, () => /墨尔本网球墙/.test(document.querySelector('#sbHost').shadowRoot.querySelector('[data-mapopen]').textContent)));
    if (ent) await E(pg, () => document.querySelector('#sbHost').shadowRoot.querySelector('[data-mapopen]').click());
    T(F + ' 点场边入口：打开地图', await wait(pg, () => location.hash === '#/map/wall' && !document.getElementById('mpPage').hidden), await E(pg, () => location.hash));
    { const o = await evs(pg, 'map_open');
      T(F + ' 埋点：从场边入口点进来 → map_open via=sideline', o.length >= 1 && o[0].via === 'sideline' && o[0].layer === 'wall', o); }
    await E(pg, () => mpOpen()); await wait(pg, () => document.querySelectorAll('#mpPage .mp-card').length === 3);
    T(F + ' 登录后：自己在审核的点也在，写着待审核；没有登录提示', /待审核/.test(await sheet(pg)) && await E(pg, () => !document.querySelector('#mpPage [data-mp="login"]')));
    await wait(pg, () => document.querySelectorAll('#mpMap .mp-pin').length === 3);
    T(F + ' 待审核的图钉写用户起的名字（灰色），不写「待审核」', await E(pg, () => { const x = document.querySelector('#mpMap .mp-pin[data-no="3"]'); return !!x && x.classList.contains('wait') && x.textContent.trim() === '我标的墙' }), await E(pg, () => (document.querySelector('#mpMap .mp-pin[data-no="3"]') || {}).textContent));
    // 标新点：准星 → 就是这里（附近没有）→ 弹层
    await pg.click('#mpPage [data-mp="add"]'); await pg.settle(300);
    T(F + ' 标一个：出准星和「就是这里」', await E(pg, () => !document.querySelector('#mpPage .mp-cross').hidden && !!document.querySelector('#mpSheet [data-mp="pickok"]')));
    await pg.click('#mpSheet [data-mp="pickok"]'); await wait(pg, () => !!document.getElementById('mpBody'));
    const near = S.log.find(x => x.p === '/api/map/wall/nearby');
    T(F + ' 就是这里：先问服务器附近（地图中心的坐标）', !!near && Number.isFinite(near.body.lat) && Number.isFinite(near.body.lng) && near.auth, near);
    T(F + ' 弹层：类型二选一、名字最多 60 字（12-21 所有者：翻倍）、感受字数上限 = 场边配置', await E(pg, () => document.querySelectorAll('.mp-sheetbox [data-mp="kind"]').length === 2 && document.getElementById('mpName').maxLength === 60 && document.getElementById('mpBody').maxLength === (+SB.CFG.settings.post_max_len || 60)));
    T(F + ' 照片是可选的（写着「可选」）', await E(pg, () => /可选/.test((document.querySelector('.mp-sheetbox .mp-phadd') || {}).textContent || '')));
    // 照片入口走 nbqPick（0161，ADR 0037）：点了弹系统选图；选好一张就交给场边照片管线（这里只断言交过去了，管线本身见 side_photo）
    { await E(pg, () => { window.__mpPick = []; window.__mpPhOrig = mpPhPick; mpPhPick = f => { window.__mpPick.push(f.name) } });
      const fc = pg.waitForEvent('filechooser', { timeout: 5000 }); await pg.click('.mp-sheetbox [data-mp="photo"]'); const ch = await fc;
      T(F + ' 照片：点了弹系统选图（只要图片、单张）', !ch.isMultiple() && await E(pg, () => { const i = document.querySelector('input[data-nbqpick]'); return !!i && i.accept === 'image/*' }));
      await ch.setFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) }); await pg.settle(200);
      T(F + ' 照片：选好的文件交给照片管线，一次性 input 已摘掉', await E(pg, () => window.__mpPick.join() === 'a.jpg' && !document.querySelector('input[data-nbqpick]')), await E(pg, () => window.__mpPick));
      await E(pg, () => { mpPhPick = window.__mpPhOrig }) }
    // 名字框用中文输入法：拼写中的按键（keyCode 229 / isComposing）不能被当成回车把框收掉（12-19 真机：中文打不进去）
    await pg.click('#mpName');
    const ime = await E(pg, () => { const el = document.getElementById('mpName'); let bad = 0; for (const k of ['n', 'i', ' ']) { const ev = new KeyboardEvent('keydown', { key: 'Process', code: 'Key' + k.toUpperCase(), keyCode: 229, isComposing: true, bubbles: true, cancelable: true }); el.dispatchEvent(ev); if (ev.defaultPrevented) bad++ } return { focus: document.activeElement === el, bad } });
    T(F + ' 名字框：拼写中按键不被拦、框不失焦', ime.focus && ime.bad === 0, ime);
    await pg.keyboard.insertText('练习墙'); T(F + ' 名字框：中文能打进去', await E(pg, () => document.getElementById('mpName').value === '练习墙'));
    await E(pg, () => { document.getElementById('mpName').value = '' });
    const n0 = S.log.length; await pg.click('.mp-sheetbox [data-mp="submit"]'); await pg.settle(300);
    T(F + ' 感受没写不能提交（不发请求）', S.log.slice(n0).every(x => x.m === 'GET'));
    await pg.click('.mp-sheetbox [data-mp="kind"][data-v="spot"]'); await pg.fill('#mpName', 'Fitzroy 停车场墙'); await pg.fill('#mpBody', '早上没人');
    const tagOn = v => E(pg, v => document.querySelector(`.mp-sheetbox [data-mp="tag"][data-v="${v}"]`).getAttribute('aria-pressed') === 'true', v);
    T(F + ' 感受下面是 6–8 个可点的标签，都没选中', await E(pg, () => { const b = [...document.querySelectorAll('.mp-sheetbox [data-mp="tag"]')]; return b.length >= 6 && b.length <= 8 && b.every(x => x.tagName === 'BUTTON' && x.getAttribute('aria-pressed') === 'false') }));
    await pg.click('.mp-sheetbox [data-mp="tag"][data-v="回弹稳"]'); await pg.click('.mp-sheetbox [data-mp="tag"][data-v="晚上有灯"]');
    T(F + ' 点标签：接在自己写的话后面，标签变成选中', await E(pg, () => document.getElementById('mpBody').value === '早上没人，回弹稳，晚上有灯') && await tagOn('回弹稳') && await tagOn('晚上有灯'));
    await pg.click('.mp-sheetbox [data-mp="tag"][data-v="晚上有灯"]');
    T(F + ' 再点一下：拿掉、取消选中', await E(pg, () => document.getElementById('mpBody').value === '早上没人，回弹稳') && !(await tagOn('晚上有灯')));
    await pg.fill('#mpBody', '早上没人'); T(F + ' 手动删掉短语：标签跟着取消选中', !(await tagOn('回弹稳')));
    await pg.click('.mp-sheetbox [data-mp="tag"][data-v="回弹稳"]');
    await pg.click('.mp-sheetbox [data-mp="submit"]'); await wait(pg, () => location.hash === '#/map/wall/4');
    const sub = S.log.find(x => x.m === 'POST' && x.p === '/api/map/wall');
    T(F + ' 提交：类型 / 名字 / 坐标 / 感受 / 照片为空，带幂等键', !!sub && sub.body.kind === 'spot' && sub.body.name === 'Fitzroy 停车场墙' && sub.body.body === '早上没人，回弹稳' && Array.isArray(sub.body.photos) && sub.body.photos.length === 0 && sub.body.lat === near.body.lat && !!sub.idk, sub);
    const sbGone = () => !document.querySelector('#sheet.show,#mbg.show');   // 手机底部弹层 / 电脑弹窗收起 = 去掉 show（节点留着）
    T(F + ' 提交后：弹层收起，跳到新点详情，标着待审核', (await pg.settle(3000), await E(pg, sbGone)) && /待审核/.test(await sheet(pg)), await sheet(pg));
    { const st = await evs(pg, 'map_place_start'), sb = await evs(pg, 'map_place_submit');
      T(F + ' 埋点：标点 → map_place_start、map_place_submit{ok:true}，不带位置和名字', st.length >= 1 && sb.length === 1 && sb[0].ok === true && sb[0].layer === 'wall' && !('lat' in sb[0]) && !('name' in sb[0]), [st, sb]); }
    T(F + ' 待审核详情：标题是用户起的名字，旁边标「待审核」', await E(pg, () => document.getElementById('mpTitle').textContent === 'Fitzroy 停车场墙' && [...document.querySelectorAll('#mpSheet .mp-chip')].some(x => x.textContent === '待审核')));
    // 附近已有同一个点 → 先问；选「是它」去它那里
    S.near = [{ ...P[1], m: 12 }]; await pg.click('#mpPage [data-mp="back"]'); await pg.settle(300);
    await pg.click('#mpPage [data-mp="add"]'); await pg.settle(200); await pg.click('#mpSheet [data-mp="pickok"]');
    T(F + ' 附近有已验证的点：先问「是同一个地方吗」，写着距离', await wait(pg, () => /是同一个地方吗/.test(document.getElementById('mpSheet').innerText) && /约 12 米/.test(document.getElementById('mpSheet').innerText)));
    await pg.click('#mpSheet [data-mp="same"][data-no="1"]'); await wait(pg, () => location.hash === '#/map/wall/1' && !!document.querySelector('#mpSheet [data-mp="feel"]'));
    T(F + ' 选「是它」：去那个点的详情', await E(pg, () => location.hash === '#/map/wall/1'));
    // 写感受
    await pg.click('#mpSheet [data-mp="feel"]'); await wait(pg, () => !!document.getElementById('mpBody'));
    T(F + ' 写感受弹层：没有类型和名字', await E(pg, () => !document.getElementById('mpName') && !document.querySelector('.mp-sheetbox [data-mp="kind"]')));
    await pg.fill('#mpBody', '周末下午人多'); await pg.click('.mp-sheetbox [data-mp="submit"]'); await wait(pg, sbGone);
    const fe = S.log.find(x => x.m === 'POST' && x.p === '/api/map/place/1/feel');
    T(F + ' 写感受：发到这个点，带幂等键', !!fe && fe.body.body === '周末下午人多' && !!fe.idk && fe.body.photos.length === 0, fe);
    { const fl = await evs(pg, 'map_feel_submit');
      T(F + ' 埋点：写感受 → map_feel_submit{ok:true}，不带内容', fl.length === 1 && fl[0].ok === true && !('body' in fl[0]), fl); }
    // 审核结果通知
    const tx = await E(pg, () => [ntfText({ kind: 'map_ok' }), ntfText({ kind: 'map_no' })]);
    T(F + ' 通知文案：通过 / 没通过', tx[0][0] === '你标的网球墙通过审核了' && tx[1][0] === '你标的网球墙未通过审核', tx);
    await E(pg, () => { mpDrop(); nrOpen({ id: 99, kind: 'map_no', map_layer: 'wall', map_no: 3, read: false, at: Date.now() }) });
    T(F + ' 点开没通过的通知：去那个点（自己看得到）', await wait(pg, () => location.hash === '#/map/wall/3' && !document.getElementById('mpPage').hidden), await E(pg, () => [location.hash, document.getElementById('mpPage').hidden, JSON.stringify(mpAt()), document.querySelectorAll('#mpPage').length, (document.getElementById('mpSheet') || {}).innerText.slice(0, 60)]));
    await ctx.close();
  }
  // ⑦ 第二层公共球场（12-21 所有者选 A）：只有图标带颜色（场地绿透视球场），其余主站绿；卡片一行速览、不写类型和条数；详情四格；标点表单没有类型、有 5 项可不填的客观信息
  for (const web of [false, true]) {
    const F = (web ? 'Web' : 'PWA') + ' 公共球场';
    let { pg, ctx } = await open({ web, url: 'https://nanbanqiu.app/melbourne/courts' });
    await wait(pg, () => document.querySelectorAll('#mpPage .mp-card').length === 2);
    T(F + ' /melbourne/courts（不登录）：换成 #/map/court，标题 = 墨尔本公共网球场', await E(pg, () => location.hash === '#/map/court' && document.getElementById('mpTitle').textContent === '墨尔本公共网球场'), await E(pg, () => location.href));
    T(F + ' 卡片：一行速览「免费 · 不用约 · 有灯 · 2 片」，不写类型、不写条数；不认识的值不显示', await E(pg, () => { const c = n => document.querySelector(`#mpSheet .mp-card[data-no="${n}"]`), f = n => (c(n).querySelector('.mp-cf') || {}).textContent;
      return f(1) === '免费不用约有灯2 片' && c(1).querySelectorAll('.mp-cf i').length === 3 && f(2) === '1 片' && !/公共球场 ·|条感受/.test(c(1).textContent) && /公共球场/.test(c(2).querySelector('b').textContent) }), await sheet(pg));
    T(F + ' 图钉和占位是球场图标，「＋ 标一个」是主站绿', await wait(pg, () => document.querySelectorAll('#mpMap .mp-pin [fill="#2E8A5E"]').length === 2) && await E(pg, () => !!document.querySelector('#mpSheet .mp-ph.none.k-court [fill="#2E8A5E"]')
      && getComputedStyle(document.querySelector('#mpSheet .mp-add')).backgroundColor === getComputedStyle(document.documentElement).getPropertyValue('--g').trim().replace(/^#(..)(..)(..)$/, (_, r, g, b) => `rgb(${parseInt(r, 16)}, ${parseInt(g, 16)}, ${parseInt(b, 16)})`)));
    await ctx.close(); let S; ({ pg, S, ctx } = await open({ web, signIn: true })); await E(pg, () => mpOpen(null, 'court')); await wait(pg, () => document.querySelectorAll('#mpPage .mp-card').length === 2);
    await pg.click('#mpPage .mp-card[data-no="1"]'); await wait(pg, () => !!document.querySelector('#mpSheet .mp-fx'));
    T(F + ' 详情：四格速览（免费 / 不用约 / 有灯 / 2 片），地面写在区名那行，没有类型标签', await E(pg, () => [...document.querySelectorAll('#mpSheet .mp-fx b')].map(x => x.textContent).join() === '免费,不用约,有灯,2 片'
      && /Fitzroy North · 人造草/.test(document.querySelector('#mpSheet .mp-dh small').textContent) && !document.querySelector('#mpSheet .mp-dh .mp-chip')), await sheet(pg));
    await pg.click('#mpPage [data-mp="back"]'); await pg.settle(300);
    await pg.click('#mpPage [data-mp="add"]'); await pg.settle(200); await pg.click('#mpSheet [data-mp="pickok"]'); await wait(pg, () => !!document.getElementById('mpBody'));
    T(F + ' 标一个球场：没有类型选择，有 5 项（费用 / 预约 / 灯光 / 几片 / 地面），都没选', await E(pg, () => !document.querySelector('.mp-sheetbox [data-mp="kind"]') && [...document.querySelectorAll('.mp-sheetbox .mp-ar>span:first-child')].map(x => x.textContent).join() === '费用,预约,灯光,几片,地面'
      && ![...document.querySelectorAll('.mp-sheetbox [data-mp="attr"]')].some(x => x.getAttribute('aria-pressed') === 'true') && document.querySelector('.mp-sheetbox .mp-step output').textContent === '—' && /这个球场/.test(document.getElementById('mpBody').placeholder)));
    const cl = sel => pg.click('.mp-sheetbox ' + sel);
    await cl('[data-k="fee"][data-v="free"]'); await cl('[data-k="light"][data-v="yes"]'); await cl('[data-k="light"][data-v="yes"]'); await cl('[data-k="book"][data-v="walkin"]'); await cl('[data-k="book"][data-v="book"]');
    await cl('[data-mp="attrn"][data-d="1"]'); await cl('[data-mp="attrn"][data-d="1"]'); await cl('[data-mp="attrn"][data-d="1"]'); await cl('[data-mp="attrn"][data-d="-1"]');
    T(F + ' 选项：点一下选、再点取消、同一行只选一个；片数 ＋＋＋− = 2', await E(pg, () => { const on = k => [...document.querySelectorAll(`.mp-sheetbox [data-k="${k}"][aria-pressed="true"]`)].map(x => x.dataset.v).join();
      return on('fee') === 'free' && on('light') === '' && on('book') === 'book' && document.querySelector('.mp-sheetbox .mp-step output').textContent === '2' }));
    await pg.fill('#mpBody', '网是好的'); await cl('[data-mp="submit"]'); await wait(pg, () => location.hash === '#/map/court/9');
    const sub = S.log.find(x => x.m === 'POST' && x.p === '/api/map/court');
    T(F + ' 提交：类型 court，只带选了的项（没选的不带）', !!sub && sub.body.kind === 'court' && JSON.stringify(sub.body.attrs) === JSON.stringify({ fee: 'free', book: 'book', courts: '2' }) && !!sub.idk, sub);
    const tx = await E(pg, () => ntfText({ kind: 'map_ok', map_layer: 'court' })[0]);
    T(F + ' 通知文案按层：你标的球场通过审核了', tx === '你标的球场通过审核了', tx);
    await E(pg, () => mpOpen(null, 'wall')); await wait(pg, () => location.hash === '#/map/wall' && document.querySelectorAll('#mpPage .mp-card').length >= 3);
    T(F + ' 换到网球墙：只有网球墙的点，标题跟着换', await E(pg, () => document.getElementById('mpTitle').textContent === '墨尔本网球墙' && !document.querySelector('#mpSheet .mp-cf') && !document.querySelector('#mpMap [fill="#2E8A5E"]')));
    await E(pg, () => { mpDrop(); const b = document.querySelector('#tabbar [data-tab="side"]') || document.querySelector('#tabs [data-tab="side"]'); b.click() });
    const two = await wait(pg, () => { const r = document.querySelector('#sbHost') && document.querySelector('#sbHost').shadowRoot; return !!r && r.querySelectorAll('[data-mapopen]').length === 2 });
    T(F + ' 场边：网球墙、公共网球场两格并排（同一行）', two && await E(pg, () => { const b = [...document.querySelector('#sbHost').shadowRoot.querySelectorAll('[data-mapopen]')], r = b.map(x => x.getBoundingClientRect());
      return /墨尔本网球墙/.test(b[0].textContent) && /墨尔本公共网球场/.test(b[1].textContent) && (document.body.offsetWidth > 900 || Math.abs(r[0].top - r[1].top) < 1) }));
    if (two) await E(pg, () => document.querySelector('#sbHost').shadowRoot.querySelectorAll('[data-mapopen]')[1].click());
    T(F + ' 点第二格：打开公共球场地图', await wait(pg, () => location.hash === '#/map/court' && !document.getElementById('mpPage').hidden && document.getElementById('mpTitle').textContent === '墨尔本公共网球场'), await E(pg, () => location.hash));
    await ctx.close();
    ({ pg, ctx } = await open({ web, url: 'https://nanbanqiu.app/c/1' }));
    T(F + ' /c/1：不登录直接进这个球场的详情', await wait(pg, () => location.hash === '#/map/court/1' && /Edinburgh Gardens/.test(document.getElementById('mpTitle').textContent)), await E(pg, () => location.href)); await ctx.close();
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nmap: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
