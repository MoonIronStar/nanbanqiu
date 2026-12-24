// 一月看球：「看完约一场」（梳理 v2 §4.2 E2，开关 NBQ_AO_PLAY_ON，正式站默认关）。
// 场次页、搭子组页各一行；点了关掉看球页、打开发起球局（没登录先去登录）。开关关 / 后台熄灭：不画。接口一律 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }], sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }, { key: '2026-01-18:d', dayTime: '11:00' }] };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) for (const mode of ['on', 'off', 'remote-off']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const ctx = await b.newContext({ viewport: { width: f === 'Web' ? 1360 : 390, height: 800 } });
    await ctx.addInitScript(m => { localStorage.setItem('nbq_ff_ao', '1'); localStorage.setItem('nbq_ff_ao_play', m === 'off' ? '0' : '1'); if (m === 'remote-off') localStorage.setItem('nbq_off', '["off_ao_play"]') }, mode);
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
    const json = o => r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    await p.route('**/api/watch/content*', json({ version: 1, doc: DOC }));
    await p.route('**/api/watch/posts*', json({ posts: [], next: null, profiles: {} }));
    await p.route('**/api/watch/summary*', json({ going: {}, fans: {} }));
    await p.goto('https://nanbanqiu.test/'); await p.settle(800);
    const uid = await p.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal(); setWho('jason', true); typeof closeSheet === 'function' && closeSheet(); return ME.id });
    const P = { id: 'm1', user_id: uid, body: '一起进场', session_key: '2027-01-18:d', replies_open: true, mine: true, meet: { at: '10:45', place: '东门', capacity: 4, members: 1, cancelled: false, closed: false, joined: true, removed: false, people: [{ id: uid, is_host: true }] } };
    await p.route('**/api/watch/posts/m1*', json({ post: P, replies: [], profiles: {} }));
    const tag = f + ' ' + mode + '：';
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
      await p.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal(); ME = null; location.hash = '#/ao' }); await p.settle(600);
      await p.evaluate(() => { location.hash = '#/ao/s/2027-01-18:d' }); await p.settle(700);
      await p.click('#aoView [data-ao="play"]'); await p.settle(700);
      T(tag + '没登录点了：先去登录', await p.evaluate(() => document.body.innerText.includes('登录后即可发起球局') && !document.querySelector('.ngf')));
    }
    await ctx.close();
  }
  T('没有页面报错', errs.length === 0, errs);
  await b.close();
  console.log(`ao_play: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
