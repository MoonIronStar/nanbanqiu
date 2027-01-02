// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 定位过期要能刷新、要让人看得出来（12-18 用户反馈：桌面 App 隔两天打开，还按上次的位置算球场距离；shared 0498，NBQ_LOCFRESH_ON）
// 守的规则：①存位置带时间 t、精度 acc ②权限没「已允许」时不自动调定位（iPhone 桌面 App 会弹授权，11-03 决定不变）
//   ③定位来的位置过期：切回前台时，已允许或本次打开成功定位过 → 悄悄重取；新鲜的不重取
//   ④过期超过 3 小时还没重取上：位置条标「N 天前」+「更新」，选球场露出「使用当前位置」；点「更新」才定位
//   ⑤手选区不过期、不提示 ⑥开关关着：和以前一样（不提示、切前台不取）
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const GW = { latitude: -37.8783, longitude: 145.1647 };      // Glen Waverley：和存着的 Malvern 不是一个区
const DAY = 864e5;

// 每个场景一个新上下文：init 脚本写好本机位置、开关、权限状态，并替换定位（每次调用都回 Glen Waverley）
async function open(b, name, file, { ff, perm, loc, url = 'https://nanbanqiu.test/' }) {
  const ctx = await b.newContext({ viewport: name === 'pwa' ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: name === 'pwa', isMobile: name === 'pwa' });
  await ctx.addInitScript(([ff, perm, loc, GW]) => {
    if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1');
    // 页面时钟由 preload 固定（2026-10-14），和 Node 这边的真实时间不同：t 按页面时间现算（loc.age = 多久以前）
    if (loc && loc.age != null) { loc = { ...loc, t: Date.now() - loc.age }; delete loc.age } window.__seedT = loc && loc.t;
    try { if (ff != null) localStorage.setItem('nbq_ff_locfresh', ff); if (loc) localStorage.setItem('nbq_loc', JSON.stringify(loc)) } catch (e) {}
    window.__perm = perm; window.__geo = 0;
    Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: () => Promise.resolve({ state: window.__perm }) } });
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(ok) { window.__geo++; setTimeout(() => ok({ coords: { ...GW, accuracy: 30 } }), 0) } } });
  }, [ff, perm, loc, GW]);
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  for (const h of ['https://nanbanqiu.test/**', 'https://x.nanbanqiu-preview.pages.dev/**']) await pg.route(h, r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, file)) }));
  for (const h of ['https://nanbanqiu.test/vendor/**', 'https://x.nanbanqiu-preview.pages.dev/vendor/**']) await pg.route(h, r => r.fulfill({ status: 200, contentType: r.request().url().endsWith('.css') ? 'text/css' : 'application/javascript', body: '' }));
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  await pg.goto(url); await pg.waitForTimeout(1900);
  return { ctx, pg, errs };
}
const state = pg => pg.evaluate(() => {
  let pick = '', on = '?', old = '?'; const me = ME; try { ME = me || { id: 'u_test', home_club_ids: [] }; pick = vpList('ng', { q: '' }) } catch (e) { pick = 'ERR ' + e.message } finally { ME = me }   // vpList 要有登录用户
  try { on = NBQ_LOCFRESH_ON; old = nbqLocOld() } catch (e) { on = 'ERR ' + e.message }
  return { now: Date.now(), seedT: window.__seedT, geo: window.__geo, src: LOC.source, label: LOC.label, t: LOC.t, acc: LOC.acc, up: !!document.querySelector('.locup'), age: (document.querySelector('.lage') || {}).textContent || '',
    pickLoc: pick.includes('使用当前位置'), pickErr: pick.startsWith('ERR') ? pick : '', on, old, tab: UI.tab, chips: ((document.getElementById('chips') || {}).innerHTML || '').slice(0, 160), saved: (() => { try { return JSON.parse(localStorage.getItem('nbq_loc')) } catch (e) { return null } })() };
});
const toFront = pg => pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const old = { city: 'melbourne', lat: -37.856, lng: 145.042, label: 'Malvern', source: 'gps', age: 2 * DAY, acc: 20 };   // 两天前（按页面时间）
  for (const [name, file] of [['pwa', '南伴球_PWA.html'], ['web', '南伴球_Web.html']]) {
    // A：iPhone 桌面 App 的样子——权限查到的是 prompt，位置两天前
    let { ctx, pg, errs } = await open(b, name, file, { ff: '1', perm: 'prompt', loc: old });
    let s = await state(pg);
    T(name + ' A 启动无脚本错误', errs.length === 0, errs);
    T(name + ' A 读回存着的位置（含时间）', s.label === 'Malvern' && s.src === 'gps' && s.t === s.seedT && s.t > 0, s);
    T(name + ' A 权限没允许：启动不调定位', s.geo === 0, s);
    T(name + ' A 过期：选球场露出「使用当前位置」', s.pickLoc, s);
    if (name === 'pwa') T(name + ' A 过期：位置条标「2 天前」+「更新」', s.up && /2 天前/.test(s.age), s);
    await toFront(pg); await pg.waitForTimeout(300); s = await state(pg);
    T(name + ' A 切回前台：权限没允许仍不调定位', s.geo === 0, s);
    if (name === 'pwa') {
      await pg.evaluate(() => document.querySelector('.locup').click()); await pg.waitForTimeout(500); s = await state(pg);
      T(name + ' A 点「更新」才定位，换成新位置', s.geo === 1 && s.label !== 'Malvern' && s.src === 'gps', s);
      T(name + ' A 更新后提示消失', !s.up && !s.age, s);
      T(name + ' A 存本机带时间和精度', s.saved && s.saved.t > s.now - 6e4 && s.saved.acc === 30, s.saved);
      // 本次打开已成功定位过：再过期时切回前台直接重取（不会再弹授权）
      await pg.evaluate(() => { LOC.t = Date.now() - 2 * 36e5 }); await toFront(pg); await pg.waitForTimeout(500); s = await state(pg);
      T(name + ' A 本次定位过：过期后切回前台悄悄重取', s.geo === 2 && s.t > s.now - 6e4, s);
    }
    T(name + ' A 无脚本错误', errs.length === 0, errs); await ctx.close();

    // B：安卓 / 电脑——权限已允许。启动那次照旧重取；之后再过期，切回前台重取；新鲜的不取
    ({ ctx, pg, errs } = await open(b, name, file, { ff: '1', perm: 'granted', loc: old }));
    s = await state(pg);
    T(name + ' B 已允许：启动重取一次', s.geo === 1 && s.label !== 'Malvern', s);
    await toFront(pg); await pg.waitForTimeout(300); s = await state(pg);
    T(name + ' B 刚取过：切回前台不重取', s.geo === 1, s);
    await pg.evaluate(() => { LOC.t = Date.now() - 31 * 6e4 }); await toFront(pg); await pg.waitForTimeout(500); s = await state(pg);
    T(name + ' B 过期 30 分钟：切回前台重取', s.geo === 2 && s.t > s.now - 6e4, s);
    T(name + ' B 无脚本错误', errs.length === 0, errs); await ctx.close();

    // C：手选的区很久以前选的——不过期、不提示、不取
    ({ ctx, pg, errs } = await open(b, name, file, { ff: '1', perm: 'granted', loc: { ...old, source: 'manual' } }));
    await toFront(pg); await pg.waitForTimeout(300); s = await state(pg);
    T(name + ' C 手选区：不提示、不定位', s.geo === 0 && !s.up && !s.age && s.label === 'Malvern', s);
    await ctx.close();

    // D：开关关着——和以前一样
    ({ ctx, pg, errs } = await open(b, name, file, { ff: '0', perm: 'prompt', loc: old }));
    await toFront(pg); await pg.waitForTimeout(300); s = await state(pg);
    T(name + ' D 开关关：不提示、不定位、选球场不露', s.geo === 0 && !s.up && !s.age && !s.pickLoc, s);
    await ctx.close();

    // E：旧版本存的位置没有时间 → 当作很久以前
    ({ ctx, pg, errs } = await open(b, name, file, { ff: '1', perm: 'prompt', loc: { city: 'melbourne', lat: -37.856, lng: 145.042, label: 'Malvern', source: 'gps' } }));
    s = await state(pg);
    T(name + ' E 旧数据没时间：算过期', s.pickLoc && (name !== 'pwa' || (s.up && /较早前/.test(s.age))), s);
    T(name + ' E 无脚本错误', errs.length === 0, errs); await ctx.close();

    // F：真机清单用的 ?locold=1——预览站域名上把刚取的位置当成两天前（开关走预览默认，不写本机覆盖）；别的域名不生效
    //   复核 12-18 抓到：这行原来放在文件顶层，那时 LOC 还没读回，预览站上从不生效
    const fresh = { ...old, age: 5 * 6e4 };
    ({ ctx, pg, errs } = await open(b, name, file, { ff: null, perm: 'prompt', loc: fresh, url: 'https://x.nanbanqiu-preview.pages.dev/?locold=1' }));
    s = await state(pg);
    T(name + ' F 预览站 ?locold=1：当成两天前、算旧', s.on === true && s.old === true && s.now - s.t > 1.9 * DAY && s.geo === 0, s);
    if (name === 'pwa') T(name + ' F 预览站 ?locold=1：位置条标「2 天前」+「更新」', s.up && /2 天前/.test(s.age), s);
    T(name + ' F 无脚本错误', errs.length === 0, errs); await ctx.close();
    ({ ctx, pg, errs } = await open(b, name, file, { ff: '1', perm: 'prompt', loc: fresh, url: 'https://nanbanqiu.test/?locold=1' }));
    s = await state(pg);
    T(name + ' F 非预览站 ?locold=1 不生效', s.old === false && !s.up && s.now - s.t < 6 * 6e4, s);
    await ctx.close();

    // G：隐私（S2）——超过 30 天只留区；存本机只到 3 位小数；退出登录清掉本机位置
    ({ ctx, pg, errs } = await open(b, name, file, { ff: '1', perm: 'prompt', loc: { ...old, lat: -37.85612, lng: 145.04231, age: 40 * DAY } }));
    s = await state(pg);
    const ll = await pg.evaluate(() => [LOC.lat, LOC.lng, ...(x => [x.lat, x.lng])(SUBURBS.find(x => x.name === 'Malvern'))]);
    T(name + ' G 超过 30 天：内存和本机都只剩区中心', ll[0] === ll[2] && ll[1] === ll[3] && s.saved.lat === Math.round(ll[2] * 1000) / 1000 && s.label === 'Malvern', { ll, saved: s.saved });
    const kept = await pg.evaluate(() => { setLoc(-37.878312, 145.164789, 'Glen Waverley', 'gps', 30); return [LOC.lat, JSON.parse(localStorage.getItem('nbq_loc'))] });
    T(name + ' G 落盘 3 位小数、内存原值', kept[0] === -37.878312 && kept[1].lat === -37.878 && kept[1].lng === 145.165, kept);
    await pg.evaluate(() => sbaLogout()); s = await state(pg);
    T(name + ' G 退出登录：本机位置清掉、回到城市默认', s.saved === null && s.src === 'default', s);
    await pg.evaluate(() => { navigator.geolocation.getCurrentPosition = ok => { window.__late = () => ok({ coords: { latitude: -37.878, longitude: 145.165, accuracy: 20 } }) }; vpLocate(() => {}); sbaLogout(); window.__late() }); s = await state(pg);
    T(name + ' G 退出前发出、退出后才回来的定位不落地', s.saved === null && s.src === 'default', s);
    await pg.evaluate(() => { setWho('jason', true); setLoc(-37.878, 145.165, 'Glen Waverley', 'gps', 20); acctDelete() }); s = await state(pg);
    T(name + ' G 注销账号：本机位置清掉', s.saved === null && s.src === 'default', s);
    T(name + ' G 无脚本错误', errs.length === 0, errs); await ctx.close();

    // H：精度与失败（S3）——更粗的不覆盖近期更准的；几十米的波动照常覆盖；离城、粗定位写在位置条上
    ({ ctx, pg, errs } = await open(b, name, file, { ff: '1', perm: 'prompt', loc: { ...old, age: 5 * 6e4 } }));
    const note = () => pg.evaluate(() => { render(); return (document.querySelector('.lage') || {}).textContent || '' });
    const coarse = await pg.evaluate(() => [setLoc(-37.9, 145.2, 'Dandenong', 'gps', 6000), LOC.label]);
    T(name + ' H 6 km 的粗定位不覆盖 20 m 的', coarse[0] === false && coarse[1] === 'Malvern', coarse);
    const quiet = await pg.evaluate(() => { const t = document.getElementById('toast'); t.textContent = ''; const r = setLoc(-37.9, 145.2, 'Dandenong', 'gps', 6000, true); return [r, t.textContent] });
    T(name + ' H 后台悄悄重取到粗定位：不覆盖、也不弹提示', quiet[0] === false && quiet[1] === '', quiet);
    const near = await pg.evaluate(() => [setLoc(-37.88, 145.16, 'Glen Waverley', 'gps', 150), LOC.label]);
    T(name + ' H 150 m（未超过 1 公里下限）照常覆盖', near[0] !== false && near[1] === 'Glen Waverley', near);
    await pg.evaluate(() => { LOC.t = Date.now() - 4 * 36e5; setLoc(-37.9, 145.2, 'Dandenong', 'gps', 8000) });
    T(name + ' H 现有位置已旧：粗的也收，位置条标约 8 km', await pg.evaluate(() => LOC.label) === 'Dandenong' && (name !== 'pwa' || /误差约 8 km/.test(await note())), await note());
    await pg.evaluate(() => { GEO_LAST = ''; navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: -33.87, longitude: 151.21, accuracy: 30 } }); vpLocate(() => {}) });
    const far = await pg.evaluate(() => [LOC.label, GEO_LAST]);
    T(name + ' H 离城：保留原位置并记下原因', far[0] === 'Dandenong' && far[1] === 'far', far);
    if (name === 'pwa') {
      const w = await pg.evaluate(() => { render(); const f = document.querySelector('.locrow .fic').getBoundingClientRect(); return [(document.querySelector('.lage') || {}).textContent || '', Math.round(f.right), innerWidth] });
      T(name + ' H 位置条写「不在墨尔本附近」、筛选钮仍在屏内', /不在墨尔本附近/.test(w[0]) && w[1] > 0 && w[1] <= w[2], w);
      // 窄屏（360）+ 旧且取不到 +「更新」钮：常见长度的区名不能被挤成省略号
      await pg.setViewportSize({ width: 360, height: 740 });
      const n = await pg.evaluate(() => { LOC = { ...LOC, label: 'Glen Waverley', source: 'gps', t: Date.now() - 5 * 36e5 }; GEO_LAST = 'unavailable'; render(); const lt = document.querySelector('.lt1'), f = document.querySelector('.locrow .fic').getBoundingClientRect(); return { txt: document.querySelector('.locrow .locb').textContent, cut: lt.scrollWidth > lt.clientWidth, h: Math.round(document.querySelector('.locrow').getBoundingClientRect().height), right: Math.round(f.right), up: !!document.querySelector('.locup') } });
      T(name + ' H 窄屏旧且取不到：区名完整、不换行、筛选钮在屏内', !n.cut && n.up && /取不到/.test(n.txt) && n.h <= 40 && n.right <= 360, n);
      await pg.setViewportSize({ width: 390, height: 844 });
    }
    T(name + ' H 无脚本错误', errs.length === 0, errs); await ctx.close();
  }
  await b.close();
  console.log(`loc_fresh: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL 异常 ' + e.message); process.exit(1) });
