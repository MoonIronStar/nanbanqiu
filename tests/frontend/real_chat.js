// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 5g-3 前台接入第 6 轮（6b）：聊天在真实模式（nanbanqiu.app）走接口（两端，假 Supabase + 有状态的假 /api）：
//   会话列表读入（最后一句 / 未读）· 点开读消息并标已读 · 发消息（失败提示、输入框保留）· 新消息轮询（输入到一半的字保留）· 球局群聊首次点开才在服务器建。
//   流程：先调接口 → 成功后重新读入 → 页面以服务器为准；点击走真实的 data-a 事件处理，不是直接调函数
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), HOST = U('b'), T1 = U('2'), T2 = U('3'), G1 = U('c');
const card = (id, n, no) => ({ id, member_no: no, nickname: n, last_initial: 'W', utr: 5.5, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', seal_roll: 3, card_theme: 'court', played: 4, hosted: 1, kudos: 2, level: 'fresh', gone: false });
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
let BASE = Date.now();
// 输入框节点与焦点（#1013）：markIn 记下当前节点并聚焦；sameIn(值) = 还是它、焦点在它上面、值相符
const inputKit = pg => {
  const inState = () => pg.evaluate(() => { const i = document.getElementById('cxIn'); return { same: i === window.__in, focus: !!i && document.activeElement === i, v: i && i.value } });
  return { inState,
    markIn: v => pg.evaluate(v => { const i = window.__in = document.getElementById('cxIn'); i.value = v; i.focus() }, v),
    typeIn: v => pg.evaluate(v => { const i = document.getElementById('cxIn'); i.value = v }, v),
    tapSend: () => pg.evaluate(() => document.querySelector('[data-cx="send"]').click()),
    sameIn: async v => { const s = await inState(); return s.same && s.focus && s.v === v } };
};
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const tag = s => `${f} ${s}`;
    const S = { idk: {}, drop: null, me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString() },
      msgs: { [T1]: [] }, t1read: false, t2: false, fail: null, log: [], bodies: {}, msgGets: 0, nextId: 100 };
    const iso = h => new Date(BASE + h * 36e5).toISOString();
    const game = () => ({ id: G1, share_code: 'Ab3k', host_id: HOST, host_nickname: 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: iso(30), duration_min: 90, game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5, note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 2, pending_count: 0, spots_left: 2 });
    const parts = () => [{ game_id: G1, user_id: HOST, role: 'host', status: 'approved', created_at: iso(-5), message: '' }, { game_id: G1, user_id: ME, role: 'player', status: 'approved', created_at: iso(-4), message: '' }];
    const threads = () => { const m = S.msgs[T1], l = m[m.length - 1];
      return [{ id: T1, kind: 'dm', game_id: null, other_id: HOST, last_body: l ? l.body : null, last_at: l ? l.created_at : null, last_sender: l ? l.sender_id : null, unread: !!l && l.sender_id !== ME && !S.t1read },
        ...(S.t2 ? [{ id: T2, kind: 'game', game_id: G1, other_id: null, last_body: null, last_at: null, last_sender: null, unread: false }] : [])] };
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null; const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (m !== 'GET' && p !== '/api/events') { S.log.push(m + ' ' + p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, x => ({ [T1]: 'T1', [T2]: 'T2', [ME]: 'ME' })[x] || x)); S.bodies[m + ' ' + p] = body; (S.idk[m + ' ' + p] ||= []).push(r.request().headers()['idempotency-key'] || null); if (S.drop === m + ' ' + p) { S.drop = null; return r.abort() } }
      if (m === 'GET') {
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/me') return J(200, { registered: true, user: S.me });
        if (p === '/api/games') return J(200, { games: [game()] });
        if (p === '/api/games/mine') return J(200, { games: [game()], participants: parts(), profiles: { [HOST]: card(HOST, 'Host', 1200) } });
        if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
        if (p === '/api/notifications') return J(200, { notifications: [] });
        if (p === '/api/profiles') return J(200, { profiles: { [HOST]: card(HOST, 'Host', 1200) } });
        if (p === '/api/threads') return J(200, { threads: threads() });
        if (p === `/api/threads/${T1}/messages`) { S.msgGets++; const snap = S.msgs[T1].slice(); if (S.holdGet) await S.holdGet; return J(200, { messages: S.snap ? snap : S.msgs[T1] }) }
        if (p === `/api/threads/${T2}/messages`) return J(200, { messages: [] });
        return J(404, { error: 'not_found' }) }
      if (p === '/api/me/pact') return J(200, { ok: true });
      if (p === '/api/threads') { if (body.game_id === G1) { S.t2 = true; return J(200, { id: T2 }) } return J(200, { id: T1 }) }
      if (p === `/api/threads/${T1}/read`) { S.t1read = true; return J(200, { ok: true }) }
      if (p === `/api/threads/${T2}/read`) return J(200, { ok: true });
      if (p === `/api/threads/${T1}/messages`) { if (S.hold) await S.hold; if (S.fail) return J(429, { error: S.fail }); const id = ++S.nextId; S.msgs[T1].push({ id, sender_id: ME, body: body.body, created_at: new Date(BASE).toISOString() }); return J(200, { id }) }
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const u = r.request().url(); const v = u.includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const toasts = () => pg.evaluate(() => document.querySelector('#toast') && document.querySelector('#toast').textContent);
    const until = fn => pg.until(fn, 20 * 300);   // 按真实时间等（pg.until，tests/lib/preload 第 9 条）
    const msgsText = () => pg.evaluate(() => (document.getElementById('cxMsgs') || {}).innerText || '');
    const { markIn, typeIn, tapSend, sameIn, inState } = inputKit(pg);

    await pg.goto('https://nanbanqiu.app/'); await pg.settle(600);
    BASE = await pg.evaluate(() => Date.now());
    S.msgs[T1] = [{ id: 1, sender_id: ME, body: '周六见', created_at: iso(-3) }, { id: 2, sender_id: HOST, body: '好的，我订场', created_at: iso(-2) }];
    await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456');
    await until(() => pg.evaluate(() => ME && THREADS.length === 1));
    T(tag('登录后读入会话列表：一个私信，最后一句和未读来自服务器'), await pg.evaluate(() => THREADS.length === 1 && lastMsg(THREADS[0]).text === '好的，我订场' && chatUnread() === 1), await pg.evaluate(() => [THREADS.length, chatUnread()]));
    T(tag('收件箱里能看到最后一句'), await pg.evaluate(() => /好的，我订场/.test(inboxHTML())));

    // 点开：读消息、标已读
    S.log.length = 0; await pg.evaluate(t => openThread(t), T1); await until(() => pg.evaluate(() => !!document.getElementById('cxMsgs')));
    // #1630 第 2 项：先画后补，消息随后到；按真实时间等到两句和已读请求都出现
    await until(async () => /周六见/.test(await msgsText()) && /好的，我订场/.test(await msgsText()) && S.log.includes('POST /api/threads/T1/read'));
    T(tag('点开：读到 2 条消息并显示'), /周六见/.test(await msgsText()) && /好的，我订场/.test(await msgsText()), await msgsText());
    T(tag('点开：POST read 标已读，未读清零'), S.log.includes('POST /api/threads/T1/read') && (await pg.evaluate(() => chatUnread())) === 0, S.log);

    // #1630 第 3 项：开会话只刷红点和列表，不整页重画
    { await pg.evaluate(() => { window.__n = 0; const r = render; render = function () { window.__n++; return r.apply(this, arguments) } });
      await pg.evaluate(t => { LASTREAD[ME.id + '|' + t] = 0; if (typeof UI !== 'undefined') cxDraw(t) }, T1); await pg.settle(300);
      T(tag('画会话：不整页 render()，红点清掉'), await pg.evaluate(() => window.__n === 0 && document.querySelector('#nBadge').hidden), await pg.evaluate(() => [window.__n, document.querySelector('#nBadge').textContent])) }

    // 发消息
    S.log.length = 0; await pg.fill('#cxIn', '我带球'); await pg.click('[data-cx="send"]'); await until(() => msgsText().then(t => /我带球/.test(t)));
    T(tag('发消息：POST，内容原样；成功后才显示，输入框清空'), S.log.join() === 'POST /api/threads/T1/messages' && S.bodies[`POST /api/threads/${T1}/messages`].body === '我带球' && /我带球/.test(await msgsText()) && (await pg.inputValue('#cxIn')) === '', [S.log, await msgsText()]);
    // 失败：太快了
    S.fail = 'message_too_fast'; await pg.fill('#cxIn', '再发一条'); await pg.click('[data-cx="send"]'); await pg.settle(700);
    T(tag('发消息失败（太快）：提示对应文字，消息不显示，输入框里的字还在'), (await toasts()) === (await pg.evaluate(() => apiErrText('message_too_fast'))) && !/再发一条/.test(await msgsText()) && (await pg.inputValue('#cxIn')) === '再发一条', [await toasts(), await msgsText()]);
    S.fail = null;
    // 重复提交（#276）：断网那次没发出去（字还在），再点「发送」沿用同一个 Idempotency-Key；发下一条换新 key
    { const K = `POST /api/threads/${T1}/messages`; S.idk[K] = []; S.drop = K;
      await pg.fill('#cxIn', '断网这条'); await pg.click('[data-cx="send"]'); await until(() => S.idk[K].length === 1 && S.drop === null); await pg.settle(300);
      const kept = await pg.inputValue('#cxIn'), shown1 = /断网这条/.test(await msgsText());
      await pg.click('[data-cx="send"]'); await until(() => msgsText().then(t => /断网这条/.test(t)));
      await pg.fill('#cxIn', '下一条'); await pg.click('[data-cx="send"]'); await until(() => msgsText().then(t => /下一条/.test(t)));
      const k = S.idk[K];
      T(tag('发消息断网：没显示、字还在；再点发送沿用同一个 Idempotency-Key 并发出'), kept === '断网这条' && !shown1 && k.length === 3 && /^[A-Za-z0-9_-]{16,64}$/.test(k[0] || '') && k[1] === k[0], [kept, shown1, k]);
      T(tag('发下一条 → 换新 key'), k[2] && k[2] !== k[1], k);
      await pg.fill('#cxIn', '再发一条'); }   // 下面「轮询保留输入到一半的字」接着用这段字
    // 新消息轮询：输入一半的字保留
    S.msgs[T1].push({ id: 50, sender_id: HOST, body: '我到了', created_at: iso(0) });
    await pg.evaluate(() => nbqChatLive()); await until(() => msgsText().then(t => /我到了/.test(t)));
    T(tag('轮询：对方的新消息出现，输入到一半的字保留'), /我到了/.test(await msgsText()) && (await pg.inputValue('#cxIn')) === '再发一条', [await msgsText(), await pg.inputValue('#cxIn')]);

    // #1013：同一会话里发送 / 回车 / 快捷短语 / 轮询都不换 #cxIn 节点、不丢焦点（el.click() 不移动焦点，等同 iOS 点按钮）
    { await markIn('');
      await typeIn('点按钮发'); await tapSend(); await until(() => msgsText().then(t => /点按钮发/.test(t)));
      T(tag('原地·点发送：输入框是同一个节点、焦点还在、已清空'), await sameIn(''), await inState());
      await typeIn('回车发'); await pg.keyboard.press('Enter'); await until(() => msgsText().then(t => /回车发/.test(t)));
      T(tag('原地·回车：同一节点、焦点还在、已清空'), await sameIn(''), await inState());
      await typeIn('草稿'); await pg.evaluate(() => document.querySelector('[data-cx="quick"]').click()); await until(() => msgsText().then(t => /我到了\s*$/.test(t)));
      T(tag('原地·快捷短语：同一节点、焦点还在、草稿不清'), await sameIn('草稿'), await inState());
      S.msgs[T1].push({ id: 900, sender_id: HOST, body: '<b>轮询来的</b>', created_at: iso(0) }); await pg.evaluate(() => nbqChatLive()); await until(() => msgsText().then(t => /轮询来的/.test(t)));
      T(tag('原地·轮询新消息：同一节点、焦点和草稿还在，内容仍转义'), await sameIn('草稿') && /<b>轮询来的<\/b>/.test(await msgsText()), await inState());
      if (W) T(tag('原地：网页端左侧列表预览跟着更新'), await pg.evaluate(() => /轮询来的/.test(document.querySelector('.cx-web .cx-l').innerText) && !document.querySelector('.cx-web .cx-l i')));
      let go; S.hold = new Promise(r => go = r); await typeIn('慢网这句'); await tapSend(); await typeIn('等的时候又打的'); go(); S.hold = null; await until(() => msgsText().then(t => /慢网这句/.test(t)));
      T(tag('原地·等网络时又打的字不被清'), await sameIn('等的时候又打的'), await inState());
      await typeIn('') }

    // 球局群聊：第一次点开才在服务器建
    await pg.evaluate(() => { try { CX_CLOSE() } catch (e) { } }); await pg.settle(500);
    S.log.length = 0; await pg.evaluate(g => openThread(gameThread(g, true).id), G1); await until(() => pg.evaluate(() => THREADS.length > 0 && !THREADS.some(t => t.tmp)));
    T(tag('球局群聊：POST /api/threads 带球局，建好后能打开'), S.log[0] === 'POST /api/threads' && S.bodies['POST /api/threads'].game_id === G1 && (await pg.evaluate(() => THREADS.some(t => t.type === 'game' && t.id !== undefined && !t.tmp && t.srv))), [S.log, await pg.evaluate(() => THREADS.map(t => [t.id, t.type, !!t.tmp]))]);
    // 开着球局聊天时球局换了场地（对方定好场地，本机数据刷新后）：没有新消息，标题行的场名也要跟着换
    { const hd = () => pg.evaluate(() => (document.querySelector('#sheet .cx-hd b, #mbg .cx-hd b') || {}).textContent || '');
      await until(() => hd().then(t => /Test TC/.test(t))); await pg.settle(500);
      const old = await pg.evaluate(g => { const x = GAMES.find(y => y.id === g), v = x.venue_id; VEN.moved = { ...VEN[v], id: 'moved', short: 'Moved Courts', name: 'Moved Courts' }; x.venue_id = 'moved'; return v }, G1);
      await pg.evaluate(() => nbqChatLive()); await until(() => hd().then(t => /Moved Courts/.test(t)));
      T(tag('开着球局聊天、没有新消息：换了场地，标题行跟着换'), /Moved Courts/.test(await hd()), await hd());
      await pg.evaluate(([g, v]) => { GAMES.find(y => y.id === g).venue_id = v; delete VEN.moved }, [G1, old])
      const err = await pg.evaluate(async g => { const i = GAMES.findIndex(y => y.id === g), [x] = GAMES.splice(i, 1); try { await nbqChatLive(); return '' } catch (e) { return String(e) } finally { GAMES.splice(i, 0, x) } }, G1);
      T(tag('开着球局聊天、球局已不在本机列表：轮询不报错'), err === '', err) }
    // #1021：等网络时换了会话 / 关了聊天，晚到的返回只更新数据和列表，不切画面、不动输入框、不标已读
    { const th = () => pg.evaluate(() => { const e = document.querySelector('#mbg.show .cx-th') || (document.querySelector('#sbg.show') && document.querySelector('#sheet .cx-th')); return e ? e.dataset.t : null });
      const open = async t => { await pg.evaluate(t => openThread(t), t); await until(() => th().then(x => x === t)); await pg.settle(500) };
      const start = t => pg.evaluate(t => { openThread(t) }, t);
      const close = async () => { await pg.evaluate(() => CX_CLOSE()); await pg.settle(500) };
      const unread = () => pg.evaluate(t => cxUnread(THREADS.find(x => x.id === t)), T1);
      const hold = k => { let go; S[k] = new Promise(r => go = r); return () => { go(); S[k] = null } };
      const reads = () => S.log.filter(x => x === 'POST /api/threads/T1/read').length;
      const preview = x => pg.evaluate(x => document.querySelector('.cx-web .cx-l').innerText.includes(x), x);
      let n = 2000; const incoming = async body => { S.msgs[T1].push({ id: ++n, sender_id: HOST, body, created_at: new Date(await pg.evaluate(() => Date.now())).toISOString() }); S.t1read = false };
      const lateGet = async (kick, between) => { const go = hold('holdGet'), g = S.msgGets; await kick(); await until(() => S.msgGets > g); await between(); S.log.length = 0; go(); await pg.settle(700) };
      const poll = () => pg.evaluate(() => { nbqChatLive() });
      const stayB = async () => (await th()) === T2 && await sameIn('给B的话');
      const toB = async () => { await open(T2); await markIn('给B的话') };

      await close(); await open(T1); await typeIn('A的草稿'); await incoming('晚到的轮询'); await lateGet(poll, toB);
      T(tag('换会话后轮询返回：停在新会话，同一输入框、焦点、草稿原样'), await stayB(), [await th(), await inState()]);
      T(tag('换会话后轮询返回：不标已读，未读数仍在，消息已入库'), reads() === 0 && (await unread()) > 0 && await pg.evaluate(() => MSGS.some(m => m.text === '晚到的轮询')), [S.log, await unread()]);
      if (W) T(tag('换会话后轮询返回：左侧列表预览更新'), await preview('晚到的轮询'));
      await open(T1);
      T(tag('换会话后轮询返回：回到旧会话，草稿框里没有别处的字'), (await pg.inputValue('#cxIn')) === '', await inState());

      await typeIn('慢发的话'); let go = hold('hold'); await tapSend(); await pg.settle(100); await toB(); go(); await until(() => pg.evaluate(() => MSGS.some(m => m.text === '慢发的话'))); await pg.settle(500);
      T(tag('发送途中换会话：停在新会话，同一输入框、焦点、草稿原样'), await stayB(), [await th(), await inState()]);
      if (W) T(tag('发送途中换会话：左侧列表预览更新'), await preview('慢发的话'));
      await open(T1);
      T(tag('发送途中换会话：回到旧会话看得到这条，草稿框没有别处的字'), /慢发的话/.test(await msgsText()) && (await pg.inputValue('#cxIn')) === '', [await msgsText(), await inState()]);

      await incoming('关层后的轮询'); await lateGet(poll, close);
      T(tag('关掉聊天后轮询返回：不弹回、不标已读、未读仍在'), (await th()) === null && reads() === 0 && (await unread()) > 0, [await th(), S.log, await unread()]);
      { const g = S.msgGets; await pg.evaluate(() => nbqChatLive()); await pg.settle(300);
        T(tag('聊天关着：轮询不再读这个会话'), S.msgGets === g && (await th()) === null, [S.msgGets - g, await th()]) }

      await open(T1); await typeIn('关层时发的'); go = hold('hold'); await tapSend(); await pg.settle(100); await close(); go(); await until(() => pg.evaluate(() => MSGS.some(m => m.text === '关层时发的'))); await pg.settle(500);
      T(tag('发送途中关掉聊天：不弹回'), (await th()) === null, await th());

      await open(T2); await incoming('点开时的新消息'); await lateGet(() => start(T1), toB);
      T(tag('点开会话未返回时换到别的会话：停在后点的那个，输入框不动'), await stayB(), [await th(), await inState()]);
      T(tag('点开会话未返回时换走：旧会话不标已读'), reads() === 0, S.log);
      await lateGet(() => start(T1), close);
      T(tag('点开会话未返回时关掉聊天：不弹回、不标已读'), (await th()) === null && reads() === 0, [await th(), S.log]);
      await open(T1); await close(); await pg.evaluate(() => { CXCUR = null; CX_INBOX() }); await pg.settle(500); await lateGet(() => start(T1), async () => { await pg.evaluate(t => cxDraw(t), T2); await pg.settle(500) });   // 推送等路径另开了会话
      T(tag('点开会话未返回时别处开了另一个会话：不抢回去'), (await th()) === T2 && reads() === 0, [await th(), S.log]);
      await close(); await lateGet(() => start(T1), async () => { await pg.evaluate(h => openCard(h), HOST); await pg.settle(500) });
      T(tag('点开会话未返回时打开了球员卡：不盖上去'), (await th()) === null && reads() === 0, [await th(), S.log]);
      await pg.evaluate(() => { try { closeSheet() } catch (e) { } try { closeModal() } catch (e) { } const p = document.getElementById('pop'); if (p) p.classList.remove('show') }); await pg.settle(500);
      // 从别的页签点开、返回前切回首页（lateAway 不把首页算离开）
      const tab = async t => { await pg.click(`${W ? '#tabs' : '#tabbar'} [data-tab="${t}"]`); await pg.settle(300) };
      // 首次切页签可能弹出引导弹层（本身就算「离开」，会让下一步测不到东西）：先走一遍、收掉
      const dropSheet = async () => { await pg.evaluate(() => { sbaDropLayers() }); await pg.settle(500) };
      await tab('mine'); await dropSheet(); await tab('disc'); await dropSheet();
      await incoming('切页签时的新消息'); await tab('mine');
      await pg.evaluate(t => { THREADS.find(x => x.id === t).tmp = true }, T1);   // 已有的会话立刻打开（盖住页签）；要等返回的只剩还没在服务器建好的
      await lateGet(() => start(T1), () => tab('disc'));
      T(tag('在别的页签点开会话、返回前切回首页：不盖上去、不标已读'), (await th()) === null && reads() === 0 && (await unread()) > 0, [await th(), S.log, await unread()]);
      await close(); await tab('disc');
      // 先画后取（#1630 第 2 项）
      { S.snap = true; const go = hold('holdGet'); await start(T1); await until(() => th().then(x => x === T1));
        T(tag('消息还没回来：弹层已打开，缓存里的消息可见'), /好的，我订场/.test(await msgsText()), await msgsText());
        await typeIn('等的时候发'); await tapSend(); await until(() => pg.evaluate(() => MSGS.some(m => m.text === '等的时候发')));
        go(); await pg.settle(700); S.snap = false;   // 旧返回按「发出请求那一刻」的快照回，里面还没有刚发的那条；发完之后才发出的读取看到的是真实状态
        T(tag('读的途中发出的消息，不被旧返回盖掉'), /等的时候发/.test(await msgsText()), await msgsText()); await close() }
      await open(T1);
      T(tag('之后再点开：正常打开并标已读'), /点开时的新消息/.test(await msgsText()) && (await unread()) === 0, [await msgsText(), await unread()]);
    }
    // 点新消息的推送（地址带 ?t=会话&n=通知&k=chat）：直接打开那个会话，不去通知页
    await pg.evaluate(() => { try { CX_CLOSE() } catch (e) { } }); await pg.settle(400); S.log.length = 0;
    await pg.goto('https://nanbanqiu.app/?t=' + T1 + '&n=9&k=chat'); await pg.settle(600);
    if (!(await pg.evaluate(() => !!ME))) { await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456') }
    await until(() => pg.evaluate(() => !!document.getElementById('cxMsgs') && /周六见/.test(document.getElementById('cxMsgs').innerText)));
    T(tag('点新消息的推送：直接打开那个会话（看到消息），不去通知页'), /周六见/.test(await msgsText()) && !(await pg.evaluate(() => UI.msgTab === 'ntf' && !document.getElementById('cxMsgs'))), await msgsText());
    T(tag('全程没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  // #1013 演示模式（两端）：同样不换节点；换会话、球局结束仍整层重画
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); const tag = s => `${f} 演示 ${s}`;
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(700); await pg.evaluate(() => { setWho('jason', true); ME.pact_at = ME.pact_at || Date.now() }); await pg.settle(300);
    const until = fn => pg.until(fn, 20 * 300), { markIn, typeIn, tapSend, sameIn, inState } = inputKit(pg), has = x => pg.evaluate(x => ((document.getElementById('cxMsgs') || {}).innerText || '').includes(x), x);
    await pg.evaluate(() => openThread('t1')); await pg.settle(500); await markIn('');
    await typeIn('我到了'); await tapSend(); await pg.settle(100);
    T(tag('点发送：同一节点、焦点还在、已清空'), await has('我到了') && await sameIn(''), await inState());
    await typeIn('草稿'); await until(() => has('我也快到了'));
    T(tag('对方回复：同一节点、焦点和草稿还在'), await has('我也快到了') && await sameIn('草稿'), await inState());
    await typeIn('回车这句'); await pg.keyboard.press('Enter'); await pg.settle(100);
    T(tag('回车：同一节点、焦点还在、已清空'), await has('回车这句') && await sameIn(''), await inState());
    await typeIn('留着'); await pg.evaluate(() => document.querySelector('[data-cx="quick"]').click()); await pg.settle(100);
    T(tag('快捷短语：同一节点、焦点还在、草稿不清'), await sameIn('留着'), await inState());
    await typeIn('看 www.x.com'); await tapSend(); await pg.settle(100);
    T(tag('发送被拦（链接）：字还在'), await sameIn('看 www.x.com'), await inState());
    await pg.evaluate(() => openThread('t1')); await pg.settle(300);
    T(tag('再点开着的会话：不换节点'), await sameIn('看 www.x.com'), await inState());
    const gt = await pg.evaluate(() => gameThread('g6', true).id); await pg.evaluate(t => openThread(t), gt); await pg.settle(300);
    T(tag('换会话：整层重画（新节点、空）'), await pg.evaluate(() => document.getElementById('cxIn') !== window.__in && document.getElementById('cxIn').value === ''));
    await pg.evaluate(t => { GAMES.find(g => g.id === 'g6').status = 'cancelled'; cxDraw(t) }, gt); await pg.settle(300);
    T(tag('球局结束：整层重画成关闭态'), await pg.evaluate(() => !document.getElementById('cxIn') && !!document.querySelector('.cx-closed')));
    await pg.evaluate(() => { GAMES.find(g => g.id === 'g6').status = 'open'; openThread('t1') }); await pg.settle(300); await markIn('');
    await pg.evaluate(() => CX_CLOSE()); await pg.settle(500); await pg.evaluate(() => openThread('t1')); await pg.settle(500);
    T(tag('关掉后再开：整层重画、弹层出现'), await pg.evaluate(() => document.getElementById('cxIn') !== window.__in && !!document.querySelector('#sheet.show .cx-th, #mbg.show .cx-th')));
    T(tag('没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`\nreal_chat: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
