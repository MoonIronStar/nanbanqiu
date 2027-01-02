// 我的网球手帐（#992 P1b-2，ADR 0025 D2 / D7 / D9）：真实模式（nanbanqiu.app + 假 Supabase + 有状态的假 /api/growth），两端点真实按钮走入口清单：
//   入口（PWA「我的」一行 / Web 顶栏「手帐」）· 写一条（打球：书写区回车成条、组字中回车不成条、类别沿用、自动标分项；教练课：要点一行一条）
//   · 记录详情改笔记（带 id 按 id 合并）· 删除（要再次点击确认）—— 每次断言请求内容、页面（DOM）和「清空内存 → 重读 → 还在」；
//   · 成长页签（P1c）：蛛网图 + 自评（POST /api/growth/assess）、六项笔记、单项页筛选与体会、「写一条笔记」预选该项；
//   · 足迹（P1d）：球友时间线、球场条形、一些日子、年度回顾（全屏一屏一帧）；
//   · 回访卡（P1c）：21–120 天的想改进轮着问（最多 3 条），记下 = POST /api/growth/insight（带 Idempotency-Key），跳过 / 下次再说 = POST /api/growth/ask-later；
//   认不出的枚举走兜底；第一次读失败：页面说没读到、不许写；保存失败：表单不关 + 有提示；开关关着：没有入口、不读接口；退出登录：清掉。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', KEN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const VENUES = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
// 全名超过 30 字的两个球场（#1260）：一个有短简称，一个简称一样长
VENUES.push({ ...VENUES[0], id: '22222222-2222-4222-8222-222222222222', name: 'Glendearg All Saints Malvern Tennis Club', short_name: 'Glendearg ASM TC' },
  { ...VENUES[0], id: '33333333-3333-4333-8333-333333333333', name: 'Somewhere Behind The Old Library Courts', short_name: null });
const id = n => `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const on of [true, false]) {
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'}${on ? '' : '（开关关）'} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    await pg.addInitScript(v => { try { localStorage.setItem('nbq_ff_growth', v); localStorage.setItem('nbq_ff_grwrite', '0') } catch (_) { } }, on ? '1' : '0');
    let seq = 100; const S = { me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: '2026-03-01T15:00:00.000Z', gender: null, club_ids: [], pact_accepted_at: new Date().toISOString() },
      logs: null, opened: true, opens: 0, imp: [], games: [], parts: [], skips: [], skipPosts: [], assess: [], assessPosts: [], today: null, ins: [], later: [], log: [], posts: [], dels: [], gets: 0, getFail: false, postFail: null, closed: {}, recaps: [] };
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null; const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (p !== '/api/events') S.log.push(m + ' ' + p);
      if (p === '/api/growth' && m === 'GET') { S.gets++; return S.getFail ? J(500, { error: 'server' }) : J(200, { logs: S.logs, assess: S.assess, skips: S.skips, opened: S.opened }) }
      if (p === '/api/growth/open' && m === 'POST') { S.opens++; if (S.openHold) await S.openHold; if (S.openFail) return J(500, { error: 'server' }); S.opened = true; S.logs = S.logs.concat(S.imp); return J(200, { first: true, added: S.imp.length }) }
      if (p === '/api/growth' && m === 'POST') { S.posts.push(body); if (S.postFail) return J(422, { error: S.postFail, detail: 'place' });
        const old = body.id && S.logs.find(l => l.id === body.id), lg = { ...(old || {}), ...body, id: body.id || id(++seq), auto: false, game_id: body.game_id || (old && old.game_id) || null, venue_id: null,
          notes: body.notes.map((n, i) => ({ ...(old && old.notes.find(x => x.id === n.id) || { insights: [], asked_on: null }), ...n, id: n.id || id(++seq), pos: i + 1 })) };
        S.logs = S.logs.filter(l => l.id !== lg.id).concat([lg]); return J(200, { log: lg }) }
      if (p === '/api/growth/assess' && m === 'POST') { S.assessPosts.push(body); const row = { assessed_on: S.today, ...body }; S.assess = S.assess.filter(a => a.assessed_on !== S.today).concat([row]); return J(200, { assess: row }) }
      const fixNote = nid => S.logs.flatMap(l => l.notes).find(n => n.id === nid);
      if (p === '/api/growth/insight' && m === 'POST') { S.ins.push({ ...body, idem: r.request().headers()['idempotency-key'] }); const n = fixNote(body.note_id); n.asked_on = S.today; n.insights = (n.insights || []).concat([{ id: id(++seq), said_on: S.today, body: body.body }]); return J(200, { insights: n.insights }) }
      if (p === '/api/growth/ask-later' && m === 'POST') { S.later.push(body); fixNote(body.note_id).asked_on = S.today; return J(200, { asked_on: S.today }) }
      const rcm = p.match(/^\/api\/games\/([^/]+)\/recap$/); if (rcm && m === 'PUT') { S.recaps.push({ g: rcm[1], ...body }); if (body.done) S.closed[rcm[1]] = new Date().toISOString(); return J(200, { ok: true }) }
      if (p === '/api/me/after' && m === 'GET') return J(200, { prefs: [], feels: Object.entries(S.closed).map(([g, c]) => ({ game_id: g, feel: null, closed_at: c })), impressions: [], noshows: [], appeals: [] });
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
    const ents = () => pg.evaluate(() => [...document.querySelectorAll('.sz-ent')].map(e => e.querySelector('.sz-eb strong').textContent));
    const enter = (txt, ime) => pg.evaluate(([t, ime]) => { const ta = document.querySelector('.sz-sh .sz-ci'); ta.focus(); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: !!ime, keyCode: ime ? 229 : 13 })) }, [txt, ime]);
    const lines = () => pg.evaluate(() => [...document.querySelectorAll('.sz-sh .sz-nl')].map(e => e.innerText.replace(/\s+/g, ' ')));
    const shut = () => pg.evaluate(() => { try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } });
    const openPage = async () => { await shut(); if (W) await tap('#tabs [data-tab="growth"]'); else { await pg.evaluate(() => go('me')); await pg.settle(200); await tap('[data-a="szGo"]') } await pg.settle(250) };
    const reread = async () => { await pg.evaluate(async () => { GROWTH = { ok: false, logs: [], assess: [], skips: [] }; await nbqRefresh() }); await pg.settle(300); await openPage(); return ents() };
    // 赛后卡片（ADR 0025 D10）：详情行 = rcEntryHTML 画进页面再点；弹层开着 = #sheet.show / #mbg.show
    const row = g => pg.evaluate(g => { const o = document.getElementById('rowT'); if (o) o.remove(); const d = document.createElement('div'); d.id = 'rowT'; d.innerHTML = rcEntryHTML(V(GAMES.find(x => x.id === g))); document.body.appendChild(d); return d.innerText.replace(/\s+/g, ' ').trim() }, g);
    const layer = () => pg.evaluate(() => { const l = document.querySelector('#sheet.show,#mbg.show'); return l ? (l.querySelector('.rc2') ? 'rc2|' : l.querySelector('.rc') ? 'rc|' : '?|') + (l.querySelector('.rc2,.rc') || l).innerText.replace(/\s+/g, ' ').trim() : '' });
    const done = async g => { const n = S.recaps.length; await pg.evaluate(g => rcOpen(g), g); await pg.settle(250); await tap('.rc [data-rc="done"]'); await until(() => S.recaps.length > n, 20); await pg.settle(400) };
    const login = async () => { await pg.evaluate(() => { openAuth(null) }); await pg.waitForTimeout(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForTimeout(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456');
      T(tag('登录成功'), await until(() => pg.evaluate(() => typeof ME !== 'undefined' && !!ME && ME.name === 'Sam'), 50)); await pg.waitForTimeout(300) };

    await pg.goto('https://nanbanqiu.app/'); await pg.settle(600);
    const today = await pg.evaluate(() => szToday()), d3 = new Date(Date.parse(today) - 3 * 864e5).toISOString().slice(0, 10); S.today = today;
    const lv2 = { serve: 2, forehand: 2, backhand: 2, volley: 2, footwork: 2, mental: 2 }; S.assess = [{ assessed_on: new Date(Date.parse(today) - 200 * 864e5).toISOString().slice(0, 10), ...lv2, mental: null }];
    S.logs = [{ id: id(1), game_id: null, played_on: d3, kind: 'play', fmt: 'double', venue_id: null, place: 'Royal Park', partners: ['Ken'], opponents: ['Emma', 'Leo'], score: '6:4 3:6 10:8', coach: null, lesson_kind: null, fee: null, dur_h: 1.5,
      notes: [{ id: id(2), pos: 1, kind: 'good', skill: 'backhand', body: '反手斜线连着打穿两次', asked_on: null, insights: [] }, { id: id(3), pos: 2, kind: 'fix', skill: 'serve', body: '抛球总是偏后', asked_on: null, insights: [] }, { id: id(4), pos: 3, kind: 'weird', skill: 'nope', body: '认不出的类别', asked_on: null, insights: [] }] }];
    S.getFail = on; await login();   // 开着时先让第一次读失败
    if (!on) {
      // D10 ⑤ 开关关：详情行、「好了」照旧（关卡、不出第二步）
      const n0 = await pg.evaluate(() => Date.now()), g0 = { id: id(905), share_code: 'G5', starts_at: new Date(n0 - 3 * 36e5).toISOString(), duration_min: 90, venue_id: VENUES[0].id, game_type: 'doubles', capacity: 4, host_id: ME, status: 'open', utr_min: 4, utr_max: 5 };
      S.games = [g0]; S.parts = [{ game_id: g0.id, user_id: ME, role: 'host', status: 'approved' }, { game_id: g0.id, user_id: KEN, role: 'player', status: 'approved' }]; await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300);
      const r0 = await row(g0.id); await done(g0.id);
      T(tag('D10 开关关：详情行与「好了」照旧（关卡、无第二步），行变「你的赛后记录」'), /^第 \d+ 场打完啦 顺手记一下 · 打完 7 天内可填$/.test(r0) && (await layer()) === '' && !(await pg.evaluate(() => !!document.querySelector('.rc2'))) && (await row(g0.id)) === '你的赛后记录 已保存 · 7 天内可以修改', [r0, await layer(), await row(g0.id)]);
      T(tag('不读 /api/growth'), S.gets === 0, S.log);
      T(tag('没有入口'), await pg.evaluate(W => W ? !document.querySelector('#tabs [data-tab="growth"]') : (go('me'), !document.querySelector('[data-a="szGo"]')), W));
      T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close(); continue }
    // —— 第一次读失败：页面说没读到，写一条被挡（不发请求）
    await openPage();
    T(tag('第一次读失败：页面「手帐还没读到」'), await pg.evaluate(() => /手帐还没读到/.test((document.querySelector('.sz') || {}).textContent || '')));
    S.getFail = false; await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300); await openPage();
    T(tag('读到后：记录列表画出那一场（Royal Park），副行带比分输赢与搭档'), await until(async () => (await ents()).join('|') === 'Royal Park') && await pg.evaluate(() => /双打 · 6:4 3:6 10:8 赢 · 和 Ken 搭档 · 1.5 小时/.test(document.querySelector('.sz-m').textContent)), await ents());
    T(tag('列表：第一条非想改进笔记 +「想改进：…」+「还有 1 条」'), await pg.evaluate(() => { const e = document.querySelector('.sz-ent'); return /反手斜线/.test(e.querySelector('.sz-nq').textContent) && /想改进：抛球总是偏后/.test(e.querySelector('q').textContent) && /还有 1 条/.test(e.textContent) }));
    T(tag('封面：1 场 · 3 位球友 · 1 处球场；问候不带数字'), await pg.evaluate(() => document.querySelector('.sz-big b').textContent === '1' && /3位/.test(document.querySelector('.sz-facts').textContent.replace(/\s/g, '')) && !/\d/.test(document.querySelector('.sz-hi').textContent)));
    // 封面收起 / 展开（P2a）：点一下 → 页面带 sz-min、一行摘要「N 场 · N 小时」、状态记本机；再点还原；重画后保持
    await tap('[data-a="szCv"]');
    T(tag('封面收起：sz-min + 摘要一行 + 记在本机'), await pg.evaluate(() => !!document.querySelector('.sz.sz-min') && /1\s*场 · \d+ 小时/.test(document.querySelector('.sz-mini').textContent) && localStorage.getItem('nbq_sz_cover') === 'min' && document.querySelector('.sz-cvt').getAttribute('aria-expanded') === 'false'));
    await pg.evaluate(() => szPaint(1));
    T(tag('封面收起：重画后仍是收起'), await pg.evaluate(() => !!document.querySelector('.sz.sz-min')));
    await tap('[data-a="szCv"]');
    T(tag('封面展开：还原、清掉本机记录'), await pg.evaluate(() => !document.querySelector('.sz.sz-min') && localStorage.getItem('nbq_sz_cover') !== 'min'));
    // —— 写一条（打球）：回车成条、组字中回车不成条、类别沿用、自动标分项
    await tap('[data-a="szNew"]'); await pg.waitForTimeout(250);
    T(tag('写一条：默认打球；形式带上次的双打；场地带上次的'), await pg.evaluate(() => document.querySelector('[data-zt="play"]').classList.contains('on') && document.querySelector('[data-zg="fmt"] .on').dataset.zc === 'double' && document.getElementById('szPlace').value === 'Royal Park'));
    T(tag('书写区输入框 16px（iOS 不放大）'), W || await pg.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.sz-sh .sz-ci')).fontSize) >= 16));
    // #1223 第 1 步：笔记框回车是另起一条，键帽不能写「完成」；占位文字不带「名字」
    T(tag('#1223 笔记框键帽是回车（enterkeyhint=enter），不是「完成」'), await pg.evaluate(() => document.querySelector('.sz-sh .sz-ci').getAttribute('enterkeyhint') === 'enter'));
    const ph = await pg.evaluate(() => { const d = document.createElement('div'); d.innerHTML = szMetaRows('play', {}) + szMetaRows('lesson', {}); return ['szPartner', 'szOpp', 'szCoach'].map(i => d.querySelector('#' + i).placeholder) });
    T(tag('#1223 搭档 / 对手 / 教练的占位不带「名字」，仍说明怎么填'), ph.every(x => x && !x.includes('名字')) && /\//.test(ph[0]) && /\//.test(ph[1]), ph);
    await enter('正手引拍早一点', true);
    T(tag('组字中回车：不成条，字还在'), (await lines()).length === 0 && await pg.evaluate(() => document.querySelector('.sz-sh .sz-ci').value === '正手引拍早一点'));
    await pg.waitForTimeout(450); await enter('正手引拍早一点'); await tap('.sz-sh [data-zk="idea"]'); await enter('击球点在身前');
    T(tag('回车成条：自动标「正手」；换成小领悟后下一条沿用小领悟'), JSON.stringify(await lines()) === JSON.stringify(['正手引拍早一点 小进步 · 正手', '击球点在身前 小领悟']), await lines());
    await tap('.sz-sh [data-zn="0"]'); await tap('.sz-sh [data-zk="fix"]'); await tap('.sz-sh [data-zn="0"]');
    T(tag('点一条可改类：第一条改成想改进'), (await lines())[0] === '正手引拍早一点 想改进 · 正手', await lines());
    await setIn('szPlace', 'Kooyong'); await setIn('szOpp', 'Emma'); await setIn('szScore', '3:6 4:6'); await setIn('szDur', '2');
    T(tag('比分当场显示输赢'), await pg.evaluate(() => document.getElementById('szRes').textContent === '输'));
    S.postFail = 'invalid'; await tap('[data-a="szSave"]'); // 等页面处理完这次失败（提示出来 + 写入锁放开），否则下一次点「记下」会被丢掉
    await until(() => pg.evaluate(() => document.getElementById('toast').textContent === apiErrText('invalid') && !NBQ_BUSY.has('growth')), 20);
    T(tag('保存失败：表单还开着，内容还在'), await pg.evaluate(() => !!document.querySelector('.sz-sh') && document.getElementById('szPlace').value === 'Kooyong'));
    S.postFail = null; await tap('[data-a="szSave"]'); await until(() => S.posts.length === 2, 20); await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20);
    const p1 = S.posts[1];
    T(tag('POST /api/growth：打球的字段与笔记（kind / skill / body，空分项是 null）'), p1.played_on === today && p1.kind === 'play' && p1.fmt === 'double' && p1.place === 'Kooyong' && JSON.stringify(p1.opponents) === '["Emma"]' && JSON.stringify(p1.partners) === '["Ken"]' && p1.dur_h === 2 && p1.score === '3:6 4:6'
      && JSON.stringify(p1.notes) === JSON.stringify([{ kind: 'fix', skill: 'forehand', body: '正手引拍早一点' }, { kind: 'idea', skill: null, body: '击球点在身前' }]) && !('coach' in p1), p1);
    T(tag('清空内存 → 重读 → 还在（新的在上）'), (await reread()).join('|') === 'Kooyong|Royal Park', await ents());
    // —— 名字用「/」分隔（12-10 所有者定）：带空格的名字不拆；全角／、顿号、逗号同样认；回填用「 / 」；常用球友一点带入
    { const n0 = S.posts.length, keep = S.logs.slice(), val = i => pg.evaluate(i => document.getElementById(i).value, i), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const save = async () => { const n = S.posts.length; await tap('[data-a="szSave"]'); await until(() => S.posts.length === n + 1, 20); await until(() => pg.evaluate(() => !document.querySelector('.sz-sh') && !NBQ_BUSY.has('growth')), 20); return S.posts[n] };
      await openPage(); await tap('[data-a="szNew"]'); await pg.waitForTimeout(250); await tap('.sz-sh [data-zc="double"]');
      await setIn('szPartner', 'Mary Jane'); await setIn('szOpp', 'John Smith／Amy Lee、小王，小李,Bo/ Al ');
      const a = await save(), opp = ['John Smith', 'Amy Lee', '小王', '小李', 'Bo', 'Al'];
      T(tag('名字按 / ／ 、 逗号分隔，空格留在名字里'), same(a.partners, ['Mary Jane']) && same(a.opponents, opp), [a.partners, a.opponents]);
      const aid = S.logs[S.logs.length - 1].id; await openPage(); await tap(`.sz-ent[data-id="${aid}"]`); await pg.waitForTimeout(250);
      T(tag('编辑时用「 / 」回填'), await val('szOpp') === opp.join(' / ') && await val('szPartner') === 'Mary Jane', await val('szOpp'));
      const c = await save(); T(tag('编辑后再保存：个数和内容不变'), same(c.partners, ['Mary Jane']) && same(c.opponents, opp), [c.partners, c.opponents]);
      await openPage(); await tap('[data-a="szNew"]'); await pg.waitForTimeout(250); await setIn('szOpp', '');
      const chips = await pg.evaluate(() => [...document.querySelectorAll('.sz-sh [data-zf]')].map(e => e.dataset.zf)), two = [chips.find(x => x.includes(' ')), chips.find(x => !x.includes(' '))];
      for (const x of [two[0], two[1], two[0]]) await tap(`.sz-sh [data-zf="${x}"]`);
      T(tag('点两位常用球友（含带空格的）：两个人，重复点不加'), !!two[0] && !!two[1] && await val('szOpp') === two.join(' / '), [chips, await val('szOpp')]);
      await shut(); S.posts.length = n0; S.logs = keep; await reread(); }
    // —— 超限 / 认不出的内容不静默丢（#992 PR-2）：说是哪一项、表单不关、不发请求；改对后全部存下
    { const n0 = S.posts.length, keep = S.logs.slice(), toast = () => pg.evaluate(() => document.getElementById('toast').textContent), val = i => pg.evaluate(i => document.getElementById(i).value, i);
      const fresh = async t => { await openPage(); await pg.evaluate(() => { SZ.last = 'play' }); await tap('[data-a="szNew"]'); await pg.waitForTimeout(250); if (t) await tap(`[data-zt="${t}"]`) };
      const stopped = async (name, fid, v, re) => { await setIn(fid, v); await pg.evaluate(() => { document.getElementById('toast').textContent = '' }); await tap('[data-a="szSave"]'); await pg.waitForTimeout(250);
        T(tag(name), S.posts.length === n0 && re.test(await toast()) && await val(fid) === v, [await toast(), S.posts.length - n0]); await setIn(fid, '') };
      await fresh(); await tap('.sz-sh [data-zc="double"]');
      await stopped('7 个对手：提示上限，不发请求', 'szOpp', 'a/b/c/d/e/f/g', /对手最多 6 位/);
      await stopped('4 个搭档：提示上限', 'szPartner', 'a/b/c/d', /搭档最多 3 位/);
      await stopped('名字超 12 字：指出是哪个名字', 'szOpp', 'Christopher Lee', /Christopher Lee.*12/);
      await stopped('时长 90：提示填小时', 'szDur', '90', /时长/);
      await stopped('时长 1:30：认不出', 'szDur', '1:30', /时长/);
      await pg.evaluate(() => { SZ.nb.sheet.L = Array.from({ length: 21 }, (_, i) => ({ kind: 'good', skill: null, body: '第' + i })) }); await tap('[data-a="szSave"]'); await pg.waitForTimeout(250);
      T(tag('第 21 条笔记：提示上限，不发请求'), S.posts.length === n0 && /笔记最多 20 条/.test(await toast()), await toast()); await shut();
      await fresh('lesson');
      await stopped('费用 $80：提示只填数字', 'szFee', '$80', /费用/);
      await stopped('一条要点超 300 字：提示', 'szPts', 'x'.repeat(301), /300/);
      await stopped('21 行要点：提示上限', 'szPts', Array.from({ length: 21 }, (_, i) => 'p' + i).join('\n'), /要点最多 20 条/);
      await setIn('szPts', 'a\nb\nc\nd\ne\nf'); await setIn('szFee', '８０'); await tap('[data-a="szSave"]'); await until(() => S.posts.length === n0 + 1, 20);
      const p = S.posts[n0] || {}; T(tag('6 行要点全部存下；全角数字认得'), !!p.notes && p.notes.length === 6 && p.fee === 80, p);
      await shut(); S.posts.length = n0; S.logs = keep; await reread(); }
    // —— 服务器会拒的内容先在手机上拦（#992 PR-4）：说是哪一项和原因，不发请求，内容还在
    { const n0 = S.posts.length, toast = () => pg.evaluate(() => document.getElementById('toast').textContent), val = i => pg.evaluate(i => document.getElementById(i).value, i);
      const clear = () => pg.evaluate(() => { document.getElementById('toast').textContent = '' });
      for (const [name, fid, v, who] of [['手机号', 'szPlace', '打给 0412345678', '场地'], ['@', 'szOpp', 'a@b', '对手'], ['网址', 'szScore', 'www.x.com', '比分']]) {
        await openPage(); await pg.evaluate(() => { SZ.last = 'play'; SZ.nd = {} });   /* 关掉的弹层会留草稿（#992 PR-3），每项从空表开始 */ await tap('[data-a="szNew"]'); await pg.waitForTimeout(250);
        await setIn(fid, v); await clear(); await tap('[data-a="szSave"]'); await pg.waitForTimeout(250);
        T(tag(`${name}：提示「${who}」和原因，不发请求，内容还在`), S.posts.length === n0 && (await toast()).startsWith(who) && /网址、@/.test(await toast()) && await val(fid) === v, [await toast(), S.posts.length - n0]); await shut() }
      await openPage(); await pg.evaluate(() => { SZ.nd = {} }); await tap('[data-a="szNew"]'); await pg.waitForTimeout(250); await clear();
      await pg.evaluate(() => { SZ.nb.sheet.L = [{ kind: 'good', skill: null, body: '加我 wx@abc' }] }); await tap('[data-a="szSave"]'); await pg.waitForTimeout(250);
      T(tag('笔记里带 @：提示「笔记」，不发请求'), S.posts.length === n0 && (await toast()).startsWith('笔记'), [await toast(), S.posts.length - n0]); await shut(); await pg.evaluate(() => { SZ.nb.sheet = szNbNew(); SZ.nd = {} }) }
    // —— 没写完的字不消失（#992 PR-3）：新记弹层关掉再开还在；记下成功后清掉
    { const n0 = S.posts.length, keep = S.logs.slice(), val = q => pg.evaluate(q => { const e = document.querySelector(q); return e ? e.value : null }, q);
      const fresh = async () => { await openPage(); await pg.evaluate(() => { SZ.last = 'play' }); await tap('[data-a="szNew"]'); await pg.waitForTimeout(250) };
      await fresh(); await setIn('szPlace', '半路场地'); await setIn('szScore', '6:1'); await tap('.sz-sh [data-zc="double"]');
      await pg.evaluate(() => { const t = document.querySelector('.sz-sh .sz-ci'); t.value = '还没回车的一句'; t.dispatchEvent(new Event('input', { bubbles: true })) });
      await tap('.sz-sh [data-zt="lesson"]'); await setIn('szCoach', '半个教练'); await fresh();
      T(tag('关掉再开：停在上次的场景，字还在'), await val('.sz-sh #szCoach') === '半个教练', await val('.sz-sh #szCoach'));
      await tap('.sz-sh [data-zt="play"]');
      T(tag('切回打球：场地、比分、没回车的那句、双打都在'), await val('.sz-sh #szPlace') === '半路场地' && await val('.sz-sh #szScore') === '6:1' && await val('.sz-sh .sz-ci') === '还没回车的一句' && await pg.evaluate(() => document.querySelector('.sz-sh [data-zg="fmt"] .on').dataset.zc === 'double'), [await val('.sz-sh #szPlace'), await val('.sz-sh .sz-ci')]);
      await tap('[data-a="szSave"]'); await until(() => S.posts.length === n0 + 1, 20); await until(() => pg.evaluate(() => !NBQ_BUSY.has('growth')), 20);
      const p = S.posts[n0] || {}; T(tag('恢复的草稿记下：内容进请求'), p.place === '半路场地' && p.score === '6:1' && (p.notes || []).some(n => n.body === '还没回车的一句'), p);
      await fresh(); T(tag('记下成功后再开是空表'), await val('.sz-sh #szScore') === '' && await val('.sz-sh .sz-ci') === '');
      await setIn('szScore', '2:6'); await pg.evaluate(() => nbqGrowthIn(null, false)); await reread(); await fresh();
      T(tag('换账号 / 退出后草稿清掉'), await val('.sz-sh #szScore') === '', await val('.sz-sh #szScore'));
      await shut(); S.posts.length = n0; S.logs = keep; await reread(); }
    // —— 记录详情：改笔记（带 id，按 id 合并）
    await tap(`.sz-ent[data-id="${id(1)}"]`); await pg.waitForTimeout(250);
    T(tag('详情：同一张表，笔记三条带出来（认不出的类别按小领悟、分项空）'), JSON.stringify(await lines()) === JSON.stringify(['反手斜线连着打穿两次 小进步 · 反手', '抛球总是偏后 想改进 · 发球', '认不出的类别 小领悟']), await lines());
    await tap('.sz-sh [data-zn="2"]'); await tap('.sz-sh [data-zx="2"]'); await tap('[data-a="szSave"]'); await until(() => S.posts.length === 3, 20);
    T(tag('详情改完：POST 带记录 id，留下的笔记带原 id'), S.posts[2].id === id(1) && JSON.stringify(S.posts[2].notes.map(n => n.id)) === JSON.stringify([id(2), id(3)]), S.posts[2]);
    // —— 教练课：要点一行一条（和笔记一样最多 20 条，都是小领悟）
    await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20); await tap('[data-a="szNew"]'); await pg.waitForTimeout(250); await tap('[data-zt="lesson"]');
    await setIn('szCoach', 'Tim'); await setIn('szFee', '90'); await pg.evaluate(() => { document.getElementById('szPts').value = '拍面要稳\n\n先转肩' }); await tap('[data-a="szSave"]'); await until(() => S.posts.length === 4, 20);
    const p3 = S.posts[3];
    T(tag('教练课 POST：coach / lesson_kind / fee，要点两条小领悟，没有比分对手'), p3.kind === 'lesson' && p3.coach === 'Tim' && p3.lesson_kind === 'private' && p3.fee === 90 && !('fmt' in p3) && p3.opponents.length === 0 && JSON.stringify(p3.notes) === JSON.stringify([{ kind: 'idea', skill: null, body: '拍面要稳' }, { kind: 'idea', skill: null, body: '先转肩' }]), p3);
    // —— 删除：要再次点击确认
    await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20); await tap(`.sz-ent[data-id="${id(1)}"]`); await pg.waitForTimeout(250); await tap('[data-a="szDel"]');
    T(tag('删除先变确认，不发请求'), S.dels.length === 0 && await pg.evaluate(() => /再次点击确认/.test(document.querySelector('.sz-del').textContent)));
    await tap('.sz-del'); await until(() => S.dels.length === 1, 20); await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20);
    T(tag('DELETE /api/growth/:id → 重读后没了'), S.dels[0] === id(1) && !(await reread()).includes('Royal Park'), await ents());
    // —— 复核 b：教练课删掉中间一行要点，留下的按正文认回原 id（不按行号错位）
    const ls = S.logs.find(l => l.kind === 'lesson'); await openPage(); await tap(`.sz-ent[data-id="${ls.id}"]`); await pg.waitForTimeout(250);
    T(tag('P2c 教练课详情：副行摘要 + 每条要点一行（带 ×）+ 场次信息折叠、字段仍在'), await pg.evaluate(() => !!document.querySelector('.sz-sh .sz-sub') && document.querySelectorAll('.sz-sh .sz-nt').length === 2 && !!document.querySelector('.sz-sh details.sz-dt:not([open]) #szCoach')));
    await tap('.sz-sh [data-zdn="0"]'); T(tag('P2c 点 × 删掉第一条要点'), await pg.evaluate(() => document.querySelectorAll('.sz-sh .sz-nt').length === 1)); await tap('[data-a="szSave"]'); await until(() => S.posts.length === 5, 20);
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
    // 昵称里的分隔符换成空格：原样带进「对手」框的话，保存时 szNames 会把一个人拆成两个（#1271，口径同 20261211_growth_open_v3）
    const nm = [['Li,Ming', 'Li Ming'], ['a/b', 'a b'], ['王、李', '王 李'], ['x ／， y', 'x y'], ['/Zed/', 'Zed'], ['abcdefghij,klm', 'abcdefghij k'], ['abcdefghijk,lm', 'abcdefghijk'], ['///', null]];
    const got = await pg.evaluate(([k, g, ns]) => { const u = U(k), old = u.name, r = ns.map(n => { u.name = n; const w = szMyGames().find(x => x.id === g).who; return [w, szNames(szNamesIn(w))] }); u.name = old; return r }, [KEN, id(901), nm.map(c => c[0])]);
    nm.forEach(([n, w], i) => T(tag(`昵称「${n}」带进对手是一个人（存一遍不拆开）`), JSON.stringify(got[i]) === JSON.stringify([w ? [w] : [], w ? [w] : []]), got[i]));
    await tap('[data-a="szPenSkip"]'); await until(async () => /好，这场先放着/.test(await card()), 20);
    T(tag('先不写：POST /api/growth/skip，卡里回一句'), S.skipPosts[0].game_id === id(901) && /好，这场先放着/.test(await card()), await card());
    T(tag('先不写：收起后换下一场（取消的、9 天前的不出）'), await until(async () => (await card()).startsWith('pending|') && await pg.evaluate(g => SZ.pg && SZ.pg.id === g, id(902)), 30), await card());
    T(tag('卡里「记下」没写字是灰的（idle），写了字变绿（V68 .fb1.idle）'), await pg.evaluate(() => { const b = document.querySelector('.sz-cd [data-a="szPenSave"]'), ta = document.querySelector('.sz-cd .sz-ci'), a = b.classList.contains('idle'); ta.value = '先写一点'; ta.dispatchEvent(new Event('input', { bubbles: true })); const c = b.classList.contains('idle'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); return a && !c && b.classList.contains('idle') }));
    const fc = await pg.evaluate(() => { const ta = document.querySelector('.sz-cd .sz-ci'); ta.blur(); const a = getComputedStyle(ta).borderBottomColor; ta.focus(); const s = getComputedStyle(ta), r = { o: s.outlineStyle, a, b: s.borderBottomColor }; ta.blur(); return r });
    T(tag('#1223 卡里笔记框聚焦：没有浏览器默认描边，下划线变色'), fc.o === 'none' && fc.a !== fc.b, fc);
    await pg.evaluate(() => { const ta = document.querySelector('.sz-cd .sz-ci'); ta.focus(); ta.value = '正手稳了'; ta.dispatchEvent(new Event('input', { bubbles: true })) });
    await pg.evaluate(() => document.activeElement.blur()); await tap('[data-a="szTab"][data-t="grow"]'); await tap('[data-a="szTab"][data-t="log"]'); await pg.waitForTimeout(200);
    T(tag('PR-3 顶部卡没回车的字：切页签再切回、后台重读后还在，「记下」仍是绿的'), await pg.evaluate(async () => { await nbqRefresh(); render(); const t = document.querySelector('.sz-cd .sz-ci'); return !!t && t.value === '正手稳了' && !document.querySelector('.sz-cd [data-a="szPenSave"]').classList.contains('idle') }));
    await tap('[data-a="szPenMeta"]'); await pg.waitForTimeout(250);
    T(tag('点开补全：写一条带上球局的日期、双打、球场、球友和卡里写的笔记，不出场景切换'), await pg.evaluate(() => !document.querySelector('.sz-sh .sz-sc') && document.querySelector('[data-zg="fmt"] .on').dataset.zc === 'double' && document.getElementById('szPlace').value === 'Test Tennis Club' && document.getElementById('szOpp').value === 'Ken') && JSON.stringify(await lines()) === JSON.stringify(['正手稳了 小进步 · 正手']), await lines());
    await shut(); await pg.waitForTimeout(200); await tap('[data-a="szPenSave"]'); await until(async () => /已记入网球手帐/.test(await card()), 20);
    const p6 = S.posts[5];
    T(tag('卡里记下：POST 带 game_id、日期、形式、球场、球友、时长与笔记'), p6.game_id === id(902) && p6.kind === 'play' && p6.fmt === 'double' && p6.place === 'Test Tennis Club' && JSON.stringify(p6.opponents) === '["Ken"]' && p6.dur_h === 1.5 && JSON.stringify(p6.notes) === JSON.stringify([{ kind: 'good', skill: 'forehand', body: '正手稳了' }]), p6);
    T(tag('记下后卡里只回「✓ 已记入网球手帐」再收起，记录里有这一场'), /^\|?.*✓ ?已记入网球手帐$/.test(await card()) && !/条|记录/.test(await card()) && await until(async () => (await card()) === '', 30) && (await ents()).includes('Test Tennis Club'), [await card(), await ents()]);
    T(tag('清空内存 → 重读：记下的这场在、先不写的那场和记下的都不再出卡'), (await reread()).includes('Test Tennis Club') && (await card()) === '' && S.skips.includes(id(901)), [await ents(), await card()]);
    // —— 赛后卡片第二步 + 详情行三态（ADR 0025 D10，P1e）：G5 / G6 今天刚打完、没记
    S.games.push(G(5, 0), G(6, 0)); S.parts.push(...[id(905), id(906)].flatMap(g => [{ game_id: g, user_id: ME, role: 'host', status: 'approved' }, { game_id: g, user_id: KEN, role: 'player', status: 'approved' }]));
    await pg.evaluate(() => nbqRefresh()); await pg.settle(300);
    S.getFail = true; await pg.evaluate(() => { GROWTH = { ...GROWTH, ok: false } }); await done(id(905)); S.getFail = false;
    T(tag('D10 手帐数据没读到：「好了」照旧关卡、不出第二步'), (await layer()) === '' && !!S.closed[id(905)], await layer());
    await pg.evaluate(() => nbqRefresh()); await pg.settle(300); await done(id(902)); const l2 = await layer(); await done(id(901));
    T(tag('D10 已记 / 已先不写的局：「好了」照旧关卡、不出第二步'), l2 === '' && (await layer()) === '', [l2, await layer()]);
    await done(id(906)); const s2 = await layer();
    T(tag('D10 「好了」后同卡翻到第二步：✓ 反馈已保存 · 趁热复盘一下？· 理由句，无自动带入行、不自动聚焦'), /^rc2\|✓ ?反馈已保存 趁热复盘一下？ 今天悟到的，下次上场就用得上。/.test(s2) && !/Test Tennis Club|Ken|双打|小时/.test(s2) && await pg.evaluate(() => !document.activeElement.matches('.rc2 .sz-ci')), s2);
    const ent2 = (t, ime) => pg.evaluate(([t, ime]) => { const ta = document.querySelector('.rc2 .sz-ci'); ta.focus(); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: !!ime, keyCode: ime ? 229 : 13 })) }, [t, ime]);
    await ent2('网前', true); const ime2 = await pg.evaluate(() => document.querySelectorAll('.rc2 .sz-nl').length); await ent2('网前站远一点');
    T(tag('D10 第二步书写区：组字中回车不成条，回车成一条（沿用 D9）'), ime2 === 0 && await pg.evaluate(() => document.querySelectorAll('.rc2 .sz-nl').length === 1), ime2);
    const o2 = await pg.evaluate(() => { const ta = document.querySelector('.rc2 .sz-ci'); ta.focus(); return getComputedStyle(ta).outlineStyle });
    T(tag('#1223 赛后第二步笔记框聚焦：没有浏览器默认描边'), o2 === 'none', o2);
    const np = S.posts.length; await tap('.rc2 [data-z2="save"]'); await until(() => S.posts.length > np, 20); const p7 = S.posts[np];
    T(tag('D10 第二步记下：POST 自动带入 game_id、日期、双打、球场、球友；卡里只回「✓ 已记入网球手帐」再收起'), p7.game_id === id(906) && p7.fmt === 'double' && p7.place === 'Test Tennis Club' && JSON.stringify(p7.opponents) === '["Ken"]' && /^\d{4}-\d\d-\d\d$/.test(p7.played_on) && p7.notes.length === 1 && p7.notes[0].body === '网前站远一点'
      && await until(async () => /^rc2\|✓ ?已记入网球手帐$/.test(await layer()), 10) && await until(async () => (await layer()) === '', 20), [p7, await layer()]);
    T(tag('D10 第二步记下后：详情行「已记入网球手帐 · 查看」、顶部卡不再出这场'), (await row(id(906))) === '已记入网球手帐 查看' && await pg.evaluate(g => !(SZ.pg && SZ.pg.id === g), id(906)) && (await openPage(), await pg.evaluate(g => !(SZ.pg && SZ.pg.id === g), id(906))), await row(id(906)));
    await row(id(906)); await tap('#rowT [data-z2="log"]'); await pg.waitForTimeout(250); const lg = await pg.evaluate(() => !!document.querySelector('.sz-sh') && SZ.S && SZ.S.game_id); await shut();
    T(tag('D10 点「已记入网球手帐」：打开这条记录（不开第一步）'), lg === id(906), lg);
    const r5 = await row(id(905)); await tap('#rowT [data-z2="go"]'); await pg.waitForTimeout(300); const s5 = await layer();
    await tap('.rc2 [data-z2="back"]'); await pg.waitForTimeout(200); const b5 = await layer(); const nr = S.recaps.length; await tap('.rc [data-rc="done"]'); await until(() => S.recaps.length > nr, 20); await until(async () => /^rc2\|/.test(await layer()), 15); const s5b = await layer();
    const nsk = S.skipPosts.length; await tap('.rc2 [data-z2="later"]'); await pg.waitForTimeout(300); await openPage();
    T(tag('D10 详情行：反馈填了没记 →「趁热复盘一下」直接开第二步（反馈已保存 · 修改 → 回第一步）；以后再说 = 关卡、不写 skip、顶部卡仍在'), r5 === '趁热复盘一下 今天悟到的，下次上场就用得上' && /^rc2\|反馈已保存 · 修改 趁热复盘一下？/.test(s5) && b5.startsWith('rc|') && /^rc2\|✓/.test(s5b)
      && (await layer()) === '' && S.skipPosts.length === nsk && await pg.evaluate(g => SZ.pg && SZ.pg.id === g, id(905)), [r5, s5, b5, s5b, await layer(), await card()]);
    await pg.evaluate(() => { const ta = document.querySelector('.sz-cd .sz-ci'); ta.value = '二发加旋转'; ta.dispatchEvent(new Event('input', { bubbles: true })) }); const nq = S.posts.length; await tap('[data-a="szPenSave"]'); await until(() => S.posts.length > nq, 20); await until(async () => (await card()) === '', 30);
    T(tag('D10 顶部卡记下 → 详情行也变「已记入网球手帐 · 查看」'), S.posts[nq].game_id === id(905) && (await row(id(905))) === '已记入网球手帐 查看', await row(id(905)));
    // —— 成长页签（P1c，ADR 0025 D7）：蛛网图 + 自评 → 六项笔记 → 单项页
    const grow = () => pg.evaluate(() => (document.querySelector('.sz-gw') || {}).innerText || '');
    await tap('[data-a="szTab"][data-t="grow"]'); await pg.waitForTimeout(200);
    T(tag('成长：蛛网图（只有一次自评 → 不画对比）、六项各一行'), await pg.evaluate(() => !!document.querySelector('.sz-rd svg polygon.cur') && !document.querySelector('.sz-rd polygon.old') && document.querySelectorAll('.sz-skr').length === 6), await grow());
    T(tag('成长：正手一行 = 档位条 + 话 + 条数 + 最新一条；没评的项不出档位'), await pg.evaluate(() => { const r = document.querySelector('.sz-skr[data-k="forehand"]'), m = document.querySelector('.sz-skr[data-k="mental"]');
      return r.querySelectorAll('.sz-lv i.on').length === 2 && /能打回去/.test(r.textContent) && r.querySelector('.sz-skc').textContent === '2' && /正手引拍早一点/.test(r.querySelector('p').textContent) && !m.querySelector('.sz-lv') }), await grow());
    T(tag('成长页用词：没有「打得好 / 手记」'), !/打得好|手记/.test(await grow()));
    await tap('[data-a="szAssess"]'); await pg.waitForTimeout(250);
    T(tag('自评弹层：六项 1–5，带上次的档位'), await pg.evaluate(() => document.querySelectorAll('.sz-sh .sz-as').length === 6 && document.querySelector('.sz-sh [data-zak="serve"] .on').dataset.zl === '2' && !document.querySelector('.sz-sh [data-zak="mental"] .on')));
    await tap('.sz-sh [data-zak="serve"] [data-zl="4"]'); await tap('.sz-sh [data-zak="mental"] [data-zl="3"]'); await tap('[data-a="szAsSave"]'); await until(() => S.assessPosts.length === 1, 20);
    T(tag('POST /api/growth/assess：六项 1–5'), JSON.stringify(S.assessPosts[0]) === JSON.stringify({ ...lv2, serve: 4, mental: 3 }), S.assessPosts[0]);
    await until(() => pg.evaluate(() => !document.querySelector('.sz-sh')), 20);
    S.logs.find(l => l.place === 'Kooyong').notes[0].insights = [{ id: id(990), said_on: today, body: '引拍提前了，不赶' }];
    await pg.evaluate(async () => { GROWTH = { ok: false, logs: [], assess: [], skips: [] }; await nbqRefresh() }); await pg.waitForTimeout(300); await openPage();
    T(tag('清空内存 → 重读：蛛网图现在 vs 约半年前（虚线），图例「7 个月前」，发球档位 4'), await pg.evaluate(() => !!document.querySelector('.sz-rd polygon.old') && /现在\s*7 个月前/.test(document.querySelector('.sz-lg').textContent)
      && document.querySelectorAll('.sz-skr[data-k="serve"] .sz-lv i.on').length === 4), await grow());
    await tap('.sz-skr[data-k="forehand"]'); await pg.waitForTimeout(200);
    const its = () => pg.evaluate(() => [...document.querySelectorAll('.sz-it p')].map(e => e.textContent));
    T(tag('单项页：正手；筛选只出有的类、默认全部、新的在前'), await pg.evaluate(() => [...document.querySelectorAll('.sz-flt button')].map(b => b.dataset.f).join() === 'all,good,fix') && JSON.stringify(await its()) === JSON.stringify(['正手引拍早一点', '正手稳了']), await grow());
    await tap('.sz-flt [data-f="fix"]');
    T(tag('单项页：筛「想改进」，下面列体会'), JSON.stringify(await its()) === '["正手引拍早一点"]' && /引拍提前了，不赶/.test(await pg.evaluate(() => document.querySelector('.sz-ins').textContent)), await grow());
    await tap('[data-a="szNewFor"]'); await pg.waitForTimeout(250);
    T(tag('单项页「写一条笔记」：打开写一条，分项预选正手'), await pg.evaluate(() => (document.querySelector('.sz-sh .sz-sk .on') || {}).dataset?.zs === 'forehand'));
    await enter('发球抛球稳了');
    T(tag('预选的分项算手点过：提到发球也不改'), (await lines())[0] === '发球抛球稳了 小进步 · 正手', await lines());
    await shut(); await pg.waitForTimeout(200); await tap('[data-a="szSkv"][data-k=""]');
    T(tag('单项页返回成长：六项各一行'), await pg.evaluate(() => document.querySelectorAll('.sz-skr').length === 6));
    // —— 回访卡（P1c，ADR 0025 D7）：写过 21–120 天的想改进，几件 → 轮着问（旧的在前），记下挂体会、跳过写 asked_on，问完卡里回一句再收起
    const ago = n => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10), FX = (n, d, body, skill) => ({ id: id(n), game_id: null, played_on: ago(d), kind: 'play', fmt: 'single', venue_id: null, place: 'Albert Park', partners: [], opponents: [], score: null, coach: null, lesson_kind: null, fee: null, dur_h: null,
      notes: [{ id: id(n + 1), pos: 1, kind: 'fix', skill, body, asked_on: null, insights: [] }] });
    S.logs.push(FX(960, 30, '抛球偏后', 'serve'), FX(962, 60, '上网太慢', null), FX(964, 10, '太近的不问', null));
    await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300); await openPage();
    T(tag('回访：几件 → 先问旧的那条，「1 / 2」，占位按分项给例子'), await until(async () => /^checkN\|.*写下的想改进\s*1 \/ 2\s*上网太慢 这阵子有什么新体会/.test(await card()), 20) && await pg.evaluate(() => document.querySelectorAll('.sz-cd').length === 1), await card());
    await tap('[data-a="szRvSave"]'); await pg.waitForTimeout(150);
    T(tag('回访：没写字点记下 → 不发请求'), S.ins.length === 0);
    await pg.evaluate(() => { const t = document.querySelector('.sz-cd .sz-rvt'); t.focus(); t.value = '先小碎步再上'; t.dispatchEvent(new Event('input', { bubbles: true })) });
    await pg.evaluate(() => document.activeElement.blur()); await tap('[data-a="szTab"][data-t="grow"]'); await tap('[data-a="szTab"][data-t="log"]'); await pg.waitForTimeout(200);
    T(tag('PR-3 回访框的字：切页签再切回还在'), await pg.evaluate(() => (document.querySelector('.sz-cd .sz-rvt') || {}).value === '先小碎步再上'));
    await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300);
    T(tag('回访：输入中后台重读不重画（字还在）'), await pg.evaluate(() => document.querySelector('.sz-cd .sz-rvt').value === '先小碎步再上'));
    await tap('[data-a="szRvSave"]'); await until(() => S.ins.length === 1, 20);
    T(tag('回访记下：POST /api/growth/insight {note_id, body} 带幂等键'), S.ins[0].note_id === id(963) && S.ins[0].body === '先小碎步再上' && /^[\w-]{16,64}$/.test(S.ins[0].idem || ''), S.ins[0]);
    T(tag('回访：接着问第二条「2 / 2 抛球偏后」，占位是发球的例子'), await until(async () => /2 \/ 2\s*抛球偏后/.test(await card()), 20) && await pg.evaluate(() => /抛/.test(document.querySelector('.sz-cd .sz-rvt').placeholder)), await card());
    await tap('[data-a="szRvLater"]'); await until(async () => /好，下次再问/.test(await card()), 20);
    T(tag('回访跳过：POST /api/growth/ask-later，问完卡里回一句再收起'), S.later[0].note_id === id(961) && /好，下次再问/.test(await card()) && await until(async () => (await card()) === '', 30), [S.later, await card()]);
    await pg.evaluate(async () => { GROWTH = { ok: false, logs: [], assess: [], skips: [] }; await nbqRefresh() }); await pg.waitForTimeout(300); await openPage();
    T(tag('清空内存 → 重读：问过的都不再出卡；体会挂在那条想改进下面'), (await card()) === '' && await pg.evaluate(() => GROWTH.logs.flatMap(l => l.notes).find(n => n.body === '上网太慢').insights[0].body === '先小碎步再上'), await card());
    // —— 足迹（P1d，ADR 0025 D6 / D7）：球友时间线（≤ 8 人、跟年份走）、球场条形、一些日子（默认 6 条 + 再往前看）、年度回顾（全屏一屏一帧，只出有数据的帧，不出小海报）
    const yr = +today.slice(0, 4); S.logs.push(...Array.from({ length: 10 }, (_, i) => ({ ...FX(970 + i * 2, 1 + i, '', null), place: i % 3 ? 'Royal Park' : 'Albert Park', opponents: ['F' + i], notes: [] })));
    await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300); await openPage(); await tap('[data-a="szTab"][data-t="foot"]'); await pg.waitForTimeout(200);
    const foot = () => pg.evaluate(() => { const L = grInRange(GROWTH.logs, SZ.yr), q = s => [...document.querySelectorAll(s)];
      return { fr: q('.sz-fr').map(e => [e.querySelector('b').textContent, e.querySelectorAll('.sz-fd i').length]), wantFr: grFriends(L).map(([n, d]) => [n, d.length]),
        pl: q('.sz-pl').map(e => e.querySelector('b').textContent), wantPl: grPlaces(L).map(x => x[0]), mm: q('.sz-mm li').length, more: !!document.querySelector('[data-a="szMm"]'),
        yv: q('[data-a="szYv"]').map(e => e.dataset.y), txt: (document.querySelector('.sz-ft') || {}).innerText || '', ov: document.documentElement.scrollWidth > innerWidth + 1 } });
    let F = await foot();
    T(tag('足迹：球友一人一行、一场一点，≤ 8 人，跟年份走'), F.fr.length > 0 && F.fr.length <= 8 && JSON.stringify(F.fr) === JSON.stringify(F.wantFr), F);
    T(tag('足迹：球场条形按次数排、一些日子默认 6 条 + 再往前看、回顾按钮 = 这一年、不横向溢出'), F.pl.length > 1 && JSON.stringify(F.pl) === JSON.stringify(F.wantPl) && F.mm === 6 && F.more && F.yv.join() === String(yr) && !F.ov, F);
    await tap('[data-a="szMm"]'); await pg.waitForTimeout(150); F = await foot();
    T(tag('足迹：再往前看 → 多出来'), F.mm > 6, F.mm);
    await tap('[data-a="szYr"][data-y="all"]'); await pg.waitForTimeout(150); F = await foot();
    T(tag('足迹：全部 → 球友按全部记录、每个有记录的年份一个回顾按钮'), JSON.stringify(F.fr) === JSON.stringify(F.wantFr) && F.yv.join() === (await pg.evaluate(() => grYears(GROWTH.logs).join())), F);
    await tap(`[data-a="szYv"][data-y="${yr}"]`); await pg.waitForTimeout(200);
    T(tag('年度回顾：全屏、一屏一帧 = 规则层只出有数据的帧，第一帧是场数，不出「小海报」'), await pg.evaluate(y => { const v = document.querySelector('.sz-yv'), f = [...v.querySelectorAll('.sz-yf')];
      return getComputedStyle(v).position === 'fixed' && f.length === grYearReview(GROWTH.logs, y).frames.length && f.map(e => e.dataset.k).join() === grYearReview(GROWTH.logs, y).frames.map(x => x.k).join()
        && /\d+\s*场/.test(f[0].innerText) && !/海报/.test(v.innerText) && f[0].getBoundingClientRect().height >= innerHeight - 1 }, yr));
    await tap('[data-a="szYvX"]'); await pg.waitForTimeout(150);
    T(tag('年度回顾：关掉'), await pg.evaluate(() => !document.querySelector('.sz-yv')));
    await pg.evaluate(() => { SZ.yr = 2019; szPaint(1) });
    T(tag('足迹：某年空 →「2019 年还没有足迹」、没有回顾按钮'), /2019 年还没有足迹/.test((await foot()).txt) && !(await foot()).yv.length);
    T(tag('足迹：某年空 → 套 V68 的 .sz-emp 版式，副句「看看全部。」'), await pg.evaluate(() => { const e = document.querySelector('.sz-ft .sz-emp'); return !!e && /看看全部/.test(e.innerText) }));
    T(tag('一条记录都没有又没自评：不出页签（#1288）；做过自评 → 足迹是一块 .sz-emp「还没有足迹」'), await pg.evaluate(() => { const L = GROWTH.logs, A = GROWTH.assess, t = SZ.tab, one = A.length ? A : [{ assessed_on: szToday(), serve: 2 }];
      GROWTH.logs = []; GROWTH.assess = []; SZ.tab = 'foot'; szPaint(1); const none = !document.querySelector('.sz-tabs') && !!document.querySelector('.sz-first');
      GROWTH.assess = one; SZ.tab = 'foot'; szPaint(1); const f = (document.querySelector('.sz-emp') || {}).innerText || '';
      GROWTH.logs = L; GROWTH.assess = A; SZ.tab = t; szPaint(1); return none && /还没有足迹/.test(f) }));
    await pg.evaluate(() => { SZ.yr = null; szPaint(1) });
    // —— 球场全名超过 30 字（服务器 place 上限）：带入时退到简称，简称也超就截断（#1260）
    { const OWN = VENUES[2].name, n0 = await pg.evaluate(() => Date.now());
      const keep = { games: S.games, parts: S.parts, logs: S.logs.slice() };
      S.games = [[971, VENUES[1].id], [972, VENUES[2].id]].map(([n, v]) => ({ id: id(n), share_code: 'L' + n, starts_at: new Date(n0 - 3 * 36e5).toISOString(), duration_min: 90, venue_id: v, game_type: 'singles', capacity: 2, host_id: ME, status: 'open', utr_min: 4, utr_max: 5 }));
      S.parts = S.games.flatMap(g => [{ game_id: g.id, user_id: ME, role: 'host', status: 'approved' }, { game_id: g.id, user_id: KEN, role: 'player', status: 'approved' }]);
      await shut(); await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300);
      const cardName = await pg.evaluate(g => rcGame(g).place, id(971));
      T(tag('长球场名：页面显示仍用全名'), cardName === VENUES[1].name, cardName);
      const np = S.posts.length; await done(id(971)); await until(async () => /^rc2\|/.test(await layer()), 15);
      await pg.evaluate(() => { const ta = document.querySelector('.rc2 .sz-ci'); ta.value = '长名字球场'; ta.dispatchEvent(new Event('input', { bubbles: true })) });
      await tap('.rc2 [data-z2="save"]'); await until(() => S.posts.length > np, 20);
      T(tag('长球场名：赛后第二步记下时 place 用简称'), (S.posts[np] || {}).place === 'Glendearg ASM TC', S.posts[np]);
      await until(async () => (await layer()) === '', 30); await openPage();
      const v = await pg.evaluate(g => { szOpenSheet(null, rcGame(g)); return document.getElementById('szPlace').value }, id(972));
      T(tag('长球场名：没有可用简称时「写一条」预填截到 30 字'), v === OWN.slice(0, 30).trim(), v);
      await shut(); S.games = keep.games; S.parts = keep.parts; S.logs = keep.logs; await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300); }
    // —— 起步页（#1288 第 1 项，ADR 0025 D11）：0 条记录时的页面
    { const keep = { logs: S.logs, assess: S.assess, games: S.games, parts: S.parts, skips: S.skips };
      const n0 = await pg.evaluate(() => Date.now());
      S.logs = []; S.assess = []; S.skips = []; S.games = []; S.parts = []; S.me.club_ids = [VENUES[0].id];
      const load = async () => { await shut(); await pg.evaluate(async () => { SZ.tab = 'log'; SZ.qk = null; GROWTH = { ok: false, logs: [], assess: [], skips: [] }; await nbqRefresh() }); await pg.waitForTimeout(300); await openPage() };
      const st = () => pg.evaluate(() => { const r = document.querySelector('.sz'), has = s => !!r.querySelector(s); return { hi: (r.querySelector('.sz-hi small') || {}).textContent, quick: has('[data-card="quick"]'), yr: has('.sz-yr'), dots: has('.sz-dots'), big: has('.sz-big'), cvt: has('.sz-cvt'), tabs: has('.sz-tabs'), fab: has('.sz-fab'), self: has('.sz-self'), first: (r.querySelector('.sz-first') || {}).innerText || '', text: r.innerText } });
      const saveBtn = () => pg.evaluate(() => { const b = document.querySelector('[data-a="szQkSave"]'); return b ? b.disabled : null });
      await load(); const a = await st();
      T(tag('起步页：问候下一句「从第一笔手记开始。」，没有年份 / 月份图 / 大数字 / 收起 / 页签 / 悬浮写一条'), a.hi === '从第一笔手记开始。' && a.quick && !a.yr && !a.dots && !a.big && !a.cvt && !a.tabs && !a.fab && !/还没有记录|都能记下/.test(a.text), a);
      T(tag('起步页：第一笔手记有「加入南伴球」和加入日期（按城市时区：UTC 3 月 1 日 15:00 = 墨尔本 3 月 2 日）'), a.first.replace(/\s+/g, ' ').includes('加入南伴球 2026 年 3 月 2 日'), a.first);
      // 页面时区固定墨尔本，和城市同一个，分不出用的是哪个：临时把城市换成檀香山（那边还是 3 月 1 日）
      const tz = await pg.evaluate(() => { const t = CITY.tz; CITY.tz = 'Pacific/Honolulu'; return t }); await load();
      T(tag('起步页：加入日期跟城市时区走，不跟手机时区'), (await st()).first.replace(/\s+/g, ' ').includes('加入南伴球 2026 年 3 月 1 日'), (await st()).first);
      await pg.evaluate(t => { CITY.tz = t }, tz); await load();
      T(tag('起步页：第一笔手记列出常去球场；有自评卡'), /常去\s*Test Tennis Club/.test(a.first) && !/球拍/.test(a.first) && a.self, a);
      T(tag('快速记录：日期不预选，「记下」点不了'), (await saveBtn()) === true && await pg.evaluate(() => !document.querySelector('[data-card="quick"] .on')));
      const chips = await pg.evaluate(() => [...document.querySelectorAll('[data-a="szQkDay"]')].map(b => ({ t: b.textContent, d: b.dataset.d, h: b.getBoundingClientRect().height })));
      const sat = chips[2] || {}, back = (Date.parse(today) - Date.parse(sat.d)) / 864e5;
      T(tag('快速记录：今天 / 昨天 / 上周六（至少两天前的最近一个周六）/ 选日期，点击区 ≥ 44px'), chips.length === 4 && chips[0].d === today && new Date(sat.d).getUTCDay() === 6 && back >= 2 && back <= 8 && /^上周六 \d+\/\d+$/.test(sat.t) && chips.every(c => c.h >= 44), chips);
      await tap('[data-a="szQkDay"][data-k="yday"]'); await tap('[data-a="szQkVen"][data-k="0"]');
      T(tag('快速记录：选了日期「记下」可点'), (await saveBtn()) === false);
      const np = S.posts.length; S.postFail = 'invalid'; await tap('[data-a="szQkSave"]'); await until(async () => S.posts.length > np && !(await pg.$('.nbq-st.show')), 30); await pg.settle(300);
      T(tag('快速记录失败：选择还在'), await pg.evaluate(() => document.querySelectorAll('[data-card="quick"] .on').length === 2)); S.postFail = null;
      await pg.evaluate(() => szPaint(1));
      T(tag('快速记录：重画后选择还在'), (await saveBtn()) === false && await pg.evaluate(() => document.querySelectorAll('[data-card="quick"] .on').length === 2));
      await tap('[data-a="szQkSave"]'); await until(() => S.posts.length > np + 1, 20); await pg.settle(400);
      const q = S.posts[S.posts.length - 1], yday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
      T(tag('快速记录：POST 只有日期和球场，单双打留空'), q.played_on === yday && q.kind === 'play' && q.fmt === null && q.place === 'Test Tennis Club' && q.notes.length === 0 && !('game_id' in q), q);
      T(tag('快速记录后：清内存重读还在，换回正常版面'), (await reread()).join() === 'Test Tennis Club' && !(await st()).quick && (await st()).tabs);
      // 没填单双打的记录补笔记，单双打仍然空
      const qid = S.logs[0].id; await tap(`.sz-ent[data-id="${qid}"]`); await pg.waitForTimeout(250);
      T(tag('没填单双打的记录打开：形式一个都不选'), await pg.evaluate(() => !!document.querySelector('.sz-sh [data-zg="fmt"]') && !document.querySelector('.sz-sh [data-zg="fmt"] .on')));
      await enter('补一句'); const n1 = S.posts.length; await tap('[data-a="szSave"]'); await until(() => S.posts.length > n1, 20); await pg.waitForTimeout(300);
      T(tag('没填单双打的记录补笔记后仍然没有单双打'), (S.posts[n1] || {}).fmt === null, S.posts[n1]);
      // 别处 + 自己选日期
      S.logs = []; await load(); await tap('[data-a="szQkDay"][data-k="pick"]'); await tap('[data-a="szQkVen"][data-k="else"]');
      T(tag('选日期 / 别处：出现两个输入框，没填日期仍点不了'), await pg.evaluate(() => !document.getElementById('szQkDate').closest('label').hidden && !document.getElementById('szQkPlace').closest('label').hidden) && (await saveBtn()) === true);
      await setIn('szQkDate', '2026-01-15'); await setIn('szQkPlace', '公司楼下'); const n2 = S.posts.length; await tap('[data-a="szQkSave"]'); await until(() => S.posts.length > n2, 20);
      T(tag('选日期 / 别处：按填的记'), (S.posts[n2] || {}).played_on === '2026-01-15' && S.posts[n2].place === '公司楼下', S.posts[n2]);
      // 写详细一点
      S.logs = []; await load(); await tap('[data-a="szQkDay"][data-k="yday"]'); await tap('[data-a="szQkMore"]'); await pg.waitForTimeout(250);
      T(tag('写详细一点：打开完整表单，带着选好的日期'), await pg.evaluate(d => document.getElementById('szDate') && document.getElementById('szDate').value === d, yday));
      // 打完没写的球局卡优先；下一场进第一笔手记
      const g = (n, h) => ({ id: id(n), share_code: 'Q' + n, starts_at: new Date(n0 + h * 36e5).toISOString(), duration_min: 90, venue_id: VENUES[0].id, game_type: 'singles', capacity: 2, host_id: ME, status: 'open', utr_min: 4, utr_max: 5 });
      S.games = [g(981, 48)]; S.parts = [981, 982].flatMap(n => [{ game_id: id(n), user_id: ME, role: 'host', status: 'approved' }, { game_id: id(n), user_id: KEN, role: 'player', status: 'approved' }]);
      await load(); T(tag('第一笔手记：下一场球局 +「打完接着写」'), /Test Tennis Club · 和 Ken\s*打完接着写/.test((await st()).first), await st());
      S.games = [g(982, -3)]; await load();
      T(tag('起步页同屏只出一张卡：打完没写优先于快速记录'), await pg.evaluate(() => !!document.querySelector('[data-card="pending"]') && !document.querySelector('[data-card="quick"]')));
      // 做过自评但 0 条：页签照常，记录页仍是快速记录
      S.games = []; S.assess = [{ assessed_on: today, ...lv2 }]; await load(); const s = await st();
      T(tag('只做过自评：页签出现、记录页仍是快速记录、自评卡不再出'), s.tabs && s.quick && !s.self && !s.fab, s);
      S.assess = []; S.logs = keep.logs.slice(0, 1).map(l => ({ ...l, notes: [] })); await load(); await tap('[data-a="szTab"][data-t="grow"]');
      T(tag('成长页空状态带自评按钮'), await pg.evaluate(() => !!document.querySelector('.sz-emp [data-a="szAssess"]')));
      await shut(); Object.assign(S, keep); S.me.club_ids = []; await pg.evaluate(() => { SZ.tab = 'log'; SZ.qk = null; return nbqRefresh() }); await pg.waitForTimeout(300); }
    // —— 首次打开带入（#1288 第 2 项，ADR 0025 D11 / #1271）
    { const keep = { logs: S.logs, assess: S.assess, games: S.games, parts: S.parts, skips: S.skips }, n0 = await pg.evaluate(() => Date.now()), d1 = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
      const g = (n, h) => ({ id: id(n), share_code: 'I' + n, starts_at: new Date(n0 - h * 36e5).toISOString(), duration_min: 90, venue_id: VENUES[0].id, game_type: 'doubles', capacity: 4, host_id: ME, status: 'open', utr_min: 4, utr_max: 5 });
      const auto = (n, gid, on) => ({ id: id(n), game_id: id(gid), played_on: on, kind: 'play', fmt: 'double', venue_id: null, place: '带入球场', partners: [], opponents: ['Emma'], score: null, coach: null, lesson_kind: null, fee: null, dur_h: 2, auto: true, notes: [] });
      S.logs = []; S.assess = []; S.skips = []; S.games = [g(991, 3), g(992, 5)]; S.parts = [991, 992].flatMap(n => [{ game_id: id(n), user_id: ME, role: 'host', status: 'approved' }, { game_id: id(n), user_id: KEN, role: 'player', status: 'approved' }]);
      S.opened = false; S.imp = [auto(801, 991, today), auto(802, 992, d1)]; S.openFail = true; const o0 = S.opens;
      const load = async () => { await shut(); await pg.evaluate(async () => { SZ.imp = null; SZ.tab = 'log'; SZ.yr = null; GROWTH = { ok: false, logs: [], assess: [], skips: [] }; await nbqRefresh() }); await pg.waitForTimeout(300) };
      const text = () => pg.evaluate(() => (document.querySelector('.sz') || {}).innerText || ''), hi = () => pg.evaluate(() => (document.querySelector('.sz-hi small') || {}).textContent);
      await load(); await openPage(); await until(() => S.opens > o0, 20); await pg.waitForTimeout(400);
      T(tag('带入失败：页面照常（起步页），只调一次'), S.opens === o0 + 1 && await pg.evaluate(() => !!document.querySelector('[data-card="quick"],[data-card="pending"]')), [S.opens - o0, await text()]);
      S.openFail = false; let release; S.openHold = new Promise(r => release = r);
      if (W) { await tap('#tabs [data-tab="disc"]'); await pg.waitForTimeout(200) } else await tap('[data-a="szBack"]');
      await openPage(); await until(() => S.opens > o0 + 1, 20);
      T(tag('下次打开重试；带入中只有一句「正在整理你打过的球…」'), S.opens === o0 + 2 && /正在整理你打过的球…/.test(await text()) && await pg.evaluate(() => !document.querySelector('.sz-cd,.sz-hero,.sz-tabs')), await text());
      release(); S.openHold = null; await until(async () => (await ents()).length === 2, 30);
      T(tag('带入后：列表里是带入的两场，顶部一句来源提示'), (await ents()).join() === '带入球场,带入球场' && (await hi()) === '已放入你在南伴球打过的 2 场。不想要的可以删。', [await ents(), await hi()]);
      await openPage(); await pg.waitForTimeout(300); T(tag('带过一次：再打开不调'), S.opens === o0 + 2);
      const meta = await pg.evaluate(() => (document.querySelector('[data-card="pending"] .sz-pm') || {}).textContent || '');
      T(tag('带入的记录不算记过：最近一场照常问，一行按带入记录写'), /双打 · 带入球场 · Emma/.test(meta), meta);
      T(tag('带入的记录不算记过：赛后详情行与第二步照常'), await pg.evaluate(gid => rcGr(gid) === '', id(991)), await row(id(991)));
      await tap('[data-a="szPenMeta"]'); await pg.settle(250);
      T(tag('带入场次点开补全：按带入记录预填'), await pg.evaluate(() => document.getElementById('szPlace').value === '带入球场' && document.getElementById('szOpp').value === 'Emma' && document.getElementById('szDur').value === '2'));
      await setIn('szScore', '6:3'); await shut(); await openPage(); await tap('[data-a="szPenMeta"]'); await pg.settle(250);   // #1222：带记录 id 的这张，关掉再开字也要在
      T(tag('带入场次弹层关掉再开：刚填的比分还在'), await pg.evaluate(() => document.getElementById('szScore').value === '6:3'));
      const n1 = S.posts.length; await tap('[data-a="szSave"]'); await until(() => S.posts.length > n1, 20); await pg.settle(300);
      const p1 = S.posts[n1] || {}; T(tag('带入场次弹层保存：带记录 id，不另建'), p1.id === id(802) && p1.game_id === id(992) && S.logs.length === 2, p1);
      T(tag('带入场次记下后草稿清掉'), await pg.evaluate(gid => !SZ.nd[gid], id(992)), await pg.evaluate(() => Object.keys(SZ.nd)));
      await openPage(); await pg.settle(300); await pg.evaluate(() => { const ta = document.querySelector('.sz-cd .sz-ci'); ta.value = '补一句'; ta.dispatchEvent(new Event('input', { bubbles: true })) });
      const n2 = S.posts.length; await tap('[data-a="szPenSave"]'); await until(() => S.posts.length > n2, 20); await pg.settle(300);
      const p2 = S.posts[n2] || {}; T(tag('带入场次卡里记下：带记录 id，对手用带入记录里的（不用球局名单）'), p2.id === id(801) && JSON.stringify(p2.opponents) === '["Emma"]' && p2.place === '带入球场' && p2.dur_h === 2 && p2.notes.length === 1, p2);
      T(tag('记过之后：不再问，赛后详情行是已记'), await pg.evaluate(gid => rcGr(gid) === 'log', id(991)));
      S.opened = true; await load(); await openPage(); T(tag('以后打开：没有来源提示'), !/已放入/.test(await text()));
      await shut(); Object.assign(S, keep); S.imp = []; await pg.evaluate(() => { SZ.imp = null; return nbqRefresh() }); await pg.waitForTimeout(300); }
    // —— 跨年默认年份（#1288 第 3 项，ADR 0025 D11）：当年少于 5 条默认看「全部」，手选的优先
    { const keep = S.logs.slice(), yr = +today.slice(0, 4);
      const mk = (n, on) => ({ id: id(n), game_id: null, played_on: on, kind: 'play', fmt: 'single', venue_id: null, place: '旧球场', partners: [], opponents: [], score: null, coach: null, lesson_kind: null, fee: null, dur_h: 1, drills: [], notes: [], auto: false, created_at: new Date().toISOString() });
      const old = k => Array.from({ length: k }, (_, i) => mk(700 + i, `${yr - 1}-11-${String(10 + i).padStart(2, '0')}`)), cur = k => Array.from({ length: k }, (_, i) => mk(720 + i, today));
      const open = async ls => { S.logs = ls; await shut(); await pg.evaluate(async () => { SZ.tab = 'log'; SZ.yr = null; GROWTH = { ok: false, logs: [], assess: [], skips: [] }; await nbqRefresh() }); await pg.waitForTimeout(300); await openPage(); await pg.waitForTimeout(200);
        return pg.evaluate(() => ({ on: (document.querySelector('.sz-yr button.on') || {}).textContent, n: document.querySelectorAll('.sz-ent').length, empty: /还没有记录/.test(document.querySelector('.sz').innerText) })) };
      let r = await open(old(6));
      T(tag('跨年：今年一条没有 → 默认「全部」，旧记录看得到'), r.on === '全部' && r.n > 0 && !r.empty, r);
      r = await open([...old(3), ...cur(4)]);
      T(tag('跨年：今年 4 条 → 默认「全部」'), r.on === '全部' && r.n === 7, r);
      r = await open([...old(3), ...cur(5)]);
      T(tag('跨年：今年满 5 条 → 默认今年'), r.on === String(yr) && r.n === 5, r);
      await tap('[data-a="szYr"][data-y="all"]'); await pg.evaluate(() => nbqRefresh()); await pg.waitForTimeout(300);
      T(tag('跨年：手选的优先，后台重读不改回去'), await pg.evaluate(() => SZ.yr === 'all'));
      S.logs = keep; await shut(); await pg.evaluate(() => { SZ.yr = null; return nbqRefresh() }); await pg.waitForTimeout(300); }
    // —— 退出登录：清掉
    await pg.evaluate(() => { szBye('好。', '', 200); sbaLogout(); render() }); await pg.waitForTimeout(400);   // 卡里那句还没收起就退出：定时器不能报错（#1168）
    T(tag('退出登录：手帐数据清空、入口不在'), await pg.evaluate(W => GROWTH.logs.length === 0 && !GROWTH.ok && !SZ.open && SZ.yr === null && !SZ.nb.card && SZ.tab === 'log' && !SZ.skv && !document.querySelector('.sz-yv') && (W ? !document.querySelector('#tabs [data-tab="growth"]') : true), W));
    T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`growth: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
