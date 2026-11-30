// 真实模式下「添加球场」的写入闸门（方案 2026-11-30 P1）。
// 事实：真实模式添加的球场只存在本机（VEN['c<N>']），服务器没有「用户提交球场」的接口；发布 / 编辑球局、保存我的 Club 都要求服务器球场 id（uuid + active）。
//   以前这三处会把 'c12' 直接发给服务器 → 服务器拒绝，用户只看到一个错误提示。约 TA 有 nbqInvVen 特例（自填球场只传名字），要保持。
// 守的规则：①自填球场不发给服务器：发布 / 编辑 / 保存我的 Club 都没有任何写请求，且有提示、按钮恢复 ②约 TA 选自填球场仍发 venue_name
//   ③我的 Club 列表里没有自填球场 ④演示模式（没有 NBQ_NET）行为不变：添加后照常能发布 ⑤全程没有页面报错
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), HOST = U('b'), G1 = U('c'), G3 = U('f'), OTHER = U('d');
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const tag = s => `${f} ${s}`;
    const S = { now: Date.now(), log: [], bodies: {}, me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString() } };
    const iso = h => new Date(S.now + h * 3600e3).toISOString();
    const game = { id: G1, share_code: 'Ab3k', host_id: HOST, host_nickname: 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: iso(30), duration_min: 90, game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5,
      note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 3 };
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null; const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (m !== 'GET' && p !== '/api/events') { S.log.push(m + ' ' + p); S.bodies[m + ' ' + p] = body }   // 埋点由定时器批量发，不是写操作，不进日志
      if (m === 'GET') {
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: S.me });
        if (p === '/api/games') return J(200, { games: [game] });
        if (p === '/api/games/mine') return J(200, { games: [], participants: [], profiles: {} });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
        if (p === '/api/profiles') return J(200, { profiles: {} });
        return J(404, { error: 'not_found' }) }
      if (p === '/api/me/pact') return J(200, { ok: true });
      if (p === '/api/games') return J(201, { id: G3, share_code: 'New1' });
      if (p === '/api/invites') return J(201, { id: U('9') });
      if (p === '/api/me/clubs') return J(200, { venue_ids: body.venue_ids });
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const toast = () => pg.evaluate(() => { const t = document.querySelector('#toast'); return t ? t.textContent : '' });
    await pg.goto('https://nanbanqiu.app/'); await pg.settle(600);
    await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400);
    await pg.fill('#otp', '123456'); await pg.waitForFunction(() => ME && GAMES.length === 1, null, { timeout: 20000 }).catch(() => { }); await pg.settle(200);
    T(tag('登录后是真实模式（有 NBQ_NET）'), await pg.evaluate(() => !!NBQ_NET && !!ME));

    // 用页面自己的「添加并选用」流程造一个自填球场（addSave），而不是手写 VEN 条目
    const addCustom = () => pg.evaluate(() => { ngInit(); NG.adding = { name: 'My Backyard Courts', short: 'My Backyard', suburb: 'Malvern', surf: ['hard'] }; vpAct(NG, 'addSave', { dataset: {} }); return { id: NG.venue_id, custom: !!(VEN[NG.venue_id] && VEN[NG.venue_id].custom) } });
    const c = await addCustom();
    T(tag('前提：添加球场后选中了本机自填球场（custom）'), c.custom && /^c\d+$/.test(c.id), c);

    // ① 发布
    S.log.length = 0;
    const r1 = await pg.evaluate(() => { NG.o = 2; NG.t = '10:00'; return nbqCreate(NG) }); await pg.settle(300);
    T(tag('发布：自填球场不发请求、返回 null'), r1 === null && !S.log.some(x => x.startsWith('POST /api/games')), [r1, S.log]);
    T(tag('发布：有提示（说明球场还没收录）'), /还没收录|暂时只能/.test(await toast()), await toast());
    S.log.length = 0;
    await pg.evaluate(() => { NG.o = 2; NG.t = '10:00'; drawCreate(); ngPublish() }); await pg.settle(400);
    T(tag('点发布：没有写请求，按钮没卡在「发布中…」'), !S.log.length && await pg.evaluate(() => { const bt = document.querySelector('[data-ng="publish"]'); return !bt || (!bt.disabled && bt.textContent.trim() === '发布') }), [S.log, await pg.evaluate(() => { const bt = document.querySelector('[data-ng="publish"]'); return bt && [bt.disabled, bt.textContent] })]);

    // 重读（任何一次真实写入 / 新通知都会触发）：本机添加的球场不能丢，开着的表单还能重画（以前 venLabel(undefined) 直接抛错）
    const rf = await pg.evaluate(async id => { await nbqRefresh(); let err = null; try { drawCreate() } catch (e) { err = String(e) } return { has: !!VEN[id], err } }, c.id);
    T(tag('重读球场列表后：本机添加的球场还在、发布表单能重画'), rf.has && !rf.err, rf);
    const gone = await pg.evaluate(id => { const k = VEN[id]; delete VEN[id]; let err = null; try { drawCreate() } catch (e) { err = String(e) } VEN[id] = k; return err }, c.id);
    T(tag('选中的球场读不到时：发布表单仍能重画（不报错）'), gone === null, gone);

    // ② 编辑球局
    S.log.length = 0;
    const r2 = await pg.evaluate(() => nbqEdit('g-any', { venue_id: NG.venue_id, starts_at: new Date().toISOString() })); await pg.settle(300);
    T(tag('编辑：自填球场不发 PATCH'), !S.log.some(x => x.startsWith('PATCH')), [r2, S.log]);
    // ③ 我的 Club
    S.log.length = 0;
    const r3 = await pg.evaluate(id => nbqSetClubs([id]), c.id); await pg.settle(300);
    T(tag('我的 Club：含自填球场不发 PUT、返回 null'), r3 === null && !S.log.some(x => x.startsWith('PUT')), [r3, S.log]);
    S.log.length = 0;
    const r3b = await pg.evaluate(v => nbqSetClubs([v]), V1); await pg.settle(300);
    T(tag('我的 Club：正常球场照发 PUT（回归）'), r3b !== null && S.log.includes('PUT /api/me/clubs') && S.bodies['PUT /api/me/clubs'].venue_ids.join() === V1, [r3b, S.log]);
    const clubList = await pg.evaluate(() => { CLQ = ''; CL = []; return clubRows() });
    T(tag('我的 Club 列表：没有自填球场、有正常球场'), !/My Backyard/.test(clubList) && /Test Tennis Club/.test(clubList), clubList.slice(0, 200));

    // ④ 约 TA：自填球场仍只传名字（原有特例，保持）
    S.log.length = 0;
    await pg.evaluate(([to, id]) => { IVF = { to, o: 2, t: '10:00', e: '11:30', venue_id: id, game_type: 'singles', note: '' }; nbqInviteSend(IVF, '<div>ok</div>') }, [OTHER, c.id]); await pg.settle(500);
    const ib = S.bodies['POST /api/invites'] || {};
    T(tag('约 TA：自填球场只传 venue_name，不传 venue_id'), ib.venue_name === 'My Backyard Courts' && !('venue_id' in ib), ib);
    T(tag('全程没有页面报错'), errs.length === 0, errs);
    await ctx.close();

    // ⑤ 演示模式：没有 NBQ_NET，添加后照常能发布（行为不变）
    const ctx2 = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } }), p2 = await ctx2.newPage(), errs2 = []; p2.on('pageerror', e => errs2.push(e.message));
    await p2.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p2.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await p2.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await p2.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: r.request().url().endsWith('.css') ? 'text/css' : 'application/javascript', body: '' }));
    await p2.goto('https://nanbanqiu.test/'); await p2.waitForTimeout(900);
    const demo = await p2.evaluate(() => { ME = USERS.jason; return typeof NBQ_NET === 'undefined' || !NBQ_NET }).catch(() => null);
    const ok2 = await p2.evaluate(() => { try { if (!ME) return 'noMe'; ngInit(); NG.adding = { name: 'My Backyard Courts', short: 'My Backyard', suburb: 'Malvern', surf: ['hard'] }; vpAct(NG, 'addSave', { dataset: {} }); const n = GAMES.length; NG.o = 2; NG.t = '10:00'; ngPublish(); return GAMES.length === n + 1 && GAMES.some(g => g.venue_id === NG.venue_id) } catch (e) { return String(e) } });
    T(tag('演示模式：添加球场后照常发布（行为不变）'), demo === true && ok2 === true, [demo, ok2]);
    T(tag('演示模式：没有页面报错'), errs2.length === 0, errs2);
    await ctx2.close();
  }
  await b.close(); console.log(`\nvenue_add_real: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
