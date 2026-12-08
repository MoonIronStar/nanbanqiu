// 球局时间按城市时区（#997）：手机在上海 / 洛杉矶，发局、改局、邀约选 19:00，请求体必须是墨尔本 19:00；读回和日期按钮也按墨尔本。
//   单元测试只验换算函数，这里走真实的按钮点击（日期按钮读错时区时，用户按标签选就会选到别的一天）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), HOST = U('b'), G1 = U('c'), G3 = U('f'), I1 = U('2');
const card = id => ({ id, member_no: 1200, nickname: 'Host', last_initial: 'W', utr: 5.5, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', seal_roll: 3, card_theme: 'court', played: 4, hosted: 1, kudos: 2, level: 'fresh', gone: false });
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
// preload 的页面时钟 = 墨尔本 10/14 15:10（上海 10/14 12:10，洛杉矶还是 10/13）
const GAME_AT = '2026-10-16T08:00:00.000Z', INV_AT = '2026-10-17T08:00:00.000Z';   // 墨尔本 10/16、10/17 的 19:00
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const tz of ['Asia/Shanghai', 'America/Los_Angeles']) {
    const W = f.includes('Web'), ctx = await b.newContext({ timezoneId: tz, viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_citytz', '1'));
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); const tag = s => `${f} ${tz} ${s}`;
    const S = { bodies: {}, game: null, inv: null, me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: '2026-10-01T00:00:00Z', gender: null, club_ids: [], pact_accepted_at: '2026-10-01T00:00:00Z' } };
    const G = (id, code, host, at, extra = {}) => ({ id, share_code: code, host_id: host, host_nickname: host === ME ? 'Sam' : 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: at, duration_min: 90, game_type: 'singles', capacity: 2, utr_min: 4, utr_max: 6.5, note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 1, ...extra });
    const games = () => [G(G1, 'Ab3k', HOST, '2026-10-15T00:00:00.000Z'), ...(S.game ? [S.game] : [])];
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), pd = r.request().postData(), body = pd ? JSON.parse(pd) : null, J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (m === 'GET') {
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: S.me });
        if (p === '/api/games') return J(200, { games: games() });
        if (p === '/api/games/mine') return J(200, { games: games(), participants: games().map(g => ({ game_id: g.id, user_id: g.host_id, role: 'host', status: 'approved', created_at: g.starts_at, message: '' })), profiles: { [HOST]: card(HOST), [ME]: S.me } });
        if (p === '/api/invites') return J(200, { invites: S.inv ? [S.inv] : [], profiles: { [HOST]: card(HOST) } });
        if (p === '/api/profiles') return J(200, { profiles: { [HOST]: card(HOST) } });
        if (p === '/api/notifications') return J(200, { notifications: [] });
        return J(404, { error: 'not_found' }) }
      S.bodies[m + ' ' + p] = body;
      if (m === 'POST' && p === '/api/games') { S.game = G(G3, 'New1', ME, body.starts_at); return J(201, { id: G3, share_code: 'New1' }) }
      if (m === 'PATCH' && p === `/api/games/${G3}`) { Object.assign(S.game, { starts_at: body.starts_at, note: body.note }); return J(200, { changes: {} }) }
      if (m === 'POST' && p === '/api/invites') { S.inv = { id: I1, from_user: ME, to_user: HOST, starts_at: body.starts_at, ends_at: body.ends_at, venue_id: V1, venue_name: null, game_type: 'singles', note: '', status: 'pending', counter_starts_at: null, counter_ends_at: null, created_at: new Date().toISOString() }; return J(201, { id: I1 }) }
      return J(200, { ok: true }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const tap = async sel => { await pg.click(sel); await pg.settle(500) }, until = fn => pg.until(fn, 7200);
    const chip = (a, o) => pg.evaluate(s => { const e = document.querySelector(s); return e && e.querySelector('b').textContent }, `[data-${a}="day"][data-v="${o}"]`);

    await pg.goto('https://nanbanqiu.app/'); await pg.settle(600);
    await pg.evaluate(() => openAuth(null)); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400);
    // 本机偶发：验证码页刚画出来就填，输入没被接住 → 没登录就清空重填
    for (let k = 0; k < 4 && !(await pg.evaluate(() => !!ME)); k++) { await pg.fill('#otp', ''); await pg.fill('#otp', '123456'); if (await pg.until(() => pg.evaluate(() => !!ME), 5000)) break }
    if (!(await pg.evaluate(() => !!ME))) throw new Error('填 4 次验证码仍没登录上（R003）');
    await pg.waitForFunction(() => ME && GAMES.length === 1, null, { timeout: 20000 }); await pg.settle(300);

    if (!W) T(tag('首页日历标题是墨尔本的 14 号（和日期条一致）'), await pg.evaluate(() => /10月14日/.test(document.querySelector('#calView .dayhead').textContent)), await pg.evaluate(() => document.querySelector('#calView .dayhead').textContent));
    await pg.evaluate(v => { openCreate(); Object.assign(NG, { venue_id: v, search: false }); drawCreate() }, V1); await pg.settle(400);
    T(tag('发局：第 2 天的日期按钮是墨尔本的 16 号'), await chip('ng', 2) === '16', await chip('ng', 2));
    await tap('[data-ng="day"][data-v="2"]'); await tap('[data-ng="per"][data-v="3"]'); await tap('[data-ng="tm"][data-v="19:00"]'); await tap('[data-ng="publish"]');
    await until(() => pg.evaluate(i => GAMES.some(g => g.id === i), G3));
    const cb = S.bodies['POST /api/games'] || {};
    T(tag('发局：请求体是墨尔本 19:00'), cb.starts_at === GAME_AT, cb.starts_at);
    const seen = await pg.evaluate(i => { const c = api.get(i); return [hm(c.start), dOff(c.start), dateLine(c.start), lt(c.start)] }, G3);
    T(tag('读回：19:00、第 2 天、10月16日，并标「墨尔本时间」'), seen[0] === '19:00' && seen[1] === 2 && /10月16日 周五/.test(seen[2]) && /墨尔本时间/.test(seen[3]), seen);

    if (!(await pg.until(() => pg.evaluate(() => !!document.querySelector('[data-a="doShare"], .ogW, .wxchat')), 5000))) throw new Error('发布后等分享面板打开超时（R003）'); await pg.settle(1500);   // 发布后会自动打开详情和分享面板，等它开完再改局
    await pg.evaluate(i => geOpen(i), G3); await pg.settle(500);
    T(tag('改局：表单带出第 2 天 19:00'), await pg.evaluate(() => NG.o === 2 && NG.t === '19:00'), await pg.evaluate(() => [NG.o, NG.t]));
    await pg.fill('#ngNote', '带新球'); await tap('[data-ng="publish"]'); await until(async () => !!S.bodies[`PATCH /api/games/${G3}`]);
    const eb = S.bodies[`PATCH /api/games/${G3}`] || {};
    T(tag('改局：只改备注，时间不漂移'), eb.starts_at === GAME_AT, eb);

    await pg.evaluate(([h, v]) => { try { closeSheet() } catch (e) { try { closeModal() } catch (e2) { } } newInvite(h); Object.assign(IVF, { venue_id: v, search: false }); drawInviteForm() }, [HOST, V1]); await pg.settle(500);
    T(tag('邀约：第 3 天的日期按钮是墨尔本的 17 号'), await chip('iv', 3) === '17', await chip('iv', 3));
    await tap('[data-iv="day"][data-v="3"]'); await tap('[data-iv="per"][data-v="3"]'); await tap('[data-iv="tm"][data-v="19:00"]'); await tap('[data-iv="send"]');
    await until(() => pg.evaluate(() => INVITES.length === 1));
    const ib = S.bodies['POST /api/invites'] || {};
    T(tag('邀约：请求体是墨尔本 19:00'), ib.starts_at === INV_AT, ib);
    const back = await pg.evaluate(() => INVITES[0] && [INVITES[0].o, INVITES[0].t]);
    T(tag('邀约读回：第 3 天 19:00'), !!back && back[0] === 3 && back[1] === '19:00', back);
    T(tag('全程没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`\ncitytz: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
