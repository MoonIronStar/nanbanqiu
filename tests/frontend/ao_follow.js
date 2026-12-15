// 一月看球关注 + 日历点（#1006 §9 #14，两端，真实模式：假 Supabase + 有状态的假 /api）：
//   登录后读 summary 的 mine.follows → 日期条出点（实心 = 确定 / 空心 = 可能）；弹层点「关注」PUT {player,on}、「已关注」再点取消；
//   失败退回并提示；未登录点关注弹登录、不发请求；关注后日历立刻出点（局部更新，不重画整页）。接口 #12 未合：假的按 §4.1 写。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DOC = { event: { id: 'ao27', start: '2027-01-17', mainStart: '2027-01-17', end: '2027-01-21' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑', color: '#C0392B', cn: true }, { key: 'sin', name: '辛纳', short: '辛' }],
  sessions: [{ key: '2027-01-18:d' }, { key: '2027-01-19:n' }],
  slots: [{ player: 'zhe', sure: 'maybe', dates: ['2027-01-20'] }, { player: 'zhe', sure: 'confirmed', dates: ['2027-01-18'] }, { player: 'sin', sure: 'maybe', dates: ['2027-01-21'] }],
  matches: [], cards: [], polls: [], places: [], guide: [] };
const J200 = [['/api/venues', { venues: [] }], ['/api/games', { games: [] }], ['/api/games/mine', { games: [], participants: [], profiles: {} }], ['/api/invites', { invites: [], profiles: {} }],
  ['/api/notifications', { notifications: [] }], ['/api/threads', { threads: [] }], ['/api/profiles', { profiles: {} }], ['/api/reports/mine', { reports: [] }], ['/api/blocks', { blocks: [], profiles: {} }]];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${f} ${s}`;
    const run = async login => {
      const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
      await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
      const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      const S = { follows: ['zhe'], fail: null, log: [], bodies: [] };
      await pg.route('https://nanbanqiu.app/**', async r => {
        const u = new URL(r.request().url()), m = r.request().method(), p = u.pathname, pd = r.request().postData();
        const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
        if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
        if (p === '/api/watch/content') return J(200, { version: 1, doc: DOC });
        if (p === '/api/watch/summary') return J(200, { mine: { follows: S.follows } });
        if (p === '/api/watch/follow' && m === 'PUT') {
          const bd = JSON.parse(pd); if (p !== '/api/events') S.log.push(m + ' ' + p); S.bodies.push(bd); if (S.fail) return J(500, { error: 'db_unavailable' });
          S.follows = S.follows.filter(k => k !== bd.player).concat(bd.on ? [bd.player] : []); return J(200, { ok: true }) }
        if (p === '/api/me') return J(200, { registered: true, user: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString() } });
        for (const [k, v] of J200) if (p === k) return J(200, v);
        return J(404, { error: 'not_found' }) });
      await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify'); r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
      await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
      await pg.goto('https://nanbanqiu.app/'); await pg.settle(600);
      if (login) {
        await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400);
        await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456');
        await pg.waitForFunction(() => !!ME, null, { timeout: 8000 }); await pg.settle(600) }
      await pg.evaluate(() => { location.hash = '#/ao' }); await pg.settle(900);
      return { pg, ctx, S, errs } };
    const dots = pg => pg.$$eval('#aoDay .ao-strip [data-d]', a => Object.fromEntries(a.map(e => [e.dataset.d, e.querySelector('.ao-dot') ? (e.querySelector('.ao-dot.sure') ? 'sure' : 'maybe') : ''])));
    const fol = pg => pg.$eval('.ao-fol', e => [e.textContent, e.getAttribute('aria-pressed')]).catch(() => null);
    const toast = pg => pg.evaluate(() => document.querySelector('#toast')?.textContent || '');
    const go = async (pg, h) => { await pg.evaluate(h => { location.hash = h }, h); await pg.settle(600) };

    let { pg, ctx, S, errs } = await run(true);
    let d = await dots(pg);
    T(tag('登录后日期条：郑钦文确定 18 日实心、可能 20 日空心，其余没点'), d['2027-01-18'] === 'sure' && d['2027-01-20'] === 'maybe' && d['2027-01-17'] === '' && d['2027-01-21'] === '', d);
    await go(pg, '#/ao/p/sin');
    T(tag('没关注的球员：弹层按钮「关注」'), (await fol(pg) || [])[0] === '关注', await fol(pg));
    await pg.click('.ao-fol'); await pg.settle(600);
    T(tag('点关注：PUT 带球员键和目标状态 on:true，按钮变「已关注」，日历 21 日出空心点'),
      S.bodies.at(-1)?.player === 'sin' && S.bodies.at(-1)?.on === true && (await fol(pg) || [])[0] === '已关注' && (await dots(pg))['2027-01-21'] === 'maybe', [S.bodies, await fol(pg), await dots(pg)]);
    await pg.click('.ao-fol'); await pg.settle(600);
    T(tag('再点一次（撤销关注）：PUT on:false，点消失'), S.bodies.at(-1)?.on === false && (await fol(pg) || [])[0] === '关注' && (await dots(pg))['2027-01-21'] === '', [S.bodies, await dots(pg)]);
    S.fail = true; await pg.click('.ao-fol'); await pg.settle(700);
    T(tag('服务器失败：按钮和日历点退回，提示没成功'), (await fol(pg) || [])[0] === '关注' && (await dots(pg))['2027-01-21'] === '' && /没成功/.test(await toast(pg)), [await fol(pg), await toast(pg)]);
    S.fail = null; await go(pg, '#/ao'); await go(pg, '#/ao/p/zhe');
    T(tag('已关注的球员弹层显示「已关注」'), (await fol(pg) || [])[0] === '已关注', await fol(pg));
    await pg.click('.ao-fol'); await pg.settle(600);
    T(tag('取消关注郑钦文：日期条的点都没了，当天面板也没有「出场」行'), Object.values(await dots(pg)).every(x => !x) && (await pg.$$('.ao-dline')).length === 0, await dots(pg));
    T(tag('全程没有页面报错'), errs.length === 0, errs); await ctx.close();

    ({ pg, ctx, S, errs } = await run(false));
    T(tag('没登录：日期条没有点'), Object.values(await dots(pg)).every(x => !x));
    await go(pg, '#/ao/p/zhe'); await pg.click('.ao-fol'); await pg.settle(600);
    T(tag('没登录点关注：弹登录、不发请求'), S.log.length === 0 && (await pg.evaluate(() => !!document.querySelector('#ph'))), S.log);
    T(tag('没登录全程没有页面报错'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`\nao_follow: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
