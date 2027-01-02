// 点推送进来（?n= / ?t= / SW 消息）：通知、会话读回来之前用户已经去别处，不能再切页 / 开聊天盖上来（11-29，同类 0494）。
//   为什么：读完直接 closeSheet、closeDetail、切通知页或打开会话；普通启动有未读通知时也会被切到通知页（fresh 被当成 force）。
//   查什么（两端，把接口卡住）：① ?n= 读通知途中换页 ② ?t= 读会话 / 读消息途中换页 ③ 页面开着收到 SW 消息后换页
//     以上都停在原处、给可点入口、点入口打开  ④ 没换页：照旧打开（含点推送时本来开着的弹层照旧关掉）⑤ 不是点推送进来的：不切页
//     ⑦ 本机快照里已有这条通知时冷启动（含要先重读的申请通知）；聊天推送标已读的时机
//     ⑥ 弹层 / 弹窗（含带「上一层」的、消息浮层、详情）开着时点入口：全部收起，看得到通知页 / 会话（同 share_link_late ⑧）
//   页面开着时的消息一律由真 sw.js 从发送程序的推送数据生成，不手造：手造的带会话号，真 sw.js 发的没带（11-30）。
//   查不到什么：真机系统通知；本来开着弹层 / 详情、等待中只把它关掉（0494「只关掉东西不算」）。
//     ⑨ 聊天推送 / ⑪ 通知推送在别的页签触发、返回前切回首页：不盖、不切页、给入口
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const vm = require('vm'); const { pathToFileURL } = require('url');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', HOST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', G1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', T1 = '22222222-2222-4222-8222-222222222222';
const card = (id, nick, no) => ({ id, member_no: no, nickname: nick, last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'green', card_theme: 'court', created_at: '2026-01-01T00:00:00Z' });
const V1 = '11111111-1111-4111-8111-111111111111';
const VENUE = { id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 };
const GAME = { id: G1, share_code: 'Ab3k', host_id: HOST, host_nickname: 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: '2026-10-16T08:00:00Z', duration_min: 120, game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5, note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 3 };
const CHAT = n => '?t=' + T1 + '&n=' + n + '&k=chat';   // 真实推送网址：?t=会话 + sw.js 追加的 n / k
const gate = () => { let open; const p = new Promise(r => open = r); return { p, open } };
const N_OK = { id: 9, kind: 'approved', game_id: G1 }, N_CHAT = { id: 9, kind: 'chat', thread_id: T1 };   // 库里的通知行
// 点系统通知时页面收到什么：发送程序的推送数据（pushText + sender.mjs pushTo 加的 url，pg/notify 守着）→ 真 sw.js 的 push → notificationclick
async function swSends(n) {
  const { pushText } = await import(pathToFileURL(path.join(DIR, 'server/notify/rules.mjs')).href);
  const payload = pushText(n, {}); payload.data.url = '/melbourne/' + (n.thread_id ? '?t=' + n.thread_id : '');
  const L = {}; let data, msg, done;
  const waitUntil = x => { done = x }, clients = { matchAll: async () => [{ focus: async () => { }, postMessage: m => { msg = m } }], openWindow: async () => { } };
  vm.runInNewContext(fs.readFileSync(path.join(DIR, 'sw.js'), 'utf8'), { URL, clients, self: { addEventListener: (t, f) => { L[t] = f }, location: { origin: 'https://nanbanqiu.app' }, registration: { showNotification: async (_, o) => { data = o.data } } } });
  L.push({ data: { json: () => JSON.parse(JSON.stringify(payload)) }, waitUntil }); await done;
  L.notificationclick({ notification: { data, close() { } }, waitUntil }); await done;
  return JSON.parse(JSON.stringify(msg));
}
(async () => {
  { const m = await swSends(N_CHAT); T('sw.js 点开聊天推送：发给页面的消息带会话号', m.type === 'nbq_open_notif' && m.kind === 'chat' && m.thread_id === T1, m) }
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${f} ${s}`;
    const open = async (url, S = {}) => {
      S.hold = S.hold || {}; S.api = [];
      const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      await ctx.addInitScript(() => { localStorage.setItem('nbq_ff_ao', '0'); localStorage.setItem('nbq_ff_intro', '1'); window.AN_LOG = [] });   // 引导条显式开：澳网期间默认关（到 2027-02-01），测试不随日期变
      await ctx.addInitScript(() => localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: 4e9, uid: 'sb-1', phone: '61412345678' })));
      await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
        const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) }); S.api.push(p);
        if (S.hold[p]) await S.hold[p];
        const me = { ...card(ME, 'Sam', 1288), gender: null, club_ids: [], pact_accepted_at: '2026-01-01T00:00:00Z' };
        if (r.request().method() !== 'GET') return J(200, { ok: true });
        if (p === '/api/venues') return J(200, { venues: [VENUE] });
        if (p === '/api/games') return J(200, { games: [GAME] });
        if (p === '/api/me') return J(200, { registered: true, user: me });
        if (p === '/api/games/mine') return J(200, { games: [GAME], participants: [], profiles: { [ME]: me, [HOST]: card(HOST, 'Host', 1200) } });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
        if (p === '/api/notifications') return J(200, { notifications: [{ id: 9, kind: S.kind || 'approved', game_id: G1, actor_id: HOST, read_at: null, created_at: '2026-10-14T01:00:00Z' }] });
        if (p === '/api/profiles') return J(200, { profiles: { [HOST]: card(HOST, 'Host', 1200) } });
        if (p === '/api/threads' && S.threadsFail) return J(500, { error: 'server' });
        if (p === '/api/threads') return J(200, { threads: [{ id: T1, kind: 'dm', game_id: null, other_id: HOST, last_body: '周六见', last_at: '2026-10-14T01:00:00Z', last_sender: HOST, unread: true }] });
        if (p === `/api/threads/${T1}/messages`) return J(200, { messages: [{ id: 1, sender_id: HOST, body: '周六见', created_at: '2026-10-14T01:00:00Z' }] });
        return J(404, { error: 'not_found' }) });
      await pg.route(u => !/^https:\/\/nanbanqiu\.app\//.test(u.toString()), r => r.abort());
      await pg.goto('https://nanbanqiu.app/' + url); await pg.settle(600);
      const until = async (fn, n = 40) => { const t0 = Date.now(); while (Date.now() - t0 < n * 200) { try { if (await fn()) return true } catch (_) { } await new Promise(r => setTimeout(r, 100)) } return false };
      const at = () => pg.evaluate(() => ({ tab: UI.tab, msg: UI.msgTab, chat: !!document.querySelector('#cxMsgs') && !!document.querySelector('#sbg.show,#mbg.show,#pop.show') }));
      const goTab = t => pg.click(`${W ? '#tabs' : '#tabbar'} [data-tab="${t}"]`);
      const chip = () => pg.evaluate(() => { const c = document.getElementById('lateChip'); return c ? c.innerText.replace(/\s+/g, ' ') : '' });
      const asked = async p => until(async () => S.api.includes(p));
      const swMsg = async n => pg.evaluate(d => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: d })), await swSends(n));
      const perf = () => pg.evaluate(() => AN_LOG.filter(e => e.ev === 'perf_timing').map(e => e.props));
      const timed = async kind => until(async () => (await perf()).some(p => p.kind === kind && Number.isInteger(p.ms) && p.ms >= 0));
      return { pg, ctx, errs, S, until, at, goTab, chip, asked, swMsg, perf, timed };
    };
    const idle = () => new Promise(r => setTimeout(r, 1500));
    const hold = (S, p) => { const g = gate(); S.hold = { ...S.hold, [p]: g.p }; return () => { delete S.hold[p]; g.open() } };
    const onNtf = a => a.tab === 'notif' && a.msg === 'ntf';
    const msgs = `/api/threads/${T1}/messages`, read = `/api/threads/${T1}/read`, reads = s => s.S.api.filter(p => p === read).length;
    // 网页端不订阅推送、通知推送不切页（只有手机端 ?n= / 通知类消息有画面动作）
    const cases = [...(W ? [] : [['① ?n= 读通知途中换页', '?n=9', '/api/notifications', null, onNtf], ['③ 开着页面收到通知消息后换页', '', '/api/notifications', N_OK, onNtf]]),
      ['② ?t= 读会话途中换页', CHAT(9), '/api/threads', null, a => a.chat],
      ['③ 开着页面收到聊天消息（本地还没这个会话）后换页', '', msgs, N_CHAT, a => a.chat]];
    for (const [name, url, api, msg, opened] of cases) {
      const S = {}; let release = msg ? null : hold(S, api); const s = await open(url, S);
      if (msg) { if (!(await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1)))) throw new Error(tag(name + '：等登录和会话读入超时（R003）')); await idle(); if (msg.kind === 'chat') await s.pg.evaluate(() => THREADS.splice(0)); release = hold(S, api); S.api.length = 0; await s.swMsg(msg) }
      await s.asked(api); await s.goTab('mine'); await s.pg.settle(200); release();
      if (!(await s.until(async () => !!(await s.chip()) || opened(await s.at())))) throw new Error(tag(name + '：等入口出现或直接打开超时（R003）')); await idle();
      let a = await s.at(); const chat = url.startsWith('?t=') || !!(msg && msg.kind === 'chat');
      if (chat) T(tag(name + '：还没点开，不标已读'), reads(s) === 0, s.S.api);
      T(tag(name + '：停在「我的」，不盖上来'), a.tab === 'mine' && !a.chat, a);
      T(tag(name + '：给可点的入口'), /新(通知|消息)/.test(await s.chip()), await s.chip());
      if (await s.chip()) { await s.pg.click('#lateChip');
        T(tag(name + '：点入口打开，入口收起'), await s.until(async () => opened(await s.at())) && !(await s.chip()), { at: await s.at(), chip: await s.chip() });
        if (chat) T(tag(name + '：点开后标已读'), await s.until(async () => reads(s) === 1), s.S.api) }
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close();
    }
    // ⑨：在别的页签收到聊天消息、读完之前切回首页（lateAway 不把首页算离开，页签要单独比）
    for (const [where, api] of [['读会话', '/api/threads'], ['读消息', msgs]]) {
      const name = `⑨ 别的页签收到聊天消息、${where}途中回首页`, s = await open('', {}); if (!await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1))) throw new Error(tag(name) + '：没等到登录和会话读入'); await idle();
      // 首次切页签可能弹引导层（本身就算「离开」）：先走一遍、收掉
      const drop = async () => { await s.pg.evaluate(() => sbaDropLayers()); await s.pg.settle(500) };
      await s.goTab('mine'); await drop(); await s.goTab('disc'); await drop(); await s.goTab('mine'); await drop();
      await s.pg.evaluate(() => THREADS.splice(0));   // 会话是刚建的：要先读列表（已有的会话先画后取，不用等，见 ⑬）
      const release = hold(s.S, api); s.S.api.length = 0; await s.swMsg({ kind: 'chat', thread_id: T1 });
      if (!await s.asked(api)) throw new Error(tag(name) + '：没等到请求 ' + api);
      await s.goTab('disc'); await s.pg.settle(200); release();
      T(tag(name + '：读完有入口或打开了'), await s.until(async () => !!(await s.chip()) || (await s.at()).chat)); await idle(); const a = await s.at();
      T(tag(name + '：停在首页，不盖上来、不标已读'), a.tab === 'disc' && !a.chat && reads(s) === 0, { at: a, api: s.S.api });
      T(tag(name + '：给可点的入口'), /新消息/.test(await s.chip()), await s.chip());
      if (await s.chip()) { await s.pg.click('#lateChip');
        T(tag(name + '：点入口打开并标已读'), await s.until(async () => (await s.at()).chat && reads(s) === 1), s.S.api) }
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ⑪：通知消息同 ⑨（只有手机端会切通知页）。回首页（从别的页签 / 通知页）→ 停住给入口；自己走到通知页、或一直停在首页没动 → 照旧打开、不出入口
    for (const [from, to, label] of W ? [] : [['mine', 'disc', '回首页'], ['mine', 'notif', '自己去通知页'], ['disc', null, '没动'], ['notif', 'disc', '回首页']]) {
      const name = `⑪ 在 ${from} 页收到通知消息、读通知途中${label}`, s = await open('', {}); if (!await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1))) throw new Error(tag(name) + '：没等到登录和会话读入'); await idle();
      const drop = async () => { await s.pg.evaluate(() => sbaDropLayers()); await s.pg.settle(500) };
      // 通知页没有底栏按钮，从页头铃铛进
      const bell = () => s.pg.click('[data-tab="notif"]:visible');
      await s.goTab('mine'); await drop(); await bell(); await drop(); await s.goTab('disc'); await drop(); await s.goTab('mine'); await drop();
      if (from !== 'mine') { await (from === 'notif' ? bell() : s.goTab(from)); await drop() }
      T(tag(name + '：前置，起点页签对'), (await s.at()).tab === from, await s.at());
      const release = hold(s.S, '/api/notifications'); s.S.api.length = 0; await s.swMsg(N_OK);
      if (!await s.asked('/api/notifications')) throw new Error(tag(name) + '：没等到请求 /api/notifications');
      if (to) await (to === 'notif' ? bell() : s.goTab(to)); await s.pg.settle(200); release();
      await idle(); await idle(); const a = await s.at();
      if (to === 'disc') {
        T(tag(name + '：停在首页，不切页'), a.tab === 'disc', a);
        T(tag(name + '：给可点的入口'), /新通知/.test(await s.chip()), await s.chip());
        if (await s.chip()) { await s.pg.click('#lateChip'); T(tag(name + '：点入口打开通知页'), await s.until(async () => onNtf(await s.at())), await s.at()) } }
      else T(tag(name + '：进 / 停在通知页，不出入口'), onNtf(a) && !(await s.chip()), { at: a, chip: await s.chip() });
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ⑭ 点聊天推送、本地没有这个会话、读会话列表失败：要给一句话，不能没反应（#1067）
    { const name = '⑭ 读会话失败要有提示', S = {}, s = await open('', S); if (!await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1))) throw new Error(tag(name) + '：没等到登录和会话读入'); await idle();
      await s.pg.evaluate(() => THREADS.splice(0)); S.threadsFail = true; await s.swMsg(N_CHAT);
      T(tag(name), await s.until(async () => /消息加载失败/.test(await s.pg.evaluate(() => document.body.innerText))), await s.pg.evaluate(() => document.body.innerText.slice(-200)));
      T(tag(name + '：页面没报错'), !s.errs.length, s.errs); await s.ctx.close(); }
    // ⑬ 先画后取（#1630 第 2 项）：已有的会话不等消息就打开，读回来才标已读；本地没有的，列表和消息一起读
    { const name = '⑬ 先画后取', s = await open('', {}); if (!await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1))) throw new Error(tag(name) + '：没等到登录和会话读入'); await idle();
      let release = hold(s.S, msgs); s.S.api.length = 0; await s.swMsg(N_CHAT);
      T(tag(name + '：消息还没回来，会话已经打开'), await s.until(async () => (await s.at()).chat, 15) && reads(s) === 0, { at: await s.at(), api: s.S.api });
      release(); T(tag(name + '：读回来后标已读一次'), await s.until(async () => reads(s) === 1), s.S.api);
      await s.pg.evaluate(() => { sbaDropLayers(); THREADS.splice(0) }); await s.pg.settle(500);
      release = hold(s.S, '/api/threads'); s.S.api.length = 0; await s.swMsg(N_CHAT);
      T(tag(name + '：列表没回来时消息请求已发出（并行）'), await s.asked(msgs), s.S.api); release();
      T(tag(name + '：之后打开'), await s.until(async () => (await s.at()).chat), await s.at());
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ④：没换页：照旧打开，不出入口
    for (const [name, url, opened] of [...(W ? [] : [['④ ?n= 没换页', '?n=9', onNtf]]), ['④ ?t= 没换页', CHAT(9), a => a.chat]]) {
      const s = await open(url, {});
      T(tag(name + '：照旧打开，不出入口'), await s.until(async () => opened(await s.at())) && !(await s.chip()), { at: await s.at(), chip: await s.chip() });
      if (/\?t=/.test(url)) T(tag(name + '：标已读一次'), await s.until(async () => reads(s) === 1), s.S.api);
      if (/\?t=/.test(url)) T(tag(name + '：记冷启动耗时（#1630）'), await s.timed('push_cold'), await s.perf());
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ④：点推送时本来开着弹层：照旧关掉并打开
    for (const [name, msg, opened] of [...(W ? [] : [['④ 开着弹层收到通知消息', N_OK, onNtf]]), ['④ 开着弹层收到聊天消息', N_CHAT, a => a.chat]]) {
      const s = await open('', {}); if (!(await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1)))) throw new Error(tag(name + '：等登录和会话读入超时（R003）')); await idle();
      await s.goTab('mine'); await s.pg.evaluate(() => { const h = '<div id="oldLayer">旧弹层</div>'; typeof openSheet === 'function' ? openSheet(h) : openModal(h) }); await s.pg.settle(300);
      await s.swMsg(msg);
      if (msg.kind === 'chat') T(tag(name + '：标已读一次'), await s.until(async () => reads(s) === 1), s.S.api);
      if (msg.kind === 'chat') T(tag(name + '：记热打开耗时（#1630）'), await s.timed('push_warm'), await s.perf());
      T(tag(name + '：关掉旧弹层并打开，不出入口'), await s.until(async () => opened(await s.at())) && !(await s.chip()) && await s.pg.evaluate(() => !document.querySelector('#sbg.show #oldLayer')), { at: await s.at(), chip: await s.chip() });
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ⑩：正开着这个会话、输入框里打了一半，又点同一会话的推送：不收弹层、草稿还在（#1067 第 1 项）
    { const s = await open('', {}); T(tag('⑩ 前置：登录和会话读入'), await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1))); await idle();
      await s.pg.evaluate(t => openThread(t), T1); const shown = await s.until(async () => (await s.at()).chat && reads(s) === 1); T(tag('⑩ 前置：会话已打开'), shown, await s.at());
      T(tag('⑩ 点开会话记耗时（#1630）'), await s.timed('chat'), await s.perf());
      await s.pg.fill('#cxIn', '写到一半的草稿'); s.S.api.length = 0; await s.swMsg(N_CHAT); T(tag('⑩ 开着同一会话点推送：标已读'), await s.until(async () => reads(s) === 1), s.S.api); await idle();
      const st = await s.pg.evaluate(() => ({ v: (document.querySelector('#cxIn') || {}).value, on: cxOn(UI.__t || CXCUR) }));
      T(tag('⑩ 开着同一会话点推送：草稿还在、会话没被收掉'), st.v === '写到一半的草稿' && st.on, st);
      T(tag('⑩ 开着同一会话点推送：仍标已读、不出入口'), reads(s) === 1 && !(await s.chip()), { api: s.S.api, chip: await s.chip() });
      T(tag('⑩ 没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ⑥：别的弹层开着时点入口：收起后打开，目标不能画在弹层底下、也不能只退一层
    for (const [name, url, api, chat] of [...(W ? [] : [['⑥ 弹层开着时点通知入口', '?n=9', '/api/notifications', false]]), ['⑥ 弹层开着时点消息入口', CHAT(9), '/api/threads', true]]) {
      const S = {}, release = hold(S, api), s = await open(url, S); await s.asked(api);
      await s.pg.evaluate(([W, G1]) => { if (W) { openModal('<div class="m-b">别的弹窗</div>'); UI.modalBack = () => openModal('<div class="m-b">上一层</div>'); document.querySelector('#pop').classList.add('show') }
        else { openDetail(G1); openSheet('<div>别的弹层</div>'); UI.sheetBack = () => openSheet('<div>上一层</div>') } }, [W, G1]); await s.pg.settle(300); release();
      T(tag(name + '：给可点的入口'), await s.until(async () => /新(通知|消息)/.test(await s.chip())), await s.chip());
      if (await s.chip()) { await s.pg.click('#lateChip'); await idle();
        const left = await s.pg.evaluate(() => [...document.querySelectorAll('#sbg.show,#sheet.show,#mbg.show,#pop.show,#detail.show')].map(e => e.id)), a = await s.at();
        const want = chat ? (W ? ['mbg'] : ['sheet', 'sbg']) : [];
        T(tag(name + '：旧弹层全部收起，看得到目标'), left.sort().join() === want.sort().join() && (chat ? a.chat : onNtf(a)), { left, at: a }) }
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ⑦：本机快照里已有这条通知时冷启动：anBoot 先按快照打开它的去处，那是本流程自己开的（独立复核发现）
    for (const kind of ['approved', 'request']) for (const move of [false, true, 'disc']) {
      if (!move && W) continue; if (move && kind === 'approved') continue; if (move === 'disc' && W) continue;   // 同步打开的去处一启动就开了，来不及换页
      const name = `⑦ 快照冷启动 ${kind}` + (move ? (move === 'disc' ? ' 读数据途中去别页再回首页' : ' 读数据途中换页') : ' 没操作'), S = { kind }, s = await open('', S);
      const snap = () => s.pg.evaluate(() => /"id":9\b/.test(localStorage.getItem('nbq_snap') || ''));
      T(tag(name + '：前置，快照里有这条通知'), await s.until(snap), await s.pg.evaluate(() => (localStorage.getItem('nbq_snap') || '').slice(0, 300)));
      const release = hold(S, '/api/games/mine'); S.api.length = 0; await s.pg.goto('https://nanbanqiu.app/?n=9&k=' + kind); await s.pg.settle(600);
      if (move) { await s.goTab('mine'); await s.pg.settle(200) }
      if (move === 'disc') { await s.pg.evaluate(() => sbaDropLayers()); await s.pg.settle(300); await s.goTab('disc'); await s.pg.settle(200) }
      release(); await s.asked('/api/notifications'); await idle(); await idle(); const a = await s.at();
      if (move) { T(tag(name + '：停在原处，给入口'), a.tab === (move === 'disc' ? 'disc' : 'mine') && await s.pg.evaluate(() => !UI.detail && !UI.sel) && /新通知/.test(await s.chip()), { at: a, chip: await s.chip() }) }
      else T(tag(name + '：进通知页，不出入口'), (kind === 'request' || onNtf(a)) && !(await s.chip()), { at: a, chip: await s.chip(), detail: await s.pg.evaluate(() => UI.detail) });
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ⑫：点页签记耗时（#1630 第 1 项），只带毫秒和页签名；点当前页签不记
    { const s = await open('', {}); if (!(await s.until(async () => await s.pg.evaluate(() => !!ME && THREADS.length === 1)))) throw new Error(tag('⑫：等登录和会话读入超时（R003）')); await idle(); await s.pg.evaluate(() => sbaDropLayers());
      await s.goTab('mine'); T(tag('⑫ 切页签记耗时'), await s.timed('tab'), await s.perf());
      await s.goTab('mine'); await s.pg.settle(300); const L = await s.perf();
      T(tag('⑫ 再点当前页签不记；属性只有 kind / ms / tab'), L.length === 1 && Object.keys(L[0]).sort().join() === 'kind,ms,tab' && L[0].tab === 'mine', L); await s.ctx.close() }
    // ⑤：普通启动（有未读通知）：不切到通知页
    { const s = await open('', {}); await s.asked('/api/notifications'); if (!(await s.until(async () => await s.pg.evaluate(() => NOTIFS.length === 1)))) throw new Error('等通知读入超时（R003）'); await idle();
      const a = await s.at(); T(tag('⑤ 普通启动有未读通知：停在首页'), a.tab === 'disc' && !a.chat && !(await s.chip()), a); await s.ctx.close() }
  }
  await b.close();
  console.log(`push_open_late: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
