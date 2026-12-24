// 赛后卡一步版 · 真实模式（假接口，双打三人局，手帐开关默认开）：读写走接口、失败不改页面、完成后约下周同一时间
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), HOST = U('b'), OLD = U('d'), TWO = U('c');
const card = (id, n, no) => ({ id, member_no: no, nickname: n, last_initial: 'W', utr: 5.5, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', seal_roll: 3, card_theme: 'court', played: 4, hosted: 1, kudos: 2, level: 'fresh', gone: false });
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(() => { try { ['prefv2', 'calloff', 'recap1'].forEach(k => localStorage.setItem('nbq_ff_' + k, '1')) } catch (_) {} });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const tag = s => `${f} ${s}`, G1 = U('7'), now = +new Date(process.env.NBQ_TS || '2026-10-14T15:10:00+11:00');   // 页面时钟固定（tests/lib/preload.js），球局时间也按它算
    const S = { me: { id: ME, member_no: 1, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString() },
      prefs: [{ target_id: OLD, pref: 'less', game_id: null, updated_at: new Date(now - 864e5).toISOString() }], feel: null, closed: null, imps: [], ns: [], appeals: [], confirmed: false, fail: null, log: [], bodies: {} };
    const game = { id: G1, share_code: 'ABC123', host_id: ME, venue_id: V1, venue_name: null, starts_at: new Date(now - 3 * 36e5).toISOString(), duration_min: 90, game_type: 'singles', capacity: 2, utr_min: 3, utr_max: 7, status: 'open', visibility: 'public', join_mode: 'approval', note: '', tags: [], approved_count: 2, filled: 2 };
    const parts = [{ game_id: G1, user_id: ME, role: 'host', status: 'approved', message: '', created_at: new Date(now - 864e5).toISOString() }, { game_id: G1, user_id: HOST, role: 'player', status: 'approved', message: '', created_at: new Date(now - 864e5).toISOString() }];
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null; const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      const nm = p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, x => ({ [HOST]: 'HOST', [OLD]: 'OLD', [G1]: 'G1', [TWO]: 'TWO' })[x] || x);
      if (m !== 'GET' && p !== '/api/events') { S.log.push(m + ' ' + nm); S.bodies[m + ' ' + nm] = body }   // 埋点由定时器批量发，不是写操作，不进日志（unit/reqlog_events_guard 守着）
      if (m === 'GET') {
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: S.me });
        if (p === '/api/games') return J(200, { games: [] });
        if (p === '/api/games/mine') return J(200, { games: [game], participants: parts, profiles: { [HOST]: card(HOST, 'Host', 1200), [TWO]: card(TWO, 'Tina', 1300) } });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
        if (p === '/api/notifications') return J(200, { notifications: [] });
        if (p === '/api/threads') return J(200, { threads: [] });
        if (p === '/api/blocks') return J(200, { blocks: [], profiles: {} });
        if (p === '/api/profiles') return J(200, { profiles: { [HOST]: card(HOST, 'Host', 1200), [TWO]: card(TWO, 'Tina', 1300), [OLD]: card(OLD, 'Olga', 1100) } });
        if (p === '/api/growth') return J(200, { logs: [], assess: [], skips: [], opened: true });
        if (p === '/api/me/after') return J(200, { prefs: S.prefs, feels: S.feel || S.closed ? [{ game_id: G1, feel: S.feel, closed_at: S.closed }] : [], impressions: S.imps.map(x => ({ game_id: G1, to_id: x.to, kinds: x.kinds })), noshows: S.ns.map(t => ({ game_id: G1, target_id: t })), appeals: S.appeals });
        return J(404, { error: 'not_found' }) }
      if (p === '/api/me/pact') return J(200, { ok: true });
      if (S.fail) return J(409, { error: S.fail });
      if (p === `/api/games/${G1}/optout`) return J(200, { ok: true });
      if (p === '/api/players/' + TWO + '/pref') { S.prefs = S.prefs.filter(x => x.target_id !== TWO); if (body.pref !== 'ok') S.prefs.push({ target_id: TWO, pref: body.pref, game_id: null, updated_at: new Date().toISOString() }); return J(200, { ok: true }) }
      if (p === `/api/games/${G1}/recap`) { if (body.prefs) Object.entries(body.prefs).forEach(([k, v]) => { const o = typeof v === 'string' ? { pref: v, mute: true } : v; S.prefs = S.prefs.filter(x => x.target_id !== k); if (o.pref !== 'ok') S.prefs.push({ target_id: k, pref: o.pref, reason: o.reason || null, mute_dm: o.pref === 'less' && !!o.mute, game_id: G1, updated_at: new Date().toISOString() }) });
        if (body.impressions) Object.entries(body.impressions).forEach(([k, v]) => { S.imps = S.imps.filter(x => x.to !== k); if (v.length) S.imps.push({ to: k, kinds: v }) });
        if (body.feel) S.feel = body.feel; if (body.done) S.closed = new Date().toISOString(); return J(200, { ok: true }) }
      if (p === `/api/games/${G1}/noshow`) { if (S.fail) return J(409, { error: S.fail }); if (m === 'POST') S.ns = [...new Set([...S.ns, body.target_id])]; else S.ns = S.ns.filter(x => x !== body.target_id); return J(200, { ok: true, confirmed: S.confirmed }) }
      if (p === `/api/games/${G1}/appeal`) { S.appeals = [{ game_id: G1, reason: body.reason, status: 'pending', created_at: new Date().toISOString() }]; return J(200, { ok: true }) }
      if (p === `/api/players/${HOST}/kudos`) { if (!S.imps.some(x => x.to === HOST)) S.imps.push({ to: HOST, kinds: ['kind'] }); return J(200, { kudos: 1 }) }
      if (p === `/api/players/${HOST}/pref`) { S.prefs = S.prefs.filter(x => x.target_id !== HOST); if (body.pref !== 'ok') S.prefs.push({ target_id: HOST, pref: body.pref, game_id: null, updated_at: new Date().toISOString() }); return J(200, { ok: true }) }
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const u = r.request().url(); const v = u.includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const toasts = () => pg.evaluate(() => document.querySelector('#toast') && document.querySelector('#toast').textContent);
    const until = fn => pg.until(fn, 20 * 300);   // 按真实时间等（pg.until，tests/lib/preload 第 9 条）
    const op = u => pg.evaluate(([a, b]) => opinOf(a, b), [ME, u]);
    const actionsOf = `window.actionsOf=g=>{if(typeof openDetail==='function'){openDetail(g);return document.querySelector('#dAct').innerHTML}return actionsHTML(api.get(g))}`;
    const click = async (attrs) => { await pg.evaluate(a => { const el = document.createElement('button'); Object.entries(a).forEach(([k, v]) => el.setAttribute(k, v)); (typeof DEV !== 'undefined' ? DEV : document.body).appendChild(el); el.click(); el.remove() }, attrs); await pg.settle(700) };

    await pg.goto('https://nanbanqiu.app/'); await pg.settle(600); await pg.evaluate(actionsOf);
    await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456');
    await until(() => pg.evaluate(() => !!ME && GAMES.length === 1));
    Object.assign(game, { capacity: 4, game_type: 'doubles' });
    parts.push({ game_id: G1, user_id: TWO, role: 'player', status: 'approved', message: '', created_at: new Date(now - 864e5).toISOString() });
    await pg.evaluate(() => nbqRefresh()); await pg.settle(500);
    const count = sel => pg.evaluate(s => document.querySelectorAll(s).length, sel);
    const text = sel => pg.evaluate(s => { const e = [...document.querySelectorAll(s)].pop(); return e ? e.textContent.replace(/\s+/g, ' ') : '' }, sel);
    const tap = async sel => { await pg.locator(sel).first().click({ timeout: 6000 }); await pg.settle(500) };
    const open = async () => { await pg.evaluate(g => { UF_CLOSE(); rcOpen(g) }, G1); await pg.settle(400) };
    const last = k => S.bodies[k];
    await open();
    T(tag('三人局：两行球友、一个主按钮、没有「都点个赞」'), await count('.rc.r1 .rc-p') === 2 && await count('.rc.r1 .btn-p') === 1 && await count('.rc.r1 [data-rcx="all"]') === 0, await text('.rc.r1'));
    // 展开一位的好印象
    await tap(`.rc.r1 [data-rcx="imp"][data-u="${TWO}"]`);
    S.log.length = 0; await tap(`.rc.r1 [data-rcx="tag"][data-u="${TWO}"][data-v="ontime"]`);
    T(tag('好印象写服务器、读回后亮着'), last('PUT /api/games/G1/recap').impressions[TWO].join() === 'ontime' && await count(`.rc.r1 [data-rcx="tag"][data-u="${TWO}"].on`) === 1, [S.log, S.bodies]);
    S.fail = 'recap_closed'; await tap(`.rc.r1 [data-rc="more"][data-u="${HOST}"]`); S.fail = null;
    T(tag('想再约失败：不亮、提示原因'), await count(`.rc.r1 .pv-again.on`) === 0 && !!(await toasts()), await toasts());
    // 没来：确认 → 写服务器 → 撤回
    await tap('.rc.r1 [data-pv="odd"]'); await tap(`.rc.r1 [data-rcx="ns"][data-u="${HOST}"]`);
    T(tag('发起人确认没来：写明会通知、到期时刻'), /会收到通知/.test(await text('.pv-sheet')) && /\d\d:\d\d 前能撤回/.test(await text('.pv-sheet')), await text('.pv-sheet'));
    S.confirmed = true; S.log.length = 0; await tap('.pv-sheet [data-rcx="nsok"]');
    T(tag('确认没来：POST noshow，行上写明撤回时刻'), S.log.includes('POST /api/games/G1/noshow') && /已反馈没来 · .*\d\d:\d\d 前能撤回/.test(await text('.rc.r1')), [S.log, await text('.rc.r1')]);
    T(tag('已反馈没来的人不再出现在「没来」里'), await count(`.rc.r1 .pv-oddl [data-rcx="ns"][data-u="${HOST}"]`) === 0, await text('.pv-oddl'));
    await tap(`.rc.r1 [data-rcx="nsundo"][data-u="${HOST}"]`);
    T(tag('撤回没来：行恢复'), !/已反馈没来/.test(await text('.rc.r1')), [S.log, await text('.rc.r1')]);
    // 少遇到：有件不舒服的事 → 和谁有关
    await open(); if (!await count('.pv-oddl')) await tap('.rc.r1 [data-pv="odd"]');
    await tap('.rc.r1 [data-r1="upset"]'); await tap(`.rc.r1 [data-r1="who"][data-u="${TWO}"]`);
    S.log.length = 0; await tap('.pv-sheet [data-pv="less"]');
    T(tag('少遇到一键写服务器：没原因、不静音'), JSON.stringify(last('PUT /api/games/G1/recap').prefs[TWO]) === '{"pref":"less","reason":null,"mute":false}', last('PUT /api/games/G1/recap'));
    await tap('.pv-sheet [data-pv="lesswhy"]');
    T(tag('面板：私信静音默认不勾、不舒服的入口收着'), await count('.pv-sheet .pv-mute.on') === 0 && await count('.pv-sheet .pv-hurt[hidden]') === 1, await text('.pv-sheet'));
    await tap('.pv-sheet [data-pv="why"][data-v="uncomfortable"]');
    T(tag('选「让我不舒服」：出现不再碰面和告诉我们'), await count('.pv-sheet .pv-hurt:not([hidden]) [data-pv="nomeet"]') === 1 && await count('.pv-sheet .pv-hurt:not([hidden]) [data-pv="tell"]') === 1, await text('.pv-sheet'));
    await tap('.pv-sheet [data-pv="why"][data-v="level"]');
    T(tag('改选水平：单选，不舒服入口收回'), await count('.pv-sheet .pv-why .on') === 1 && await count('.pv-sheet .pv-hurt[hidden]') === 1);
    S.log.length = 0; await tap('.pv-sheet [data-pv="lessok"]');
    T(tag('少遇到写服务器：带原因、不静音'), JSON.stringify(last('PUT /api/games/G1/recap').prefs[TWO]) === '{"pref":"less","reason":"level","mute":false}', last('PUT /api/games/G1/recap'));
    T(tag('读回：不静音就不记私信静音时段'), (await op(TWO)) === 'less' && await pg.evaluate(([a, t]) => !(LESS_IV[a + '>' + t] || []).length && OPIN[a + '>' + t].reason === 'level', [ME, TWO]), await pg.evaluate(() => [OPIN, LESS_IV]));
    T(tag('旧数据（服务端说静音）读回仍静音'), await pg.evaluate(([a, o]) => (LESS_IV[a + '>' + o] || []).length === 1, [ME, OLD]));
    await tap('.pv-sheet [data-pv="back"]');
    await tap(`.rc.r1 .pv-less[data-u="${TWO}"]`);
    T(tag('改：面板带出上次的原因和勾选'), await count('.pv-sheet [data-pv="why"][data-v="level"].on') === 1 && await count('.pv-sheet .pv-mute.on') === 0, await text('.pv-sheet'));
    await tap('.pv-sheet [data-pv="mute"]'); S.log.length = 0; await tap('.pv-sheet [data-pv="lessok"]');
    T(tag('勾上私信静音：带 mute=true，读回记时段'), last('PUT /api/games/G1/recap').prefs[TWO].mute === true && await pg.evaluate(([a, t]) => (LESS_IV[a + '>' + t] || []).length === 1, [ME, TWO]), last('PUT /api/games/G1/recap'));
    S.log.length = 0; await tap('.pv-sheet [data-pv="undo"]');
    T(tag('撤销：回到改之前（原因还在、不静音）'), JSON.stringify(last('PUT /api/games/G1/recap').prefs[TWO]) === '{"pref":"less","reason":"level","mute":false}', last('PUT /api/games/G1/recap'));
    if (await count('.pv-sheet')) await tap('.pv-sheet [data-pv="back"]');
    T(tag('返回赛后卡：那一行显示「少遇到」，没有想再约'), await count('.rc.r1 .pv-less') === 1 && await count(`.rc.r1 .pv-again[data-rc="more"][data-u="${TWO}"]`) === 0, await text('.rc.r1'));
    // 想再约 + 完成 → 下周同一时间
    await tap(`.rc.r1 [data-rc="more"][data-u="${HOST}"]`);
    T(tag('想再约读回后亮着'), await count('.rc.r1 .pv-again.on') === 1, await text('.rc.r1'));
    S.log.length = 0; await tap('.rc.r1 [data-rc="done"]'); await until(() => count('.r1a'));
    T(tag('完成：PUT done → 下周同一时间，约的是想再约的人'), last('PUT /api/games/G1/recap').done === true && await pg.evaluate(h => (document.querySelector('.r1a') || { dataset: {} }).dataset.u === h, HOST), [S.log, await text('.r1a')]);
    T(tag('完成后只有约下次'), await count('.r1a [data-r1="feel"], .r1a [data-r1="note"]') === 0, await text('.r1a'));
    await open();
    S.log.length = 0; await tap('.rc.r1 [data-r1="feel"][data-v="easy"]'); await until(() => count('.rc.r1 [data-r1="feel"].on'));
    T(tag('重开赛后卡补难易：写服务器、读回后亮着'), last('PUT /api/games/G1/recap').feel === 'easy' && await count('.rc.r1 [data-r1="feel"][data-v="easy"].on') === 1, S.bodies);
    S.log.length = 0; await tap('.rc.r1 [data-r1="feel"][data-v="easy"]');
    T(tag('再点同一个难易：不重复写'), S.log.length === 0, S.log);
    if (await count('.rc.r1 [data-r1="note"]')) { await tap('.rc.r1 [data-r1="note"]'); T(tag('手帐开：记一笔打开手帐卡'), await count('.rc2') > 0, await text('#sheet, #mbg')) }
    else T(tag('手帐开：重开的卡上有「记一笔手帐」'), false, await text('.rc.r1'));
    await open(); await tap('.rc.r1 [data-rc="done"]'); await until(() => count('.r1a'));
    await tap('.r1a [data-r1="next"]');
    T(tag('约 TA：邀约表单打开、对象是那位'), await pg.evaluate(h => !!IVF && IVF.to === h, HOST), await pg.evaluate(() => IVF && { to: IVF.to, t: IVF.t, o: IVF.o }));
    T(tag('没有页面错误'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`recap_one_real: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
