// 球友（#110 PR-B1）：真实模式（nanbanqiu.app + 假 Supabase + 有状态的假 /api），两端 × 开关开 / 关，点真实按钮走一遍入口清单：
//   读入（GET /api/buddies，卡片进 USERS）→ 个人页「我的球友」= 待确认行 + 扫码球友 + 只打过 1 场的人（少遇到不显示）；
//   确认（POST …/accept）/ 忽略（POST …/ignore）：断言请求、页面（DOM）和「清空内存 → 重读 → 还在」；处理失败（已失效）：提示 + 以服务器为准；
//   通知：buddy_request 文案、处理前保持未读（待处理）、点开 = 确认页；buddy_accepted 点开 = 球员卡；开关关着时这两种通知不显示；
//   刷新：先画快照里的（不先少一块）；昵称转义；全部球友列表；退出登录：清掉（换人登录看不到上一个人的球友）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', V1 = '11111111-1111-4111-8111-111111111111', G1 = '99999999-9999-4999-8999-999999999999';
const X = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', Y = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', Z = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', P = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', L = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const Q1 = '20000000-0000-4000-8000-000000000001', Q2 = '20000000-0000-4000-8000-000000000002', Q3 = '20000000-0000-4000-8000-000000000003';   // 没一起打过、也不是球友的三个人
const RX = '10000000-0000-4000-8000-000000000001', RY = '10000000-0000-4000-8000-000000000002';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const card = (id, nick, no) => ({ id, member_no: no, nickname: nick, last_initial: 'K', utr: 5, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', seal_roll: 0, card_theme: 'court', card_venue_id: null, played: 3, hosted: 1, kudos: 0, level: 1, gone: false });
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const [on, me2] of [[true, false], [false, false], [true, true]]) {
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'}${me2 ? '（我的页重排）' : on ? '' : '（开关关）'} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(()=>{try{localStorage.setItem('nbq_ff_me2','0')}catch(_){}});   // 本测试查的是旧版「我的」页（新版默认开，见 pwa_me / web_me 的开关开段）
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    if (on) await pg.addInitScript(() => { try { localStorage.setItem('nbq_ff_buddies', '1') } catch (_) { } });
    if (me2) await pg.addInitScript(() => { try { localStorage.setItem('nbq_ff_me2', '1') } catch (_) { } });
    const S = { now: 0, log: [], posts: [], bdGets: 0, failNext: null, slowMe: 0, notifs: [],
      me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: '2026-01-01T00:00:00Z', gender: null, club_ids: [], pact_accepted_at: '2026-01-01T00:00:00Z' },
      buddies: [{ user_id: Z, since: null }], incoming: [], invites: [], ivPosts: [], cards: { [Q1]: card(Q1, 'Qa', 2011), [Q2]: card(Q2, 'Qb', 2012), [Q3]: card(Q3, 'Qc', 2013), [X]: card(X, '<img src=x onerror=window.__xss=1>Xin', 2001), [Y]: card(Y, 'Yan', 2002), [Z]: card(Z, 'Zoe', 2003), [P]: card(P, 'Pat', 2004), [L]: card(L, 'Lou', 2005) } };
    const iso = h => new Date(S.now + h * 3600e3).toISOString();
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(); const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (p !== '/api/events') S.log.push(m + ' ' + p);
      const bd = () => ({ buddies: S.buddies.map(x => ({ user_id: x.user_id, since: x.since || iso(-48) })), incoming: S.incoming.map(x => ({ id: x.id, from_user: x.from, created_at: x.at, expires_at: x.exp })), outgoing: [],
        profiles: Object.fromEntries([...S.buddies.map(x => x.user_id), ...S.incoming.map(x => x.from)].map(id => [id, S.cards[id]])) });
      if (p === '/api/buddies' && m === 'GET') { S.bdGets++; return J(200, bd()) }
      const mt = p.match(/^\/api\/buddies\/requests\/([^/]+)\/(accept|ignore)$/);
      if (mt && m === 'POST') { S.posts.push(mt[2] + ':' + mt[1]); if (S.failNext) { const e = S.failNext; S.failNext = null; S.incoming = S.incoming.filter(x => x.id !== mt[1]); return J(409, { error: e }) }
        const q = S.incoming.find(x => x.id === mt[1]); if (!q) return J(404, { error: 'not_found' }); S.incoming = S.incoming.filter(x => x !== q);
        if (mt[2] === 'accept') { S.buddies.unshift({ user_id: q.from, since: iso(0) }); return J(200, { status: 'buddies' }) } return J(200, { status: 'ignored' }) }
      if (p === '/api/invites' && m === 'POST') { const b = JSON.parse(pd), x = { id: '30000000-0000-4000-8000-000000000009', from_user: ME, to_user: b.to_user, starts_at: b.starts_at, ends_at: b.ends_at, venue_id: b.venue_id, game_type: b.game_type, note: '', status: 'pending', created_at: iso(0), expires_at: iso(48) };
        S.ivPosts.push(b.to_user); S.invites.unshift(x); return J(200, { id: x.id }) }
      if (p === '/api/notifications' && m === 'GET') return J(200, { notifications: S.notifs });
      if (m === 'GET') {
        if (p === '/api/me' && S.slowMe) await new Promise(x => setTimeout(x, S.slowMe));
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: S.me });
        if (p === '/api/games') return J(200, { games: [] });
        if (p === '/api/games/mine') {   // 3 天前和 Pat、Lou 打过 1 场（Lou 被我设成少遇到）
          const g = { id: G1, share_code: 'Pa5t', host_id: ME, host_nickname: 'Sam', host_utr: 5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: iso(-72), duration_min: 90, game_type: 'doubles', capacity: 4, utr_min: 3, utr_max: 7,
            note: '', status: 'completed', tags: [], visibility: 'public', filled: 3, join_mode: 'approve', city: 'melb', approved_count: 3, pending_count: 0, spots_left: 1 };
          const pp = (uid, role) => ({ game_id: G1, user_id: uid, role, status: 'approved', created_at: iso(-100), approved_at: iso(-99), message: '' });
          return J(200, { games: [g], participants: [pp(ME, 'host'), pp(P, 'player'), pp(L, 'player')], profiles: { [ME]: S.me, [P]: S.cards[P], [L]: S.cards[L] } }) }
        if (p === '/api/invites') return J(200, { invites: S.invites, profiles: Object.fromEntries([Z, Q1, Q2, Q3].map(id => [id, S.cards[id]])) });
        if (p === '/api/me/after') return J(200, { prefs: [{ target_id: L, pref: 'less', updated_at: iso(-10), game_id: G1 }], impressions: [], noshows: [], appeals: [], feels: [] });
        return J(404, { error: 'not_found' }) }
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    // 按真实时间等条件成立（n × 200ms）：pg.settle 页面空闲时会提前返回（#141 同类根因）
    const until = async (fn, n = 30) => { const t0 = Date.now(); while (Date.now() - t0 < n * 200) { try { if (await fn()) return true } catch (_) { } await new Promise(r => setTimeout(r, 100)) } return false };
    // 徽章 / 等级庆祝是时序偶发的全屏层，会盖住按钮（CI 上 58 次「intercepts pointer events」超时）：点之前先去掉，verify / verify2 同做法
    const noFx = () => pg.evaluate(() => { const f = document.getElementById('bdgFx'); if (f) f.remove() });
    const toMe = () => pg.evaluate(W => { try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } if (W) { UI.tab = 'me'; render() } else go('me') }, W);
    // 页面上画出来的「我的球友」（DOM）：待确认行 | 小头像（名字/副标题）
    const sec = () => pg.evaluate(() => { const r = document.querySelector('.bd'); if (!r) return null;
      return [...r.querySelectorAll('.bd-req b')].map(x => 'REQ:' + x.textContent).concat([...r.querySelectorAll('.pal')].map(x => x.querySelector('b').textContent + '/' + x.querySelector('small').textContent)).join(' | ') });
    const layer = () => pg.evaluate(W => { const el = W ? document.querySelector('#mbg.show #modal .bd-pk') : document.querySelector('#sheet.show .bd-pk'); return el ? el.textContent.replace(/\s+/g, ' ').trim() : null }, W);
    const toastTxt = () => pg.evaluate(() => { const t = document.querySelector('#toast'); return t ? t.textContent : '' });
    const reread = async () => { await pg.evaluate(async () => { BUDDY = { ok: false, list: [], incoming: [], outgoing: [] }; await nbqRefresh() }); await pg.settle(300); await toMe(); await pg.settle(200); return sec() };
    const login = async () => { await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456');
      await pg.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.name === 'Sam', null, { timeout: 10000 }).catch(e => { throw new Error('登录后等 ME 就绪超时（R003）：' + e.message) }); await pg.settle(400) };

    await pg.goto('https://nanbanqiu.app/'); await pg.settle(600); S.now = await pg.evaluate(() => Date.now());
    S.incoming = [{ id: RX, from: X, at: iso(-0.01), exp: iso(23.9) }, { id: RY, from: Y, at: iso(-3), exp: iso(21) }];
    S.notifs = [{ id: 7, kind: 'buddy_request', game_id: null, invite_id: null, actor_id: X, read_at: null, created_at: iso(-0.01) }, { id: 8, kind: 'buddy_accepted', game_id: null, invite_id: null, actor_id: Z, read_at: null, created_at: iso(-40) }];
    await login(); await pg.evaluate(() => nbqPullNotifs()); await pg.settle(300); await toMe(); await pg.settle(300);
    if (me2) {   // ADR 0027 P2：球友进「我的」页一行，待确认 = 红点；旧「常一起打」/「我的球友」整块不再出
      const row = '.me2-row[data-act="bdList"]', box = W ? '#modal' : '#sheet';
      await pg.addStyleTag({ content: '#bdgFx{display:none!important}' });   // 确认后可能弹徽章庆祝，晚到时 noFx 赶不上
      T(tag('球友行：有两条待确认 → 红点、没有数字，副标题「2 个待确认」'), await until(async () => await pg.evaluate(q => { const r = document.querySelector(q); return !!r && !!r.querySelector('.me2-dot') && !r.querySelector('.me2-val') && /2 个待确认/.test(r.textContent) }, row)), await pg.evaluate(q => document.querySelector(q)?.outerHTML, row));
      T(tag('「我的球友」整块和「常一起打」不再出（球友行是唯一入口）'), await pg.evaluate(() => !document.querySelector('.bd') && !/常一起打/.test(document.querySelector('.me2').innerText)));
      await noFx(); await pg.click(row); await pg.settle(300);
      T(tag('点球友行打开球友名单'), (await layer()) !== null, await layer());
      // 12-10：红点说有待确认，点开却只有名单 —— 申请要列在最上面，能确认 / 忽略
      const reqs = () => pg.evaluate(q => [...document.querySelectorAll(q + ' .bd-req b')].map(x => x.textContent), box);
      const act = async (id, k) => { if (!(await reqs()).length) return; await noFx(); await pg.click(`${box} .bd-req[data-id="${id}"]`); await until(async () => !!(await pg.$(`${box} [data-act="${k}"]`))); await noFx(); await pg.click(`${box} [data-act="${k}"]`); await pg.settle(500); await toMe(); await pg.settle(200) };
      T(tag('名单最上面列出两条待确认申请'), (await reqs()).length === 2 && (await reqs())[1] === 'Yan', await reqs());
      await act(RX, 'bdAccept');
      T(tag('从「我的」页确认：发 POST accept，副标题变「1 个待确认」'), S.posts.join() === 'accept:' + RX && await until(async () => /1 个待确认/.test(await pg.textContent(row))), [S.posts, await pg.textContent(row)]);
      await noFx(); await pg.click(row); await pg.settle(300); await act(RY, 'bdIgnore');
      T(tag('从「我的」页忽略：发 POST ignore，红点没了'), S.posts[1] === 'ignore:' + RY && await until(async () => !(await pg.$(row + ' .me2-dot'))), S.posts);
      T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close(); continue }
    // —— PR-A2：球友之间可以互相约球。今天已约过 2 位新球友（都撤回了，照样算名额）：点「约 TA 打球」，球友不占名额、没打过的人被拦；开关关着时球友也按没打过算
    const iv = k => `${W ? '#modal' : '#sheet'} [data-iv="${k}"]`;
    const tapInvite = async uid => { await pg.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.textContent = '' }); await pg.evaluate(u => openCard(u), uid); await until(async () => !!(await pg.$(iv('new')))); await noFx(); await pg.click(iv('new')); await pg.settle(300) };
    const inviteCase = async () => { const old = (n, to) => ({ id: '30000000-0000-4000-8000-00000000000' + n, from_user: ME, to_user: to, starts_at: iso(30), ends_at: iso(31.5), venue_id: V1, game_type: 'singles', note: '', status: 'withdrawn', created_at: iso(-1), expires_at: iso(47) });
      S.invites = [old(1, Q1), old(2, Q2)]; await pg.evaluate(() => nbqRefresh()); await pg.settle(300);
      await tapInvite(Q3); T(tag('约球：第 3 位新球友被拦，提示「今天已经约了 2 位新球友」'), /今天已经约了 2 位新球友/.test(await toastTxt()) && !(await pg.$(iv('send'))), await toastTxt());
      await tapInvite(Z);
      if (on) { T(tag('约球：扫码球友不占名额，表单能打开'), await until(async () => !!(await pg.$(iv('send')))), await toastTxt());
        if (await pg.$(iv('send'))) { await pg.click(iv('send')); await until(async () => S.ivPosts.length > 0) }
        T(tag('约球：发 POST /api/invites，对象是球友 Zoe'), S.ivPosts.join() === Z, S.ivPosts);
        await pg.evaluate(async () => { INVITES = []; await nbqRefresh() }); await pg.settle(300); await pg.evaluate(u => openCard(u), Z);
        T(tag('约球：清空内存 → 重读 → 球员卡上是「已约 · 等 TA 回复」'), await until(async () => /已约 · 等 TA 回复/.test(await pg.textContent(W ? '#modal' : '#sheet'))));
      } else T(tag('约球：开关关着时，扫过码的人也按没打过算（行为不变）'), /今天已经约了 2 位新球友/.test(await toastTxt()) && !(await pg.$(iv('send'))) && S.ivPosts.length === 0, await toastTxt());
      T(tag('「谁可以约我」的说明：开关开时写明包括球友，关着不变'), await pg.evaluate(() => IVSET.find(x => x[0] === 'played')[2]) === (on ? '和你同场打过球、或当面扫码加过球友的人能约你' : '只有和你同场打过球的人能约你'));
      S.invites = []; await pg.evaluate(() => nbqRefresh()); await toMe(); await pg.settle(200) };
    if (!on) {
      T(tag('不读 /api/buddies'), S.bdGets === 0, S.log);
      T(tag('个人页没有「我的球友」，还是原来的「常一起打」（只打过 1 场的不显示）'), (await sec()) === null && await pg.evaluate(() => !/我的球友/.test(document.body.innerText)));
      T(tag('球友通知不显示'), await pg.evaluate(() => !NOTIFS.some(n => /^buddy_/.test(n.kind))));
      await inviteCase();
      T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close(); continue }

    // —— 读入：登录后读一次；页面 = 两条待确认 + 扫码球友 Zoe + 只打过 1 场的 Pat（Lou 设了少遇到，不显示）
    T(tag('登录后读 /api/buddies'), S.bdGets >= 1, S.log);
    const want0 = 'REQ:<img src=x onerror=window.__xss=1>Xin | REQ:Yan | Zoe/扫码 | Pat/1 场';
    T(tag('我的球友：待确认在最上面 + 扫码球友 + 只打过 1 场的人；少遇到的不显示'), await until(async () => await sec() === want0), await sec());
    T(tag('昵称转义（没有注入元素、没有执行）'), await pg.evaluate(() => !document.querySelector('.bd img') && typeof window.__xss === 'undefined'));
    T(tag('待确认行：标题只放名字（名字长也不会把「想加你为球友」挤掉），副标题「想加你为球友 · 刚刚扫了你的码」'), await pg.evaluate(() => document.querySelector('.bd-req small').textContent === '想加你为球友 · 刚刚扫了你的码'));

    await inviteCase();

    // —— 通知：文案、待处理时保持未读、点开 = 确认页
    const nt = await pg.evaluate(() => NOTIFS.filter(n => /^buddy_/.test(n.kind)).map(n => n.kind + ':' + nrText(n)[0] + '|' + nrText(n)[1]));
    T(tag('通知文案：想加你为球友 / 成为球友了'), nt.length === 2 && nt.some(x => /^buddy_request:.*Xin 想加你为球友\|当面扫了你的码 · 点开确认 ›$/.test(x)) && nt.some(x => x === 'buddy_accepted:你和 Zoe 成为球友了|以后想约，在「我的球友」里找 TA ›'), nt);
    T(tag('buddy_request 处理前算待处理（nrTodo）'), await pg.evaluate(() => nrTodo(NOTIFS.find(n => n.kind === 'buddy_request'))));
    await pg.evaluate(() => nrOpen(NOTIFS.find(n => n.kind === 'buddy_accepted'))); await pg.settle(300);
    T(tag('点开「成为球友了」→ Zoe 的球员卡，标为已读'), await pg.evaluate(W => { const el = W ? document.querySelector('#modal') : document.querySelector('#sheet'); return /Zoe/.test(el.textContent) && NOTIFS.find(n => n.kind === 'buddy_accepted').read }, W));
    await toMe(); await pg.settle(200);
    await pg.evaluate(() => nrOpen(NOTIFS.find(n => n.kind === 'buddy_request'))); await pg.settle(300);
    T(tag('点开「想加你为球友」→ 确认页（名字、刚刚扫了你的码、确认 / 忽略、忽略不会通知 TA）'), /Xin.*刚刚扫了你的码，想加你为球友.*确认.*忽略.*忽略不会通知 TA/.test(await layer() || ''), await layer());

    // —— 确认（真实点击）：POST accept → 页面：Xin 进了球友、待确认少一条 → 清空内存 → 重读 → 还在
    await noFx(); await pg.click(W ? '#modal [data-act="bdAccept"]' : '#sheet [data-act="bdAccept"]'); await pg.settle(500);
    T(tag('确认：发 POST /api/buddies/requests/:id/accept'), S.posts.join() === 'accept:' + RX, S.posts);
    T(tag('确认：弹层关了，有提示'), (await layer()) === null && /成为球友了/.test(await toastTxt()), await toastTxt());
    await toMe(); await pg.settle(200);
    const want1 = 'REQ:Yan | <img/扫码 | Zoe/扫码 | Pat/1 场';
    T(tag('确认后页面：Xin 进了我的球友（最新的在前），只剩 Yan 的待确认'), await sec() === want1, await sec());
    T(tag('确认后这条通知不再算待处理、已读'), await pg.evaluate(() => { const n = NOTIFS.find(n => n.kind === 'buddy_request'); return !nrTodo(n) && n.read }));
    T(tag('确认：清空内存 → 重读 → 还在'), await reread() === want1, await sec());

    // —— 忽略（从「我的球友」的待确认行进入）：POST ignore → 页面不再有 Yan → 重读 → 还是没有
    await until(async () => (await sec() || '').includes('REQ:Yan')); await noFx(); await pg.click('.bd-req[data-act="bdOpen"]'); await until(async () => (await layer()) !== null);
    T(tag('点待确认行 → 确认页（Yan，3 小时前）'), /Yan.*3 小时前扫了你的码/.test(await layer() || ''), await layer());
    await noFx(); await pg.click(W ? '#modal [data-act="bdIgnore"]' : '#sheet [data-act="bdIgnore"]'); await pg.settle(500);
    T(tag('忽略：发 POST …/ignore，提示「TA 不会收到通知」'), S.posts[1] === 'ignore:' + RY && /TA 不会收到通知/.test(await toastTxt()), [S.posts, await toastTxt()]);
    await toMe(); await pg.settle(200);
    const want2 = '<img/扫码 | Zoe/扫码 | Pat/1 场';
    T(tag('忽略后页面：没有待确认了'), await sec() === want2, await sec());
    T(tag('忽略：清空内存 → 重读 → 还是没有'), await reread() === want2, await sec());

    // —— 处理失败（别的设备已经处理过 / 已失效）：提示 + 以服务器为准，不显示成球友
    const RW = '10000000-0000-4000-8000-000000000003'; S.cards[Y] = card(Y, 'Yan', 2002); S.incoming = [{ id: RW, from: Y, at: iso(-1), exp: iso(23) }];
    await reread(); await until(async () => (await sec() || '').includes('REQ:Yan')); await noFx(); await pg.click('.bd-req[data-act="bdOpen"]'); await until(async () => (await layer()) !== null); S.failNext = 'buddy_request_ended';
    await noFx(); await pg.click(W ? '#modal [data-act="bdAccept"]' : '#sheet [data-act="bdAccept"]'); await pg.settle(600);
    T(tag('确认失败：提示「已经处理过或失效了」'), /已经处理过或失效了/.test(await toastTxt()), await toastTxt());
    await toMe(); await pg.settle(200);
    T(tag('确认失败：页面以服务器为准（Yan 不是球友，待确认也没了）'), await sec() === want2, await sec());

    // —— 全部球友列表（> 8 位才有入口；这里直接打开，断言内容和埋点）
    await pg.evaluate(() => bdListOpen()); await pg.settle(300);
    T(tag('全部球友：3 位，写清来源（「仅你可见」只在区块标题写一次）'), /3 位.*Xin.*当面扫码认识.*Zoe.*当面扫码认识.*Pat.*一起打过 1 场/.test(await layer() || ''), await layer());
    await toMe(); await pg.settle(200);

    // —— 刷新：服务器慢时先画快照里的球友（不先少一块），读完以服务器为准
    await pg.settle(1200); S.slowMe = 2500; S.buddies.push({ user_id: Y, since: iso(0) });
    await pg.reload(); await pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 5000 }).catch(e => { throw new Error('刷新后等 ME 恢复超时（R003）：' + e.message) }); await toMe(); await pg.waitForTimeout(150);   // 要看「数据还没回来」的画面：不能用 settle（会等在途请求）
    T(tag('刷新：还没读回来时先画快照里的球友（少遇到的 Lou 也不闪出来）'), await sec() === want2, await sec());
    await until(async () => (await sec() || '').includes('Yan'), 40); S.slowMe = 0;
    T(tag('刷新：读回来后换成服务器上的（换设备加的也在）'), /Yan\/扫码/.test(await sec() || ''), await sec());

    // —— 退出登录：清掉。先等进行中的读取都结束 —— 读取途中退出、回来后又套用上去是 0495 原有的竞态，单独修（见 PR 描述），这里不让它干扰本测试
    await pg.evaluate(async () => { try { await NBQ_PULL_P } catch (_) { } }); await pg.settle(1500);
    await pg.evaluate(() => { sbaLogout(); render() }); await pg.settle(400); await toMe(); await pg.settle(200);
    const out = await pg.evaluate(() => ({ dom: !!document.querySelector('.bd'), ok: BUDDY.ok, n: BUDDY.list.length + BUDDY.incoming.length, me: !!ME }));
    T(tag('退出登录：没有「我的球友」，内存里也清掉了'), !out.dom && !out.ok && out.n === 0 && !out.me, [out, S.log.slice(-8)]);
    T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`buddies: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
