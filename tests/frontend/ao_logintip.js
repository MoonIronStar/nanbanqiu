// 一月看球：没登录点发帖 / 约一起看 / 加入，先说清「不登录也能看；发帖、约看要用澳洲手机号登录」（梳理 v2 §4.2 B2，开关 NBQ_AO_LOGIN_ON，正式站默认关）。
// 开：不弹发帖弹层、直接去登录并写这句；登录完接着打开刚才的弹层。关 / 后台熄灭：和原来一样（没登录也能打开发帖弹层，发布时才去登录）。接口一律 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const TIP = '不登录也能看；发帖、约看要用澳洲手机号登录';
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }], sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }, { key: '2027-01-19:d', dayTime: '11:00' }], slots: [{ player: 'zqw', sure: 'likely', dates: ['2027-01-19'] }] };
const P = { id: 'm1', user_id: 'u2', body: '一起进场', session_key: '2027-01-18:d', replies_open: true, mine: false, meet: { at: '10:45', place: '东门', capacity: 4, members: 1, cancelled: false, closed: false, joined: false, removed: false, people: [{ id: 'u2', is_host: true }] } };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) for (const mode of ['on', 'off', 'remote-off']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const ctx = await b.newContext({ viewport: { width: f === 'Web' ? 1360 : 390, height: 800 } });
    await ctx.addInitScript(m => { localStorage.setItem('nbq_ff_ao', '1'); localStorage.setItem('nbq_ff_ao_login', m === 'off' ? '0' : '1'); if (m === 'remote-off') localStorage.setItem('nbq_off', '["off_ao_login"]') }, mode);
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
    const json = o => r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    await p.route('**/api/watch/content*', json({ version: 1, doc: DOC }));
    await p.route('**/api/watch/posts*', json({ posts: [], next: null, profiles: {} }));
    await p.route('**/api/watch/posts/m1', json({ post: P, replies: [], profiles: { u2: { id: 'u2', nickname: 'Mia', avatar_kind: 'letter', avatar_color: 'paper' } } }));
    await p.route('**/api/watch/summary*', json({ going: {}, fans: {} }));
    await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900);
    const shut = () => p.evaluate(() => { if (typeof NbqFlow !== 'undefined' && NbqFlow.isOpen()) NbqFlow.close(true); typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal(); typeof aoSheetClose === 'function' && aoSheetClose(); AO_NF = null; AUTH.next = null });
    const st = () => p.evaluate(tip => ({ compose: !!document.getElementById('aoText'), hello: !!document.getElementById('aoHello'), tip: document.body.innerText.includes(tip), next: typeof AUTH.next === 'function' }), TIP);
    await p.evaluate(() => { ME = null; AOM.uid = null; location.hash = '#/ao/c/zqw' }); await p.settle(600);
    const tag = f + ' ' + mode + '：';
    for (const [btn, name] of [['compose', '发帖'], ['yue', '约一起看']]) {
      await p.click(`#aoView [data-ao="${btn}"]`); await p.settle(500);
      const s = await st();
      if (mode === 'on') T(tag + '没登录点' + name + '：不开弹层、去登录、写清楚', !s.compose && s.tip, s);
      else T(tag + '没登录点' + name + '：照旧打开弹层、不提这句', s.compose && !s.tip, s);
      if (mode === 'on' && btn === 'yue') {
        await p.evaluate(() => { ME = { id: 'u1' }; AOM.uid = 'u1'; const nx = AUTH.next; AUTH.next = null; typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal(); if (typeof NbqFlow !== 'undefined' && NbqFlow.isOpen()) NbqFlow.close(true); nx && nx() });
        await p.settle(500);
        T(tag + '登录完接着打开约一起看', await p.evaluate(() => !!document.getElementById('aoText') && /约一起看/.test(document.querySelector('.ao-ps').innerText)));
        await p.evaluate(() => { ME = null; AOM.uid = null });
      }
      await shut(); await p.settle(400);
    }
    await p.evaluate(() => { location.hash = '#/ao/t/m1' }); await p.settle(700);
    await p.click('#aoView [data-ao="join"]'); await p.settle(500);
    const j = await st();
    T(tag + '没登录点加入：不开招呼弹层、去登录' + (mode === 'on' ? '、写清楚' : '、照旧的说法'), !j.hello && j.tip === (mode === 'on'), j);
    await shut();
    if (mode === 'on') {
      await p.evaluate(() => { ME = { id: 'u1' }; AOM.uid = 'u1'; location.hash = '#/ao/c/zqw' }); await p.settle(600);
      await p.click('#aoView [data-ao="compose"]'); await p.settle(400);
      T(tag + '登录了点发帖：直接开弹层', (await st()).compose);
      await shut();
    }
    await ctx.close();
  }
  T('没有页面报错', errs.length === 0, errs);
  await b.close();
  console.log(`ao_logintip: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
