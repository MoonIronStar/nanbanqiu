// 登录在使用途中失效（11-29 排查「登录后页面乱跳」时发现）：续期被服务端拒后只删了 nbq_sb，内存里的「我」、快照还在，
//   页面仍显示本人资料，之后的请求全是 401 login_required，刷新页面才变成未登录。
//   查什么（两端，全部断言页面文字）：① 使用途中撤销 → 立即回到未登录、清快照和交接码、给一句提示、公开球局不重复
//     ② 开着球局详情时撤销 → 详情关掉、不报脚本错误  ③ 开着弹层时撤销 → 弹层收起
//     ④ 别的标签清掉了登录 → 下一次请求时本页也回到未登录  ⑤ 启动时（画着快照）撤销 → 未登录 + 提示
//     ⑥ 断网 / 429 / 5xx：保留登录、页面不变、不提示  ⑦ 接口先回 401（开着详情）：同样回到未登录
//   PR 891 复核后续：⑧ 续期不经接口层被拒也立即回到未登录；调用方跟着弹错误提示时，「登录已失效」仍留在最后
//     ⑨ 操作进行中失效（点开聊天、赛后点选、发消息、发邀约……）不报脚本错误  ⑩ 挂在 body 上的浮层一起收起
//     ⑪ 登录记录凭空消失仍记 partial_clear；别的标签主动退出（标记一起清了）不记
//   #906：⑫ 网页端场边发帖 / 回复时撤销：发布框、帖子弹层保留，草稿还在，再点弹登录层；重复举报（另一台设备举过）及其读回途中失效
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', HOST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', V1 = '11111111-1111-4111-8111-111111111111', G1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', G2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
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
    const ended = () => ({ ...game(), id: G2, share_code: 'Zz9q', starts_at: new Date(S.now - 5 * 3600e3).toISOString() });
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), m = r.request().method(), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (S.hold === m + ' ' + p) { S.hold = null; await new Promise(res => { S.release = res }) }
      if (S.leave401 && m === 'DELETE') return J(401, { error: 'session_revoked' });
      if (S.sideFail && m === 'POST' && p.startsWith('/api/sideline/')) return J(S.sideFail, { error: S.sideFail === 401 ? 'session_revoked' : 'rate_limited' });
      if (m === 'POST' && p.startsWith('/api/sideline/')) (S.sent ||= []).push(r.request().postDataJSON().body);
      if (S.dup && m === 'POST' && p === '/api/reports') return J(409, { error: 'report_duplicate' });
      if (m !== 'GET') return J(200, { ok: true, id: 'srv-1' });
      const post = { id: G1, user_id: HOST, city: 'melb', body: '有人打夜场吗', photos: [], replies_open: true, publish_at: new Date(S.now - 6e4).toISOString(), balls: 0, replies: 0 }, profiles = { [HOST]: { nickname: 'Host' } };
      if (p === '/api/sideline/feed') return J(200, { posts: [post], next: null, topics: {}, profiles });
      if (p === '/api/sideline/posts/' + G1) return J(200, { post, replies: [], topics: {}, profiles });
      if (p === '/api/me' && !r.request().headers().authorization) return J(401, { error: 'login_required' });
      if (p === '/api/venues') return J(200, { venues: VENUES });
      if (p === '/api/me') return J(200, { registered: true, user: USER });
      if (p === '/api/games') return J(200, { games: [game()] });
      if (p === '/api/games/mine' && S.api401) return J(401, { error: 'session_revoked' });
      if (p === '/api/games/mine') return J(200, { games: [ended()], participants: [[HOST, 'host'], [ME, 'player']].map(([id, role]) => ({ game_id: G2, user_id: id, role, status: 'approved' })), profiles: { [HOST]: { ...USER, id: HOST, member_no: 1200, nickname: 'Host' } } });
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
    const login = async () => { await pg.evaluate(() => { try { sessionStorage.setItem('nbq_a2hs_first', '1') } catch (_) { } bdgClose(true); document.getElementById('imgSaveBox')?.remove(); openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }); await pg.fill('#otp', '123456');
      await pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 10000 }).catch(e => { throw new Error('登录后等 ME 就绪超时（R003）：' + e.message) }); await pg.settle(800); await toMe(); await pg.evaluate(() => nbqSnapSave()); await pg.settle(300) };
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
    // ⑤b 同上但没有快照可画（隔了很久才开，#1563）：启动时还没有「我」，本机位置也要清掉
    S.refresh = 'ok'; await login(); await expire(); await pg.evaluate(() => { nbqSnapClear(); setLoc(-37.878, 145.165, 'Glen Waverley', 'gps', 20) }); S.refresh = 400;
    await pg.addInitScript(() => { try { if (sessionStorage.getItem('nbq_t_nosnap')) localStorage.removeItem('nbq_snap') } catch (_) { } }); await pg.evaluate(() => sessionStorage.setItem('nbq_t_nosnap', '1'));
    await pg.reload(); await ready(); await pg.settle(400); await pg.evaluate(() => sessionStorage.removeItem('nbq_t_nosnap'));
    const l = await pg.evaluate(() => ({ me: !!ME, sb: localStorage.getItem('nbq_sb'), loc: localStorage.getItem('nbq_loc'), src: LOC.source }));
    T(tag('启动时撤销、没有快照：本机定位清掉'), !l.me && l.sb === null && !/Glen Waverley/.test(l.loc || '') && l.src === 'default', l);

    // ⑦ 令牌还没过期、接口先回 401（服务端撤销了登录交接出来的登录等），当时开着球局详情
    S.refresh = 'ok'; await login(); await clearToast();
    await pg.evaluate(([w, g]) => { if (w) { UI.tab = 'disc'; UI.sel = g; render() } else { go('disc'); openDetail(g) } }, [W, G1]); await pg.settle(400);
    S.api401 = true; await pg.evaluate(() => nbqFresh(true)); await pg.settle(900); S.api401 = false; await toMe(); await pg.settle(300); s = await st();
    T(tag('接口回 401：回到未登录页面，清登录和快照，给一句提示，公开球局一份'), loggedOut(s) && !s.sb && !s.snap && s.games === 1 && s.toast.includes(LOST), brief(s));

    // ⑧ 续期被拒不经接口层（直接调 fresh）：onLost 自己就要把页面带回未登录
    S.refresh = 'ok'; await login(); await clearToast(); await expire(); S.refresh = 400; await pg.evaluate(() => SBA.fresh()); await pg.settle(900); s = await st();
    T(tag('续期直接被拒（没有接口请求兜底）：立即回到未登录，有提示'), loggedOut(s) && !s.snap && s.toast.includes(LOST), brief(s));
    // ⑧ 写操作回 401：调用方紧接着弹自己的错误提示，最后留下的要是「登录已失效」
    S.refresh = 'ok'; await login(); await clearToast(); S.leave401 = true; await pg.evaluate(g => nbqLeave(g), G1); await pg.settle(900); S.leave401 = false; s = await st();
    T(tag('写操作回 401：最后留在屏幕上的是「登录已失效」，不是调用方的错误提示'), !s.me && s.toast.includes(LOST), s.toast);

    // ⑨ 操作进行中登录失效。hold = 这个请求停在路上，期间由别的请求发现撤销，然后它才成功返回；没有 hold = 操作自己的请求发现撤销
    const sheet = h => pg.evaluate(([w, h]) => { const x = eval(h); w ? openModal(x) : openSheet(x) }, [W, h]);
    const run = js => () => pg.evaluate(js => { eval(js) }, js), click = sel => () => pg.evaluate(s => document.querySelector(s).click(), sel);
    const ids = `const H='${HOST}',G='${G2}';`, th = `THREADS.push({id:'T1',type:'dm',members:[ME.id,'${HOST}'],srv:true});`;
    for (const c of [
      { n: '点开聊天', go: run(th + "openThread('T1')") },
      { n: '赛后点「多遇到」', setup: run(ids + 'rcOpen(G)'), go: click('.rc [data-rc="more"]') },
      { n: '赛后点好印象', setup: run(ids + 'rcOpen(G)'), go: async () => { await click('.rc [data-rcx="imp"]')(); await click('.rc [data-rcx="tag"]')() } },
      { n: '球员卡点「多遇到」', setup: () => sheet(`pcPrivHTML('${HOST}')`), go: click('[data-pcp="more"]') },
      { n: '球员卡送印象', setup: () => sheet(`kudosHTML('${HOST}')`), go: click('[data-sx="impPick"]') },
      { n: '发消息', hold: 'POST /api/threads/T1/messages', go: run(th + "CXCUR='T1';nbqSendMsg(THREADS[THREADS.length-1],'hi')") },
      { n: '发邀约', hold: 'POST /api/invites', go: run(ids + `nbqInviteSend({to:H,o:1,t:'18:00',e:'20:00',venue_id:'${V1}',game_type:'singles',note:''},'ok')`) },
      { n: '提交举报', hold: 'POST /api/reports', go: run(ids + "repPanel('user',H,'card');repSubmit('harass')") },
      { n: '重复举报读回', hold: 'GET /api/reports/mine', go: run(ids + "repPanel('user',H,'card');repSubmit('harass')"), setup: () => { S.dup = true } },
      { n: '重查举报', hold: 'GET /api/reports/mine', go: run(ids + "REPORTS.push({reporter_id:ME.id,target_type:'user',target_id:H,status:'open'});repOpen('user',H,'card')") },
      { n: '同意球友约定', setup: run('ME.pact_at=null;pactGate(()=>{})'), hold: 'POST /api/me/pact', go: click('[data-pact="ok"]') },
      { n: '加球友', hold: 'POST /api/buddies/requests', go: run(ids + 'bdAdd(H)') },
      { n: '等级动画的定时器', go: run('LVREC[ME.id]={lv:1,seen:false};BDG[ME.id]={};bdgAuto();sbaLost()') },
    ]) {
      S.refresh = 'ok'; await login(); await clearToast(); if (c.setup) await c.setup(); await pg.settle(300); const n0 = errs.length;
      if (c.hold) { S.hold = c.hold; S.release = null; await c.go(); if (!(await pg.until(() => !!S.release, 5000))) throw new Error('等挂起的请求发出（' + c.n + '）超时（R003）'); } else { await expire(); S.refresh = 400 }
      if (c.hold) { await expire(); S.refresh = 400; await pg.evaluate(() => nbqFresh(true)); await pg.settle(600); if (S.release) S.release() } else await c.go();
      await pg.settle(1200); s = await st();
      T(tag(`${c.n}时登录失效：不报脚本错误，停在未登录，提示是「登录已失效」`), errs.length === n0 && !s.me && s.toast.includes(LOST), [errs.slice(n0), s.toast]);
    }

    S.dup = false;
    // 重复举报（服务器上已有处理中的一条，读回拿不到也要认得出）：关面板、给提示、本机记下
    S.refresh = 'ok'; await login(); await clearToast(); S.dup = true; await run(ids + "REPORTS.length=0;repPanel('user',H,'card')")(); await pg.settle(600); await run(ids + "repSubmit('harass')")(); await pg.settle(900); S.dup = false;   // 等面板打开完再提交（真人点不到没出现的按钮）
    s = await pg.evaluate(([w, h]) => ({ open: document.getElementById(w ? 'mbg' : 'sheet').classList.contains('show'), known: !!repOpenOf('user', h), toast: document.getElementById('toast').textContent }), [W, HOST]);
    T(tag('重复举报：面板关掉，提示已举报过，本机认得出这条'), !s.open && s.known && s.toast.includes('你已经举报过'), s);

    // ⑫ 网页端场边：发帖 / 回复时撤销
    if (W) {
      const sb = x => pg.locator('#sbHost').locator(x), revoke = async () => { await expire(); S.refresh = 400; await pg.evaluate(() => nbqFresh(true)); await pg.settle(900) };
      const enter = async () => { S.refresh = 'ok'; await login(); await pg.evaluate(() => sbGo()); await sb('[data-s="home"] .ln').first().waitFor(); await pg.waitForTimeout(3500) };   // 场边每 3 秒查一次换账号，先让它认到已登录
      const gate = why => pg.evaluate(w => !ME && document.getElementById('mbg').classList.contains('show') && document.getElementById('modal').textContent.includes(w), why);
      const closeGate = async () => { await pg.evaluate(() => closeModal()); await pg.settle(500) };
      // 在弹出的登录层里重新登录，然后接着发（没自动发出去就再点一次），同一句只发出去一遍
      const resend = async (btn, text) => { S.refresh = 'ok'; S.sent = []; await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForFunction(() => typeof (document.getElementById('otp') || {}).oninput === 'function'); await pg.fill('#otp', '123456'); await pg.waitForFunction(() => !!ME); await pg.waitForTimeout(3500);
        if (!S.sent.length) await sb(btn).click(); await pg.settle(1500); T(tag(`重登后接着发：「${text}」发出去一次`), S.sent.join() === text, S.sent) };

      await enter(); await sb('[data-open]').click(); await sb('[data-ctext]').fill('撤销时的草稿'); await revoke();
      T(tag('场边发布框开着时撤销：框保留，草稿还在'), await sb('[data-ctext]').isVisible() && await sb('[data-ctext]').inputValue() === '撤销时的草稿');
      await sb('[data-cgo]').click(); await pg.settle(600);
      T(tag('撤销后点发布：弹登录层，草稿还在'), await gate('发布前') && await sb('[data-ctext]').inputValue() === '撤销时的草稿');
      await resend('[data-cgo]', '撤销时的草稿');

      await enter(); await sb('[data-open]').click(); await sb('[data-ctext]').fill('发出去才发现撤销'); S.sideFail = 401; await sb('[data-cgo]').click(); await pg.settle(1500); S.sideFail = 0;
      T(tag('场边发帖请求回 401：回到未登录，草稿放回输入框'), await pg.evaluate(() => !ME) && await sb('[data-in]').inputValue() === '发出去才发现撤销', await sb('[data-in]').inputValue());
      await sb('[data-open]').click(); await pg.settle(600); await sb('[data-cgo]').click(); await pg.settle(600);
      T(tag('发帖 401 后再发：弹登录层，草稿还在'), await gate('发布前') && await sb('[data-ctext]').inputValue() === '发出去才发现撤销');
      await resend('[data-cgo]', '发出去才发现撤销');
      await enter(); await sb('[data-open]').click(); await sb('[data-ctext]').fill('太频繁的草稿'); S.sideFail = 429; await sb('[data-cgo]').click(); await pg.settle(1500); S.sideFail = 0; await sb('[data-open]').click(); await pg.settle(600);
      T(tag('场边发帖回 429：点输入框，草稿还在'), await sb('[data-ctext]').inputValue() === '太频繁的草稿', await sb('[data-ctext]').inputValue());
      await sb('[data-cx]').first().click(); await pg.settle(500);

      await enter(); await sb(`[data-s="home"] [data-ln="${G1}"]`).click(); await sb('[data-rin]').fill('回复草稿'); S.sideFail = 401; await sb('[data-rsend]').click(); await pg.waitForTimeout(4500); S.sideFail = 0;   // 过一个换账号检查，首页重读、详情重画
      T(tag('场边回复请求回 401：帖子弹层保留，草稿还在'), await pg.evaluate(() => !ME) && await sb('[data-rin]').isVisible() && await sb('[data-rin]').inputValue() === '回复草稿');
      await sb('[data-rsend]').click(); await pg.settle(600);
      T(tag('回复 401 后再发：弹登录层，草稿还在'), await gate('回复前') && await sb('[data-rin]').inputValue() === '回复草稿');
      await resend('[data-rsend]', '回复草稿'); await pg.evaluate(() => sbGo());
    }

    // ⑩ 挂在 body 上的浮层
    for (const [n, js, sel] of [['徽章浮层', 'bdgShow(ME.id,BADGES[0][0])', '#bdgFx'], ['保存图片大图', "Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true});imgSave(new Blob(['x'],{type:'image/png'}),'a.png')", '#imgSaveBox'], ['晚到的浮动入口', "lateChip('球员卡在这儿',()=>{})", '#lateChip']]) {
      S.refresh = 'ok'; await login(); await run(js)(); await pg.settle(400); const had = await pg.evaluate(s => !!document.querySelector(s), sel);
      await expire(); S.refresh = 400; await pg.evaluate(() => nbqFresh(true)); await pg.settle(900);
      T(tag(`开着${n}时撤销：浮层收起`), had && !(await pg.evaluate(s => !!document.querySelector(s), sel)), had);
    }

    // ⑪ 丢登录埋点
    const spy = () => pg.evaluate(() => { window.__lost = []; if (!window.__spy) { window.__spy = 1; const t = track; track = function (n, p) { if (n === 'login_lost') window.__lost.push(p.reason); return t.apply(this, arguments) } } });
    for (const [n, drop, want] of [['登录记录凭空消失', ['nbq_sb'], 'partial_clear'], ['别的标签主动退出', ['nbq_sb', 'nbq_had_session'], '']]) {
      S.refresh = 'ok'; await login(); await spy(); await pg.evaluate(async k => { nbqLossCheck(); k.forEach(x => localStorage.removeItem(x)); await NBQ_NET.get('/api/games/mine') }, drop); await pg.settle(600);
      const got = await pg.evaluate(() => window.__lost.join()); T(tag(`${n}：login_lost 记「${want || '无'}」`), got === want, got);
    }

    T(tag('全程没有页面报错'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`session_lost: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
