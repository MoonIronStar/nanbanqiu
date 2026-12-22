// 分享链接 /g/码 + 整页刷新：只能按分享码单独取到的局（私人局等），刷新后不能因为列表里没有它而报错（11-29，PR 900 复核发现）。
//   为什么：刷新后先用快照画出这一局，最新数据整个替换 GAMES、里面没有它，单独取的结果又还没回来；这时重画详情读到 undefined.venue_id。
//   查什么（把 /api/game 卡住）：① iPhone Safari 登录触发整页刷新  ② 已登录时手动刷新（两端）
//     两种都要求：没有页面报错、画面还是这一局；放行后仍是这一局，且显示的是新读到的内容
//     ③ 刷新后服务器说看不到了（404）：回到首页并提示，不报错
//   查不到什么：微信内置浏览器、真机（真机清单）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 900) : '')) };
const V1 = '11111111-1111-4111-8111-111111111111', HOST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const G1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', G3 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const game = (id, code, now, note) => ({ id, share_code: code, host_id: HOST, host_nickname: 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: new Date(now + 30 * 3600e3).toISOString(), duration_min: 120, game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5,
  note: note || '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 3, pending_count: 0, spots_left: 1 });
const card = (id, nick, no) => ({ id, member_no: no, nickname: nick, last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'green', card_theme: 'court', created_at: '2026-01-01T00:00:00Z' });
const gate = () => { let open; const p = new Promise(r => open = r); return { p, open } };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${f} ${s}`;
    const open = async (S = {}) => {
      S.hold = {}; S.api = []; S.docs = 0; S.note = '旧备注';
      const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 }, userAgent: S.ua }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 5).join(' | ')));
      await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), p = u.pathname;
        const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) }), authed = !!r.request().headers()['authorization'];
        if (p === '/api/manifest') return J(200, { start_url: '/?h=' + u.searchParams.get('h') });
        if (!p.startsWith('/api/')) { if (r.request().resourceType() === 'document') S.docs++; return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }) }
        S.api.push(p + u.search);
        if (S.hold[p]) await S.hold[p];
        const now = S.now || Date.now();
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/games') return J(200, { games: [game(G1, 'Ab3k', now)], anon: !authed });
        if (p === '/api/game') return S.down ? J(500, { error: 'server_error' }) : u.searchParams.get('code') === 'Priv1' && authed && !S.gone ? J(200, { game: game(G3, 'Priv1', now, S.note) }) : J(404, { error: 'not_found' });
        if (p === '/api/session/handoff') return J(200, { code: 'HOCODE1', expires_at: new Date(now + 24 * 3600e3).toISOString() });
        if (p === '/api/session/handoff/check') return J(200, { ok: true });
        if (r.request().method() === 'GET') {
          const me = { ...card(ME, 'Sam', 1288), gender: null, club_ids: [], pact_accepted_at: '2026-01-01T00:00:00Z' };
          if (p === '/api/me') return J(200, { registered: true, user: me });
          if (p === '/api/games/mine') return J(200, { games: [], participants: [], profiles: { [ME]: me, [HOST]: card(HOST, 'Host', 1200) } });
          if (p === '/api/invites') return J(200, { invites: [], profiles: {} }) }
        return J(404, { error: 'not_found' }) });
      await pg.route(u => !/^https:\/\/nanbanqiu\.app\//.test(u.toString()), r => r.abort());
      await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify') || r.request().url().includes('/token');
        r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
      await pg.goto('https://nanbanqiu.app/g/Priv1'); S.now = await pg.evaluate(() => Date.now()); await pg.settle(400);
      const until = async (fn, n = 40) => { const t0 = Date.now(); while (Date.now() - t0 < n * 200) { try { if (await fn()) return true } catch (_) { } await new Promise(r => setTimeout(r, 100)) } return false };
      const must = async (fn, n) => { if (!(await until(fn, n))) throw new Error('没等到：' + fn) };
      const shown = () => pg.evaluate(() => { const d = document.querySelector('#detail'); if (d) return d.classList.contains('show') ? UI.detail : null; if (!UI.landing) return UI.sel; const c = GAMES.find(g => g.share_code === UI.landing); return c ? c.id : null });
      const text = () => pg.evaluate(() => (document.querySelector('#detail') ? document.querySelector('#dBody') : document.querySelector('#landRoot')).innerText);
      const login = async () => { await must(async () => !!(await pg.$('#ph'))); await pg.fill('#ph', '0412 345 678'); await pg.evaluate(() => { const x = document.getElementById('bdgFx'); if (x) x.remove() }); await pg.click('[data-a="sendCode"]'); await pg.settle(400);
        await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456') };
      return { pg, ctx, errs, S, until, must, shown, text, login };
    };
    const idle = () => new Promise(r => setTimeout(r, 1500));
    const hold = (S, p) => { const g = gate(); S.hold[p] = g.p; return () => { delete S.hold[p]; g.open() } };
    // 刷新之后：最新数据回来了、单独取的那一局还卡着 → 放行
    const check = async (name, s, release) => {
      await s.must(async () => await s.pg.evaluate(() => typeof ME !== 'undefined' && !!ME && !NBQ_STALE)); await idle();
      T(tag(name + '：单独取的结果没回来时，没有页面报错'), !s.errs.length, s.errs);
      T(tag(name + '：单独取的结果没回来时，画面还是这一局'), await s.shown() === G3, { shown: await s.shown(), api: s.S.api.slice(-8) });
      T(tag(name + '：缺几位没被重复累加'), /球友\s*缺1/.test(await s.text()), (await s.text()).slice(0, 300));
      s.S.note = '新备注'; release();
      T(tag(name + '：放行后是这一局，显示新读到的内容'), await s.until(async () => await s.shown() === G3 && (await s.text()).includes('新备注')), { shown: await s.shown(), text: (await s.text()).slice(0, 200) });
      T(tag(name + '：放行后缺几位仍对'), /球友\s*缺1/.test(await s.text()), (await s.text()).slice(0, 300));
      await s.pg.evaluate(async () => { await nbqRefresh(); await nbqRefresh() }); await s.pg.settle(400);
      T(tag(name + '：再读两遍后这一局还在，缺几位不变'), await s.shown() === G3 && /球友\s*缺1/.test(await s.text()), (await s.text()).slice(0, 300));
      T(tag(name + '：全程没有页面报错'), !s.errs.length, s.errs);
    };
    // ①：iPhone Safari 登录触发整页刷新（刷新前已经单独取到这一局、进了快照）
    if (!W) { const s = await open({ ua: IOS });
      await s.must(async () => !!(await s.pg.$('[data-a="authAnyway"]'))); await s.pg.click('[data-a="authAnyway"]');
      // 刷新前的那次读取放行，刷新后的卡住
      let release = () => { }; const docs = s.S.docs;
      s.pg.on('request', q => { if (q.isNavigationRequest() && !s.S.armed) { s.S.armed = true; release = hold(s.S, '/api/game') } });
      await s.login();
      T(tag('① 登录后确实整页刷新了一次'), await s.until(async () => s.S.docs > docs, 60), { docs: s.S.docs, api: s.S.api });
      await check('① 登录刷新', s, () => release()); await s.ctx.close() }
    // ② / ③：已登录、画面停在这一局时手动刷新
    for (const gone of [false, true]) { const s = await open({});
      await s.login(); await s.must(async () => await s.shown() === G3);
      await s.must(async () => await s.pg.evaluate(id => (localStorage.getItem('nbq_snap') || '').includes(id), G3));
      const release = hold(s.S, '/api/game'); s.S.gone = gone; await s.pg.reload(); await s.pg.settle(600);
      if (!gone) await check('② 手动刷新', s, release);
      else { await s.must(async () => await s.pg.evaluate(() => !NBQ_STALE)); await idle(); release();
        T(tag('③ 刷新后看不到了：收起这一局并提示'), await s.until(async () => await s.shown() == null && /已结束或不公开/.test(await s.pg.evaluate(() => document.body.innerText))), { shown: await s.shown() });
        T(tag('③ 没有页面报错'), !s.errs.length, s.errs) }
      await s.ctx.close() }
    // ④⑤⑥（#1067 第 3 项，#915 复核遗留）：取回失败后下一次读取要重试；取回途中提交的申请不能被抹掉；取回途中开着「申请加入」后 404 要收掉弹层
    const stale = async () => { const s = await open({}); await s.login(); await s.must(async () => await s.shown() === G3);
      await s.must(async () => await s.pg.evaluate(id => (localStorage.getItem('nbq_snap') || '').includes(id), G3)); return s };
    { const s = await stale(); s.S.down = true; await s.pg.reload(); await s.must(async () => await s.pg.evaluate(() => !NBQ_STALE)); await idle();
      s.S.down = false; s.S.note = '恢复后备注'; await s.pg.evaluate(() => nbqRefresh());
      T(tag('④ 取回失败后，下一次读取重试并显示新内容'), await s.until(async () => (await s.text()).includes('恢复后备注')), (await s.text()).slice(0, 200));
      T(tag('④ 没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    { const s = await stale(); const release = hold(s.S, '/api/game'); await s.pg.reload(); await s.must(async () => await s.pg.evaluate(() => !NBQ_STALE)); await idle();
      await s.pg.evaluate(id => PARTS.push({ game_id: id, user_id: ME.id, role: 'player', status: 'pending' }), G3); release(); await idle();
      T(tag('⑤ 取回途中提交的申请不被抹掉'), await s.pg.evaluate(id => PARTS.some(p => p.game_id === id && p.user_id === ME.id), G3));
      T(tag('⑤ 没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    { const s = await stale(); const release = hold(s.S, '/api/game'); s.S.gone = true; await s.pg.reload(); await s.must(async () => await s.pg.evaluate(() => !NBQ_STALE)); await idle();
      await s.pg.evaluate(id => openApply(id), G3); await s.pg.settle(400);
      const open_ = () => s.pg.evaluate(() => { const b = document.querySelector('[data-a="doApply"]'); return !!(b && b.closest('.show')) });
      T(tag('⑥ 前置：申请弹层开着'), await open_()); release();
      T(tag('⑥ 这一局看不到了：申请弹层收掉'), await s.until(async () => !(await open_())));
      T(tag('⑥ 没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
  }
  await b.close();
  console.log(`share_link_reload: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
