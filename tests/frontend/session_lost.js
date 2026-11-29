// 登录在使用途中失效（11-29 排查「登录后页面乱跳」时发现）：续期被服务端拒后只删了 nbq_sb，内存里的「我」、快照还在，
//   页面仍显示本人资料，之后的请求全是 401 login_required，刷新页面才变成未登录。
//   查什么（两端，全部断言页面文字）：① 使用途中撤销 → 立即回到未登录、清快照和交接码、给一句提示、公开球局不重复
//     ② 开着球局详情时撤销 → 详情关掉、不报脚本错误  ③ 开着弹层时撤销 → 弹层收起
//     ④ 别的标签清掉了登录 → 下一次请求时本页也回到未登录  ⑤ 启动时（画着快照）撤销 → 未登录 + 提示
//     ⑥ 断网 / 429 / 5xx：保留登录、页面不变、不提示  ⑦ 接口先回 401（开着详情）：同样回到未登录
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', HOST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', V1 = '11111111-1111-4111-8111-111111111111', G1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const USER = { id: ME, member_no: 1288, nickname: 'Samantha', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date(Date.now() - 864e5).toISOString(), gender: 'f', club_ids: [V1], pact_accepted_at: new Date().toISOString() };
const LOST = '登录已失效，请重新登录';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const S = { now: 0, refresh: 'ok' };
    const game = () => ({ id: G1, share_code: 'Ab3k', host_id: HOST, host_nickname: 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: new Date(S.now + 30 * 3600e3).toISOString(), duration_min: 120, game_type: 'doubles', capacity: 4,
      utr_min: 4, utr_max: 6.5, note: '周六双打', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 3 });
    await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()), m = r.request().method(), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (m !== 'GET') return J(200, { ok: true });
      if (p === '/api/venues') return J(200, { venues: VENUES });
      if (p === '/api/me') return J(200, { registered: true, user: USER });
      if (p === '/api/games') return J(200, { games: [game()] });
      if (p === '/api/games/mine' && S.api401) return J(401, { error: 'session_revoked' });
      if (p === '/api/games/mine') return J(200, { games: [], participants: [], profiles: {} });
      if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const u = r.request().url(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', headers: H, body: JSON.stringify(d) });
      if (u.includes('grant_type=refresh_token') && r.request().method() === 'POST') { if (S.refresh === 'net') return r.abort(); if (S.refresh !== 'ok') return J(S.refresh, { error: 'x' }) }
      if (u.includes('/verify') || u.includes('grant_type=refresh_token')) return J(200, { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } });
      return r.fulfill({ status: 204, headers: H, body: '' }) });
    await pg.route(u => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(u.toString()), r => r.abort());
    const ready = async () => { await pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function'); await pg.settle(800) };
    const toMe = () => pg.evaluate(w => { if (w) { UI.tab = 'me'; render() } else go('me') }, W);
    const login = async () => { await pg.evaluate(() => { try { sessionStorage.setItem('nbq_a2hs_first', '1') } catch (_) { } openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }); await pg.fill('#otp', '123456');
      await pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 10000 }).catch(() => { }); await pg.settle(800); await toMe(); await pg.evaluate(() => nbqSnapSave()); await pg.settle(300) };
    const expire = () => pg.evaluate(() => { const k = JSON.parse(localStorage.getItem('nbq_sb')); k.expires_at = Math.floor(Date.now() / 1000) - 7200; localStorage.setItem('nbq_sb', JSON.stringify(k)) });
    const clearToast = () => pg.evaluate(() => { const t = document.getElementById('toast'); t.textContent = ''; t.classList.remove('show') });
    const st = () => pg.evaluate(g => ({ text: document.body.innerText, mine: /我的 Club|samantha/i.test(document.body.innerText), loginBtn: [...document.querySelectorAll('[data-a="login"]')].some(e => e.checkVisibility()), me: !!ME,
      sb: localStorage.getItem('nbq_sb') !== null, snap: localStorage.getItem('nbq_snap') !== null, ho: localStorage.getItem('nbq_ho') !== null, toast: (document.getElementById('toast') || {}).textContent || '', games: GAMES.filter(x => x.id === g).length }), G1);
    const brief = s => ({ ...s, text: s.text.slice(0, 160) });
    const loggedOut = s => !s.mine && s.loginBtn && !s.me;

    await pg.goto('https://nanbanqiu.app/'); await ready(); S.now = await pg.evaluate(() => Date.now()); await pg.reload(); await ready();
    await login();
    let s = await st(); T(tag('前提：已登录，「我的」页显示本人资料，有快照'), s.mine && s.me && s.snap, brief(s));

    // ⑥ 断网 / 429 / 5xx：保留登录
    for (const mode of ['net', 429, 503]) {
      await expire(); S.refresh = mode; await clearToast(); await pg.evaluate(() => nbqFresh(true)); await pg.settle(500); s = await st();
      T(tag(`续期遇到 ${mode}：保留登录，页面仍是本人资料，不提示失效`), s.me && s.mine && s.sb && s.snap && !s.toast.includes(LOST), brief(s));
    }

    // ① 使用途中撤销
    await pg.evaluate(() => localStorage.setItem('nbq_ho', JSON.stringify({ code: 'C'.repeat(43), exp: Date.now() + 36e5 * 20, uid: ME.id })));
    await expire(); S.refresh = 400; await clearToast(); await pg.evaluate(() => nbqFresh(true)); await pg.settle(900); s = await st();
    T(tag('使用途中撤销：「我的」页立即变成未登录（没有本人资料、有登录按钮）'), loggedOut(s), brief(s));
    T(tag('使用途中撤销：登录记录、快照、交接码都清掉'), !s.sb && !s.snap && !s.ho, brief(s));
    T(tag('使用途中撤销：给一句提示'), s.toast.includes(LOST), s.toast);
    T(tag('使用途中撤销：公开球局读回来一份（不重复）'), s.games === 1, s.games);

    // ② 开着球局详情时撤销
    S.refresh = 'ok'; await login();
    await pg.evaluate(([w, g]) => { if (w) { UI.tab = 'disc'; UI.sel = g; render() } else { go('disc'); openDetail(g) } }, [W, G1]); await pg.settle(400);
    await expire(); S.refresh = 400; await clearToast(); await pg.evaluate(() => nbqFresh(true)); await pg.settle(900);
    s = await pg.evaluate(w => ({ me: !!ME, open: w ? !!UI.sel : !!UI.detail || document.getElementById('detail').classList.contains('show'), toast: document.getElementById('toast').textContent }), W);
    T(tag('开着球局详情时撤销：详情关掉，回到未登录，有提示'), !s.me && !s.open && s.toast.includes(LOST), s);

    // ③ 开着弹层时撤销
    S.refresh = 'ok'; await login();
    await pg.evaluate(w => { const h = '<div id="__own">Samantha 的私人内容</div>'; w ? openModal(h) : openSheet(h) }, W); await pg.settle(500);
    await expire(); S.refresh = 400; await clearToast(); await pg.evaluate(() => nbqFresh(true)); await pg.settle(900);
    s = await pg.evaluate(w => ({ me: !!ME, open: document.getElementById(w ? 'mbg' : 'sheet').classList.contains('show') }), W);
    T(tag('开着弹层时撤销：弹层收起，回到未登录'), !s.me && !s.open, s);

    // ④ 别的标签清掉了登录
    S.refresh = 'ok'; await login(); await clearToast();
    const r4 = await pg.evaluate(async () => { localStorage.removeItem('nbq_sb'); const r = await NBQ_NET.get('/api/games/mine'); return r.code }); await pg.settle(900); s = await st();
    T(tag('别的标签清掉了登录：下一次请求时本页也回到未登录，有提示'), r4 === 'login_required' && loggedOut(s) && !s.snap && s.toast.includes(LOST), [r4, brief(s)]);
    T(tag('别的标签清掉了登录：公开球局读回来一份（不重复）'), s.games === 1, s.games);

    // ⑤ 启动时撤销（先画快照、续期被拒）
    await login(); await expire(); S.refresh = 400; await pg.reload(); await ready(); await toMe(); await pg.settle(400); s = await st();
    T(tag('启动时撤销：页面是未登录，快照删掉，有提示'), loggedOut(s) && !s.snap && s.toast.includes(LOST), brief(s));
    T(tag('启动时撤销：公开球局只有一份'), s.games === 1, s.games);

    // ⑦ 令牌还没过期、接口先回 401（服务端撤销了登录交接出来的登录等），当时开着球局详情
    S.refresh = 'ok'; await login(); await clearToast();
    await pg.evaluate(([w, g]) => { if (w) { UI.tab = 'disc'; UI.sel = g; render() } else { go('disc'); openDetail(g) } }, [W, G1]); await pg.settle(400);
    S.api401 = true; await pg.evaluate(() => nbqFresh(true)); await pg.settle(900); S.api401 = false; await toMe(); await pg.settle(300); s = await st();
    T(tag('接口回 401：回到未登录页面，清登录和快照，给一句提示，公开球局一份'), loggedOut(s) && !s.sb && !s.snap && s.games === 1 && s.toast.includes(LOST), brief(s));

    T(tag('全程没有页面报错'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`session_lost: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
