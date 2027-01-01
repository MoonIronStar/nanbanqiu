// 本周球局单（#2125，NBQ_BOARD_ON）：/b/<码> 两端——不登录可看 · 点场进详情 · 登录后直接加入走清单接口 · 「告诉群里」分享 · 回首页 · 停用
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), HOST = U('b'), REQ = U('d'), G1 = U('c'), G2 = U('e'), G3 = U('f');
const card = (id, n, no) => ({ id, member_no: no, nickname: n, last_initial: 'W', utr: 5.5, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', seal_roll: 3, card_theme: 'court', played: 4, hosted: 1, kudos: 2, level: 'fresh', gone: false });
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const CODE = 'abc123def456';
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    if (process.env.NBQ_QJ) await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_quickjoin', '1') } catch (_) { } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_board', '1'); localStorage.setItem('nbq_ff_avail', '0'); localStorage.setItem('nbq_ff_pn_bar', '0') } catch (_) { } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const tag = s => `${f} ${s}`;
    const S = { now: Date.now(), joined: false, gone: false, log: [], me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString() } };
    const iso = h => new Date(S.now + h * 3600e3).toISOString();
    const G = (id, code, h, extra = {}) => ({ id, share_code: code, host_id: HOST, host_nickname: 'Han Liu', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: iso(h), duration_min: 90, game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5,
      note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 3, ...extra  });
    const g1 = () => G(G1, 'Ab3k', 30, S.joined ? { approved_count: 2, spots_left: 2 } : {}), g2 = () => G(G2, 'Cd4m', 56);
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null; const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (m !== 'GET' && p !== '/api/events') S.log.push(m + ' ' + p + (body && body.game_id ? ' ' + (body.game_id === G1 ? 'G1' : 'G2') : ''));
      if (m === 'GET') {
        if (p === '/api/board') return S.gone ? J(404, { error: 'not_found' }) : J(200, { host: { id: HOST, nickname: S.evil || 'Han Liu', avatar_kind: 'letter', avatar_color: 'paper', avatar_animal: null, seal_roll: 3 }, own: false, joiner: null, games: [{ ...g1(), players: S.evil ? [S.evil] : S.joined ? ['Sam'] : [], direct: true }, { ...g2(), players: [], direct: true }] });
        if (p === '/api/venues') return J(200, { venues: S.evil ? VENUES.map(v => ({ ...v, name: S.evil, short_name: S.evil })) : VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: S.me });
        if (p === '/api/games') return J(200, { games: [g1(), g2()] });
        if (p === '/api/games/mine') return J(200, { games: S.joined || S.pend ? [g1()] : [], participants: S.pend ? [{ game_id: G1, user_id: HOST, role: 'host', status: 'approved', created_at: iso(-5), message: '' }, { game_id: G1, user_id: ME, role: 'player', status: 'pending', created_at: iso(-1), message: '' }] : S.joined ? [{ game_id: G1, user_id: HOST, role: 'host', status: 'approved', created_at: iso(-5), message: '' }, { game_id: G1, user_id: ME, role: 'player', status: 'approved', created_at: iso(-1), message: '' }] : [], profiles: { [HOST]: card(HOST, 'Han Liu', 1200), [ME]: S.me } });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
        if (p === '/api/profiles') return J(200, { profiles: { [HOST]: card(HOST, 'Han Liu', 1200) } });
        return J(404, { error: 'not_found' }) }
      if (p === '/api/me/pact') return J(200, { ok: true });
      if (p === `/api/games/${G1}/requests`) return (S.pend = true, J(200, { status: 'pending' }));
      if (p === `/api/board/${CODE}/join`) return (S.joined = true, J(200, { status: 'approved' }));
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const until = (fn, n = 24) => pg.until(fn, n * 300);
    const board = () => pg.evaluate(() => { const e = document.querySelector('#board'); return e ? { txt: e.innerText, rows: e.querySelectorAll('.gb-row').length } : null });

    await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => ((await board()) || {}).rows === 2);
    const a = await board();
    T(tag('不登录打开清单：发起人、两场、按天分组'), a && a.rows === 2 && /Han 的本周球局/.test(a.txt) && /2 场/.test(a.txt) && /Test TC/.test(a.txt) && /拿到链接的人都能看到本页/.test(a.txt), a);
    await pg.click(`[data-bd="open"][data-g="${G1}"]`); await pg.settle(500);
    const btn = () => pg.evaluate(() => [...document.querySelectorAll('[data-a="apply"]')].filter(x => x.offsetParent).map(x => x.textContent.trim()));
    T(tag('点一场进详情，按钮是「加入」'), (await btn()).includes('加入'), await btn());
    await pg.evaluate(() => [...document.querySelectorAll('[data-a="apply"]')].filter(x => x.offsetParent)[0].click()); await pg.settle(600);
    await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function');
    await pg.fill('#otp', '123456'); await pg.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.name, null, { timeout: 20000 }); await pg.settle(1200);
    T(tag('登录后仍在清单（场次还是直接加入）'), await pg.evaluate(id => { const g = GAMES.find(x => x.id === id); return !!g && g.join_mode === 'instant' && !!document.querySelector('#board') }, G1));
    if (process.env.NBQ_QJ) {   // 「一个加入」打开：清单和单场同一条规则，发申请、等发起人确认（#2181）
      await until(async () => S.pend);
      await until(async () => /等待 Han[^\n]*确认/.test(await pg.evaluate(() => document.body.innerText)));
      const t = await pg.evaluate(() => document.body.innerText);
      T(tag('从清单点「加入」：只发一次申请、等确认，不走清单的直接加入'), S.log.filter(x => x !== 'POST /api/me/pact').join() === `POST /api/games/${G1}/requests` && /等待 Han[^\n]*确认/.test(t) && !/你已加入/.test(t), S.log);
      S.pend = false; S.joined = true;   // 发起人接受了
    } else {
    if (!S.joined) { if (!(await btn()).length) { await pg.click(`[data-bd="open"][data-g="${G1}"]`); await pg.settle(500) }
      if (!S.joined) { await pg.evaluate(() => [...document.querySelectorAll('[data-a="apply"]')].filter(x => x.offsetParent)[0]?.click()); await pg.settle(800) } }
    const confirm = async () => { await pg.evaluate(() => { const x = [...document.querySelectorAll('[data-ug="join"]')].filter(e => e.offsetParent)[0]; if (x) x.click() }); await pg.settle(800) };
    if (!S.joined) { const sheet = await pg.evaluate(() => !![...document.querySelectorAll('[data-ug="join"]')].filter(x => x.offsetParent).length); T(tag('登录后自动回到这一场的确认弹层'), sheet, await btn()); await confirm() }
    await until(async () => S.joined);
    T(tag('加入走清单接口'), S.log.includes(`POST /api/board/${CODE}/join G1`) && !S.log.some(x => /\/api\/games\/.*\/(join|requests)/.test(x)), S.log);
    await until(async () => pg.evaluate(() => !![...document.querySelectorAll('[data-bd="tell"]')].filter(x => x.offsetParent).length));
    const told = await pg.evaluate(async () => { const got = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { got.push({ ...d, doc: document.title, path: location.pathname + location.search }) } });
      const x = [...document.querySelectorAll('[data-bd="tell"]')].filter(e => e.offsetParent)[0]; if (!x) return null; x.click(); await new Promise(r => setTimeout(r, 900)); return { got, after: location.pathname } });
    T(tag('加入后「告诉群里」：链接带场次和会员号，标题写谁加入了哪场'), told && told.got[0] && /\/b\/abc123def456\?j=Ab3k\.1288/.test(told.got[0].url) && /^Sam 加入了 周. \d\d:\d\d｜Han 约球接龙$/.test(told.got[0].title), told);
    }
    await pg.evaluate(() => { if (typeof closeSheet === 'function') closeSheet(); if (typeof UF_CLOSE === 'function') UF_CLOSE() });
    await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => ((await board()) || {}).rows === 2);
    T(tag('再打开清单：名单里有我、缺位减一'), /Han、Sam/.test((await board()).txt) && /缺2/.test((await board()).txt), (await board()).txt);
    await pg.click('#board [data-bd="home"]'); await pg.settle(600);
    T(tag('回首页：清单收起、地址换成城市页、场次恢复原加入方式'), await pg.evaluate(id => !document.querySelector('#board') && /^\/melb/.test(location.pathname) && GAMES.find(x => x.id === id).join_mode === 'approve', G2), await pg.evaluate(() => location.pathname));
    S.evil = '<img src=x onerror="window.__xss=1">'; await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => ((await board()) || {}).rows === 2); await pg.settle(400);
    T(tag('昵称 / 球场名里的标签只当文字'), await pg.evaluate(() => !window.__xss && !document.querySelector('#board img') && /<img/.test(document.querySelector('#board').innerText)), await board()); S.evil = '';
    S.gone = true; await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => /打不开/.test(((await board()) || {}).txt || ''));
    T(tag('停用的清单：说明打不开'), /这张球局单打不开了/.test(((await board()) || {}).txt || ''), await board());
    T(tag('全程没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  // ---------- 发起人（③）：入口 → 分享面板；发局日期多选 → 整批发布；一场不合格整批不发 ----------
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    if (process.env.NBQ_QJ) await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_quickjoin', '1') } catch (_) { } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_board', '1'); localStorage.setItem('nbq_ff_avail', '0'); localStorage.setItem('nbq_ff_pn_bar', '0') } catch (_) { } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const tag = s => `${f} 发起人 ${s}`, S = { now: Date.now(), made: [], bodies: [], codes: 0, reject: false, toasts: [] };
    const me = { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [V1], pact_accepted_at: new Date().toISOString() };
    const G = x => ({ host_id: ME, host_nickname: 'Sam', host_utr: 5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', duration_min: 90, game_type: 'singles', capacity: 2, utr_min: 4, utr_max: 6, note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 1, ...x });
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null; const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (m === 'GET') {
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: me });
        if (p === '/api/games') return J(200, { games: S.made });
        if (p === '/api/games/mine') return J(200, { games: S.made, participants: S.made.map(g => ({ game_id: g.id, user_id: ME, role: 'host', status: 'approved', created_at: g.starts_at, message: '' })), profiles: { [ME]: me } });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
        return J(404, { error: 'not_found' }) }
      if (p === '/api/me/board') { S.codes++; return J(200, { code: CODE }) }
      if (p === '/api/games/batch') { S.bodies.push(body); if (S.reject) return J(422, { error: 'invalid', detail: 'n1' });
        body.games.forEach((g, i) => S.made.push(G({ id: U(String(i + 2)), share_code: 'Bt0' + i, starts_at: g.starts_at }))); return J(200, { games: S.made.map(g => ({ id: g.id, share_code: g.share_code })) }) }
      return J(m === 'POST' && p === '/api/events' ? 204 : 404, {}) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const until = (fn, n = 24) => pg.until(fn, n * 300);
    await pg.goto('https://nanbanqiu.app/'); await pg.settle(600);
    await pg.evaluate(() => openAuth(null)); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function');
    await pg.fill('#otp', '123456'); await pg.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.name, null, { timeout: 20000 }); await pg.settle(600);
    await pg.evaluate(() => { if (typeof closeSheet === 'function') closeSheet(); else closeModal(); if (typeof go === 'function') go('mine', true); else { UI.tab = 'mine'; render() } }); await pg.settle(500);
    const entry = () => pg.evaluate(() => [...document.querySelectorAll('[data-bh="open"]')].filter(x => x.offsetParent).map(x => x.textContent));
    T(tag('我的球局里有「发本周球局到群」'), (await entry()).join() === '发本周球局到群', await entry());
    await pg.click('[data-bh="open"]'); await pg.settle(600);
    T(tag('还没发过球局：直接打开发局表单，不生成链接'), await pg.evaluate(() => !!document.querySelector('[data-ng="publish"]')) && S.codes === 0, S.codes);
    // 多选 3 天
    const days = await pg.evaluate(() => [...document.querySelectorAll('[data-ng="day"]')].map(x => +x.dataset.v));
    const pick = async o => { await pg.evaluate(v => document.querySelector(`[data-ng="day"][data-v="${v}"]`).click(), o); await pg.settle(150) };
    await pg.evaluate(v => { NG.venue_id = v; NG.search = false; NG.o = 2; NG.days = [2]; NG.t = '19:00'; NG.per = 3; drawCreate() }, V1);
    await pick(3); await pick(4);
    const form = () => pg.evaluate(() => { const g = document.querySelector('[data-ng="publish"]'); return { on: [...document.querySelectorAll('[data-ng="day"].on')].length, go: g.textContent, rep: getComputedStyle(document.querySelector('[data-ng="rep"]')).display, sum: document.querySelector('.iv-sum b').textContent, lab: document.querySelector('.ngf .iv-l').textContent } });
    const fm = await form();
    T(tag('多选 3 天：按钮写场数、不给每周重复、汇总列出日期'), fm.on === 3 && fm.go === '发布 3 场球局' && fm.rep === 'none' && fm.sum.split('、').length === 3 && /可多选/.test(fm.lab), fm);
    await pick(4); await pick(3); await pick(2);
    T(tag('取消到只剩一天：回到「发布」，最后一天取消不掉'), await form().then(x => x.on === 1 && x.go === '发布' && x.rep !== 'none'), await form());
    await pick(3); await pick(4);
    // 整批被拒
    S.reject = true; await pg.click('[data-ng="publish"]'); await until(async () => S.bodies.length === 1); await pg.settle(500);
    const tt = await pg.evaluate(() => document.querySelector('#toast').textContent);
    T(tag('一场不合格：提示是哪天、一场都没发，表单还在、按钮可再点'), /那场发不了/.test(tt) && /一场都没发/.test(tt) && await pg.evaluate(() => { const g = document.querySelector('[data-ng="publish"]'); return !!g && !g.disabled }), tt);
    S.reject = false; await pg.click('[data-ng="publish"]'); await until(async () => pg.evaluate(() => !!document.querySelector('[data-bh="wx"]')));
    const sent = S.bodies[S.bodies.length - 1].games;
    T(tag('整批发布：3 场同一时间同一球场，日期各一天'), sent.length === 3 && new Set(sent.map(g => g.venue_id)).size === 1 && new Set(sent.map(g => g.starts_at.slice(0, 10))).size === 3 && new Set(sent.map(g => g.starts_at.slice(11))).size === 1, sent);
    const sheet = await pg.evaluate(() => document.querySelector('[data-bh-sheet]')?.innerText);
    T(tag('发布后直接给分享面板：标题和卡片一致'), /已发布 3 场/.test(sheet) && /Sam 约球接龙｜\d+\/\d+–\d+\/\d+/.test(sheet) && S.codes === 1, sheet);
    const got = await pg.evaluate(async () => { const out = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => out.push({ ...d, path: location.pathname }) }); document.querySelector('[data-bh="more"]').click(); await new Promise(r => setTimeout(r, 900)); return { out, after: location.pathname } });
    if (process.env.NBQ_SHOT) { await pg.screenshot({ path: path.join(process.env.NBQ_SHOT, (W ? 'hweb' : 'hpwa') + '.png') }); await pg.evaluate(() => { CX_CLOSE(); openCreate() }); await pg.settle(400); await pg.screenshot({ path: path.join(process.env.NBQ_SHOT, (W ? 'fweb' : 'fpwa') + '.png') }); await pg.evaluate(() => { CX_CLOSE(); bhOpen() }); await pg.settle(600) }
    T(tag('更多：分享清单链接，之后地址还原'), got.out[0] && /\/b\/abc123def456\?/.test(got.out[0].url) && got.out[0].path === '/b/' + CODE && got.after !== '/b/' + CODE, got);
    T(tag('全程没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`\nboard: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
