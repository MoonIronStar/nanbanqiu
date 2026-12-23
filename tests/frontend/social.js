// Club Social Night（ADR 0034 S3，0630 规则 / 0631 页面 / 0632 外壳 / 场边 0069）：真实模式（nanbanqiu.app）+ 假接口，手机和电脑各走一遍。
// 要证明的事：① 开关关 = 没有页面、没有入口；② 只列今晚还没结束的，标签随时间变（傍晚 / 开始后 / 都结束），页面开着时间过去、切回前台就更新；
// ③ 入口（发现页按天列表：没球局展开、有球局收成一行；场边没有），点进去、返回一层层退；④ 列表 | 地图切换，图钉按家合并；⑤ 详情：导航链接、返回、电脑 Esc / 遮罩都关；
// ⑥ 熄灭 / 失败重试 / 有定位带 lat lng km=30；⑦ 版面不横向溢出、长名字省略；⑧ 预览站 ?snnow= 调时间，正式站不认；⑨ 没有脚本错误。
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
  const open = async ({ web = false, flag = '1', at = '18:00', url = '/#/', host = 'nanbanqiu.app', api = {}, loc = null, items = ITEMS, mine = null } = {}) => {
    const ctx = await b.newContext(web ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    if (flag !== null) await ctx.addInitScript(v => localStorage.setItem('nbq_ff_social', v), flag);
    if (loc) await ctx.addInitScript(l => localStorage.setItem('nbq_loc', JSON.stringify({ city: 'melbourne', ...l, t: Date.now(), acc: 30 })), loc);
    const [h, m] = at.split(':').map(Number), off = (h * 60 + m - (15 * 60 + 10)) * 6e4;
    await ctx.addInitScript(o => { const D = Date, n = D.now.bind(D); class FD extends D { constructor(...a) { a.length ? super(...a) : super(n() + o) } static now() { return n() + o } } window.Date = FD }, off);
    if (mine !== null) await ctx.addInitScript(v => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nbq_sn_mine', v) } }, typeof mine === 'string' ? mine : JSON.stringify(mine));
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push((web ? 'Web ' : 'PWA ') + e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' ')));
    await M.install(pg, { DIR, html: web ? '南伴球_Web.html' : '南伴球_PWA.html' });
    const S = { log: [], fail: api.fail || 0, off: !!api.off, delay: api.delay || 0 };
    const social = async r => {
      const q = r.request(), u = new URL(q.url()), p = u.pathname, J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      S.log.push({ p, q: Object.fromEntries(u.searchParams) });
      if (S.delay) await new Promise(x => setTimeout(x, S.delay));
      if (S.off) return J(403, { error: 'social_off' });
      if (S.fail > 0) { S.fail--; return J(500, { error: 'db_unavailable' }) }
      if (p === '/api/social') return J(200, { city: 'melb', from: TODAY, days: 7, items });
      const mm = p.match(/^\/api\/social\/(\d+)$/); if (mm) { const x = items.find(i => i.no === +mm[1]); if (!x) return J(404, { error: 'not_found' });
        return J(200, { session: { ...x, format: 'doubles', bring: '球拍', join_url: x.no === 3 ? 'https://example.org/book' : null, next: [{ date: TODAY, start: x.start, end: x.end }, { date: '2026-10-21', start: x.start, end: x.end }], cancelled: [], includes: ['lights', 'balls'], how_to_join: '到了去会所登记、付钱', venue: { ...x.venue, ...(x.no === 1 ? { surfaces: ['synthetic', 'clay'], courts: 6, lights: true } : { surfaces: [], courts: null, lights: false }) } }, venue_social: { website_url: 'https://example.org/social', contact_email: 'club@example.org' } }) }
      return J(404, { error: 'not_found' }) };
    for (const f of ['leaflet.css', 'leaflet.js']) await pg.route('https://nanbanqiu.app/vendor/leaflet/' + f, r => r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(path.join(DIR, 'vendor/leaflet', f)) }));   // 同 map.js：M.install 给 /vendor 空文件
    await pg.route('https://nanbanqiu.app/api/social**', social);
    if (host !== 'nanbanqiu.app') await pg.route('https://' + host + '/**', r => { const p = new URL(r.request().url()).pathname; if (p.startsWith('/api/social')) return social(r);
      if (p.startsWith('/vendor/')) { const f = path.join(DIR, p); return r.fulfill({ status: 200, contentType: p.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.existsSync(f) ? fs.readFileSync(f) : '' }) }
      if (p.startsWith('/api/')) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' });
      return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, web ? '南伴球_Web.html' : '南伴球_PWA.html')) }) });
    await pg.goto('https://' + host + url); await pg.settle(900);
    await pg.evaluate(() => { LOC.asked = true; try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } }); await pg.settle(300);
    return { pg, S, ctx } };
  const E = (pg, f, a) => pg.evaluate(f, a);
  const wait = (pg, f, a) => pg.waitForFunction(f, a, { timeout: 8000, polling: 50 }).then(() => true, () => false);
  const closed = () => location.hash === '#/social' && document.getElementById('snDet').hidden && !document.getElementById('snPage').hidden;
  const shown = pg => E(pg, () => { const e = document.getElementById('snPage'); return !!(e && !e.hidden && e.offsetHeight > 200) });
  const cards = pg => E(pg, t => [...document.querySelectorAll('#snBody .csn-list[data-sndate="' + t + '"] .csn-row')].map(c => c.querySelector('.csn-n b').textContent + '|' + c.querySelector('.csn-t').textContent + '|' + [...c.querySelectorAll('.csn-s em,.csn-chips i')].map(i => i.textContent).join(',')), TODAY);
  const who = (cs, n) => cs.find(c => c.includes(n)) || '';
  const later = (pg, min) => E(pg, m => { const n = Date.now.bind(Date); Date.now = () => n() + m * 6e4; document.dispatchEvent(new Event('visibilitychange')) }, min);   // 时间过去 + 切回前台

  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA';
    // ① 开关关
    let { pg, ctx, S } = await open({ web, flag: '0', url: '/#/social' });
    T(F + ' 开关关：没有页面，#/social 不起作用', await E(pg, () => !document.getElementById('snPage') && !document.querySelector('.csn-entry,[data-csn-slot]')));
    T(F + ' 开关关：不发 social 请求', S.log.length === 0, S.log); await ctx.close();

    // ② 傍晚 6 点：直接打开 #/social
    ({ pg, ctx, S } = await open({ web, url: '/#/social' }));
    await wait(pg, () => document.querySelectorAll('#snBody .csn-row').length >= 3);
    T(F + ' 打开 #/social：页面出现、标题「附近的 Club Social Night」，没有副标题和家数', (await shown(pg)) && await E(pg, () => document.querySelector('.csn-title').textContent === '附近的 Club Social Night' && !/能直接去|俱乐部活动|到场问|结束未写/.test(document.getElementById('snPage').textContent)));
    T(F + ' 请求：取今天起 7 天、全部门槛；没定位不带坐标', S.log.some(x => x.p === '/api/social' && x.q.days === '7' && x.q.all === '1' && !('lat' in x.q)), S.log);
    T(F + ' 18:00：一个列表按开始时间排、只给会员的排当天最后，要报名 / 只给会员的也在里面；没写时间和 stale 的不列', JSON.stringify((await cards(pg)).map(c => c.split('|')[1])) === '["19:00","19:30","19:30","20:00","17:30"]' && !(await cards(pg)).some(c => /Old Data|No Time/.test(c)), await cards(pg));
    T(F + ' 18:00：只标例外（需预订 / 限会员），能直接去的不打标签；快开始的写几小时后', await (async () => { const c = await cards(pg); return who(c, 'Carlton').includes('需预订') && who(c, 'Albert').includes('限会员') && who(c, 'Patterson').endsWith('|1 小时后开始') && who(c, 'Mentone').endsWith('|1.5 小时后开始') })(), await cards(pg));
    T(F + ' 没定位：位置行请开定位', await E(pg, () => !!document.querySelector('#snBody [data-csn="geo"]')));
    T(F + ' 只写开始时间、没有折叠区；费用没写 =「费用待定」', await E(pg, () => { const t = document.getElementById('snBody').textContent; return !/21:30|直接去|还有 \d+ 场/.test(t) && /费用待定/.test(t) && !document.querySelector('[data-csn="rest"]') }));
    // 版面：不横向溢出；长名字省略不撑开
    T(F + ' 版面：页面不横向溢出' + (web ? '' : '，长俱乐部名在卡片里省略'), await E(pg, w => { const b = document.getElementById('snBody'), c = [...document.querySelectorAll('#snBody .csn-row')].find(x => /Very Long/.test(x.textContent)), n = c && c.querySelector('.csn-n b');
      return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && n && (w || n.scrollWidth > n.clientWidth) && c.scrollWidth <= c.clientWidth + 1 }, web));   // 电脑宽，长名字放得下，只查不溢出
    // 时间过去：19:45 → 进行中；切回前台就更新
    await later(pg, 105); await pg.settle(300);
    T(F + ' 19:45 切回前台：开始了的写「已开始」，20:00 那家「15 分钟后开始」', await (async () => { const c = await cards(pg); return who(c, 'Patterson').includes('已开始') && who(c, 'Mentone').includes('已开始') && who(c, 'Very Long').includes('15 分钟后开始') })(), await cards(pg));
    await later(pg, 106); await pg.settle(300);
    T(F + ' 21:31：今天的都结束了 → 列表从明天开始', (await cards(pg)).length === 0 && await E(pg, () => /^周四 10 月 15 日|^明/.test(document.querySelector('#snBody .csn-day').textContent) && /Yamala Park TC/.test(document.getElementById('snBody').textContent)), await E(pg, () => document.getElementById('snBody').textContent.slice(0, 200)));
    await ctx.close();

    // ③ 入口：发现页按天列表（手机当天末尾 / 电脑日程格子）和页面同一批；点进去、返回回到发现
    ({ pg, ctx, S } = await open({ web }));
    if (!web) await E(pg, () => { if (typeof go === 'function') go('disc') });
    await wait(pg, () => !!document.querySelector('[data-csn-slot] .csn-entry'));
    const slot = () => E(pg, () => (document.querySelector('[data-csn-slot][data-off="0"]') || {}).textContent || '');
    T(F + ' 这几天没球局：当天那一行直接展开，6 场都在（和页面今天同一批 + 时间待定的不列）', /Club Social Night[\s\S]*家 · 19:00 起/.test(await slot()) &&
      (await E(pg, () => document.querySelectorAll('[data-csn-slot][data-off="0"] .csn-row').length)) === 5, await slot());
    T(F + ' 发现页入口位置：日程的按天列表里', await E(pg, w => !!document.querySelector('[data-csn-slot]').closest(w ? '#colC' : '#calView') && !document.querySelector('#colL [data-csn-slot]'), web));
    T(F + ' 入口和页面共用一次请求', S.log.filter(x => x.p === '/api/social').length === 1, S.log);
    await pg.click('[data-csn-slot][data-off="0"] .csn-entry'); await wait(pg, () => document.querySelectorAll('#snBody .csn-list[data-sndate="2026-10-14"] .csn-row').length === 5);
    T(F + ' 点入口：打开页面，列表出现', (await shown(pg)) && (await cards(pg)).length === 5 && await E(pg, () => location.hash === '#/social'));
    // ⑤ 详情
    await pg.click('#snBody .csn-row[data-no="1"] >> nth=0'); await wait(pg, () => location.hash === '#/social/1' && /到了去会所登记/.test((document.getElementById('snDet') || {}).textContent || ''));   // 等详情接口回来（先用列表里那条画）
    T(F + ' 点卡片：详情（Mentone TC，今晚 19:30，不写结束时间；能直接去 = 主按钮导航，没有第二个导航；官网进来源行）', await E(pg, () => { const d = document.getElementById('snDet'); return !d.hidden && /19:30/.test(d.textContent) && !/21:30/.test(d.textContent) && /到了去会所登记/.test(d.textContent) && !/第一次去|叫上球友|我要去/.test(d.textContent) && !d.querySelector('.csn-nav') && /能去，不用报名非会员 \$10/.test(d.querySelector('.csn-sum').textContent) && /打法双打场地人造草 \/ 红土 · 6 片 · 有灯光带什么球拍提供灯光、球/.test(d.querySelector('.csn-kv').textContent) &&
      /google\.[a-z.]+\/maps|maps\.apple|maps\.google/.test((d.querySelector('.csn-bar [data-act="nav"]') || {}).href || '') && (d.querySelector('.csn-site') || {}).href === 'https://example.org/social' }),
      await E(pg, () => (document.getElementById('snDet') || {}).innerHTML.slice(0, 300)));
    if (web) {
      await pg.keyboard.press('Escape'); await wait(pg, closed);   // 等 hashchange 收起详情，不只等地址变（popstate 先于 hashchange）
      T('Web Esc：关掉详情，回到列表', await E(pg, () => document.getElementById('snDet').hidden && !document.getElementById('snPage').hidden));
      await pg.click('#snBody .csn-row[data-no="2"] >> nth=0'); await wait(pg, () => location.hash === '#/social/2');
      await pg.mouse.click(200, 500); await wait(pg, closed);   // 点左边的遮罩
      T('Web 点遮罩：也关掉详情（走同一个关闭）', await E(pg, () => document.getElementById('snDet').hidden && location.hash === '#/social'));
    } else {
      await pg.goBack(); await wait(pg, closed);
      T('PWA 返回键：详情 → 列表', await E(pg, () => document.getElementById('snDet').hidden && !document.getElementById('snPage').hidden));
    }
    await pg.goBack(); await wait(pg, () => location.hash !== '#/social');
    T(F + ' 再返回：离开页面，回到发现', !(await shown(pg)) && await E(pg, () => !/social/.test(location.hash)), await E(pg, () => location.hash));
    // ④ 列表 | 地图
    await pg.click('[data-csn-slot][data-off="0"] .csn-entry'); await wait(pg, () => document.querySelectorAll('#snBody .csn-list[data-sndate="2026-10-14"] .csn-row').length === 5);
    await pg.click('.csn-seg [data-v="map"]'); await wait(pg, () => document.querySelectorAll('#snMap .csn-pin').length >= 3);
    T(F + ' 切到地图：分段「地图」选中，列表藏起；图钉 = 今晚没结束、有开始时间的 5 家（stale 不画，绿的 3 家）', await E(pg, () => document.querySelector('.csn-seg [data-v="map"]').classList.contains('on') && document.getElementById('snBody').hidden &&
      document.querySelectorAll('#snMap .csn-pin').length === 5 && document.querySelectorAll('#snMap .csn-pin.go').length === 3), await E(pg, () => document.querySelectorAll('#snMap .csn-pin').length));
    T(F + ' 图钉写俱乐部名 + 时间', await E(pg, () => [...document.querySelectorAll('#snMap .csn-pin')].some(p => p.querySelector('b').textContent === 'Mentone' && p.querySelector('span').textContent === '19:30')), await E(pg, () => [...document.querySelectorAll('#snMap .csn-pin')].map(p => p.textContent)));
    const mapNow = () => E(pg, () => { const mc = document.getElementById('snMC'), cs = [...mc.querySelectorAll('.csn-card')], sel = document.querySelector('#snMap .csn-pin.sel');
      return { n: cs.length, first: cs[0] && cs[0].textContent, sel: sel && sel.textContent, dot: sel && sel.classList.contains('dot') } });
    T(F + ' 底部一家一张卡、顺序同列表；默认选中最早能去的那家（Patterson 19:00），不是限会员的', await (async () => { const m = await mapNow(); return m.n === 5 && /Patterson Lakes TC/.test(m.first) && /Patterson Lakes19:00/.test(m.sel) && !m.dot })(), await mapNow());
    await E(pg, () => { const p = [...document.querySelectorAll('#snMap .csn-pin')].find(x => /20:00/.test(x.textContent)); p.closest('.leaflet-marker-icon').click() }); await pg.settle(400);
    T(F + ' 点图钉：那家选中（写全名字时间，不缩点）', await (async () => { const m = await mapNow(); return /20:00/.test(m.sel) && !m.dot })(), await mapNow());
    if (!web) {
      await pg.settle(400);
      T('PWA 点图钉：卡片滑到那一家', await E(pg, () => { const s = document.querySelector('.csn-strip').getBoundingClientRect(), c = [...document.querySelectorAll('.csn-card')].find(c => /Very Long/.test(c.textContent)).getBoundingClientRect(); return c.left >= s.left - 2 && c.right <= s.right + 2 }));
      await E(pg, () => { const s = document.querySelector('.csn-strip'); s.scrollLeft = 0 }); await pg.waitForTimeout(400); await pg.settle(200);
      T('PWA 横滑卡片：图钉选中跟着换', /Patterson/.test((await mapNow()).sel), await mapNow());
    }
    await E(pg, () => SN.lf.setZoom(8, { animate: false })); await pg.settle(400);
    T(F + ' 缩小到叠在一起：有的缩成圆点，选中的那个不缩；写字的之间不重叠', await E(pg, () => { const all = [...document.querySelectorAll('#snMap .csn-pin')], full = all.filter(p => !p.classList.contains('dot')).map(p => p.getBoundingClientRect());
      return all.some(p => p.classList.contains('dot')) && !document.querySelector('#snMap .csn-pin.sel').classList.contains('dot') && full.every((a, i) => full.every((b, j) => i >= j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) }),
      await E(pg, () => [...document.querySelectorAll('#snMap .csn-pin')].map(p => p.className)));
    await E(pg, () => document.querySelector('.csn-card .csn-row').click()); await wait(pg, () => /#\/social\/\d/.test(location.hash));
    T(F + ' 点卡片进详情，返回还在地图', /#\/social\/\d/.test(await E(pg, () => location.hash)));
    await E(pg, () => snLeave()); await wait(pg, closed); await pg.settle(300);
    T(F + ' 返回地图：卡片还在', (await E(pg, () => !document.getElementById('snMapW').hidden && document.querySelectorAll('.csn-card').length)) === 5);
    await pg.click('.csn-seg [data-v="list"]'); await pg.settle(200);
    T(F + ' 切回列表：卡片还在', (await cards(pg)).length === 5 && await E(pg, () => document.getElementById('snMapW').hidden));
    // 每分钟那一下（不切前后台）：时间过了最后一场，当天那一行自己消失
    await E(pg, () => { const n = Date.now.bind(Date); Date.now = () => n() + 3.6 * 3600e3; snMinute() }); await pg.settle(200);
    T(F + ' 每分钟重算：21:36 以后今天那一行自己消失', await E(pg, () => !document.querySelector('[data-csn-slot][data-off="0"] .csn-entry')));
    await ctx.close();
    // 直接打开详情链接（像分享出去的），那场今晚已经结束
    ({ pg, ctx } = await open({ web, at: '22:00', url: '/#/social/1' }));
    await wait(pg, () => /今晚这场已结束/.test((document.getElementById('snDet') || {}).textContent || ''));
    T(F + ' 直接打开已经结束的那场：写「今晚这场已结束」和下一次', await E(pg, () => /今晚这场已结束[\s\S]*下一次：周三 10 月 21 日 19:30/.test(document.getElementById('snDet').textContent)), await E(pg, () => (document.getElementById('snDet') || {}).textContent.slice(0, 200)));
    await ctx.close();
    ({ pg, ctx } = await open({ web, url: '/#/social/8' }));
    await wait(pg, () => /No Time TC/.test((document.getElementById('snDet') || {}).textContent || ''));
    T(F + ' 直接打开没写开始时间的那场：写「时间待定」', await E(pg, () => /时间待定/.test((document.querySelector('#snDet .csn-when') || {}).textContent || '')), await E(pg, () => (document.querySelector('#snDet .csn-when') || {}).outerHTML));
    T(F + ' 场地信息查不到（lights = false 也算不知道）：不显示「场地」，不写没灯', await E(pg, () => !/场地|没灯|无灯/.test(document.getElementById('snDet').textContent)), await E(pg, () => document.getElementById('snDet').textContent.slice(0, 300)));
    await ctx.close();

    // ③' 当天有球局：收成一行，点开 / 收起；展开里点一场直接进详情。网页在日程格子最下面
    ({ pg, ctx } = await open({ web }));
    if (!web) await E(pg, () => { if (typeof go === 'function') go('disc') });
    const n0 = await E(pg, () => api.list().filter(c => dOff(c.start) === 0 && !c.past).length);
    await E(pg, () => { if (!api.list().some(c => dOff(c.start) === 0 && !c.past)) { const l = api.list.bind(api), v = { id: 'x', short: 'X TC', name: 'X TC', lat: -37.9, lng: 145 };
      const g = { id: 'csn-t', start: new Date(Date.now() + 36e5), end: new Date(Date.now() + 72e5), duration_min: 60, spots: 1, v, dist: 1, ntrp_min: 3, ntrp_max: 4, game_type: 'doubles', tags: [], seats: [], players: [] };
      api.list = () => l().concat(g); window.gcState = () => ({ cls: '', tag: '', st: 'open' }); window.gcHTML = () => ''; window.grHTML = () => '' } render() }); await pg.settle(400);
    const row = '[data-csn-slot][data-off="0"]';
    const rows = () => E(pg, q => document.querySelectorAll(q + ' .csn-row, ' + q + ' .csn-mini').length, row);
    T(F + ' 当天有球局：只收成一行', (await rows()) === 0 && await E(pg, q => (document.querySelector(q + ' .csn-entry') || {}).getAttribute?.('aria-expanded') === 'false', row), { n0 });
    await pg.click(row + ' .csn-entry'); await pg.settle(300);
    T(F + ' 点一下展开当天各场', (await rows()) === 5, await rows());
    await pg.click(row + ' [data-csn-open="1"]'); await pg.settle(400);
    T(F + ' 展开里点 1 号活动：直接进详情', (await shown(pg)) && await E(pg, () => location.hash === '#/social/1'), await E(pg, () => location.hash));
    await pg.goBack(); await wait(pg, closed); await pg.goBack(); await wait(pg, () => !/social/.test(location.hash));
    await pg.click(row + ' .csn-entry'); await pg.settle(300);
    T(F + ' 再点收起', (await rows()) === 0);
    await E(pg, () => { const b = document.querySelector('#tabbar [data-tab="side"]') || document.querySelector('#tabs [data-tab="side"]'); b.click() }); await pg.settle(900);
    T(F + ' 场边不再有 Social 卡片', await E(pg, () => { const r = document.getElementById('sbHost').shadowRoot; return !!r && !r.querySelector('[data-csn-slot],.csn-entry,.csn-rail') }));
    await ctx.close();

    // ⑥ 熄灭 / 失败重试 / 有定位
    ({ pg, ctx, S } = await open({ web, url: '/#/social', api: { off: true } }));
    await wait(pg, () => /暂时关闭了/.test((document.getElementById('snBody') || {}).textContent || ''));
    T(F + ' 服务器熄灭（403 social_off）：页面写「暂时关闭了」，没有入口卡', await E(pg, () => /暂时关闭了/.test(document.getElementById('snBody').textContent) && !document.querySelector('[data-csn-slot] .csn-entry')));
    await ctx.close();
    ({ pg, ctx, S } = await open({ web, url: '/#/social', api: { fail: 99 } }));
    await wait(pg, () => !!document.querySelector('#snBody [data-csn="reload"]'));
    T(F + ' 加载失败：一句话 + 重试', await E(pg, () => /没加载出来|没有网络/.test(document.getElementById('snBody').textContent)));
    S.fail = 0; await pg.click('#snBody [data-csn="reload"]'); await wait(pg, () => document.querySelectorAll('#snBody .csn-list[data-sndate="2026-10-14"] .csn-row').length === 5);
    T(F + ' 重试成功：卡片出来', (await cards(pg)).length === 5);
    await ctx.close();
    ({ pg, ctx, S } = await open({ web, url: '/#/social', loc: { lat: -37.98, lng: 145.06, label: 'Mentone', source: 'gps' } }));
    await wait(pg, () => document.querySelectorAll('#snBody .csn-list[data-sndate="2026-10-14"] .csn-row').length === 5);
    T(F + ' 有定位：请求带 lat / lng / km=30，不再提示开定位', S.log.some(x => x.p === '/api/social' && x.q.lat === '-37.98000' && x.q.lng === '145.06000' && x.q.km === '30') &&
      await E(pg, () => !document.querySelector('#snBody [data-csn="geo"]')), S.log);
    await E(pg, () => setLoc(-37.81, 144.96, 'Carlton', 'gps', 30)); await pg.settle(600);
    T(F + ' 换位置（setLoc）：按新位置重取', S.log.filter(x => x.p === '/api/social').slice(-1)[0].q.lat === '-37.81000', S.log.slice(-1));
    await ctx.close();
    // 异步晚回来：请求还在路上就离开页面，回来以后不把页面又打开
    ({ pg, ctx, S } = await open({ web, url: '/#/social', api: { delay: 900 } }));
    await E(pg, () => snLeave()); await pg.waitForTimeout(1300); await pg.settle(300);
    T(F + ' 请求晚回来：已经离开了，页面不再出现', !(await shown(pg)) && !/social/.test(await E(pg, () => location.hash)));
    await ctx.close();
  }
  // 地图：今天的都结束了画最近有的那天（和列表同一天）；加载失败在地图上也说、能重试
  { let { pg, ctx, S } = await open({ at: '22:30', url: '/#/social' });
    await wait(pg, () => !!document.querySelector('#snBody .csn-day')); await pg.click('.csn-seg [data-v="map"]'); await wait(pg, () => !!document.querySelector('#snMap .csn-pin'));
    T('PWA 今天结束后切地图：写「今天没有了」，画明天那家', await E(pg, () => /今天没有了/.test(document.getElementById('snMC').textContent) && /Yamala Park19:00/.test(document.querySelector('#snMap .csn-pin').textContent)), await E(pg, () => document.getElementById('snMC').textContent)); await ctx.close();
    ({ pg, ctx, S } = await open({ url: '/#/social', api: { fail: 1 } }));
    await wait(pg, () => !!document.querySelector('#snBody [data-csn="reload"]')); await pg.click('.csn-seg [data-v="map"]'); await pg.settle(400);
    T('PWA 地图上加载失败：说「没加载出来」，不说今晚没有', await E(pg, () => /没加载出来/.test(document.getElementById('snMC').textContent)), await E(pg, () => document.getElementById('snMC').textContent));
    await pg.click('#snMC [data-csn="reload"]'); await wait(pg, () => !!document.querySelector('#snMap .csn-pin'));
    T('PWA 地图上重试成功：图钉出来', await E(pg, () => document.querySelectorAll('.csn-card').length === 5)); await ctx.close(); }
  // ⑧ 预览站 ?snnow= 调时间（给真机看晚上的样子）；正式站不认
  let { pg, ctx } = await open({ host: 'snight.nanbanqiu-preview.pages.dev', url: '/?snnow=19:45#/social', flag: null });
  await wait(pg, () => document.querySelectorAll('#snBody .csn-row').length >= 2);
  T('预览站：开关默认开，?snnow=19:45 → 已开始', await E(pg, () => NBQ_ENV === 'staging' && NBQ_SOCIAL_ON) && (await cards(pg)).some(c => c.includes('已开始')), await cards(pg)); await ctx.close();
  ({ pg, ctx } = await open({ host: 'snight.nanbanqiu-preview.pages.dev', url: '/?sndemo=1#/social', flag: null, api: { off: true } }));
  await wait(pg, () => document.querySelectorAll('#snBody .csn-row').length >= 2);
  T('预览站 ?sndemo=1：用演示数据，不发 social 请求（接口熄灭也照样有卡片）', /Mentone TC/.test((await cards(pg)).join()), await cards(pg)); await ctx.close();
  ({ pg, ctx } = await open({ url: '/?snnow=19:45&sndemo=1#/social' }));
  await wait(pg, () => document.querySelectorAll('#snBody .csn-row').length >= 3);
  T('正式站：不认 ?snnow= 和 ?sndemo=（还是傍晚 6 点、真实数据）', !who(await cards(pg), 'Patterson').includes('已开始') && who(await cards(pg), 'Patterson').includes('1 小时后开始'), await cards(pg)); await ctx.close();
  ({ pg, ctx } = await open({ flag: null, url: '/#/social' }));
  T('正式站默认：开关关', await E(pg, () => !NBQ_SOCIAL_ON && !document.getElementById('snPage'))); await ctx.close();

  // ⑩ 收藏与主按钮（0633）：分享、收藏进「我的收藏」、要订位的去官网、只给会员的看官网（不发邮件）、退出登录清掉
  const WEEK = ITEMS.concat([IT(1, MEN, { date: '2026-10-17', start: '09:00', end: '11:00' }), IT(2, PAT, { date: '2026-10-20', start: '19:00' }), IT(3, CAR, { date: '2026-10-17', access: 'booking' })]);
  const stored = pg => E(pg, () => JSON.parse(localStorage.getItem('nbq_sn_mine') || '{}'));
  const txt = (pg, sel) => E(pg, s => [...document.querySelectorAll(s)].map(e => e.textContent).join(' | '), sel);
  for (const web of [false, true]) {
    const F = web ? 'Web' : 'PWA';
    let { pg, ctx } = await open({ web, url: '/#/social', items: WEEK });
    await wait(pg, () => !!document.querySelector('#snBody .csn-day'));
    T(F + ' 按天分组（今晚、明天、周六 17、周二 20），要预订的也在里面', (await txt(pg, '#snBody .csn-day')) === '今晚 | 明晚 | 周六 10 月 17 日 | 周二 10 月 20 日' && (await E(pg, () => document.querySelectorAll('#snBody .csn-list:not([data-sndate="2026-10-14"]) .csn-row').length)) === 4, await txt(pg, '#snBody .csn-day, #snBody .csn-row'));
    T(F + ' 今晚的卡片还是原来那三张', (await cards(pg)).length === 5, await cards(pg));
    await E(pg, () => { window.__sh = []; Object.defineProperty(navigator, 'share', { configurable: true, value: d => { window.__sh.push(d); return Promise.resolve() } }) });
    await pg.click('#snBody .csn-row[data-no="1"] >> nth=0'); await wait(pg, () => !!document.querySelector('#snDet [data-csn="fav"]'));
    await pg.click('#snDet [data-csn="share"]'); await pg.settle(200);
    T(F + ' 分享：带时间、俱乐部和这场的链接', await E(pg, () => { const d = window.__sh[0]; return !!d && /周三 19:30 Mentone TC/.test(d.title) && /#\/social\/1$/.test(d.url) }), await E(pg, () => window.__sh));
    await pg.click('#snDet [data-csn="fav"]'); await pg.settle(200);
    T(F + ' 收藏：变「已收藏」、记在本机，列表出现「我的收藏」', (await txt(pg, '#snDet [data-csn="fav"]')) === '已收藏' && (await stored(pg))['1'].fixed === true && /我的收藏/.test(await txt(pg, '#snBody .csn-day')), await stored(pg));
    await pg.click('#snDet [data-csn="fav"]'); await pg.settle(200);
    T(F + ' 再点一下：取消收藏', (await txt(pg, '#snDet [data-csn="fav"]')) === '收藏' && !(await stored(pg))['1']);
    await pg.click('#snDet [data-csn="fav"]'); await pg.settle(200); await pg.reload(); await wait(pg, () => !!document.querySelector('.csn-list.fix'));
    T(F + ' 刷新后收藏还在', (await E(pg, () => document.querySelectorAll('.csn-list.fix .csn-row').length)) === 1);
    await ctx.close();
    for (const [no, act, label, href] of [[3, 'join', '去官网预订', /^https:\/\/example\.org\/book$/], [4, 'site', '看俱乐部官网', /^https:\/\/example\.org\/social$/]]) {
      ({ pg, ctx } = await open({ web, url: '/#/social/' + no, items: WEEK }));
      await wait(pg, a => !!document.querySelector('#snDet [data-act="' + a + '"]'), act);
      const a = await E(pg, () => { const b = document.querySelectorAll('#snDet .csn-bar a'); return { n: b.length, t: b[0] && b[0].textContent, h: b[0] && b[0].getAttribute('href'), nav: !!document.querySelector('#snDet .csn-nav') } });
      T(F + ' ' + no + ' 号的主按钮：' + label + '，只有一个，导航在地点旁', a.n === 1 && a.t === label && href.test(a.h) && a.nav, a);
      T(F + ' ' + no + ' 号：接口给了邮箱也没有邮件入口', await E(pg, () => !document.querySelector('#snDet a[href^="mailto:"]') && !/邮件/.test(document.getElementById('snDet').textContent))); await ctx.close();
    }

    const fx = { name: 'Mentone TC', start: '19:30', end: '21:30', wd: '周三', fixed: true };
    ({ pg, ctx } = await open({ web, items: WEEK, mine: { 1: fx } }));
    if (!web) await E(pg, () => { if (typeof go === 'function') go('disc') });
    await wait(pg, () => !!document.querySelector('[data-csn-slot] .csn-entry'));
    T(F + ' 当天那一行写「收藏的 19:30 Mentone TC」', /收藏的 19:30 Mentone TC/.test(await txt(pg, '[data-csn-slot] .csn-entry')), await txt(pg, '[data-csn-slot]'));
    await E(pg, () => sbaLogout()); await pg.settle(300);
    T(F + ' 退出登录：收藏清掉', !(await E(pg, () => localStorage.getItem('nbq_sn_mine')))); await ctx.close();

    ({ pg, ctx } = await open({ web, url: '/#/social/99', items: WEEK, mine: { 99: fx } }));
    await wait(pg, () => !!document.querySelector('#snDet [data-csn="unfix"]'));
    await pg.click('#snDet [data-csn="unfix"]'); await pg.settle(300);
    T(F + ' 收藏的那场已经下线：详情「这场活动不在了」里能移掉', !(await stored(pg))['99'] && await E(pg, () => !document.querySelector('#snDet [data-csn="unfix"]') && /不在了/.test(document.getElementById('snDet').textContent)), await txt(pg, '#snDet')); await ctx.close();
    ({ pg, ctx } = await open({ web, url: '/#/social', items: WEEK, mine: '{坏的' }));
    await wait(pg, () => document.querySelectorAll('#snBody .csn-list[data-sndate="2026-10-14"] .csn-row').length === 5);
    T(F + ' 本机记录是坏的：页面照常', await E(pg, () => !document.querySelector('.csn-list.fix'))); await ctx.close();
  }

  T('没有脚本错误', errs.length === 0, errs);
  await b.close();
  console.log(`\nsocial: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
