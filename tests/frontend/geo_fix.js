// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 定位失败要说真话、不覆盖已有位置（11-26，用户反馈：网页版点「允许」后仍显示墨尔本 CBD）。
// 根因：nbqGeoFix 把超时 / 暂时取不到位置 / 拒绝一律当成 denied；调用方 fallbackLoc 再把位置盖成「我的 Club 或城市中心」，
//   于是已授权的人看到「未获得位置权限，以 Melbourne CBD 为中心」，手选过的位置也被盖掉。
// 守的规则：①错误码分三类 denied / timeout / unavailable，文案各不相同 ②超时自动重试一次 ③取不到位置时不改 LOC（拒绝 / 不在本城只在还没有真实位置时才回退）
//   ④回调只触发一次、浏览器永远不回调也有兜底 ⑤埋点 location_allow 只记真正的授权决定（granted / denied / outside），超时和取不到不记
//   ⑥定位精度很差（IP / Wi‑Fi 粗定位）时提示可手选区。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const GW = { latitude: -37.8783, longitude: 145.1647 };      // Glen Waverley：离 CBD 很远，区名不应是 Melbourne CBD

// 脚本：每次 getCurrentPosition 按顺序取一步；步骤 = {ok:坐标, acc} | {err:code} | {hang:true}（永不回调）
(async () => {
  for (const [name, file, fn] of [['pwa', '南伴球_PWA.html', 'requestLocation'], ['web', '南伴球_Web.html', 'requestLocation']]) {
    const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
    const ctx = await b.newContext({ viewport: name === 'pwa' ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: name === 'pwa', isMobile: name === 'pwa' });
    await ctx.addInitScript(() => {
      window.__geo = { n: 0, opts: [], steps: [] };
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(ok, no, o) {
        const g = window.__geo; g.n++; g.opts.push(o || null); const s = g.steps.shift() || { err: 1 };
        if (s.hang) return;
        setTimeout(() => s.ok ? ok({ coords: { ...s.ok, accuracy: s.acc } }) : no({ code: s.err }), 0);
      } } });
    });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, file)) }));
    await pg.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: r.request().url().endsWith('.css') ? 'text/css' : 'application/javascript', body: '' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(900);
    // 每个场景：重置 LOC / 计数 / toast / 埋点记录，装好步骤，调 requestLocation，等结果
    const run = (steps, loc) => pg.evaluate(async ([steps, loc, fn]) => {
      window.__geo.n = 0; window.__geo.opts = []; window.__geo.steps = steps.slice();
      LOC = loc ? { ...loc } : { label: CITY.center, lat: CITY.lat, lng: CITY.lng, source: 'default', asked: false };
      try { localStorage.removeItem('nbq_loc') } catch (e) {}
      document.getElementById('toast').textContent = ''; window.__trk = [];
      if (!window.__trkWrapped) { window.__trkWrapped = true; const o = window.track; if (typeof o === 'function') window.track = function (n, p) { window.__trk.push([n, p]); return o.apply(this, arguments) } }
      window[fn]();
      const t0 = Date.now(); while (Date.now() - t0 < 4000) { await new Promise(r => setTimeout(r, 50)); if (window.__geo.steps.length === 0 && Date.now() - t0 > 300) break }
      await new Promise(r => setTimeout(r, 300));
      return { n: window.__geo.n, opts: window.__geo.opts, src: LOC.source, label: LOC.label, lat: LOC.lat, asked: LOC.asked, toast: document.getElementById('toast').textContent, trk: (window.__trk || []).filter(x => x[0] === 'location_allow').map(x => x[1].result), saved: (() => { try { return JSON.parse(localStorage.getItem('nbq_loc')) } catch (e) { return null } })() };
    }, [steps, loc, fn]);
    const MAL = { label: 'Malvern', lat: -37.845, lng: 145.01, source: 'manual', asked: true };

    // 1 成功：区名用真实最近的区，不是 CBD
    let r = await run([{ ok: GW, acc: 30 }]);
    T(name + ' 成功：来源 gps、区名是 Glen Waverley 而不是 CBD', r.src === 'gps' && r.label === 'Glen Waverley', r);
    T(name + ' 成功：存入本机、记 granted', r.saved && r.saved.label === 'Glen Waverley' && r.trk.join() === 'granted', r);
    // 2 拒绝（没有位置时）：回退到城市中心，文案说权限，记 denied
    r = await run([{ err: 1 }]);
    T(name + ' 拒绝：提示权限、回退城市中心、记 denied', /权限/.test(r.toast) && r.src === 'default' && r.trk.join() === 'denied', r);
    // 3 拒绝（已有手选位置）：不覆盖
    r = await run([{ err: 1 }], MAL);
    T(name + ' 拒绝 + 已有手选位置：位置仍是 Malvern，提示里说明', r.src === 'manual' && r.label === 'Malvern' && /Malvern/.test(r.toast), r);
    // 4 暂时取不到位置（code 2）：不说权限、不改位置、不记 denied、不重试
    r = await run([{ err: 2 }]);
    T(name + ' 取不到位置：不说「权限」，说明是暂时取不到', !/权限/.test(r.toast) && /暂时|稍后|手动|手选/.test(r.toast), r);
    T(name + ' 取不到位置：没有改位置（仍是默认、未标已询问）、不记 denied', r.src === 'default' && r.asked === false && r.trk.length === 0, r);
    T(name + ' 取不到位置：不重试（只调一次）', r.n === 1, r);
    // 5 取不到位置（已有手选位置）：不覆盖
    r = await run([{ err: 2 }], MAL);
    T(name + ' 取不到位置 + 已有手选位置：位置不变', r.src === 'manual' && r.label === 'Malvern' && r.lat === -37.845, r);
    // 6 超时（code 3）一次后重试成功：最终定位成功，调了两次，第二次超时更长
    r = await run([{ err: 3 }, { ok: GW, acc: 50 }]);
    T(name + ' 超时后重试成功：最终 gps / Glen Waverley，共两次', r.src === 'gps' && r.label === 'Glen Waverley' && r.n === 2, r);
    T(name + ' 重试给的超时比第一次长', r.opts.length === 2 && r.opts[1].timeout > r.opts[0].timeout, r.opts);
    T(name + ' 重试成功只记一次 granted，不记 denied', r.trk.join() === 'granted', r);
    // 7 超时两次都失败：说明是超时 / 取不到，不说权限，不改位置，只重试一次
    r = await run([{ err: 3 }, { err: 3 }], MAL);
    T(name + ' 两次超时：不说权限、位置不变、共两次不再重试', !/权限/.test(r.toast) && r.src === 'manual' && r.n === 2 && r.trk.length === 0, r);
    // 8 不在本城：回退（无位置时）、记 outside
    r = await run([{ ok: { latitude: -33.8688, longitude: 151.2093 }, acc: 20 }]);
    T(name + ' 不在墨尔本：提示「目前不在…附近」、记 outside', /目前不在.+附近/.test(r.toast) && r.trk.join() === 'outside', r);
    r = await run([{ ok: { latitude: -33.8688, longitude: 151.2093 }, acc: 20 }], MAL);
    T(name + ' 不在墨尔本 + 已有手选位置：位置不变', r.src === 'manual' && r.label === 'Malvern', r);
    // 9 精度很差（IP / Wi‑Fi 粗定位）：照常定位，但提示可手选
    r = await run([{ ok: { latitude: -37.8136, longitude: 144.9631 }, acc: 20000 }]);
    T(name + ' 粗定位：仍记 gps，提示精度低并建议手选区', r.src === 'gps' && /精度|粗略/.test(r.toast) && /手选|手动/.test(r.toast), r);
    r = await run([{ ok: GW, acc: 40 }]);
    T(name + ' 精准定位：提示里没有「精度低」', !/精度|粗略/.test(r.toast), r);
    // 10 没有 accuracy 字段（旧浏览器 / 其它测试的模拟）：按精准处理
    r = await run([{ ok: GW }]);
    T(name + ' 没有 accuracy：按精准处理', r.src === 'gps' && !/精度|粗略/.test(r.toast), r);
    // 10b 被拒绝后的设置指引弹层（Issue #981，只在 PWA）：弹一次、两步 + 我已打开 + 手动选择；回来已允许自动定位；不重复弹
    if (name === 'pwa') {
      const sheet = () => pg.evaluate(() => { const e = document.getElementById('sheet'); return { on: !!(e && e.classList.contains('show') && e.querySelector('[data-a="geoRecheck"]')), steps: e ? e.querySelectorAll('.pdsteps li').length : 0, skip: !!(e && e.querySelector('[data-a="locPick"]')) } });
      await pg.evaluate(() => { GEO_DENIED_SHOWN = false; closeSheet() }); await pg.waitForTimeout(400);
      await run([{ err: 1 }]); await pg.waitForTimeout(400);
      let sh = await sheet();
      T(name + ' 被拒绝：弹出设置指引（两步 + 我已打开 + 手动选择）', sh.on && sh.steps === 2 && sh.skip, sh);
      await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(400);
      await run([{ err: 1 }]); await pg.waitForTimeout(400);
      sh = await sheet();
      T(name + ' 再次被拒绝：不重复弹', !sh.on, sh);
      await pg.evaluate((GW) => { Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: async () => ({ state: window.__perm }) } }); window.__geo.n = 0; window.__geo.steps = [{ ok: GW, acc: 30 }]; window.__perm = 'denied'; geoRecheck() }, GW); await pg.waitForTimeout(500);
      T(name + ' 我已打开但权限仍是拒绝：不再定位', await pg.evaluate(() => window.__geo.n) === 0);
      await pg.evaluate(() => { window.__perm = 'granted'; geoRecheck() }); await pg.waitForTimeout(800);
      T(name + ' 权限已允许：自动定位并落地', await pg.evaluate(() => window.__geo.n === 1 && LOC.source === 'gps'));
    }
    // 11 浏览器永不回调：兜底在有限时间内收尾（不卡死），不改位置。用伪时钟快进，不真等
    await pg.evaluate(() => { window.__geo.steps = [{ hang: true }]; LOC = { label: 'Malvern', lat: -37.845, lng: 145.01, source: 'manual', asked: true }; window.__hang = null; window.__settled = 0; });
    await pg.clock.install();
    await pg.evaluate(() => { document.getElementById('toast').textContent = ''; window.requestLocation() });
    await pg.clock.fastForward(120000);
    r = await pg.evaluate(() => ({ toast: document.getElementById('toast').textContent, label: LOC.label, src: LOC.source }));
    T(name + ' 浏览器一直不回调：兜底后给出提示、位置不变', r.label === 'Malvern' && r.src === 'manual' && r.toast.length > 0 && !/权限/.test(r.toast), r);
    T(name + ' 无脚本错误', errs.length === 0, errs);
    await b.close();
  }

  // 公共入口 nbqGeoFix / vpLocate（发球局选球场里的「使用当前位置」走这条）
  {
    const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { window.__calls = 0; window.__mode = 'ok';
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(ok, no) { window.__calls++; const m = window.__mode; setTimeout(() => {
        if (m === 'pos') { const q = window.__pos; ok({ coords: { latitude: q.lat, longitude: q.lng, accuracy: 20 } }) }
        else if (m === 'ok') { ok({ coords: { latitude: -37.8783, longitude: 145.1647, accuracy: 25 } }); ok({ coords: { latitude: -37.8, longitude: 145.0, accuracy: 25 } }) }   // 故意回调两次：只应处理第一次
        else if (m === 'far') ok({ coords: { latitude: -33.8688, longitude: 151.2093, accuracy: 20 } })   // 悉尼：不在本城
        else if (m === 'coarse') ok({ coords: { latitude: -37.8783, longitude: 145.1647, accuracy: 20000 } })   // IP / Wi‑Fi 粗定位
        else if (m === 'both') { no({ code: 2 }); ok({ coords: { latitude: -37.8783, longitude: 145.1647, accuracy: 25 } }) }
        else no({ code: +m }) }, 0) } } }) });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: r.request().url().endsWith('.css') ? 'text/css' : 'application/javascript', body: '' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(900);
    const fix = mode => pg.evaluate(m => new Promise(res => { window.__mode = m; window.__calls = 0; const ev = []; nbqGeoFix((la, ln, s, acc) => ev.push(['ok', s.name, acc]), why => ev.push(['fail', why])); setTimeout(() => res({ ev, calls: window.__calls }), 400) }), mode);
    let x = await fix('ok');
    T('nbqGeoFix 回调两次只处理一次（ok）', x.ev.length === 1 && x.ev[0][0] === 'ok' && x.ev[0][1] === 'Glen Waverley' && x.ev[0][2] === 25, x);
    x = await fix('both');
    T('nbqGeoFix 先失败后成功也只处理一次，且失败码是 unavailable', x.ev.length === 1 && x.ev[0][0] === 'fail', x);
    x = await fix('1'); T('错误码 1 → denied', x.ev.length === 1 && x.ev[0][1] === 'denied', x);
    x = await fix('2'); T('错误码 2 → unavailable', x.ev.length === 1 && x.ev[0][1] === 'unavailable', x);
    x = await fix('9'); T('未知错误码 → unavailable（不当成拒绝）', x.ev.length === 1 && x.ev[0][1] === 'unavailable', x);
    // vpLocate：取不到位置时位置不变，提示不说权限
    const v = await pg.evaluate(() => new Promise(res => { window.__mode = '2'; LOC = { label: 'Malvern', lat: -37.845, lng: 145.01, source: 'manual', asked: true }; document.getElementById('toast').textContent = '';
      vpLocate(ok => setTimeout(() => res({ ok, label: LOC.label, src: LOC.source, toast: document.getElementById('toast').textContent }), 50)) }));
    T('vpLocate 取不到位置：done(false)、位置不变、提示不说权限', v.ok === false && v.src === 'manual' && v.label === 'Malvern' && !/权限/.test(v.toast) && /暂时|稍后/.test(v.toast), v);
    // vpLocate（发球局 / 约 TA 选球场里的「使用当前位置」）要和 requestLocation 是同一套语义（方案 11-30 P2）：
    //   成功：走 setLoc（存本机、重绘页面），提示「已定位到 X」，粗定位时提示可手选；失败：位置不变，只有「已有真实位置」才写「仍按…」，权限文案和 requestLocation 同一句
    const MALV = { label: 'Malvern', lat: -37.845, lng: 145.01, source: 'manual', asked: true }, DEF = null;
    const vp = (mode, loc) => pg.evaluate(([m, loc]) => new Promise(res => { window.__mode = m; window.__rc = 0;
      if (!window.__rw) { window.__rw = 1; const o = render; render = function () { window.__rc++; return o.apply(this, arguments) } }
      LOC = loc ? { ...loc } : { label: CITY.center, lat: CITY.lat, lng: CITY.lng, source: 'default', asked: false }; try { localStorage.removeItem('nbq_loc') } catch (e) {}
      document.getElementById('toast').textContent = ''; let n = 0;
      vpLocate(ok => { n++; setTimeout(() => res({ ok, n, label: LOC.label, src: LOC.source, toast: document.getElementById('toast').textContent, rc: window.__rc, saved: (() => { try { return JSON.parse(localStorage.getItem('nbq_loc')) } catch (e) { return null } })() }), 80) }) }), [mode, loc]);
    let q = await vp('ok', DEF);
    T('vpLocate 成功：done(true)、gps、区名 Glen Waverley、提示「已定位到」', q.ok === true && q.n === 1 && q.src === 'gps' && q.label === 'Glen Waverley' && /已定位到 Glen Waverley/.test(q.toast), q);
    T('vpLocate 成功：存入本机、页面重绘过（地图 / 列表按新位置）', q.saved && q.saved.label === 'Glen Waverley' && q.rc >= 1, q);
    q = await vp('coarse', DEF); T('vpLocate 粗定位：提示精度低、建议手选区', q.src === 'gps' && /精度|粗略/.test(q.toast) && /手选|手动/.test(q.toast), q);
    q = await vp('1', DEF); T('vpLocate 拒绝（没有真实位置）：说权限、位置不变、不重绘、不写「仍按」（列表并没有按它排）', q.ok === false && q.src === 'default' && /未获得位置权限/.test(q.toast) && !/仍按/.test(q.toast) && q.rc === 0, q);
    q = await vp('1', MALV); T('vpLocate 拒绝（已有手选位置）：位置不变，提示仍按「Malvern」', q.src === 'manual' && q.label === 'Malvern' && /未获得位置权限/.test(q.toast) && /仍按「Malvern」/.test(q.toast), q);
    q = await vp('2', DEF); T('vpLocate 取不到位置（没有真实位置）：不说权限、不写「仍按」', q.ok === false && !/权限/.test(q.toast) && !/仍按/.test(q.toast) && q.src === 'default', q);
    q = await vp('far', DEF); T('vpLocate 不在本城：提示「目前不在…附近」、位置不变', q.ok === false && /目前不在.+附近/.test(q.toast) && q.src === 'default', q);
    q = await vp('far', MALV); T('vpLocate 不在本城（已有手选位置）：位置仍是 Malvern', q.src === 'manual' && q.label === 'Malvern', q);
    // 发球局表单开着时定位：表单里填的东西不能丢（setLoc 会重绘整页，表单在弹层里要保持）
    const fm = await pg.evaluate(() => new Promise(res => { window.__mode = 'ok'; ME = USERS.jason; LOC = { label: CITY.center, lat: CITY.lat, lng: CITY.lng, source: 'default', asked: false };
      ngInit(); NG.search = true; NG.note = '备注X'; NG.dur = 120; const v0 = NG.venue_id; drawCreate();
      const had = !!document.querySelector('[data-ng="vpLocate"]'); vpAct(NG, 'vpLocate', document.querySelector('[data-ng="vpLocate"]') || { dataset: {} });
      setTimeout(() => { const nt = document.getElementById('ngNote'), vr = document.querySelector('.vp-row:not(.vp-new)'); res({ had, note: NG.note, dur: NG.dur, v0, v1: NG.venue_id, input: nt && nt.value, src: LOC.source, locating: NG.locating, dist: vr ? /\d(\.\d)? km|\d+ m/.test(vr.textContent) : null, n: document.querySelectorAll('.ngf').length }) }, 400) }));
    T('发球局表单开着时定位：表单没丢（备注、时长、球场、输入框还在，且只有一份）', fm.had && fm.note === '备注X' && fm.dur === 120 && fm.v0 === fm.v1 && fm.input === '备注X' && fm.n === 1 && fm.locating === false, fm);
    T('发球局表单开着时定位：列表带上了距离', fm.src === 'gps' && fm.dist === true, fm);
    // 11-30 通读 P4（#934）：GPS 取「最近的区」不能得到购物中心 / 道路 / 机场 / 校园这类非居住地名（SUBURBS 里有，供搜索与已存的区用，不删）
    const NOGPS = ['Box Hill Central', 'Highpoint City', 'Essendon Fields', 'Garden City', 'Chapel Street North', 'Lygon Street North', 'Brighton Road', 'North Road', 'Heidelberg Rgh', 'Bedford Road', 'St Kilda Road Central', 'St Kilda Road Melbourne', 'University of Melbourne', 'Melbourne Airport', 'Moorabbin Airport', 'Brentford Square', 'Victoria Gardens', 'Watergardens', 'Waverley Gardens', 'Hopetoun Gardens'];
    const gps = await pg.evaluate(async names => {
      const out = [];
      for (const n of names) { const s = SUBURBS.find(x => x.name === n); if (!s) { out.push({ n, missing: true }); continue }
        window.__mode = 'pos'; window.__pos = { lat: s.lat, lng: s.lng };
        out.push(await new Promise(res => nbqGeoFix((lat, lng, b) => res({ n, got: b.name, pc: b.pc }), r => res({ n, fail: r })))) }
      return out }, NOGPS);
    T('GPS 取区：名单里的非居住地名都还在 SUBURBS（只是不当 GPS 结果，搜索与已存的区不受影响）', gps.every(x => !x.missing), gps.filter(x => x.missing));
    T('GPS 取区：落在购物中心 / 道路 / 机场 / 校园坐标上，结果不是名单内的名字（共 ' + NOGPS.length + ' 个）', gps.every(x => x.got && !NOGPS.includes(x.got)), gps.filter(x => !x.got || NOGPS.includes(x.got)).slice(0, 6));
    const cmp = await pg.evaluate(names => {   // 100 个固定随机点：名单外的点结果与旧实现（直接找最近）逐点相等；名单内的点换成最近的居住地名
      let seed = 20261130; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const bad = []; let n = 0, moved = 0;
      for (let i = 0; i < 100; i++) { const p = { lat: -38.0 + rnd() * 0.45, lng: 144.7 + rnd() * 0.65 }; let o = null, d = 1e9; SUBURBS.forEach(s => { const x = km(p, s); if (x < d) { d = x; o = s } });
        const g = typeof sbGpsNear === 'function' ? sbGpsNear(p) : null; n++;
        if (!g) { bad.push({ i, err: 'no sbGpsNear' }); continue }
        if (names.includes(o.name)) { moved++; if (names.includes(g.name)) bad.push({ i, o: o.name, g: g.name }) } else if (g.name !== o.name) bad.push({ i, o: o.name, g: g.name }) }
      return { n, moved, bad: bad.slice(0, 5) } }, NOGPS);
    T('GPS 取区：100 个固定随机点，名单外的点与旧实现逐点相等，名单内的点不再返回非居住地名', cmp.bad.length === 0 && cmp.n === 100, cmp);
    T('无脚本错误（公共入口）', errs.length === 0, errs);
    await b.close();
  }
  console.log(`geo_fix: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
