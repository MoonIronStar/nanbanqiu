// 提醒系统 v2（开关 NBQ_JOURNEY_ON，方案 docs/design/提醒系统v2_方案.md）：真浏览器里的场景。规则本身在 tests/unit/journey.mjs。
//   ① iPhone Safari 首访：不弹任何层  ② 第 2 次打开：放到桌面演示屏（只一个）  ③ 开关关：定位照旧自动问、发现页没有那一行  ④ 开关开：不自动问定位，有「用我的位置排序」，点了才问
//   ⑤ 微信打开不弹层  ⑥ 深链进来不弹  ⑦ 安卓没有安装事件不弹  ⑧ 图标打开 + 已登录 + 通知没开、第 2 次打开：软提示一次，「暂不」记账号级次数
//   ⑨ 本机存储读不出：不报错、不比开关关时打扰得多
//   查不到什么：真机上的系统权限框、iOS 实际样子（真机清单）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const UA = { ios: IOS + 'Version/18.0 Mobile/15E148 Safari/604.1', wx: IOS + 'Mobile/15E148 MicroMessenger/8.0', android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const html = fs.readFileSync(path.join(DIR, '南伴球_PWA.html'));
  // o: ua, flag, ls(预置本机键), app(桌面图标), url
  const mk = async o => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: o.ua || UA.ios, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([flag, ls, app]) => { try { if (!sessionStorage.getItem('t_init')) { sessionStorage.setItem('t_init', '1'); localStorage.setItem('nbq_ff_journey', flag); localStorage.setItem('nbq_intro', JSON.stringify({ off: 1 })); localStorage.setItem('nbq_ff_intro', '0'); Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v)) } } catch (_) { }
      if (app) { Object.defineProperty(navigator, 'standalone', { get: () => true }); window.PushManager = window.PushManager || function () { }; window.Notification = { permission: 'default', requestPermission: async () => 'default' } } }, [o.flag === false ? '0' : '1', o.ls || {}, !!o.app]);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/' + (o.url || '')); await pg.settle(700);
    const sheet = () => pg.evaluate(() => { const e = document.querySelector('#sheet.show'); return e ? e.innerText.replace(/\s+/g, ' ') : '' });
    const later = async () => { await pg.waitForTimeout(5600); await pg.settle(300) };
    return { ctx, pg, errs, sheet, later, done: async () => { T((o.name || '') + ' 页面没有脚本错误', errs.length === 0, errs); await ctx.close() } } };

  let s = await mk({ name: '①' }); await s.later();
  T('① iPhone Safari 首访：什么层都不弹（含定位、放到桌面）', await s.sheet() === '', await s.sheet());
  T('① 发现页有一行「用我的位置排序」', await s.pg.evaluate(() => !!document.querySelector('[data-a="jnGeo"]')));
  await s.done();

  s = await mk({ name: '②', ls: { nbq_jn_opens: '1' } }); await s.later();
  const t2 = await s.sheet();
  T('② 第 2 次打开：弹放到桌面，记了一次被动提示', /放到桌面/.test(t2) && await s.pg.evaluate(() => JSON.parse(localStorage.getItem('nbq_a2hs_v2') || '{}').passive_count === 1), t2);
  await s.done();

  s = await mk({ name: '③', flag: false }); await s.pg.waitForTimeout(800);
  T('③ 开关关：照旧自动问定位，发现页没有那一行', /发现附近的球局/.test(await s.sheet()) && await s.pg.evaluate(() => !document.querySelector('[data-a="jnGeo"]')), await s.sheet());
  await s.done();

  s = await mk({ name: '④' });
  await s.pg.evaluate(() => { window.__geo = 0; navigator.geolocation.getCurrentPosition = () => { window.__geo++ } });
  T('④ 开关开：没点之前不请求定位', await s.pg.evaluate(() => window.__geo === 0) && await s.sheet() === '');
  await s.pg.evaluate(() => document.querySelector('[data-a="jnGeo"]').click()); await s.pg.settle(400);
  T('④ 点「用我的位置排序」才请求定位', await s.pg.evaluate(() => window.__geo === 1), await s.pg.evaluate(() => window.__geo));
  await s.pg.evaluate(() => { closeSheet(); document.querySelector('[data-mode="map"]') && document.querySelector('[data-mode="map"]').click() }); await s.pg.settle(500);
  T('④ 点「地图」时问一次定位（有地图切换时）', await s.pg.evaluate(() => !document.querySelector('[data-mode="map"]')) || /发现附近的球局/.test(await s.sheet()), await s.sheet());
  await s.done();

  s = await mk({ name: '⑤', ua: UA.wx, ls: { nbq_jn_opens: '3' } }); await s.later();
  T('⑤ 微信打开：不弹层', await s.sheet() === '', await s.sheet());
  T('⑤ 顶部黄条：iPhone 写 Safari，没有装饰符号', await s.pg.evaluate(() => { const t = document.querySelector('.wxtip').textContent; return /用 Safari 打开/.test(t) && !/🔔/.test(t) }), await s.pg.evaluate(() => document.querySelector('.wxtip').textContent)); await s.done();
  s = await mk({ name: '⑤安卓', ua: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 MicroMessenger/8.0' }); await s.pg.waitForTimeout(300);
  T('⑤ 安卓微信黄条不说 Safari', await s.pg.evaluate(() => { const t = document.querySelector('.wxtip').textContent; return /用浏览器打开/.test(t) && !/Safari/.test(t) })); await s.done();

  s = await mk({ name: '⑥', url: '#/g/nope', ls: { nbq_jn_opens: '3' } }); await s.later();
  T('⑥ 深链进来：不弹放到桌面 / 定位', !/放到桌面|发现附近/.test(await s.sheet()), await s.sheet()); await s.done();

  s = await mk({ name: '⑦', ua: UA.android, ls: { nbq_jn_opens: '3' } }); await s.later();
  T('⑦ 安卓没有安装事件：不主动弹', await s.sheet() === '', await s.sheet()); await s.done();

  s = await mk({ name: '⑧', app: true, ls: { nbq_jn_opens: '3' } });
  await s.pg.evaluate(() => setWho('jason', true)); await s.later();
  const t8 = await s.sheet();
  T('⑧ 图标打开 + 已登录 + 通知没开：出通知软提示（不是系统框）', /球友回复，马上知道/.test(t8) && /开启通知/.test(t8) && /暂不/.test(t8), t8);
  T('⑧ 记了账号级 shown', await s.pg.evaluate(() => (ME.prompts && ME.prompts.push.shown_count === 1) && JSON.parse(localStorage.getItem('nbq_jn_prompts')).push.shown_count === 1));
  await s.pg.evaluate(() => document.querySelector('#sheet [data-a="jnLater"]').click()); await s.pg.settle(400);
  T('⑧ 点「暂不」：关掉并记 dismiss', await s.sheet() === '' && await s.pg.evaluate(() => ME.prompts.push.dismiss_count === 1), await s.sheet());
  await s.pg.evaluate(() => nbqJnOpen()); await s.pg.settle(300);
  T('⑧ 同一次打开不再弹第二个', await s.sheet() === '', await s.sheet()); await s.done();

  s = await mk({ name: '⑭', app: true, ls: { nbq_jn_opens: '3' } });
  await s.pg.evaluate(() => setWho('jason', true)); await s.later();
  await s.pg.evaluate(() => document.querySelector('#sheet [data-a="enablePush"]').click()); await s.pg.settle(500);
  T('⑭ 通知软提示点「开启通知」：不记「暂不」', await s.pg.evaluate(() => !ME.prompts.push.dismiss_count), await s.pg.evaluate(() => ME.prompts.push)); await s.done();

  s = await mk({ name: '⑮', app: true, ls: { nbq_jn_opens: '3', nbq_push_ask: JSON.stringify({ n: 3, at: Date.now() - 864e5 }) } });
  await s.pg.evaluate(() => setWho('jason', true)); await s.later();
  T('⑮ 开关打开前本机已问满 3 次：不再弹', await s.sheet() === '', await s.sheet()); await s.done();

  for (const [n, how] of [['⑯按钮', 'later'], ['⑯接受安装', 'accept']]) {
    s = await mk({ name: n, ua: UA.android, ls: { nbq_jn_opens: '3', nbq_ff_prompt_coord: '1' } });
    await s.pg.evaluate(() => {
      A2HS_EV = { prompt() { }, userChoice: Promise.resolve({ outcome: 'accepted' }) }; nbqPromptTake({ id: 'jn_install', level: 3 }); openA2HS(); if (!UI.sheetBack) UI.sheetBack = a2hsDismiss }); await s.pg.settle(400);
    await s.pg.evaluate(a => document.querySelector('#sheet [data-a="' + a + '"]').click(), how === 'later' ? 'a2hsLater' : 'a2hsGo'); await s.pg.settle(500);
    T(n + '：「以后再说」记一次；接受安装一次都不记', await s.pg.evaluate(() => (a2pState().dismiss_count || 0)) === (how === 'later' ? 1 : 0), await s.pg.evaluate(() => a2pState()));
    T(n + '：关掉后让出协调器名额', await s.pg.evaluate(() => NBQ_PROMPT.held !== 'jn_install'), await s.pg.evaluate(() => NBQ_PROMPT.held)); await s.done();
  }

  s = await mk({ name: '⑨', ls: { nbq_jn_prompts: '{坏的', nbq_a2hs_v2: '{坏的', nbq_jn_opens: 'x' } }); await s.later();
  T('⑨ 本机记录读坏了：按首访处理（不弹、不报错）', await s.sheet() === '', await s.sheet()); await s.done();

  s = await mk({ name: '⑩', app: true, ls: { nbq_jn_opens: '3' } });
  await s.pg.evaluate(() => setWho('jason', true)); await s.ctx.setOffline(true); await s.later();
  T('⑩ 离线：不弹通知软提示、不记次数', await s.sheet() === '' && await s.pg.evaluate(() => !localStorage.getItem('nbq_jn_prompts')), await s.sheet());
  await s.ctx.setOffline(false); await s.done();

  s = await mk({ name: '⑪', app: true, ls: { nbq_jn_opens: '3' } });
  await s.pg.evaluate(() => { setWho('jason', true); NBQ_STALE = true }); await s.pg.waitForTimeout(15500); await s.pg.settle(300);
  T('⑪ 服务器数据一直读不回来（还是旧快照）：重试几次后放弃，不弹', await s.sheet() === '' && await s.pg.evaluate(() => !localStorage.getItem('nbq_jn_prompts') && JN.tries >= 3), await s.pg.evaluate(() => [JN.tries, NBQ_STALE, localStorage.getItem('nbq_jn_prompts')]));
  await s.done();

  for (const [n, flag] of [['⑫', true], ['⑫关', false]]) {
    s = await mk({ name: n, ua: UA.wx, flag });
    await s.pg.evaluate(() => openWxShareGuide()); await s.pg.settle(300);
    const g = await s.pg.evaluate(() => ({ wxf: !!document.querySelector('#wxg .wxf'), t: document.querySelector('#wxg').innerText }));
    T(n + ' 分享引导：' + (flag ? '整屏白底版式' : '原样') + '，写明发给朋友', g.wxf === flag && /发送给朋友/.test(g.t) && /知道了/.test(g.t), g);
    await s.pg.evaluate(() => document.querySelector('#wxg [data-a="wxclose"]').click()); await s.pg.settle(300);
    T(n + ' 「知道了」能关', await s.pg.evaluate(() => document.querySelector('#wxg').hidden)); await s.done();
  }

  s = await mk({ name: '⑬' });
  const eq = await s.pg.evaluate(() => { const all = () => JSON.stringify(Object.keys(USERS).map(u => { const x = stats(u); return [u, x.played, x.hosted, x.partner, x.streak, x.topClub] }));
    const plain = all(), parts = new Map(); PARTS.forEach(p => { if (p.status === 'approved') parts.set(p.game_id, [...(parts.get(p.game_id) || []), p]) });
    GR_PASS = { parts, played: new Map() }; const cached = all(), again = all(); GR_PASS = null; return { same: plain === cached && plain === again, n: Object.keys(USERS).length, played: /,[1-9]/.test(plain) } });
  T('⑬ 徽章统计：一趟内复用名单分组，结果和现算一字不差', eq.same && eq.played && eq.n > 3, eq);
  await s.pg.evaluate(() => { bdgCheck(true) }); T('⑬ 一趟结束后不留缓存', await s.pg.evaluate(() => GR_PASS === null)); await s.done();

  s = await mk({ name: '⑰', ua: UA.wx });
  T('⑰ 开关开：提示条新文案', await s.pg.evaluate(() => /能收到提醒/.test(document.querySelector('.wxtip').textContent)));
  await s.pg.evaluate(() => openPushDenied()); await s.pg.settle(300);
  T('⑰ 开关开：被拒指引只有标题和三步，没有说明段落', /通知被关掉了/.test(await s.sheet()) && !/去手机里打开/.test(await s.sheet()), await s.sheet()); await s.done();

  // 复核「不拦」4 条
  const spy = () => s.pg.evaluate(() => { window.__t = []; const o = track; window.track = (n, p) => { if (n === 'prompt_action') window.__t.push(p.id + ':' + p.action); return o(n, p) } });
  s = await mk({ name: '⑱' }); await spy();
  await s.pg.evaluate(() => { navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: -37.8, longitude: 145, accuracy: 20 } }); document.querySelector('[data-a="jnGeo"]').click() }); await s.pg.settle(600);
  T('⑱ 点了才问、定位成功：漏斗记到 done', await s.pg.evaluate(() => window.__t.filter(x => x === 'geo:done').length === 1), await s.pg.evaluate(() => window.__t)); await s.done();

  s = await mk({ name: '⑲', app: true });
  await s.pg.evaluate(() => { JN.geo = 'granted'; setWho('jason', true); nbqJnOpen() }); await s.pg.settle(300);
  T('⑲ 启动时账号还没读到的「已授权」：读到账号后补记', await s.pg.evaluate(() => !!(ME.prompts && ME.prompts.geo && ME.prompts.geo.done_at)), await s.pg.evaluate(() => ME.prompts)); await s.done();

  s = await mk({ name: '⑳' });
  const sw = await s.pg.evaluate(() => { nbqJnEvent('push', 'dismiss'); setWho('jason', true); const carried = nbqJnHist('push').dismiss_count; nbqJnEvent('push', 'shown'); setWho('han', true); ME.prompts = {}; const other = nbqJnHist('push').shown_count || 0; nbqJnEvent('geo', 'shown'); const l = JSON.parse(localStorage.getItem('nbq_jn_prompts')); setWho(null, true); return { carried, other, leak: !!l.push } });
  T('⑳ 本机次数分账号：匿名的带给首个登录账号，换账号不沿用', sw.carried === 1 && sw.other === 0 && !sw.leak, sw); await s.done();

  for (const [n, how] of [['㉑下滑', 'swipe'], ['㉑按钮', 'later']]) {
    s = await mk({ name: n, ua: how === 'swipe' ? UA.ios : UA.android, ls: { nbq_jn_opens: '3' } }); await spy();
    if (how === 'later') await s.pg.evaluate(() => { A2HS_EV = { prompt() { }, userChoice: new Promise(() => { }) } });   // 安卓的「以后再说」按钮在有安装事件时才有
    await s.later();
    await s.pg.evaluate(h => h === 'swipe' ? UI.sheetBack() : document.querySelector('#sheet [data-a="a2hsLater"]').click(), how); await s.pg.settle(400);
    T(n + '关「放到桌面」：漏斗记一次 dismiss', await s.pg.evaluate(() => window.__t.filter(x => x === 'install:dismiss').length === 1), await s.pg.evaluate(() => window.__t)); await s.done();
  }

  await b.close(); console.log(`journey: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
