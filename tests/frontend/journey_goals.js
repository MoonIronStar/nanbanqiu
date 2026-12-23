// 提醒系统 v2 的目标①②③在真浏览器里的直接证据（方案 docs/design/提醒系统v2_方案.md「目标与指标」）。开关 NBQ_JOURNEY_ON 开。
//   ① 已装的人，各页面 / 各弹层都不再出现「放到桌面 / 添加到主屏幕」的提示  ② 一次打开最多 1 个打扰提示，主动弹的两个间隔 ≥ 24 小时  ③ 看详情 / 打字 / 聊天 / 深链时不弹
//   查不到什么：真机系统权限框、iOS 实际样子（真机清单）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const UA = { ios: IOS + 'Version/18.0 Mobile/15E148 Safari/604.1', wx: IOS + 'Mobile/15E148 MicroMessenger/8.0', and: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' };
const BAD = /放到桌面(?!上)|添加到主屏幕|添加到桌面|放到主屏幕/;   // 陈述类另外剔除：「已放到桌面」、设置页那行「放到桌面 · 已添加」（用户自己打开设置看到的状态，不催任何事）
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const html = fs.readFileSync(path.join(DIR, '南伴球_PWA.html'));
  const mk = async o => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: o.ua || UA.ios, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([ls, app]) => { try { if (!sessionStorage.getItem('t_init')) { sessionStorage.setItem('t_init', '1'); localStorage.setItem('nbq_ff_journey', '1'); localStorage.setItem('nbq_intro', JSON.stringify({ off: 1 })); localStorage.setItem('nbq_ff_intro', '0'); Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, k === 'nbq_jn_auto' ? String(Date.now() - v * 36e5) : v))   /* nbq_jn_auto 写「几小时前」：按页面时钟算 */ } } catch (_) { }
      if (app) { Object.defineProperty(navigator, 'standalone', { get: () => true }); window.PushManager = window.PushManager || function () { }; window.Notification = { permission: 'default', requestPermission: async () => 'default' } } }, [o.ls || {}, !!o.app]);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    await pg.route(u => !u.href.startsWith('https://nanbanqiu.test'), r => r.abort());
    await pg.goto('https://nanbanqiu.test/' + (o.url || '')); await pg.settle(700);
    const sheet = () => pg.evaluate(() => { const e = document.querySelector('#sheet.show'); return e ? e.innerText.replace(/\s+/g, ' ') : '' });
    const later = async () => { await pg.waitForTimeout(5600); await pg.settle(300) };
    return { ctx, pg, errs, sheet, later, done: async n => { T(n + ' 页面没有脚本错误', errs.length === 0, errs); await ctx.close() } };
  };

  // ① 已装的人：图标打开；浏览器标签但服务器确认装过。逐页逐弹层扫可见文字
  const SCAN = async (s, label) => {
    const hits = await s.pg.evaluate(async src => {
      const bad = new RegExp(src), out = [];
      const look = where => { const t = [...document.querySelectorAll('.wxtip,#sheet.show,#wxg:not([hidden]),#app,body')].slice(-1)[0].innerText.replace(/已放到桌面|已添加到主屏幕|已放到主屏幕|放到桌面\n从桌面图标打开，就能收到提醒\n已添加/g, ''); const m = t.match(bad); if (m) out.push(where + ': ' + t.slice(Math.max(0, m.index - 30), m.index + 40)) };
      const run = async (n, f) => { try { if (typeof closeSheet === 'function') closeSheet(); const w = document.querySelector('#wxg'); if (w) w.hidden = true; f(); await new Promise(r => setTimeout(r, 80)); look(n) } catch (e) { out.push(n + ' ERR ' + e.message) } };
      for (const tab of ['disc', 'mine', 'notif', 'me']) await run('页 ' + tab, () => { UI.tab = tab; render() });
      await run('设置', () => openSettings());
      await run('申请已发送', () => openApplied(GAMES.find(g => g.host_id !== ME.id).id));
      await run('开启通知入口', () => { const h = pushNudgeHTML('game') + pushNudgeHTML('invite') + pushCardHTML(); openSheet('<div>' + h + '</div>') });
      await run('登录入口', () => { const u = ME.id; setWho(null, true); openAuth(() => { }, '登录后继续'); setWho(u, true) });
      return out }, BAD.source);
    T(label + '：各页面 / 弹层没有「放到桌面」提示', hits.length === 0, hits);
  };
  let s = await mk({ app: true }); await s.pg.evaluate(() => setWho('jason', true)); await s.pg.settle(300); await SCAN(s, '① 桌面图标打开'); await s.done('① 图标');
  for (const [n, ua] of [['iPhone Safari', UA.ios], ['安卓 Chrome', UA.and], ['微信', UA.wx]]) {
    s = await mk({ ua }); await s.pg.evaluate(() => { setWho('jason', true); ME.a2hs = { confirmed: true }; if (typeof a2pWxBar === 'function') a2pWxBar() }); await s.pg.settle(300);
    await SCAN(s, '① ' + n + '·服务器确认装过'); await s.done('① ' + n);
  }

  // ② 一次打开最多 1 个；两个主动弹出的提示间隔 ≥ 24 小时
  const open2 = { app: true, ls: { nbq_jn_opens: '3' } };
  s = await mk({ ...open2, ls: { nbq_jn_opens: '3', nbq_jn_auto: '23' } }); await s.pg.evaluate(() => setWho('jason', true)); await s.later();
  T('② 23 小时前刚主动弹过：这次不弹', await s.sheet() === '', await s.sheet()); await s.done('② 23h');
  s = await mk({ ...open2, ls: { nbq_jn_opens: '3', nbq_jn_auto: '25' } }); await s.pg.evaluate(() => setWho('jason', true)); await s.later();
  T('② 超过 24 小时：可以弹', /开启通知/.test(await s.sheet()), await s.sheet());
  await s.pg.evaluate(() => { closeSheet(); window.__n = 0; const o = window.openSheet; window.openSheet = function () { window.__n++; return o.apply(this, arguments) } });
  await s.pg.evaluate(async () => { nbqJnOpen(); if (typeof pnAfterLogin === 'function') pnAfterLogin(); UI.tab = 'disc'; render(); await new Promise(r => setTimeout(r, 900)) });
  await s.later();
  T('② 关掉后同一次打开里再怎么触发（自动弹 / 登录后 / 进发现页）都没有第二个', await s.pg.evaluate(() => window.__n === 0) && await s.sheet() === '', [await s.pg.evaluate(() => window.__n), await s.sheet()]); await s.done('② 二次');

  // ③ 正在看详情 / 打字 / 聊天 / 深链：不弹
  for (const [n, setup] of [
    ['看球局详情', () => openDetail(GAMES[0].id)],
    ['正在打字', () => { const i = document.createElement('input'); i.id = 't_in'; document.body.appendChild(i); i.focus() }],
    ['弹层开着', () => openSheet('<div>别的弹层</div>')],
    ['聊天页开着', () => { const d = document.createElement('div'); d.className = 'cxsheet'; document.body.appendChild(d) }],
  ]) {
    s = await mk({ app: true, ls: { nbq_jn_opens: '3' } });
    await s.pg.evaluate(() => setWho('jason', true)); await s.pg.evaluate(setup); await s.later();
    T('③ ' + n + '：不弹通知软提示、不记次数', !/开启通知/.test(await s.sheet()) && await s.pg.evaluate(() => !localStorage.getItem('nbq_jn_prompts')), await s.sheet()); await s.done('③ ' + n);
  }
  s = await mk({ app: true, url: '#/g/nope', ls: { nbq_jn_opens: '3' } }); await s.pg.evaluate(() => setWho('jason', true)); await s.later();
  T('③ 深链进来（图标 + 已登录）：不弹', !/开启通知/.test(await s.sheet()), await s.sheet()); await s.done('③ 深链');

  await b.close(); console.log(`journey_goals: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
