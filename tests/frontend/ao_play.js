// 一月看球：「看完约一场」（梳理 v2 §4.2 E2，开关 NBQ_AO_PLAY_ON，正式站默认关）。
// 场次页、搭子组页各一行；点了关掉看球页、打开发起球局（没登录先去登录）。开关关 / 后台熄灭：不画。真实模式（net_mock：页面开在 nanbanqiu.app，假 /api/watch/*）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const net = require('../lib/net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }], sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }, { key: '2026-01-18:d', dayTime: '11:00' }] };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) for (const mode of ['on', 'off', 'remote-off']) {
    const ctx = await b.newContext(f === 'Web' ? { viewport: { width: 1360, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(m => { localStorage.setItem('nbq_ff_ao', '1'); localStorage.setItem('nbq_ff_ao_play', m === 'off' ? '0' : '1'); if (m === 'remote-off') localStorage.setItem('nbq_off', '["off_ao_play"]') }, mode);
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    let P = null; const W = c => { const { p, J } = c; if (p === '/api/watch/posts/m1') return J(200, { post: P, replies: [], profiles: {} }); if (p === '/api/watch/content') return J(200, { version: 1, doc: DOC }); if (p === '/api/watch/summary') return J(200, { going: {}, fans: {} }); if (p === '/api/watch/posts') return J(200, { posts: [], next: null, profiles: {} }); };
    await net.install(p, { DIR, html: '南伴球_' + f + '.html', handlers: [W] });
    const tag = f + ' ' + mode + '：';
    if (mode === 'on') {   // 先没登录点一次：去登录、不开表单
      await p.goto('https://nanbanqiu.app/#/ao/s/2027-01-18:d'); await p.settle(900);
      await p.click('#aoView [data-ao="play"]'); await p.settle(700);
      T(tag + '没登录点了：先去登录', await p.evaluate(() => document.body.innerText.includes('登录后即可发起球局') && !document.querySelector('.ngf')));
      await p.evaluate(() => { try { if (typeof NbqFlow !== 'undefined' && NbqFlow.isOpen()) NbqFlow.close(true) } catch (_) { } try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } AUTH.next = null });
    }
    await net.signIn(p, 'https://nanbanqiu.app/');
    await p.evaluate(() => { try { closeModal() } catch (_) { } }); await p.settle(300);
    const uid = await p.evaluate(() => ME.id);
    P = { id: 'm1', user_id: uid, body: '一起进场', session_key: '2027-01-18:d', replies_open: true, mine: true, meet: { at: '10:45', place: '东门', capacity: 4, members: 1, cancelled: false, closed: false, joined: true, removed: false, people: [{ id: uid, is_host: true }] } };
    const row = () => p.evaluate(() => { const e = document.querySelector('#aoView [data-ao="play"]'); return e && e.innerText });
    for (const [hash, where] of [['#/ao/s/2027-01-18:d', '场次页'], ['#/ao/s/2026-01-18:d', '过去的场次页'], ['#/ao/t/m1', '搭子组页']]) {
      await p.evaluate(h => { location.hash = h }, hash); await p.settle(700);
      const t = await row();
      if (mode === 'on') T(tag + where + '有「看完约一场」', /看完约一场/.test(t || '') && /发起球局/.test(t || ''), t);
      else T(tag + where + '没有这一行', t === null, t);
    }
    if (mode === 'on') {
      await p.click('#aoView [data-ao="play"]'); await p.settle(700);
      const r = await p.evaluate(() => ({ hash: location.hash, hidden: document.getElementById('aoPage').hidden, form: !!document.querySelector('.ngf') }));
      T(tag + '点了：看球页关掉、打开发起球局', !/^#\/ao/.test(r.hash) && r.hidden && r.form, r);
    }
    await ctx.close();
  }
  T('没有页面报错', errs.length === 0, errs);
  await b.close();
  console.log(`ao_play: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
