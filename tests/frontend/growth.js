// 我的网球手帐（#992 P1b-2，ADR 0025 D2 / D7 / D9）：真实模式（nanbanqiu.app + 假 Supabase + 有状态的假 /api/growth），两端点真实按钮走入口清单：
//   入口（PWA「我的」一行 / Web 顶栏「手帐」）· 写一条（打球：书写区回车成条、组字中回车不成条、类别沿用、自动标分项；教练课：要点一行一条）
//   · 记录详情改笔记（带 id 按 id 合并）· 删除（要再点一次）—— 每次断言请求内容、页面（DOM）和「清空内存 → 重读 → 还在」；
//   认不出的枚举走兜底；第一次读失败：页面说没读到、不许写；保存失败：表单不关 + 有提示；开关关着：没有入口、不读接口；退出登录：清掉。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', KEN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const VENUES = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const id = n => `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const on of [true, false]) {
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'}${on ? '' : '（开关关）'} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    await pg.addInitScript(v => { try { localStorage.setItem('nbq_ff_growth', v) } catch (_) { } }, on ? '1' : '0');
    let seq = 100; const S = { me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString() },
      logs: null, games: [], parts: [], skips: [], skipPosts: [], log: [], posts: [], dels: [], gets: 0, getFail: false, postFail: null };
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null; const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (p !== '/api/events') S.log.push(m + ' ' + p);
      if (p === '/api/growth' && m === 'GET') { S.gets++; return S.getFail ? J(500, { error: 'server' }) : J(200, { logs: S.logs, assess: [], skips: S.skips }) }
      if (p === '/api/growth' && m === 'POST') { S.posts.push(body); if (S.postFail) return J(422, { error: S.postFail, detail: 'place' });
        const old = body.id && S.logs.find(l => l.id === body.id), lg = { ...(old || {}), ...body, id: body.id || id(++seq), game_id: body.game_id || (old && old.game_id) || null, venue_id: null,
          notes: body.notes.map((n, i) => ({ ...(old && old.notes.find(x => x.id === n.id) || { insights: [], asked_on: null }), ...n, id: n.id || id(++seq), pos: i + 1 })) };
        S.logs = S.logs.filter(l => l.id !== lg.id).concat([lg]); return J(200, { log: lg }) }
      if (p === '/api/growth/skip' && m === 'POST') { S.skipPosts.push(body); S.skips.push(body.game_id); return J(200, { ok: true }) }
      if (p.startsWith('/api/growth/') && m === 'DELETE') { const x = p.split('/').pop(); S.dels.push(x); S.logs = S.logs.filter(l => l.id !== x); return J(200, { ok: true }) }
      if (m === 'GET') {
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: S.me });
        if (p === '/api/games') return J(200, { games: [] });
        if (p === '/api/games/mine') return J(200, { games: S.games, participants: S.parts, profiles: { [ME]: S.me, [KEN]: { ...S.me, id: KEN, member_no: 1289, nickname: 'Ken' } } });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} }) }
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const until = async (fn, n = 30) => { const t0 = Date.now(); while (Date.now() - t0 < n * 200) { try { if (await fn()) return true } catch (_) { } await new Promise(r => setTimeout(r, 100)) } return false };
    const tap = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true }, sel);
    const setIn = (i, v) => pg.evaluate(([i, v]) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })) }, [i, v]);
    const ents = () => pg.evaluate(() => [...document.querySelectorAll('.sz-ent')].map(e => e.querySelector('.sz-eb>b').textContent));
    const enter = (txt, ime) => pg.evaluate(([t, ime]) => { const ta = document.querySelector('.sz-sh .sz-ci'); ta.focus(); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: !!ime, keyCode: ime ? 229 : 13 })) }, [txt, ime]);
    const lines = () => pg.evaluate(() => [...document.querySelectorAll('.sz-sh .sz-nl')].map(e => e.innerText.replace(/\s+/g, ' ')));
    const shut = () => pg.evaluate(() => { try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } });
    const openPage = async () => { await shut(); if (W) await tap('#tabs [data-tab="growth"]'); else { await pg.evaluate(() => go('me')); await pg.waitForTimeout(200); await tap('[data-a="szGo"]') } await pg.waitForTimeout(250) };
    const reread = async () => { await pg.evaluate(async () => { GROWTH = { ok: false, logs: [], assess: [], skips: [] }; await nbqRefresh() }); await pg.waitForTimeout(300); await openPage(); return ents() };
    const login = async () => { await pg.evaluate(() => { openAuth(null) }); await pg.waitForTimeout(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForTimeout(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456');
      T(tag('登录成功'), await until(() => pg.evaluate(() => typeof ME !== 'undefined' && !!ME && ME.name === 'Sam'), 50)); await pg.waitForTimeout(300) };

    await pg.goto('https://nanbanqiu.app/'); await pg.waitForTimeout(600);
    const today = await pg.evaluate(() => szToday()), d3 = new Date(Date.parse(today) - 3 * 864e5).toISOString().slice(0, 10);
    S.logs = [{ id: id(1), game_id: null, played_on: d3, kind: 'play', fmt: 'double', venue_id: null, place: 'Royal Park', partners: ['Ken'], opponents: ['Emma', 'Leo'], score: '6:4 3:6 10:8', coach: null, lesson_kind: null, fee: null, dur_h: 1.5,
      notes: [{ id: id(2), pos: 1, kind: 'good', skill: 'backhand', body: '反手斜线连着打穿两次', asked_on: null, insights: [] }, { id: id(3), pos: 2, kind: 'fix', skill: 'serve', body: '抛球总是偏后', asked_on: null, insights: [] }, { id: id(4), pos: 3, kind: 'weird', skill: 'nope', body: '认不出的类别', asked_on: null, insights: [] }] }];
    S.getFail = on; await login();   // 开着时先让第一次读失败
    if (!on) {
      T(tag('不读 /api/growth'), S.gets === 0, S.log);
      T(tag('没有入口'), await pg.evaluate(W => W ? !document.querySelector('#tabs [data-tab="growth"]') : (go('me'), !document.querySelector('[data-a="szGo"]')), W));
      T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close(); continue }
    // —— 第一次读失败：页面说没读到，写一条被挡（不发请求）
    await openPage();
    T(tag('第一次读失败：页面「手帐还没读到」'), await pg.evaluate(() => /手帐还没读到/.test((document.querySelector('.sz') || {}).textContent || '')));
    S.getFail = false; await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300); await openPage();
    T(tag('读到后：记录列表画出那一场（Royal Park），副行带比分输赢与搭档'), await until(async () => (await ents()).join('|') === 'Royal Park') && await pg.evaluate(() => /双打 · 6:4 3:6 10:8 赢 · 和 Ken 搭档 · 1.5 小时/.test(document.querySelector('.sz-m').textContent)), await ents());
    T(tag('列表：第一条非想改进笔记 +「想改进：…」+「还有 1 条」'), await pg.evaluate(() => { const e = document.querySelector('.sz-ent'); return /反手斜线/.test(e.querySelector('.sz-nq').textContent) && /想改进：抛球总是偏后/.test(e.querySelector('q').textContent) && /还有 1 条/.test(e.textContent) }));
    T(tag('封面：1 场 · 3 位球友 · 1 处球场；问候不带数字'), await pg.evaluate(() => document.querySelector('.sz-n b').textContent === '1' && /3位/.test(document.querySelector('.sz-fx').textContent.replace(/\s/g, '')) && !/\d/.test(document.querySelector('.sz-hi').textContent)));
    // —— 写一条（打球）：回车成条、组字中回车不成条、类别沿用、自动标分项
    await tap('[data-a="szNew"]'); await pg.waitForTimeout(250);
    T(tag('写一条：默认打球；形式带上次的双打；场地带上次的'), await pg.evaluate(() => document.querySelector('[data-zt="play"]').classList.contains('on') && document.querySelector('[data-zg="fmt"] .on').dataset.zc === 'double' && document.getElementById('szPlace').value === 'Royal Park'));
    T(tag('书写区输入框 16px（iOS 不放大）'), W || await pg.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.sz-sh .sz-ci')).fontSize) >= 16));
    await enter('正手引拍早一点', true);
    T(tag('组字中回车：不成条，字还在'), (await lines()).length === 0 && await pg.evaluate(() => document.querySelector('.sz-sh .sz-ci').value === '正手引拍早一点'));
    await pg.waitForTimeout(450); await enter('正手引拍早一点'); await tap('.sz-sh [data-zk="idea"]'); await enter('击球点在身前');
    T(tag('回车成条：自动标「正手」；换成小领悟后下一条沿用小领悟'), JSON.stringify(await lines()) === JSON.stringify(['正手引拍早一点 小进步 · 正手', '击球点在身前 小领悟']), await lines());
    await tap('.sz-sh [data-zn="0"]'); await tap('.sz-sh [data-zk="fix"]'); await tap('.sz-sh [data-zn="0"]');
    T(tag('点一条可改类：第一条改成想改进'), (await lines())[0] === '正手引拍早一点 想改进 · 正手', await lines());
    await setIn('szPlace', 'Kooyong'); await setIn('szOpp', 'Emma'); await setIn('szScore', '3:6 4:6'); await setIn('szDur', '2');
    T(tag('比分当场显示输赢'), await pg.evaluate(() => document.getElementById('szRes').textContent === '输'));
    S.postFail = 'invalid'; await tap('[data-a="szSave"]'); await until(() => S.posts.length === 1, 20); await pg.waitForTimeout(300);
    T(tag('保存失败：表单还开着，内容还在'), await pg.evaluate(() => !!document.querySelector('.sz-sh') && document.getElementById('szPlace').value === 'Kooyong'));
    S.postFail = null; await tap('[data-a="szSave"]'); await until(() => S.posts.length === 2, 20); await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20);
    const p1 = S.posts[1];
    T(tag('POST /api/growth：打球的字段与笔记（kind / skill / body，空分项是 null）'), p1.played_on === today && p1.kind === 'play' && p1.fmt === 'double' && p1.place === 'Kooyong' && JSON.stringify(p1.opponents) === '["Emma"]' && JSON.stringify(p1.partners) === '["Ken"]' && p1.dur_h === 2 && p1.score === '3:6 4:6'
      && JSON.stringify(p1.notes) === JSON.stringify([{ kind: 'fix', skill: 'forehand', body: '正手引拍早一点' }, { kind: 'idea', skill: null, body: '击球点在身前' }]) && !('coach' in p1), p1);
    T(tag('清空内存 → 重读 → 还在（新的在上）'), (await reread()).join('|') === 'Kooyong|Royal Park', await ents());
    // —— 记录详情：改笔记（带 id，按 id 合并）
    await tap(`.sz-ent[data-id="${id(1)}"]`); await pg.waitForTimeout(250);
    T(tag('详情：同一张表，笔记三条带出来（认不出的类别按小领悟、分项空）'), JSON.stringify(await lines()) === JSON.stringify(['反手斜线连着打穿两次 小进步 · 反手', '抛球总是偏后 想改进 · 发球', '认不出的类别 小领悟']), await lines());
    await tap('.sz-sh [data-zn="2"]'); await tap('.sz-sh [data-zx="2"]'); await tap('[data-a="szSave"]'); await until(() => S.posts.length === 3, 20);
    T(tag('详情改完：POST 带记录 id，留下的笔记带原 id'), S.posts[2].id === id(1) && JSON.stringify(S.posts[2].notes.map(n => n.id)) === JSON.stringify([id(2), id(3)]), S.posts[2]);
    // —— 教练课：要点一行一条（最多 5 条，都是小领悟）
    await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20); await tap('[data-a="szNew"]'); await pg.waitForTimeout(250); await tap('[data-zt="lesson"]');
    await setIn('szCoach', 'Tim'); await setIn('szFee', '90'); await pg.evaluate(() => { document.getElementById('szPts').value = '拍面要稳\n\n先转肩' }); await tap('[data-a="szSave"]'); await until(() => S.posts.length === 4, 20);
    const p3 = S.posts[3];
    T(tag('教练课 POST：coach / lesson_kind / fee，要点两条小领悟，没有比分对手'), p3.kind === 'lesson' && p3.coach === 'Tim' && p3.lesson_kind === 'private' && p3.fee === 90 && !('fmt' in p3) && p3.opponents.length === 0 && JSON.stringify(p3.notes) === JSON.stringify([{ kind: 'idea', skill: null, body: '拍面要稳' }, { kind: 'idea', skill: null, body: '先转肩' }]), p3);
    // —— 删除：要再点一次
    await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20); await tap(`.sz-ent[data-id="${id(1)}"]`); await pg.waitForTimeout(250); await tap('[data-a="szDel"]');
    T(tag('删除先变确认，不发请求'), S.dels.length === 0 && await pg.evaluate(() => /再点一次/.test(document.querySelector('.sz-del').textContent)));
    await tap('.sz-del'); await until(() => S.dels.length === 1, 20);
    T(tag('DELETE /api/growth/:id → 重读后没了'), S.dels[0] === id(1) && !(await reread()).includes('Royal Park'), await ents());
    // —— 复核 b：教练课删掉中间一行要点，留下的按正文认回原 id（不按行号错位）
    const ls = S.logs.find(l => l.kind === 'lesson'); await openPage(); await tap(`.sz-ent[data-id="${ls.id}"]`); await pg.waitForTimeout(250);
    await pg.evaluate(() => { document.getElementById('szPts').value = '先转肩' }); await tap('[data-a="szSave"]'); await until(() => S.posts.length === 5, 20);
    T(tag('教练课改要点：删第一行，留下的「先转肩」带它自己的 id'), JSON.stringify(S.posts[4].notes) === JSON.stringify([{ id: ls.notes[1].id, kind: 'idea', skill: null, body: '先转肩' }]), [S.posts[4].notes, ls.notes]);
    // —— 顶部卡 · 打完没写（ADR 0025 D7）：我参加、已结束、7 天内、没记、没先不写的最近一场；一次一张
    await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20);
    const now = await pg.evaluate(() => Date.now());   // 页面时钟（测试里固定，不用本机时间）
    const G = (n, daysAgo, x = {}) => ({ id: id(900 + n), share_code: 'G' + n, starts_at: new Date(now - daysAgo * 864e5 - 3 * 36e5).toISOString(), duration_min: 90, venue_id: VENUES[0].id, game_type: 'doubles', capacity: 4, host_id: ME, status: 'open', utr_min: 4, utr_max: 5, ...x });
    S.games = [G(1, 1), G(2, 2), G(3, 2, { status: 'cancelled' }), G(4, 9)];
    S.parts = S.games.flatMap(g => [{ game_id: g.id, user_id: ME, role: 'host', status: 'approved' }, { game_id: g.id, user_id: KEN, role: 'player', status: 'approved' }]);
    await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300); await openPage();
    const card = () => pg.evaluate(() => { const c = document.querySelector('.sz-cd'); return c ? c.dataset.card + '|' + c.innerText.replace(/\s+/g, ' ') : '' });
    T(tag('打完没写：出最近一场，一行带形式、球场、球友'), /^pending\|.*双打 · Test Tennis Club · Ken/.test(await card()) && await pg.evaluate(() => document.querySelectorAll('.sz-cd').length === 1), await card());
    await tap('[data-a="szPenSkip"]'); await until(() => S.skipPosts.length === 1, 20);
    T(tag('先不写：POST /api/growth/skip，卡里回一句'), S.skipPosts[0].game_id === id(901) && /好，这场先放着/.test(await card()), await card());
    T(tag('先不写：收起后换下一场（取消的、9 天前的不出）'), await until(async () => (await card()).startsWith('pending|') && await pg.evaluate(() => document.querySelector('.sz-pm').textContent) !== '', 30)
      && await pg.evaluate(g => SZ.pg && SZ.pg.id === g, id(902)), await card());
    await pg.evaluate(() => { const ta = document.querySelector('.sz-cd .sz-ci'); ta.focus(); ta.value = '正手稳了'; ta.dispatchEvent(new Event('input', { bubbles: true })) });
    await tap('[data-a="szPenMeta"]'); await pg.waitForTimeout(250);
    T(tag('点开补全：写一条带上球局的日期、双打、球场、球友和卡里写的笔记，不出场景切换'), await pg.evaluate(() => !document.querySelector('.sz-sh .sz-sc') && document.querySelector('[data-zg="fmt"] .on').dataset.zc === 'double' && document.getElementById('szPlace').value === 'Test Tennis Club' && document.getElementById('szOpp').value === 'Ken') && JSON.stringify(await lines()) === JSON.stringify(['正手稳了 小进步 · 正手']), await lines());
    await shut(); await pg.waitForTimeout(200); await tap('[data-a="szPenSave"]'); await until(() => S.posts.length === 6, 20);
    const p6 = S.posts[5];
    T(tag('卡里记下：POST 带 game_id、日期、形式、球场、球友、时长与笔记'), p6.game_id === id(902) && p6.kind === 'play' && p6.fmt === 'double' && p6.place === 'Test Tennis Club' && JSON.stringify(p6.opponents) === '["Ken"]' && p6.dur_h === 1.5 && JSON.stringify(p6.notes) === JSON.stringify([{ kind: 'good', skill: 'forehand', body: '正手稳了' }]), p6);
    T(tag('记下后卡里回一句再收起，记录里有这一场'), /记下了。.*1 条/.test(await card()) && await until(async () => (await card()) === '', 30) && (await ents()).includes('Test Tennis Club'), [await card(), await ents()]);
    T(tag('清空内存 → 重读：记下的这场在、先不写的那场和记下的都不再出卡'), (await reread()).includes('Test Tennis Club') && (await card()) === '' && S.skips.includes(id(901)), [await ents(), await card()]);
    // —— 退出登录：清掉
    await pg.evaluate(() => { sbaLogout(); render() }); await pg.waitForTimeout(400);
    T(tag('退出登录：手帐数据清空、入口不在'), await pg.evaluate(W => GROWTH.logs.length === 0 && !GROWTH.ok && !SZ.open && SZ.yr === null && !SZ.nb.card && (W ? !document.querySelector('#tabs [data-tab="growth"]') : true), W));
    T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`growth: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
