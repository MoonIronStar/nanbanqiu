// Club Social Night（ADR 0034 S3，0630 规则 / 0631 页面 / 0632 外壳 / 场边 0069）：真实模式（nanbanqiu.app）+ 假接口，手机和电脑各走一遍。
// 要证明的事（12-23 第二次改版：俱乐部场次和球友局同一个列表、同一张地图）：① 开关关 = 发现页和地图和没这功能时一字不差，没有详情页、不发请求；
// ② 当天列表按时间混排，只给会员 / 没写时间 / 太旧 / 超出距离的不列，俱乐部单独一个框（默认露 2 场，其余「另外 N 场」）；③ 详情：返回、电脑 Esc / 遮罩都关，#/social 落到发现页；
// ④ 地图同一天两类（图钉形状不同、叠住缩点、手机卡片横滑）；⑤ 熄灭 / 失败 / 定位带 lat lng km；⑥ 预览站 ?snnow= ?sndemo=，正式站不认；⑦ 没有脚本错误。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))) };
const TODAY = '2026-10-14', TOM = '2026-10-15';   // 测试时钟：2026-10-14 15:10 墨尔本（tests/lib/preload.js）
const V = (id, name, short_name, suburb, lat, lng) => ({ id, name, short_name, suburb, lat, lng });
const MEN = V('v1', 'Mentone Tennis Club', 'Mentone TC', 'Mentone', -37.9807, 145.0646), PAT = V('v2', 'Patterson Lakes Tennis Club', 'Patterson Lakes TC', 'Patterson Lakes', -38.0702, 145.1426),
  CAR = V('v3', 'Carlton Gardens Tennis Club', 'Carlton Gardens TC', 'Carlton', -37.8034, 144.9717), ALB = V('v4', 'Albert Park Lawn Tennis Club', 'Albert Park LTC', 'Albert Park', -37.8452, 144.9685),
  YAM = V('v5', 'Yamala Park Tennis Club', 'Yamala Park TC', 'Frankston South', -38.1655, 145.1266), OLD = V('v6', 'Old Data Tennis Club', 'Old Data TC', 'Somewhere', -37.9, 145.0),
  NOT = V('v8', 'No Time Tennis Club', 'No Time TC', 'Cheltenham', -37.96, 145.05), LNG = V('v7', 'Very Long Name Tennis Club of the South Eastern Suburbs Incorporated', 'Very Long Name Tennis Club of the South Eastern Suburbs Inc', 'Mordialloc', -38.0, 145.09);
const IT = (no, venue, o) => ({ no, title: 'Social Tennis', title_zh: null, kind: 'social', access: 'drop_in', visitors: 'yes', audience: ['all'], level_band: 'all', fee_member: 5, fee_visitor: 10, first_free: false,
  verified_at: '2026-10-10', fresh: 'fresh', date: TODAY, start: '19:30', end: '21:30', change: null, venue, km: 5, ...o });
const ITEMS = [IT(1, MEN, { km: 2.1 }), IT(2, PAT, { start: '19:00', end: null, km: 6.2, fee_visitor: null }), IT(3, CAR, { access: 'booking', km: 22 }), IT(4, ALB, { access: 'members', visitors: 'no', start: '17:30', end: '19:30', km: 18 }),
  IT(5, YAM, { date: TOM, start: '19:00', end: '22:00', km: 24 }), IT(6, OLD, { start: '19:00', fresh: 'stale' }), IT(7, LNG, { start: '20:00', end: '21:00', km: 12 }), IT(8, NOT, { start: null, end: null, km: 4 })];   // 8 没写开始时间：不算能直接去（复核 7937728798）
const H = 3600e3;
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const errs = [];
  // at = 把页面时钟拨到当天几点（相对测试时钟 15:10）；host = 换域名（预览站）
  const open = async ({ web = false, flag = '1', at = '18:00', url = '/#/', host = 'nanbanqiu.app', api = {}, loc = null, items = ITEMS, sw = null } = {}) => {
    const ctx = await b.newContext(web ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_avail', '0'));   // 假账号没有登录凭证，「留个时间」的读取会把它登出；空日卡片另有 avail.js
    if (flag !== null) await ctx.addInitScript(v => localStorage.setItem('nbq_ff_social', v), flag);
    if (loc) await ctx.addInitScript(l => localStorage.setItem('nbq_loc', JSON.stringify({ city: 'melbourne', ...l, t: Date.now(), acc: 30 })), loc);
    const [h, m] = at.split(':').map(Number), off = (h * 60 + m - (15 * 60 + 10)) * 6e4;
    await ctx.addInitScript(o => { const D = Date, n = D.now.bind(D); class FD extends D { constructor(...a) { a.length ? super(...a) : super(n() + o) } static now() { return n() + o } } window.Date = FD }, off);
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push((web ? 'Web ' : 'PWA ') + e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' ')));
    await M.install(pg, { DIR, html: web ? '南伴球_Web.html' : '南伴球_PWA.html' });
    const S = { log: [], fail: api.fail || 0, off: !!api.off, delay: api.delay || 0, sw };
    const social = async r => {
      const q = r.request(), u = new URL(q.url()), p = u.pathname, J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      S.log.push({ p, q: Object.fromEntries(u.searchParams) });
      if (S.delay) await new Promise(x => setTimeout(x, S.delay));
      if (S.off) return J(403, { error: 'social_off' });
      if (S.fail > 0) { S.fail--; return J(500, { error: 'db_unavailable' }) }
      if (p === '/api/social') return J(200, { city: 'melb', from: TODAY, days: 7, items });
      const mm = p.match(/^\/api\/social\/(\d+)$/); if (mm) { const x = items.find(i => i.no === +mm[1]); if (!x) return J(404, { error: 'not_found' });
        return J(200, { session: { ...x, format: 'doubles', bring: '球拍', join_url: x.no === 3 ? 'https://example.org/book' : null, next: x.nx || [{ date: TODAY, start: x.start, end: x.end }, { date: '2026-10-21', start: x.start, end: x.end }], cancelled: x.cx || [], includes: ['lights', 'balls'], how_to_join: '到了去会所登记、付钱', venue: { ...x.venue, ...(x.no === 1 ? { surfaces: ['synthetic', 'clay'], courts: 6, lights: true } : { surfaces: [], courts: null, lights: false }) } }, venue_social: { contact_phone: x.phone || null, website_url: 'https://example.org/social', contact_email: 'club@example.org' } }) }
      return J(404, { error: 'not_found' }) };
    for (const f of ['leaflet.css', 'leaflet.js']) await pg.route('https://nanbanqiu.app/vendor/leaflet/' + f, r => r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(path.join(DIR, 'vendor/leaflet', f)) }));   // 同 map.js：M.install 给 /vendor 空文件
    await pg.route('https://nanbanqiu.app/api/social**', social);
    if (sw) await pg.route('https://nanbanqiu.app/api/switches', r => S.sw === 500 ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"db_unavailable"}' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ switches: S.sw }) }));
    if (host !== 'nanbanqiu.app') await pg.route('https://' + host + '/**', r => { const p = new URL(r.request().url()).pathname; if (p.startsWith('/api/social')) return social(r);
      if (p.startsWith('/vendor/')) { const f = path.join(DIR, p); return r.fulfill({ status: 200, contentType: p.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.existsSync(f) ? fs.readFileSync(f) : '' }) }
      if (p.startsWith('/api/')) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' });
      return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, web ? '南伴球_Web.html' : '南伴球_PWA.html')) }) });
    await pg.goto('https://' + host + url); await pg.settle(900);
    await pg.evaluate(() => { LOC.asked = true; try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } }); await pg.settle(300);
    return { pg, S, ctx } };
  const E = (pg, f, a) => pg.evaluate(f, a);
  const wait = (pg, f, a) => pg.waitForFunction(f, a, { timeout: 8000, polling: 50 }).then(() => true, () => false);
  const shown = pg => E(pg, () => { const e = document.getElementById('snPage'); return !!(e && !e.hidden && e.offsetHeight > 200) });
  const later = (pg, min) => E(pg, m => { const n = Date.now.bind(Date); Date.now = () => n() + m * 6e4; document.dispatchEvent(new Event('visibilitychange')) }, min);   // 时间过去 + 切回前台
  // 到发现页，距离放到 50 km（测试俱乐部散在东南），塞两局假球局（今天 18:45、20:30）好看混排
  const disc = async (pg, { games = true, radius = 50 } = {}) => { await E(pg, o => { if (typeof go === 'function') go('disc'); else { UI.tab = 'disc' } F.radius = o.radius; UI.day = 0;
    const mk = (id, h, m) => { const start = dayAt(0, h + ':' + m); return { id, start, end: new Date(+start + 36e5), duration_min: 60, spots: 1, v: { id: 'g' + id, short: id + ' Courts', name: id, lat: -37.9, lng: 145.0 }, venue_id: 'g' + id, dist: 1, ntrp_min: 3, ntrp_max: 4, game_type: 'doubles', tags: [], seats: [], players: [], appr: [], pend: [] } };
    const list = o.games ? [mk('gA', '18', '45'), mk('gB', '20', '30')] : [];
    api.list = () => list; api.get = id => list.find(c => c.id === id); window.rank = () => 0; window.stateOf = () => 'open'; window.stackAv = () => ''; window.pill = () => ''; window.lvl = () => '3.0'; window.listSeats = () => ''; window.listSeatTag = () => '';
    render() }, { games, radius }); await pg.settle(500) };
  const view = web => web ? '#colC' : '#calView';
  // 当天（手机）/ 今天那一列（电脑）按画面顺序列出：时间+名字
  const rows = (pg, web, band) => E(pg, a => { const [web, band] = a, sel = web ? '.ag-cell.today' : '.band[data-b] + .glist';
    let els = web ? [...document.querySelectorAll('.ag-cell.today')] : [...document.querySelectorAll('#calView .band[data-b]')].map(b => b.nextElementSibling);
    if (band !== undefined) els = [els[band]];
    if (!web && band === undefined) els.push(document.querySelector('#calView .csn-box'));
    return els.filter(Boolean).flatMap(e => [...e.querySelectorAll(web ? '.gc' : '.gr')].map(r => r.querySelector('.num').textContent + ' ' + (r.querySelector(web ? '.gc-v' : '.gr-m b') || {}).textContent)) }, [web, band]);
  const clubRows = pg => E(pg, () => [...document.querySelectorAll('.row-csn')].filter(r => !r.closest('.ag-cell') || r.closest('.ag-cell.today')).map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  const head = (pg, web) => txt(pg, view(web) + ' .csn-hd'), more = (pg, web) => txt(pg, view(web) + ' [data-csn-fold]');
  const unfold = async (pg, web) => { await pg.click(view(web) + ' [data-csn-fold][aria-expanded="false"] >> nth=0'); await pg.settle(300) };
  const txt = (pg, sel) => E(pg, s => [...document.querySelectorAll(s)].map(e => e.textContent).join(' | '), sel);
  const det = pg => E(pg, () => (document.getElementById('snDet') || {}).textContent || '');
  // 画面指纹：日程 / 地图容器里的文字结构（去掉地图瓦片自己生成的部分）
  const shot = (pg, web) => E(pg, web => web ? document.getElementById('colC').innerHTML.replace(/<div class="card mapbox">[\s\S]*$/, '') + [...document.querySelectorAll('#mapEl .pin,.mapleg,.mapempty,.mapdays')].map(e => e.outerHTML.replace(/ style="[^"]*"/g, '')).join('')
    : document.getElementById('week').innerHTML + document.getElementById('calView').innerHTML + document.getElementById('car').innerHTML + [...document.querySelectorAll('#mapEl .pin')].map(e => e.outerHTML.replace(/ style="[^"]*"/g, '')).join(''), web);
  const toMap = async (pg, web) => { await pg.click(web ? '#colC [data-mode="map"]' : '#modeSeg [data-mode="map"]'); await pg.settle(900) };
  const WEEK = ITEMS.concat([IT(9, V('v9', 'Kew Tennis Club', 'Kew TC', 'Kew', -37.8065, 145.0305), { start: '19:30', km: 14 }), IT(10, V('v10', 'Royal Park Tennis Club', 'Royal Park TC', 'Parkville', -37.7883, 144.9532), { start: '18:30', km: 20 }),
    IT(11, V('v11', 'Fawkner Park Tennis Club', 'Fawkner Park TC', 'South Yarra', -37.8421, 144.9801), { start: '19:15', km: 16 }), IT(1, MEN, { date: '2026-10-17', start: '09:00', km: 2.1 })]);

  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA';
    // ① 开关关：和「开着但一场活动都没有」画出来一字不差（= 接口没数据时接入点什么都不加），没有详情页、不发请求
    const snap = async (flag, items) => { const { pg, ctx, S } = await open({ web, flag, items, url: '/#/social' }); await disc(pg);
      const cal = await shot(pg, web), extra = await E(pg, () => ({ page: !!document.getElementById('snPage'), csn: !!document.querySelector('[class*="csn-"]:not(#snPage):not(#snPage *)'), hook: typeof DISC_EXTRA !== 'undefined' && DISC_EXTRA !== null }));
      await toMap(pg, web); const map = await shot(pg, web); await ctx.close(); return { cal, map, extra, log: S.log } };
    const off = await snap('0', ITEMS), empty = await snap('1', []);
    T(F + ' 开关关：没有详情页、没有接入点、没有俱乐部字样，不发请求', !off.extra.page && !off.extra.csn && !off.extra.hook && off.log.length === 0, [off.extra, off.log]);
    T(F + ' 开关关的日程和地图 = 开着但没有活动时的日程和地图', off.cal === empty.cal && off.map === empty.map && off.cal.length > 100, [off.cal.length, empty.cal.length, off.map.length, empty.map.length]);

    // ② 当天列表：混排、过滤、折叠
    let { pg, ctx, S } = await open({ web, items: WEEK, url: '/#/social' });
    await disc(pg); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
    T(F + ' #/social 落到发现页：没有列表页，地址收掉', !(await shown(pg)) && await E(pg, () => !/social/.test(location.hash) && !document.querySelector('.csn-seg,.csn-title')), await E(pg, () => location.hash));
    T(F + ' 请求：取今天起 7 天、全部门槛；没定位不带坐标', S.log.some(x => x.p === '/api/social' && x.q.days === '7' && x.q.all === '1' && !('lat' in x.q)), S.log);
    const more1 = async () => (await more(pg, web)).split(' | ')[0];
    const all = () => clubRows(pg), ex = () => E(pg, v => [...document.querySelectorAll(v + ' [data-csn-fold]')].map(b => b.getAttribute('aria-expanded'))[0], view(web));
    // 电脑俱乐部单独一张卡、五列并排：有没有球友局都露两场，标题只写一次、不带场数；手机有球友局默认一场不露
    const title = web ? /^Club Social$/ : /^Club Social7 场$/;
    T(F + (web ? ' 当天有球友局：俱乐部照样露两场，标题只有一个' : ' 当天有球友局：Club Social 默认只留标题和「展开」，一场不露'), web ? (await all()).length === 2 && title.test(await head(pg, web)) && (await more1()) === '另外 5 场' && (await ex()) === 'false'
      : (await all()).length === 0 && (await rows(pg, web)).length === 2 && title.test(await head(pg, web)) && (await more1()) === '展开' && (await ex()) === 'false', [await head(pg, web), await more(pg, web), await all()]);
    await unfold(pg, web);
    T(F + ' 展开后全露，按钮变「收起」', (await all()).length === 7 && (await more1()) === '收起' && (await ex()) === 'true', await more(pg, web));
    await pg.click(view(web) + ' [data-csn-fold][aria-expanded="true"] >> nth=0'); await pg.settle(300);
    T(F + ' 点「收起」：一场都不露，标题还在', (await all()).length === 0 && title.test(await head(pg, web)) && (await more1()) === (web ? '展开 7 场' : '展开'), [await head(pg, web), await more(pg, web), await all()]);
    await E(pg, () => snRedraw()); await pg.settle(300);
    T(F + ' 重画以后还是收起的', (await all()).length === 0);
    await unfold(pg, web);
    let ev = await rows(pg, web);
    const clubsOnly = ev.filter(r => !/Courts/.test(r));
    T(F + ' 俱乐部单独一个框，里面没有球友局，时段卡里没有俱乐部', await E(pg, v => { const x = document.querySelector(v + ' .csn-box'); return !!x && x.querySelectorAll('.ag-cell').length ? x.querySelectorAll('.ag-cell.today .row-csn').length === 7 && !x.querySelector(':not(.row-csn):is(.gr, .gc)') : x.querySelectorAll('.row-csn').length === 7 && !x.querySelector(':not(.row-csn):is(.gr, .gc)') && document.querySelectorAll(v + ' .row-csn').length === x.querySelectorAll('.row-csn').length }, view(web)));
    T(F + ' 点开：球友局在前，俱乐部 7 场跟在后面、按时间排', /Courts/.test(ev[0]) && /Courts/.test(ev[1]) && clubsOnly.length === 7 && JSON.stringify(clubsOnly.map(r => r.slice(0, 5))) === JSON.stringify(clubsOnly.map(r => r.slice(0, 5)).sort()), ev);
    T(F + ' 只给会员的、没写时间的、太旧的不列', !(await all()).some(r => /Albert|No Time|Old Data/.test(r)), await all());
    T(F + ' 俱乐部行：有费用，不写缺几人；费用没写 =「费用待定」', (await all()).every(r => /\$\d+|费用待定|免费/.test(r) && !/缺\d|收藏/.test(r)), await all());
    const c6 = await all();
    T(F + ' 要报名的标「需预订」，能直接去的不打标签', /需预订/.test(c6.find(r => /Carlton/.test(r))) && !/需/.test(c6.find(r => /Mentone/.test(r))), c6);
    T(F + ' 开始前不倒计时，只写时间', !c6.some(r => /后开始/.test(r)), c6);
    T(F + ' 版面不横向溢出，长俱乐部名省略不撑开', await E(pg, () => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.row-csn')].every(c => c.scrollWidth <= c.clientWidth + 1)));
    await E(pg, () => snRedraw()); await pg.settle(300);
    T(F + ' 重画以后还是展开的', (await ex()) === 'true' && (await all()).length === 7);
    // 每分钟 / 切回前台：开始了写「已开始」，都结束了就没了
    await later(pg, 105); await pg.settle(300);
    T(F + ' 19:45 切回前台：开始了的写「已开始」', /已开始/.test((await all()).find(r => /Mentone/.test(r)) || ''), await all());
    await later(pg, 106); await pg.settle(300);
    T(F + ' 21:31：今天的俱乐部都结束了，从列表消失', (await all()).length === 0, await all()); await ctx.close();

    // ②' 距离：和球局同一个圈
    ({ pg, ctx } = await open({ web, items: WEEK }));
    await disc(pg, { radius: 2, games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
    const near = await clubRows(pg);
    T(F + ' 距离 2 km：只剩圈内的 Carlton', near.length === 1 && /Carlton/.test(near[0]), near);
    await ctx.close();

    // ②'' 筛选、没有球局的日子
    ({ pg, ctx } = await open({ web, items: WEEK }));
    await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
    await E(pg, () => { F.types.add('singles'); render() }); await pg.settle(300);
    T(F + ' 开着球局筛选：照样露 2 场并写「不受筛选影响」', (await clubRows(pg)).length === 2 && (web ? /^Club Social不受筛选影响$/ : /7 场 · 不受筛选影响/).test(await head(pg, web)), await head(pg, web));
    await E(pg, () => { F.types.clear() }); await disc(pg, { games: false });
    T(F + ' 当天没有球友局：默认露 2 场（最近的）+「另外 5 场」', (await clubRows(pg)).length === 2 && /另外 5 场/.test(await more(pg, web)), await more(pg, web));
    T(F + ' 没有球友局：也是露 2 场', (await clubRows(pg)).length === 2 && !/这几天还没有球局|这天还没有球局/.test(await txt(pg, view(web))), await txt(pg, view(web)));
    if (!web) {
      T('PWA 写一句「这天还没有球友局 · 发起一局」', /这天还没有球友局发起一局/.test(await txt(pg, '#calView .csn-nogame')), await txt(pg, '#calView'));
      T('PWA 日期条：只有俱乐部的日子是浅点，什么都没有的日子不画点', await E(pg, () => { const q = n => document.querySelector('#week .wd[data-day="' + n + '"] i span'); return q(0).className === 'c' && q(3).className === 'c' && +getComputedStyle(q(0)).opacity < 1 && q(5).className === 'e' && getComputedStyle(q(5)).visibility === 'hidden' }));
      await pg.click('#week .wd[data-day="3"]'); await pg.settle(300);
      T('PWA 点周六：只有那天的场，没有跨天长列表', await E(pg, () => document.querySelectorAll('#calView .row-csn').length === 1 && /09:00/.test(document.querySelector('#calView .row-csn').textContent)), await txt(pg, '#calView'));
    }
    await ctx.close();

    // ③ 详情
    ({ pg, ctx, S } = await open({ web }));
    await disc(pg); await wait(pg, () => !!document.querySelector('[data-csn-fold]')); await unfold(pg, web);
    await pg.click(view(web) + ' [data-csn-open="1"] >> nth=0'); await wait(pg, () => location.hash === '#/social/1' && /到了去会所登记/.test((document.getElementById('snDet') || {}).textContent || ''));
    T(F + ' 点一下直接进详情（今晚 19:30）：会员和非会员价并排同级；能直接去 = 底部不放按钮、没有导航', (await shown(pg)) && await E(pg, () => { const d = document.getElementById('snDet'), p = [...d.querySelectorAll('.csn-price>div')].map(e => e.textContent), f = [...d.querySelectorAll('.csn-price b')].map(e => getComputedStyle(e).fontSize);
      return /19:30/.test(d.textContent) && !/21:30/.test(d.textContent) && p.join() === '会员$5,非会员$10' && f[0] === f[1] && /能不能去能去，不用报名怎么参加到了去会所登记、付钱水平所有水平打法双打场地人造草 \/ 红土 · 6 片 · 有灯光带什么球拍提供灯光、球/.test(d.querySelector('.csn-kv').textContent) &&
      !d.querySelector('.csn-bar') && !/导航/.test(d.textContent) && !d.querySelector('a[href*="maps"]') && (d.querySelector('.csn-site') || {}).href === 'https://example.org/social' && /有信息要更新？/.test(d.textContent) }), await det(pg));
    if (web) {
      await pg.keyboard.press('Escape'); await wait(pg, () => document.getElementById('snPage').hidden);
      T('Web Esc：关掉详情，回到发现', !(await shown(pg)) && !/social/.test(await E(pg, () => location.hash)));
      await pg.click('#colC [data-csn-open="1"] >> nth=0'); await wait(pg, () => !document.getElementById('snPage').hidden);
      await pg.mouse.click(200, 500); await wait(pg, () => document.getElementById('snPage').hidden);
      T('Web 点遮罩：也关掉', !(await shown(pg)) && !/social/.test(await E(pg, () => location.hash)));
    } else {
      await pg.goBack(); await wait(pg, () => document.getElementById('snPage').hidden);
      T('PWA 返回键：详情 → 发现页', !(await shown(pg)) && !/social/.test(await E(pg, () => location.hash)));
    }
    await ctx.close();
    ({ pg, ctx } = await open({ web, at: '22:00', url: '/#/social/1' }));
    await wait(pg, () => /今晚这场已结束/.test((document.getElementById('snDet') || {}).textContent || ''));
    T(F + ' 直接打开已经结束的那场：写「今晚这场已结束」和下一次', /今晚这场已结束[\s\S]*下一次：周三 10 月 21 日 19:30/.test(await det(pg)), await det(pg));
    await pg.click('#snDet [data-csn="close"]'); await wait(pg, () => document.getElementById('snPage').hidden);
    T(F + ' 直接打开链接进来的：返回 = 发现页', !(await shown(pg)) && !/social/.test(await E(pg, () => location.hash))); await ctx.close();
    ({ pg, ctx } = await open({ web, url: '/#/social/8' }));
    await wait(pg, () => /No Time TC/.test((document.getElementById('snDet') || {}).textContent || ''));
    T(F + ' 直接打开没写开始时间的那场：写「时间待定」', await E(pg, () => /时间待定/.test((document.querySelector('#snDet .csn-when') || {}).textContent || '')));
    T(F + ' 场地信息查不到：不显示「场地」，不写没灯', !/场地|没灯|无灯/.test(await det(pg)), await det(pg)); await ctx.close();
    // 更正被采纳的通知（social_fixed，迁移 20270216）：开关开 = 收、文案、点开去那一场；开关关 = 不收
    const fx = [{ id: 91, kind: 'social_fixed', social_no: 1, game_id: null, actor_id: null, read_at: null, created_at: new Date().toISOString() }];
    ({ pg, ctx } = await open({ web }));
    const nf = await E(pg, r => { const l = nbqNtfList(r, 'me', new Set(), new Set(), {}); return { n: l.length, no: l[0] && l[0].social_no, t: l[0] ? ntfText(l[0]) : null } }, fx);
    T(F + ' 更正被采纳的通知：收进消息列表，带活动编号，文案写「已经改好了」', nf.n === 1 && nf.no === 1 && /已经改好了/.test(nf.t[0]), nf);
    await E(pg, r => nrOpen(nbqNtfList(r, 'me', new Set(), new Set(), {})[0]), fx);
    T(F + ' 点开这条通知 = 去那一场的详情', await wait(pg, () => location.hash === '#/social/1'), await E(pg, () => location.hash)); await ctx.close();
    ({ pg, ctx } = await open({ web, flag: '0' }));
    T(F + ' 开关关着：不收这种通知', await E(pg, r => nbqNtfList(r, 'me', new Set(), new Set(), {}).length === 0, fx)); await ctx.close();
    // 截图回归看到的两处（#1981）：今天停办已有红框，停办列表不再说一遍；「不在了」卡片和正文一样留边
    ({ pg, ctx } = await open({ web, url: '/#/social/1', items: [{ ...ITEMS[0], cx: [{ date: TODAY, note: '场地维修' }, { date: '2026-10-21', note: null }] }] }));
    await wait(pg, () => /这天停办/.test((document.getElementById('snDet') || {}).textContent || ''));
    T(F + ' 今天停办：红框说一次，下面的停办列表只列以后的', await E(pg, () => { const d = document.getElementById('snDet'), l = d.querySelector('.csn-cx');
      return (d.textContent.match(/场地维修/g) || []).length === 1 && !!l && /10 月 21 日 停一次/.test(l.textContent) && !/今晚|今天/.test(l.textContent) }), await det(pg)); await ctx.close();
    ({ pg, ctx } = await open({ web, url: '/#/social/999' }));
    await wait(pg, () => /这场活动不在了/.test((document.getElementById('snDet') || {}).textContent || ''));
    T(F + ' 「这场活动不在了」卡片左右留边，不贴详情页两边', await E(pg, () => { const e = document.querySelector('#snDet .csn-empty'), p = document.getElementById('snDet'), a = e.getBoundingClientRect(), b = p.getBoundingClientRect();
      return a.left - b.left >= 12 && b.right - a.right >= 12 }), await E(pg, () => [document.querySelector('#snDet .csn-empty')?.getBoundingClientRect().left, document.getElementById('snDet')?.getBoundingClientRect().left])); await ctx.close();

    // 分享、主按钮
    ({ pg, ctx } = await open({ web }));
    await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
    await E(pg, () => { window.__sh = []; Object.defineProperty(navigator, 'share', { configurable: true, value: d => { window.__sh.push(d); return Promise.resolve() } }) });
    await pg.click(view(web) + ' [data-csn-open="1"] >> nth=0'); await wait(pg, () => !!document.querySelector('#snDet [data-csn="share"]'));
    await pg.click('#snDet [data-csn="share"]'); await pg.settle(200);
    T(F + ' 分享：带时间、俱乐部和这场的链接', await E(pg, () => { const d = window.__sh[0]; return !!d && /周三 19:30 Mentone TC/.test(d.title) && /#\/social\/1$/.test(d.url) }), await E(pg, () => window.__sh));
    T(F + ' 详情没有收藏按钮', await E(pg, () => !document.querySelector('#snDet [data-csn="fav"]') && !/收藏/.test(document.getElementById('snDet').textContent)));
    await ctx.close();
    for (const [no, act, label, href] of [[3, 'join', '去官网预订', /^https:\/\/example\.org\/book$/]]) {
      ({ pg, ctx } = await open({ web, url: '/#/social/' + no, items: WEEK }));
      await wait(pg, a => !!document.querySelector('#snDet [data-act="' + a + '"]'), act);
      const a = await E(pg, () => { const b = document.querySelectorAll('#snDet .csn-bar a'); return { n: b.length, t: b[0] && b[0].textContent, h: b[0] && b[0].getAttribute('href'), nav: !!document.querySelector('#snDet .csn-nav') } });
      T(F + ' ' + no + ' 号的主按钮：' + label + '，只有一个，没有导航', a.n === 1 && a.t === label && href.test(a.h) && !a.nav, a);
      T(F + ' ' + no + ' 号：接口给了邮箱也没有邮件入口', await E(pg, () => !document.querySelector('#snDet a[href^="mailto:"]') && !/邮件/.test(document.getElementById('snDet').textContent))); await ctx.close();
    }
    ({ pg, ctx } = await open({ web, url: '/#/social/4', items: WEEK }));
    await wait(pg, () => !!document.querySelector('#snDet .csn-src'));
    T(F + ' 只给会员的那场：底部不放按钮', await E(pg, () => !document.querySelector('#snDet .csn-bar'))); await ctx.close();
    ({ pg, ctx } = await open({ web, url: '/#/social/1', items: [{ ...ITEMS[0], no: 1, fee_member: null, fee_visitor: null }] }));
    await wait(pg, () => !!document.querySelector('#snDet .csn-src'));
    T(F + ' 两种价格都没查到：一行「费用：俱乐部没公布」', await E(pg, () => document.querySelector('#snDet .csn-price').textContent === '费用：俱乐部没公布')); await ctx.close();
    // ③' 假期提醒：公共假期请电话确认、主按钮换成打电话；学校假期轻一句；平常日子不写
    for (const [date, phone, re, call, name] of [['2026-11-03', '03 9555 0101', /公共假期（赛马节）.*电话确认后再去.*03 9555 0101/, true, '公共假期有电话'], ['2026-11-03', null, /公共假期（赛马节）.*先向俱乐部确认/, false, '公共假期没电话'], ['2026-12-21', null, /学校假期/, false, '学校假期'], ['2026-12-25', null, /12 月 25 日是公共假期（圣诞节）/, false, '圣诞节'], ['2026-12-30', null, /学校假期到 1 月 27 日/, false, '年末学校假期'], ['2027-01-27', null, /学校假期到 1 月 27 日/, false, '假期最后一天'], ['2027-01-28', null, null, false, '开学第一天'], ['2026-10-20', '03 9555 0101', null, false, '平常日子']]) {
      const item = { ...ITEMS[0], no: 1, date, phone, nx: [{ date, start: ITEMS[0].start, end: ITEMS[0].end }] };
      ({ pg, ctx } = await open({ web, url: '/#/social/1', items: [item] }));
      await wait(pg, () => !!document.querySelector('#snDet .csn-src'));
      const h = await E(pg, () => ({ note: (document.querySelector('#snDet .csn-hol') || {}).textContent || '', btn: (document.querySelector('#snDet .csn-bar a') || {}).textContent || '', href: (document.querySelector('#snDet .csn-bar a') || { getAttribute: () => '' }).getAttribute('href') }));
      T(F + ' ' + name + '：详情提醒和主按钮', (re ? re.test(h.note) : h.note === '') && (call ? h.btn === '打电话确认' && h.href === 'tel:0395550101' : h.btn !== '打电话确认'), h); await ctx.close();
    }
    // 所有者 12-28：假期提示只说一次、只占一行、在卡片外面；场次行不再逐张写「公共假期」，电脑在那一列的日期头标
    const HOL = [IT(1, MEN, { date: '2026-11-03' }), IT(2, PAT, { date: '2026-11-03', start: '19:00' })];
    ({ pg, ctx } = await open({ web, items: HOL }));
    await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]') || SN.state === 'ok');
    const hol = await E(pg, web => { const off = 20, box = document.createElement('div'); box.innerHTML = web ? snBands([off, off + 1]) : snBands(off).box();
      const n = s => box.querySelectorAll(s).length, t = s => [...box.querySelectorAll(s)].map(e => e.textContent).join('|');
      return { line: t('.csn-holline'), lines: n('.csn-holline'), inCard: n('.csn-box .csn-holline') + n('.ag .csn-hol'), rows: t('.row-csn'), pill: t('.csn-pub'), cols: n('.csn-col') } }, web);
    T(F + ' 公共假期：提示一行、在卡片外，场次行不写；电脑只在有场次的那一列日期头标一次', hol.lines === 1 && hol.inCard === 0 && hol.line === '公共假期场次可能取消，前往前请到官网确认' && !/公共假期/.test(hol.rows) && hol.rows.length > 0 && (web ? hol.pill === '公共假期' && hol.cols === 2 : hol.pill === ''), hol);
    const sec = await E(pg, () => [snSecHTML('', false, '2027-01-27'), snSecHTML('', true, '2027-01-27'), snSecHTML('', false, '')].map(h => { const d = document.createElement('div'); d.innerHTML = h; return [...d.querySelectorAll('.csn-holline')].map(e => e.textContent) }));
    T(F + ' 列表顶上一行「前往前到官网确认」，假期时并进同一行', JSON.stringify(sec) === JSON.stringify([['学校假期至 1 月 27 日，前往前请到官网确认'], ['公共假期及学校假期（至 1/27），前往前请到官网确认'], ['前往前请到官网确认']]), sec);
    if (!web) { const sch = await E(pg, () => { const c = snClock(), off = d => Math.round((Date.parse(d) - Date.parse(c.today)) / 864e5), x = snItems()[0];
        return ['2026-12-19', '2026-12-20'].map(d => { window.snOn = () => [{ x: { ...x, date: d }, c, dist: 1 }]; return /学校假期/.test(snBands(off(d)).box()) }) });
      T(F + ' 学校假期只在今天和假期头一天提，不每天重复', sch[0] === true && sch[1] === false, sch) }
    await ctx.close();
    // 附近场次多（所有者 12-28：像被淹没）：默认最近 2 场 → 再看到最近 6 场 → 全部 → 收起
    const MANY = Array.from({ length: 12 }, (_, i) => IT(40 + i, V('m' + i, 'Club' + i + ' Tennis Club', 'C' + i + ' TC', 'X', -37.81 - (12 - i) * 0.012, 144.963), { start: '19:' + String(10 + i), km: 12 - i }));
    ({ pg, ctx } = await open({ web, items: MANY }));
    await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
    const step = async () => [(await clubRows(pg)).map(t => (/C(\d+) TC/.exec(t) || [])[1]).join(), (await more(pg, web)).split(' | ')[0].trim()];
    const got = [await step()];
    for (let i = 0; i < 3; i++) { await pg.click(view(web) + ' [data-csn-fold] >> nth=0'); await pg.settle(300); got.push(await step()) }
    T(F + ' 场次多：最近 2 场 →「再看 4 场」→「全部 12 场」→「收起」→ 一场不露', JSON.stringify(got.slice(0, 3)) === JSON.stringify([['10,11', '再看 4 场'], ['6,7,8,9,10,11', '全部 12 场'], ['0,1,2,3,4,5,6,7,8,9,10,11', '收起']]) && got[3][0] === '' && got[3][1] === (web ? '展开 12 场' : '展开'), got);
    await ctx.close();
    // ③″ 纠错表单（方案 §5.2–5.4）
    ({ pg, ctx, S } = await open({ web, url: '/#/social/1' }));
    await wait(pg, () => !!document.querySelector('#snDet [data-csn="wrong"]'));
    await pg.click('#snDet [data-csn="wrong"]'); await wait(pg, () => !!document.querySelector('#snForm .csn-form'));
    T(F + ' 表单：标题、四行现值、没改不能提交', await E(pg, () => { const f = document.getElementById('snForm'); return location.hash === '#/social/1/fix' && f.querySelector('h2').textContent === '哪些信息要更新一下？' && f.querySelectorAll('.csn-fr').length === 4 && f.querySelector('[data-fixa="send"]').disabled && /会员 \$5，非会员 \$10/.test(f.textContent) }), await txt(pg, '#snForm'));
    await pg.click('#snForm [data-fixa="edit"][data-k="fee"]'); await pg.fill('#csn_fee_visitor', '12');
    await E(pg, () => { window.__n = 0; snRedraw(); snVis() });
    T(F + ' 详情重画、切回前台不丢填写', await E(pg, () => document.getElementById('csn_fee_visitor').value === '12' && !document.querySelector('#snForm [data-fixa="send"]').disabled));
    pg.once('dialog', d => d.dismiss()); await E(pg, () => history.back()); await pg.settle(600);
    T(F + ' 有改动时返回先问，取消 = 留在表单', await E(pg, () => location.hash === '#/social/1/fix' && !document.getElementById('snForm').hidden && document.getElementById('csn_fee_visitor').value === '12'), await E(pg, () => location.hash));
    await E(pg, () => { ME = null; window.__why = ''; openAuth = (n, w) => { window.__why = w; window.__next = n } });
    await pg.click('#snForm [data-fixa="send"]');
    T(F + ' 未登录：点提交才要登录，内容还在', await E(pg, () => { window.__next(); return /登录后提交/.test(window.__why) && document.getElementById('csn_fee_visitor').value === '12' }));
    const posts = [];
    await E(pg, () => { ME = { id: 'me' }; window.__posts = []; window.__r = { ok: false, code: 'venue_suggest_limit', status: 429 }; NBQ_NET.post = async (p, b, o) => { window.__posts.push({ p, b, idem: o && o.idem }); await new Promise(r => setTimeout(r, 150)); return window.__r } });
    const send = () => E(pg, () => { const b = document.querySelector('#snForm [data-fixa="send"]'); b.click(); const c = document.querySelector('#snForm [data-fixa="send"]'); c.click() });
    for (const [r, re, name] of [[{ ok: false, code: 'venue_suggest_limit', status: 429 }, /过几天再来/, '限频'], [{ ok: false, code: 'venue_new_account', status: 403 }, /24 小时/, '新号'], [{ ok: false, code: 'social_off', status: 403 }, /暂时关闭/, '开关关'], [{ ok: false, code: 'invalid', detail: 'note_contact', status: 422 }, /手机号/, '备注带联系方式'], [{ ok: false, code: 'network', status: 0 }, /内容还在/, '断网']]) {
      await E(pg, x => { window.__r = x; window.__posts = [] }, r); await send(); await pg.settle(500);
      const g = await E(pg, () => ({ err: document.querySelector('#snForm .csn-ferr').textContent, v: document.getElementById('csn_fee_visitor').value, n: window.__posts.length, k: window.__posts[0] && window.__posts[0].idem }));
      posts.push(g.k); T(F + ' ' + name + '：写明原因、内容保留、连点只发一条', re.test(g.err) && g.v === '12' && g.n === 1, g);
    }
    await E(pg, () => { window.__trk = []; window.__snTrk0 = track; track = (ev, p) => window.__trk.push([ev, p]) });
    await E(pg, () => { window.__r = { ok: false, code: 'venue_suggest_limit', status: 429 } }); await send(); await pg.settle(500);
    await E(pg, () => { window.__r = { ok: true, data: {} }; window.__posts = [] }); await send(); await pg.settle(500);
    const sent = await E(pg, () => window.__posts);
    const trk = await E(pg, () => window.__trk.filter(t => t[0] === 'social_act').map(t => t[1])); await E(pg, () => { track = window.__snTrk0 });
    T(F + ' 埋点：提交失败带原因码、成功记一次（提交漏斗）', trk.some(t => t.act === 'send_fail' && t.code === 'venue_suggest_limit' && t.no === 1) && trk.filter(t => t.act === 'sent').length === 1, trk);
    T(F + ' 提交成功：一条请求、改费用是 update、带幂等键；感谢页', sent.length === 1 && sent[0].p === '/api/venues/suggest' && sent[0].b.op === 'update' && sent[0].b.changes.fee_visitor === 12 && sent[0].b.session_no === 1 && !!sent[0].idem && /收到了，谢谢你/.test(await txt(pg, '#snForm')), sent);
    const noOk = await E(pg, () => !document.querySelector('#snForm .csn-empty button'));
    await pg.click('#snForm [data-fixa="back"]'); await pg.settle(500);
    T(F + ' 感谢页没有「好的」按钮，左上返回 → 回详情', noOk && await E(pg, () => location.hash === '#/social/1' && document.getElementById('snForm').hidden)); await ctx.close();
    // ③‴ 空日子点「发起一局」带上那一天（手机端有这个入口）
    if (!web) {
      ({ pg, ctx } = await open({ web, items: WEEK })); await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('.csn-nogame'));
      await E(pg, () => { if (!ME) ME = { id: 'me', nickname: '我', ntrp: 3.5, gender: 'm', home_club_ids: [] }; ME.pact_at = ME.pact_at || '2026-01-01'; window.acctGuard = () => false; UI.day = 3; render() }); await pg.settle(400);
      const sel = await E(pg, () => (document.querySelector('#calView [data-a="create"]') || {}).outerHTML || '');
      await pg.click('#calView [data-a="create"] >> nth=0'); await pg.settle(600);
      T('PWA 空日子「发起一局」：表单里选中的是那一天', /data-ngday="3"/.test(sel) && await E(pg, () => !!NG && NG.o === 3), { sel, o: await E(pg, () => NG && NG.o) }); await ctx.close();
    }
    // ④ 地图：同一天两类
    ({ pg, ctx } = await open({ web, items: WEEK }));
    await disc(pg); await wait(pg, () => !!document.querySelector('[data-csn-fold]')); await toMap(pg, web);
    await wait(pg, () => document.querySelectorAll('#mapEl .csn-pin').length >= 3);
    const pins = await E(pg, () => ({ club: [...document.querySelectorAll('#mapEl .csn-pin')].map(p => p.textContent), game: document.querySelectorAll('#mapEl .pin').length, round: getComputedStyle(document.querySelector('#mapEl .csn-pin')).borderTopLeftRadius }));
    T(F + ' 地图：球局和当天俱乐部都在（俱乐部 7 家全画，不受每段 3 家限制），胶囊形图钉', pins.club.length === 7 && pins.game >= 1 && parseFloat(pins.round) > 100 && pins.club.some(t => /Mentone TC19:30/.test(t)), pins);
    T(F + ' 只给会员的不上地图', !pins.club.some(t => /Albert/.test(t)));
    if (web) {
      T('Web 图例多一项「Club Social」', /Club Social/.test(await txt(pg, '.mapleg')));
      await E(pg, () => [...document.querySelectorAll('#mapEl .csn-pin')].find(p => /20:00/.test(p.textContent)).closest('.leaflet-marker-icon').click()); await wait(pg, () => location.hash === '#/social/7');
      T('Web 点俱乐部图钉：右边滑出详情', (await shown(pg)) && /Very Long/.test(await det(pg)));
      await E(pg, () => snLeave()); await pg.settle(600); await E(pg, () => MAP.lf.setZoom(9, { animate: false })); await pg.settle(600);
      const full = await E(pg, () => document.querySelectorAll('#mapEl .csn-pin:not(.dot)').length), total = await E(pg, () => document.querySelectorAll('#mapEl .csn-pin').length);
      await E(pg, () => { window.__full = []; const f = () => { window.__full.push(document.querySelectorAll('#mapEl .csn-pin:not(.dot)').length); if (window.__full.length < 30) requestAnimationFrame(f) }; requestAnimationFrame(f);
        document.querySelector('#mapEl .csn-pin:not(.dot)').closest('.leaflet-marker-icon').click() });
      await wait(pg, () => window.__full.length >= 30);
      const seen = await E(pg, () => Math.max(...window.__full));
      T('Web 缩小后点胶囊：重画时不闪出其他胶囊', full < total && seen <= full + 1, { full, total, seen });
    } else {
      const car = () => E(pg, () => [...document.querySelectorAll('#car .mcard')].map(c => c.dataset.sel));
      T('PWA 底部卡片：两类混在一起横滑（2 局 + 7 家）', (await car()).length === 9 && (await car()).filter(x => /^sn:/.test(x)).length === 7, await car());
      const times = await E(pg, () => [...document.querySelectorAll('#car .mcard .eyebrow')].map(e => e.textContent.slice(-5)));
      T('PWA 卡片时间从早到晚', times.length === 9 && JSON.stringify(times) === JSON.stringify([...times].sort()), times);
      await E(pg, () => [...document.querySelectorAll('#mapEl .csn-pin')].find(p => /20:00/.test(p.textContent)).closest('.leaflet-marker-icon').click()); await pg.settle(900);
      const st = () => E(pg, () => ({ sel: UI.sel, pin: (document.querySelector('#mapEl .csn-pin.sel') || {}).textContent, game: document.querySelectorAll('#mapEl .pin.sel').length,
        inView: (() => { const c = document.querySelector('#car [data-sel="' + UI.sel + '"]'); if (!c) return false; const a = c.getBoundingClientRect(), s = document.getElementById('car').getBoundingClientRect(); return a.left >= s.left - 2 && a.right <= s.right + 2 })() }));
      T('PWA 点俱乐部图钉：那家选中、卡片滑过去、球局图钉取消选中', await (async () => { const m = await st(); return m.sel === 'sn:v7' && /20:00/.test(m.pin) && m.game === 0 && m.inView })(), await st());
      await E(pg, () => { snMinute(); SN.sig = null; snRedraw() }); await pg.settle(600);
      T('PWA 重画以后选中还是那家', (await st()).sel === 'sn:v7', await st());
      await E(pg, () => { const c = document.getElementById('car'); c.scrollLeft = 0 }); await pg.waitForTimeout(400); await pg.settle(300);
      T('PWA 横滑回第一张：图钉选中跟着换', (await st()).sel === 'sn:v10', await st());
      await E(pg, () => MAP.lf.setZoom(7, { animate: false })); await pg.settle(500);
      T('PWA 缩小到叠在一起：有的缩成圆点，选中的不缩', await E(pg, () => !!document.querySelector('#mapEl .csn-pin.dot') && !document.querySelector('#mapEl .csn-pin.sel.dot')));
      await pg.click('#car .csn-mcard[data-sel="sn:v10"]'); await wait(pg, () => location.hash === '#/social/10');
      T('PWA 点俱乐部卡片：进详情', await shown(pg));
      await pg.goBack(); await wait(pg, () => document.getElementById('snPage').hidden);
      T('PWA 返回还在地图', await E(pg, () => UI.mode === 'map' && !document.getElementById('mapView').hidden));
      await E(pg, () => { UI.sel = null }); await disc(pg, { games: false });
      T('PWA 没有球局：不再说「附近没有球局」，只有俱乐部卡', !/没有球局/.test(await txt(pg, '#car')) && (await car()).every(x => /^sn:/.test(x)), await car());
    }
    await ctx.close();

    // ⑤ 熄灭 / 失败 / 有定位
    ({ pg, ctx } = await open({ web, api: { off: true } })); await disc(pg); await pg.settle(500);
    T(F + ' 服务器熄灭（403 social_off）：发现页只有球局', (await clubRows(pg)).length === 0 && (await rows(pg, web)).length === 2); await ctx.close();
    ({ pg, ctx } = await open({ web, api: { fail: 99 } })); await disc(pg); await pg.settle(500);
    T(F + ' 接口失败：不挡首页', (await clubRows(pg)).length === 0 && (await rows(pg, web)).length === 2);
    T(F + ' 接口失败：说一声并给「重试」', /场次暂时没取到/.test(await txt(pg, view(web))) && !!(await pg.$(view(web) + ' [data-csn-retry]')), await txt(pg, view(web))); await ctx.close();
    ({ pg, ctx, S } = await open({ web, api: { fail: 1 } })); await disc(pg); await pg.settle(500);
    await pg.click(view(web) + ' [data-csn-retry]'); await wait(pg, v => !!document.querySelector(v + ' [data-csn-fold]'), view(web));
    T(F + ' 点「重试」：场次回来，提示消失', !(await pg.$('[data-csn-retry]')) && !!(await pg.$(view(web) + ' [data-csn-fold]')), await txt(pg, view(web))); await ctx.close();
    ({ pg, ctx } = await open({ web, items: [ITEMS[0]] })); await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('.row-csn'));
    T(F + ' 只有 1 场且已露出：不写「收起」', (await clubRows(pg)).length === 1 && !(await pg.$(view(web) + ' [data-csn-fold]')), await txt(pg, view(web))); await ctx.close();
    ({ pg, ctx, S } = await open({ web, loc: { lat: -37.98, lng: 145.06, label: 'Mentone', source: 'gps' } })); await disc(pg, { radius: 20 }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
    T(F + ' 有定位：请求带 lat / lng / km=30', S.log.some(x => x.p === '/api/social' && x.q.lat === '-37.98000' && x.q.lng === '145.06000' && x.q.km === '30'), S.log);
    await E(pg, () => { F.radius = 50; setLoc(-37.81, 144.96, 'Carlton', 'gps', 30) }); await pg.settle(600);
    T(F + ' 换位置 / 放大距离：按新位置重取，km 跟着放大', (l => l.q.lat === '-37.81000' && l.q.km === '50')(S.log.filter(x => x.p === '/api/social').slice(-1)[0]), S.log.slice(-1));
    await ctx.close();
  }
  // ⑧ 埋点与「和写的一样吗」（手机和电脑各一遍）
  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA';
    let { pg, ctx } = await open({ web });
    await E(pg, () => { window.AN_LOG = []; AN.off = false });
    await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
    await E(pg, () => { SN_SEEN.clear(); render() }); await pg.settle(300);   // 打开页面时记过一次，接好记录器后重来
    const ev = () => E(pg, () => window.AN_LOG.filter(e => /^social_/.test(e.ev)).map(e => [e.ev, e.props]));
    await pg.click(view(web) + ' [data-csn-open="3"] >> nth=0').catch(async () => { await unfold(pg, web); await pg.click(view(web) + ' [data-csn-open="3"] >> nth=0') });
    await wait(pg, () => !!document.querySelector('#snDet a[data-act]'));
    T(F + ' 记了看到列表、打开详情（从列表进）', (await ev()).some(e => e[0] === 'social_list' && e[1].n > 0) && (await ev()).some(e => e[0] === 'social_open' && e[1].no === 3 && e[1].via === 'app'), await ev());
    await E(pg, () => document.querySelector('#snDet a[data-act]').addEventListener('click', e => e.preventDefault()));
    await pg.click('#snDet a[data-act]');
    const saved = await E(pg, () => JSON.parse(localStorage.getItem('nbq_sn_ask') || 'null'));
    T(F + ' 点报名：记一条事件，本机记下那场（编号、日期、名字）', (await ev()).some(e => e[0] === 'social_act' && e[1].act === 'join') && saved && saved.no === 3 && saved.date === TODAY && /Carlton/.test(saved.name), [saved, await ev()]);
    await E(pg, () => snLeave()); await pg.settle(300);
    T(F + ' 当天不问', await E(pg, () => !document.querySelector('.csn-ask')));
    await E(pg, () => { const a = JSON.parse(localStorage.getItem('nbq_sn_ask')); a.date = '2026-10-13'; localStorage.setItem('nbq_sn_ask', JSON.stringify(a)); render() }); await pg.settle(300);
    T(F + ' 过了那一天：列表上方问一次，只问一处', await E(pg, () => document.querySelectorAll('.csn-ask').length === 1) && /和这里写的一样吗/.test(await txt(pg, '.csn-ask')), await txt(pg, view(web)));
    await pg.click('.csn-ask [data-csn-ask="time"]'); await pg.settle(600);
    T(F + ' 答「时间不对」：记事件、打开那场详情、以后不再问', (await ev()).some(e => e[0] === 'social_feedback' && e[1].ans === 'time' && e[1].no === 3) && await E(pg, () => location.hash === '#/social/3' && !document.querySelector('.csn-ask') && !localStorage.getItem('nbq_sn_ask')), await ev());
    await E(pg, () => snLeave()); await pg.settle(300);
    T(F + ' 太久的（超过 14 天）直接丢掉', await E(pg, () => { localStorage.setItem('nbq_sn_ask', JSON.stringify({ no: 3, date: '2026-09-01', name: 'x' })); render(); return !document.querySelector('.csn-ask') && !localStorage.getItem('nbq_sn_ask') }));
    await ctx.close();
  }


  // ⑧ 问清再去（0636）：开关默认关；开了只列名字、区、官方页面和英文询问，没有时间价格；已上线的俱乐部不列；social 熄灭时不画
  const tierSrc = fs.readFileSync(path.join(DIR, 'src/shared/script/0636-社交夜_问清再去.js'), 'utf8');
  const data = JSON.parse('[' + tierSrc.split('const SN_ASK_CLUBS=[')[1].split('];')[0] + ']');
  T('清单每行只有 名字 / 区 / 网址 / 经纬度，网址是 https 或 http、不是汇总站和社交页', data.length > 0 && data.every(r => r.length === 5 && /^https?:\/\//.test(r[2]) && !/melbourneplaygrounds|playsport|facebook|instagram/.test(r[2])), data.filter(r => r.length !== 5).slice(0, 3));
  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA', V0 = web ? '#colC' : '#calView';
    const boot = async (ask, o = {}) => { const h = await open({ web, ...o }); if (ask) await h.ctx.addInitScript(() => localStorage.setItem('nbq_ff_social_ask', '1'));
      if (ask) { await h.pg.reload(); await h.pg.settle(900); await E(h.pg, () => { LOC.asked = true; try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } }) }
      await disc(h.pg, { games: false }); await wait(h.pg, () => SN.state === 'ok' || SN.state === 'off'); await h.pg.settle(300); return h };
    let h = await boot(false);
    T(F + ' 问清再去默认关：不画', await E(h.pg, () => !NBQ_SOCIAL_ASK_ON && !document.querySelector('.csn-tier'))); await h.ctx.close();
    h = await boot(true, { items: [ITEMS[0]] });
    const btn = V0 + ' .csn-tier [data-csn-fold="ask"]';
    T(F + ' 开了：默认收起，只有一个按钮带家数', /问清再去 · \d+ 家俱乐部/.test(await txt(h.pg, btn)) && await E(h.pg, () => !document.querySelector('.csn-tier li')), await txt(h.pg, V0));
    await h.pg.click(btn); await h.pg.settle(300);
    const body = await txt(h.pg, V0 + ' .csn-tier li');
    T(F + ' 展开：有俱乐部和官方页面链接，不写时间价格，已上线的不列', body.includes('Tennis Club') && !body.includes('Mentone Tennis Club') && !/\$|\d{1,2}:\d\d|周[一二三四五六日]/.test(body)
      && await E(h.pg, () => [...document.querySelectorAll('.csn-tier li a')].every(a => /^https?:/.test(a.href) && a.rel.includes('noopener'))), body.slice(0, 200));
    const li = () => E(h.pg, v => document.querySelectorAll(v + ' .csn-tier li').length, V0), first = await li();
    await h.pg.click(V0 + ' .csn-tier [data-csn-fold="askall"]'); await h.pg.settle(300);
    T(F + ' 清单先列最近 6 家，点「看全部」才全列', first === 6 && await li() > 6, [first, await li()]);
    await E(h.pg, () => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t } } }));
    await h.pg.click(V0 + ' .csn-tier [data-csn-enq] >> nth=0'); await h.pg.settle(200);
    T(F + ' 复制英文询问：带俱乐部名', await E(h.pg, () => /^Hi .+ Tennis/.test(window.__copied || '') && /cost for visitors/.test(window.__copied)));
    await h.ctx.close();
    h = await boot(true, { api: { off: true } });
    T(F + ' social 熄灭：清单一起不画', await E(h.pg, () => SN.state === 'off' && !document.querySelector('.csn-tier'))); await h.ctx.close();
  }

  const clubs = pg => E(pg, () => [...document.querySelectorAll('.row-csn')].map(r => r.textContent));
  const who = (cs, n) => cs.find(c => c.includes(n)) || '';
  // ⑥ 预览站 ?snnow= 调时间（给真机看晚上的样子）；正式站不认
  let { pg, ctx } = await open({ host: 'snight.nanbanqiu-preview.pages.dev', url: '/?snnow=19:45#/', flag: null }); await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
  T('预览站：开关默认开，?snnow=19:45 → 已开始', await E(pg, () => NBQ_ENV === 'staging' && NBQ_SOCIAL_ON) && (await clubs(pg)).some(c => c.includes('已开始')), await clubs(pg));
  T('预览站：「问清再去」也默认关，只有核对过的场次（#2094）', await E(pg, () => !NBQ_SOCIAL_ASK_ON && !document.querySelector('.csn-tier')) && !/问清再去/.test(await txt(pg, '#calView')), await txt(pg, '#calView')); await ctx.close();
  ({ pg, ctx } = await open({ host: 'snight.nanbanqiu-preview.pages.dev', url: '/?sndemo=1#/', flag: null, api: { off: true } })); await disc(pg, { radius: 20, games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
  T('预览站 ?sndemo=1：用演示数据（默认 20 km 里也有），不发 social 请求', /演示数据/.test(await txt(pg, '#calView')) && /Club Social\d 场/.test(await txt(pg, '#calView')), await txt(pg, '#calView')); 
  await E(pg, () => snOpen(1)); await wait(pg, () => !!document.querySelector('#snDet .csn-club'));
  const demo = await txt(pg, '#snDet'), link = await E(pg, () => [...document.querySelectorAll('#snDet a')].map(a => a.href).join(' '));
  T('演示数据的详情页写明是虚构的：不配真实俱乐部名、官网、登记方式', /演示数据/.test(demo) && /Demo /.test(demo) && !/Mentone Tennis|会所|排双打/.test(demo) && !/tennis\.com\.au|俱乐部官网/.test(link + demo), [demo, link]); await ctx.close();
  ({ pg, ctx } = await open({ url: '/?snnow=19:45&sndemo=1#/' })); await disc(pg, { games: false }); await wait(pg, () => !!document.querySelector('[data-csn-fold]'));
  T('正式站：不认 ?snnow= 和 ?sndemo=（还是傍晚 6 点、真实数据）', !who(await clubs(pg), 'Patterson').includes('已开始') , await clubs(pg)); await ctx.close();
  ({ pg, ctx } = await open({ flag: null, url: '/#/social' }));
  T('正式站默认：开关关', await E(pg, () => !NBQ_SOCIAL_ON && !document.getElementById('snPage'))); await ctx.close();

  // ⑦ 后台远程开放（ADR 0017 修订 1）：读到后下一次打开才生效；off_social 压过；读不到不动
  const FIX = { register_paused: false, maintenance: false, sms_paused: false, photos_paused: false };
  for (const web of [false, true]) { const F = web ? '网页' : '手机';
    const h = await open({ web, flag: null, sw: { ...FIX } }), on = () => E(h.pg, () => NBQ_SOCIAL_ON);
    const re = async sw => { if (sw) h.S.sw = sw; const got = h.pg.waitForResponse('**/api/switches'); await h.pg.reload(); await got; await h.pg.settle(500) };
    T(F + ' 远程开放：没开时关着，不发 social 请求', !(await on()) && !h.S.log.length, h.S.log);
    await re({ ...FIX, on_social: true }); T(F + ' 刚读到开放：这一次仍关，不中途冒出来', !(await on()) && !h.S.log.length);
    await re(); await disc(h.pg, { games: false });
    T(F + ' 下一次打开：发现页出现俱乐部场次', await on() && await wait(h.pg, () => !!document.querySelector('[data-csn-fold]')) && h.S.log.length > 0);
    T(F + ' 「问清再去」不跟着开', await E(h.pg, () => !NBQ_SOCIAL_ASK_ON));
    await re(500); await re(); T(F + ' 开关接口 500：保持开放', await on());
    await re({}); await re(); T(F + ' 库读不到（200 空 switches）：保持开放', await on());
    await re({ ...FIX, on_social: true, off_social: true }); await re(); h.S.log.length = 0; await re(); T(F + ' off_social 压过 on_social：关，不发请求', !(await on()) && !h.S.log.length, h.S.log);
    await re({}); await re(); T(F + ' 熄灭后库读不到：仍是熄灭，不误恢复', !(await on()));
    await re({ ...FIX, on_social: true }); await re(); T(F + ' 撤掉 off_social：恢复开放', await on());
    await re({ ...FIX }); await re(); T(F + ' 收回：入口消失', !(await on()) && await E(h.pg, () => !document.getElementById('snPage')));
    await h.pg.evaluate(() => localStorage.setItem('nbq_ff_social', '0')); await re({ ...FIX, on_social: true }); await re(); T(F + ' 本机 nbq_ff_social=0 压过远程开放', !(await on()));
    await h.ctx.close(); }

  T('没有脚本错误', errs.length === 0, errs);
  await b.close();
  console.log(`\nsocial: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
