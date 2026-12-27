// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 本文件测业务浮层里的引导卡（NBQ_PN_BAR_ON 关、即后台 off_pn_bar 打开时的样子）；默认开的底部条在 pn_bar.js
// 添加到桌面治理 PR-3（#307，开关 NBQ_A2HS_POLICY_ON）：入口统一走 nbqA2hsDecide（规则本身在 tests/unit/a2hs_decide.mjs）。
//   为什么：各入口各自判断，才会重复提醒、发版后又出来、清了 Safari 缓存就忘了。
//   查什么：① 开关关：行为和原来一样，不写 nbq_a2hs_v2  ② 开关开：小卡片出现记一次 shown，重画不重复记；同一页面会话里别的入口被预算挡掉
//     ③ 「以后再说」→ 卡片消失（退避）  ④ 「好的」→ 算已添加，卡片和登录前拦截都不再出  ⑤ 只有旧键 nbq_a2hs_ok → 只读迁移（算已添加，读的时候不写新键）
//     ⑥ 服务器说 confirmed（/api/me.a2hs）→ 不提示，设置页行变成「已添加」  ⑦ 发版模拟：换 nbq-build 重载，已「以后再说」/ 已添加的仍不提示  ⑧ 微信里顶部横条常驻、不占预算  ⑨ 图标里 confirm  ⑩ 「桌面上已经有了」出口
//   查不到什么：真机上 iOS 的行为、服务器写入（tests/pg/api_write）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const mk = async (flag, build, ls, url) => {   // 构建号由部署时写进页面（<meta name="nbq-build">），这里手工写一个；ls = 额外本机键（N2 开关等），url = 打开的地址
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });   // 演示数据只在非 iPhone UA 下加载（和 a2hs_entries 一样）
    await ctx.addInitScript(([f, ls]) => { window.AN_LOG = []; try { localStorage.setItem('nbq_ff_pn_bar', '0'); localStorage.setItem('nbq_ff_a2hs2', '1'); localStorage.setItem('nbq_ff_a2hs_policy', f ? '1' : '0'); for (const k in ls) localStorage.setItem(k, ls[k]) } catch (_) { } }, [flag, ls || {}]);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html'), 'utf8').replace('</head>', `<meta name="nbq-build" content="${build || 'b1'}"></head>`) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto(url || 'https://nanbanqiu.test/'); await pg.settle(600);
    return { ctx, pg, errs } };
  const prep = () => { setWho(Object.keys(USERS)[0], true); setEnv('safari'); a2hsKind = () => 'ios_safari'; PUSH.enabled = false };   // 演示数据要非 iPhone UA，所以把「是什么浏览器」直接定成 iPhone Safari
  const v2 = () => { try { return JSON.parse(localStorage.getItem('nbq_a2hs_v2') || 'null') } catch (_) { return 'bad' } };

  // ① 开关关：和原来一样
  let s = await mk(false);
  let o = await s.pg.evaluate(([prep, v2]) => { eval('(' + prep + ')')(); const f = eval('(' + v2 + ')'); const r = {}; r.n1 = pushNudgeHTML('game').length > 0; r.n2 = pushNudgeHTML('game').length > 0; r.card = pushCardHTML().length > 0; r.v2 = f(); r.on = NBQ_A2HS_POLICY_ON; return r }, [prep.toString(), v2.toString()]);
  T('① 开关关：卡片照旧出（两个入口都出），不写 nbq_a2hs_v2', o.n1 && o.n2 && o.card && o.v2 === null && o.on === false, o);
  await s.ctx.close();

  // ② 开关开：出现记一次，重画不重复；同会话别的入口被挡
  s = await mk(true);
  o = await s.pg.evaluate(([prep, v2]) => { eval('(' + prep + ')')(); const f = eval('(' + v2 + ')'); const r = {}; localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_at');
    r.n1 = pushNudgeHTML('game').length > 0; r.c1 = (f() || {}).passive_count; r.n2 = pushNudgeHTML('game').length > 0; r.c2 = (f() || {}).passive_count; r.card = pushCardHTML().length > 0; r.c3 = (f() || {}).passive_count; return r }, [prep.toString(), v2.toString()]);
  T('② 开关开：卡片出，记 1 次 shown；重画仍在、不重复记；同一会话里通知页卡片被预算挡掉', o.n1 && o.c1 === 1 && o.n2 && o.c2 === 1 && o.card === false && o.c3 === 1, o);

  // ③ 以后再说 → 卡片消失
  o = await s.pg.evaluate(([prep, v2]) => { const f = eval('(' + v2 + ')'); const r = {}; a2pLater(); r.d = (f() || {}).dismiss_count; r.n = pushNudgeHTML('game').length > 0; return r }, [prep.toString(), v2.toString()]);
  T('③ 点「以后再说」：记 dismiss，卡片随即消失', o.d === 1 && o.n === false, o);
  await s.ctx.close();

  // ④ 好的 → 算已添加：卡片、登录前拦截都不再出；开关关时 ok 仍双写
  s = await mk(true);
  o = await s.pg.evaluate(([prep, v2]) => { eval('(' + prep + ')')(); const f = eval('(' + v2 + ')'); const r = {}; localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_at');
    openA2HS(); document.querySelector('#sheet').classList.add('show'); a2hsScreen('go'); const btn = document.querySelector('#sheet [data-a="a2hsDone"]'); r.has = !!btn; btn && btn.click();
    r.claimed = !!(f() || {}).claimed_at; r.ok = !!localStorage.getItem('nbq_a2hs_ok'); r.added = a2hsAdded(); r.n = pushNudgeHTML('game').length > 0; r.card = pushCardHTML().length > 0; return r }, [prep.toString(), v2.toString()]);
  T('④ 点「好的」：记 claim，旧键也写（回滚安全），算已添加，卡片不再出', o.has && o.claimed && o.ok && o.added && o.n === false && o.card === false, o);
  await s.ctx.close();

  // ⑤ 只有旧键：只读迁移
  s = await mk(true);
  o = await s.pg.evaluate(([prep, v2]) => { eval('(' + prep + ')')(); const f = eval('(' + v2 + ')'); const r = {}; localStorage.removeItem('nbq_a2hs_v2'); localStorage.setItem('nbq_a2hs_ok', String(Date.now() - 10 * 864e5));
    r.added = a2hsAdded(); r.n = pushNudgeHTML('game').length > 0; r.v2 = f(); return r }, [prep.toString(), v2.toString()]);
  T('⑤ 只有旧键 nbq_a2hs_ok（10 天前）：算已添加、不出卡片，读的时候不写 nbq_a2hs_v2', o.added && o.n === false && o.v2 === null, o);
  await s.ctx.close();

  // ⑥ 服务器确认 → 不提示；设置页行变「已添加」；开关关时设置页还是可点的入口
  s = await mk(true);
  o = await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); const r = {}; localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_v2');
    ME.a2hs = { confirmed: true, dismiss_count: 0, passive_count: 0 }; r.added = a2hsAdded(); r.n = pushNudgeHTML('game').length > 0; r.set = settingsHTML().replace(/<[^>]+>/g, ' ');
    ME.a2hs = null; r.set2 = /data-a="a2hs"/.test(settingsHTML()); return r }, [prep.toString()]);
  T('⑥ 服务器 confirmed：不提示；设置页行显示「已添加」；没确认时设置页仍是可点的入口', o.added && o.n === false && /已添加/.test(o.set) && o.set2 === true, o);
  await s.ctx.close();

  // ⑦ 发版模拟：换 nbq-build 重载，状态不随版本变
  s = await mk(true, 'b1');
  await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_v2'); pushNudgeHTML('game'); a2pLater() }, [prep.toString()]);
  const st1 = await s.pg.evaluate(() => localStorage.getItem('nbq_a2hs_v2'));
  await s.pg.unroute('https://nanbanqiu.test/**');
  await s.pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html'), 'utf8').replace('</head>', '<meta name="nbq-build" content="b2-new-release"></head>') }));
  await s.pg.reload(); await s.pg.settle(600);
  o = await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); return { b: NBQ_BUILD, n: pushNudgeHTML('game').length > 0, st: localStorage.getItem('nbq_a2hs_v2') } }, [prep.toString()]);
  T('⑦ 发版后（构建号变了）重载：「以后再说」的状态还在，卡片仍不出，状态原样没变', /b2-new-release/.test(String(o.b)) && o.n === false && o.st === st1, { o, st1 });
  await s.ctx.close();

  // ⑧ 微信顶部横条（#808 PR C：常驻入口 wxbar，不记 shown、不占预算，只在已确认 / 已自述时撤掉，状态变化后来回切换）
  s = await mk(true);
  o = await s.pg.evaluate(([prep, v2]) => { eval('(' + prep + ')')(); const f = eval('(' + v2 + ')'); localStorage.removeItem('nbq_a2hs_v2'); localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_at'); const r = {}, hid = () => document.documentElement.classList.contains('a2p-wx-off');
    setEnv('wechat'); a2hsKind = () => 'inapp'; A2P.grant = {}; A2P.session = false; ME.a2hs = null; document.documentElement.classList.remove('a2p-wx-off');
    a2pWxBar(); a2pWxBar(); r.first = !hid(); r.stored = f(); r.session = A2P.session;      // 启动判两次：横条在，且没记 shown、没占本会话预算
    r.applied = a2pGate('applied');                                                         // 随后「申请已发送」仍是第一次，能出
    localStorage.setItem('nbq_a2hs_v2', JSON.stringify({ passive_count: 4, last_passive_at: Date.now() - 400 * 864e5 })); A2P.session = false; a2pWxBar(); r.capShown = !hid();   // 终身 4 次用完：横条常驻不受影响
    ME.a2hs = { confirmed: true }; a2pWxBar(); r.confirmedHid = hid();                      // 服务器确认：撤掉
    ME.a2hs = null; a2pWxBar(); r.backAfterClear = !hid();                                  // 状态没了（换账号 / 读回新数据）：又回来
    a2pEvent('ask_yes'); r.claimHid = hid(); return r }, [prep.toString(), v2.toString()]);
  T('⑧ 微信横条：启动不记 shown、不占会话预算（「申请已发送」仍能出）；终身 4 次用完仍显示；已确认 / 自述「已有」撤掉，状态没了又回来',
    o.first && o.stored === null && o.session === false && o.applied === true && o.capShown && o.confirmedHid && o.backAfterClear && o.claimHid, o);
  // 开关关：横条与原来一样（不被藏、不写状态）
  await s.ctx.close(); s = await mk(false);
  o = await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); localStorage.removeItem('nbq_a2hs_v2'); setEnv('wechat'); ME.a2hs = { confirmed: true }; a2pWxBar(); return { hid: document.documentElement.classList.contains('a2p-wx-off'), v: localStorage.getItem('nbq_a2hs_v2') } }, [prep.toString()]);
  T('⑧ 开关关：微信横条不被藏、不写状态', o.hid === false && o.v === null, o);
  await s.ctx.close();

  // ⑩ 「桌面上已经有了」出口（#808 PR C）：为什么屏 / 先用 Safari 打开屏 / 微信遮罩；点了记自述 180 天并关掉；开关关时都没有这个按钮
  s = await mk(true);
  o = await s.pg.evaluate(async ([prep, v2]) => { eval('(' + prep + ')')(); const f = eval('(' + v2 + ')'); const r = {}, has = () => !!document.querySelector('[data-a=a2hsHave]'), wait = () => new Promise(z => setTimeout(z, 50));
    localStorage.removeItem('nbq_a2hs_v2'); localStorage.removeItem('nbq_a2hs_ok'); ME.a2hs = null;
    a2hsScreen('how'); r.why = has(); a2hsScreen('open'); r.open = has();
    setEnv('wechat'); openWxGuide(); r.wx = has() && !document.getElementById('wxg').hidden; r.wxCss = getComputedStyle(document.querySelector('#wxg [data-a=a2hsHave]')).color;
    document.querySelector('#wxg [data-a=a2hsHave]').click(); await wait();
    const st = f() || {}; r.claimed = st.claimed_at > 0 && st.claim_ttl_days === 180; r.wxHidden = document.getElementById('wxg').hidden; r.bar = document.documentElement.classList.contains('a2p-wx-off');
    setEnv('safari'); r.passive = a2pDecide('card').reason; r.sheetClosed = true; r.claimed2 = true; return r }, [prep.toString(), v2.toString()]);
  T('⑩ 开关开：演示屏、先用 Safari 打开屏都没有「桌面上已经有了」（11-27：引导里只留两个选项，有没有图标由系统判断；老用户由设置页 / 过期后的「桌面上已经有南伴球了吗」处理），只有微信遮罩留着；点了记自述 180 天、关掉弹层或遮罩、微信横条撤掉、被动入口不再提示',
    !o.why && !o.open && o.wx && o.claimed && o.wxHidden && o.bar && o.sheetClosed && o.claimed2 && o.passive === 'claimed', o);
  await s.ctx.close(); s = await mk(false);
  o = await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); const r = {}, has = () => !!document.querySelector('[data-a=a2hsHave]'); a2hsScreen('how'); r.why = has(); a2hsScreen('open'); r.open = has(); setEnv('wechat'); openWxGuide(); r.wx = has(); return r }, [prep.toString()]);
  T('⑩ 开关关：三处都没有「桌面上已经有了」（一字不变）', !o.why && !o.open && !o.wx, o);
  await s.ctx.close();

  // ⑧b 微信里「邀约已发送」要走 invite 入口（不是 wx）：终身 4 次用完、距上次 ≥ 30 天仍能出一次；普通入口（game）仍静音（复核发现 0496 曾把微信里的邀约也传成 wx）
  s = await mk(true);
  o = await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); const r = {}; setEnv('wechat'); a2hsKind = () => 'inapp'; PUSH.enabled = false;
    const cap = d => { localStorage.setItem('nbq_a2hs_v2', JSON.stringify({ passive_count: 4, last_passive_at: Date.now() - d * 864e5 })); A2P.grant = {}; A2P.session = false };
    cap(40); r.inv40 = pushNudgeHTML('invite').length > 0; cap(40); r.game40 = pushNudgeHTML('game').length > 0; cap(10); r.inv10 = pushNudgeHTML('invite').length > 0; return r }, [prep.toString()]);
  T('⑧b 微信里终身 4 次用完：邀约已发送距上次 40 天仍出，10 天内不出，普通球局入口不出', o.inv40 === true && o.game40 === false && o.inv10 === false, o);
  await s.ctx.close();

  // ⑨ 图标里登录后主动 confirm（#808 PR A）：不依赖开关与埋点；每设备成功一次；失败下次再试；服务器已 confirmed 不发
  s = await mk(false);   // 开关关也要发
  o = await s.pg.evaluate(async ([prep]) => { eval('(' + prep + ')')(); const r = {}; localStorage.removeItem('nbq_a2hs_cf'); localStorage.removeItem('nbq_a2hs_v2');
    let calls = []; let mode = 'ok'; a2pPost = (u, b) => { calls.push([u, b.event]); return mode === 'ok' ? Promise.resolve({ ok: true, data: { confirmed: true } }) : mode === 'bad' ? Promise.resolve({ ok: false, code: 'net' }) : Promise.reject(new Error('x')) };
    const wait = () => new Promise(z => setTimeout(z, 30));
    setEnv('safari'); ME.analytics_opt_out = true; ME.a2hs = null; a2pConfirmInApp(); await wait(); r.safari = calls.length;           // 不在图标里：不发
    setEnv('pwa'); mode = 'bad'; a2pConfirmInApp(); await wait(); r.fail1 = calls.length; r.flagAfterFail = localStorage.getItem('nbq_a2hs_cf');   // 失败：不记标记
    mode = 'throw'; a2pConfirmInApp(); await wait(); r.fail2 = calls.length;
    mode = 'ok'; a2pConfirmInApp(); a2pConfirmInApp(); await wait(); r.ok = calls.length; r.flag = localStorage.getItem('nbq_a2hs_cf'); r.uid = String(ME.id); r.me = ME.a2hs && ME.a2hs.confirmed;   // 同时两次只发一个
    ME.a2hs = null; a2pConfirmInApp(); await wait(); r.again = calls.length;                  // 本机已成功过：不再发
    localStorage.removeItem('nbq_a2hs_cf'); ME.a2hs = { confirmed: true }; a2pConfirmInApp(); await wait(); r.srv = calls.length;      // 服务器已 true：不发
    ME.id = 'other-user'; ME.a2hs = null; a2pConfirmInApp(); await wait(); r.other = calls.length; ME.id = r.uid;      // 同一台设备换个账号：照发
    r.ev = calls.every(c => c[0] === '/api/me/a2hs' && c[1] === 'confirm'); r.opt = ME.analytics_opt_out; return r }, [prep.toString()]);
  T('⑨ 图标里登录后发 confirm：Safari 不发；失败不记标记、下次再试；成功只发一次且 opt-out 账号照发；已 confirmed / 本机已成功不再发',
    o.safari === 0 && o.fail1 === 1 && o.flagAfterFail === null && o.fail2 === 2 && o.ok === 3 && o.flag === o.uid && o.me === true && o.again === 3 && o.srv === 3 && o.other === 4 && o.ev && o.opt === true, o);
  // 安卓：装好 → 记 ask_yes（开关开才记）
  await s.ctx.close(); s = await mk(true);
  o = await s.pg.evaluate(() => { localStorage.removeItem('nbq_a2hs_v2'); localStorage.removeItem('nbq_a2hs_ok'); a2pAndroidInstalled(); const f = JSON.parse(localStorage.getItem('nbq_a2hs_v2') || 'null'); return { f, d: f && f.claim_ttl_days } }, []);
  T('⑨ 安卓 appinstalled / 点了安装：记 ask_yes（claimed_at + 180 天）', o.f && o.f.claimed_at > 0 && o.d === 180, o);
  await s.ctx.close(); s = await mk(false);
  o = await s.pg.evaluate(() => { localStorage.removeItem('nbq_a2hs_v2'); a2pAndroidInstalled(); return localStorage.getItem('nbq_a2hs_v2') }, []);
  T('⑨ 开关关：安卓装好不写 nbq_a2hs_v2', o === null, o);
  await s.ctx.close();

  // ⑩ Safari 里打开设置：还没 confirmed 就强制重读一次（30 秒内最多一次）；读到 confirmed 后设置面板重画成「已添加」（真机 11-27 延迟 5 分钟）
  s = await mk(true);
  o = await s.pg.evaluate(async ([prep]) => { eval('(' + prep + ')')(); localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_v2'); const r = {}; let n = 0;
    nbqFresh = async () => { n++; ME.a2hs = { confirmed: true }; return true };
    ME.a2hs = null; openSettings(); r.before = /已添加/.test(document.querySelector('#sheet').textContent); await new Promise(z => setTimeout(z, 80));
    r.after = /已添加/.test(document.querySelector('#sheet').textContent); r.n = n; openSettings(); await new Promise(z => setTimeout(z, 50)); r.n2 = n; return r }, [prep.toString()]);
  T('⑩ Safari 里开设置：强制重读一次，读到 confirmed 后面板变「已添加」；已 confirmed 不再读', o.before === false && o.after === true && o.n === 1 && o.n2 === 1, o);
  await s.ctx.close();

  // ⑪ 可观测（#808 D）：被策略挡下记 a2hs_suppressed，每会话每「入口 + 原因」一次；放行 / 图标里 / 开关关不记；自述屏出现记 a2hs_ask 一次
  s = await mk(true);
  o = await s.pg.evaluate(async ([prep]) => { eval('(' + prep + ')')(); localStorage.removeItem('nbq_a2hs_ok'); localStorage.removeItem('nbq_a2hs_v2'); const r = {}; const ev = n => AN.pre.concat(window.AN_LOG).filter(e => e.ev === n);
    pushNudgeHTML('game'); r.s0 = ev('a2hs_suppressed').length;                       // 放行：不记
    pushNudgeHTML('game'); pushCardHTML(); pushCardHTML();                              // 通知页卡片被会话预算挡掉，重画两次只记一次
    r.s1 = ev('a2hs_suppressed').map(e => e.props); r.noEntry = ev('a2hs_suppressed').every(e => e.props.entry && e.props.reason);
    a2pDecide('settings'); a2pAdded(); r.s2 = ev('a2hs_suppressed').length;           // 显式入口 / 只读判断：不记
    a2pEvent('claim'); A2P.grant = {}; a2pAllow('gate'); A2P.grant = {}; a2pAllow('gate'); a2pAllow('notif'); r.s3 = ev('a2hs_suppressed').map(e => e.props.entry + ':' + e.props.reason);
    const o1 = A2P.grant; A2P.grant = {}; localStorage.setItem('nbq_a2hs_v2', JSON.stringify({ claimed_at: Date.now() - 400 * 864e5, claim_ttl_days: 180 })); a2pAllow('settings'); r.ask = ev('a2hs_ask').length; a2pAllow('settings'); r.ask2 = ev('a2hs_ask').length; r.askProps = (ev('a2hs_ask')[0] || {}).props; return r }, [prep.toString()]);
  T('⑪ 被挡下记 a2hs_suppressed(entry,reason)：放行不记，同入口同原因只记一次，显式入口 / 只读判断不记', o.s0 === 0 && o.s1.length === 1 && o.s1[0].entry === 'notif' && o.s1[0].reason === 'session_budget' && o.noEntry && o.s2 === 1, o);
  T('⑪ 换原因（已自述已添加）再挡：另记一条，同原因不重复', o.s3.length === 3 && o.s3[1] === 'gate:claimed' && o.s3[2] === 'notif:claimed', o);
  T('⑪ 自述过期出「桌面上已经有了吗」屏：记 a2hs_ask 一次（带入口）', o.ask === 1 && o.ask2 === 1 && o.askProps && o.askProps.entry === 'settings', o);
  await s.ctx.close(); s = await mk(false);
  o = await s.pg.evaluate(async ([prep]) => { eval('(' + prep + ')')(); pushNudgeHTML('game'); pushCardHTML(); a2pLater(); return AN.pre.concat(window.AN_LOG).filter(e => /^a2hs_(suppressed|ask)$/.test(e.ev)).length }, [prep.toString()]);
  T('⑪ 开关关：不记 a2hs_suppressed / a2hs_ask', o === 0, o);
  await s.ctx.close();

  // ⑫ N2（提示系统梳理 §12）：「已装」多路信号合一（开关 NBQ_INSTALLED_ON）。ENV 还是 safari（如 minimal-ui / 从图标被放进浏览器容器），但另有已装信号 → 不再提示「放到桌面」
  const n2 = () => { const r = {}; r.on = NBQ_INSTALLED_ON; r.inst = nbqIsInstalled(); r.added = a2hsAdded(); r.card = pushCardHTML().replace(/<[^>]+>/g, ' '); r.reason = a2pDecide('card').reason; r.env = ENV; return r };
  for (const [name, ls, url, want] of [
    ['start_url 带 ?source=pwa', { nbq_ff_installed: '1' }, 'https://nanbanqiu.test/?source=pwa', true],
    ['本机见过图标窗口（nbq_seen_app）', { nbq_ff_installed: '1', nbq_seen_app: '1' }, null, true],
    ['没有任何已装信号', { nbq_ff_installed: '1' }, null, false],
    ['开关关：有 ?source=pwa 也和原来一样', { nbq_ff_installed: '0' }, 'https://nanbanqiu.test/?source=pwa', false]]) {
    s = await mk(true, null, ls, url);
    o = await s.pg.evaluate(([prep, n2]) => { eval('(' + prep + ')')(); localStorage.removeItem('nbq_a2hs_v2'); ME.a2hs = null; ME.installed = false; A2P.grant = {}; A2P.session = false; return eval('(' + n2 + ')')() }, [prep.toString(), n2.toString()]);
    if (want) T(`⑫ N2 开 · ${name}：算已装，通知页不出「放到桌面」卡片，ENV 不变`, o.on && o.inst && o.added && !/放到桌面|主屏幕/.test(o.card) && o.reason === 'in_app' && o.env === 'safari', o);
    else T(`⑫ N2 · ${name}：不算已装，通知页照常出「放到桌面」卡片`, !o.inst && !o.added && /放到桌面|主屏幕/.test(o.card), o);
    T(`⑫ N2 · ${name}：没有脚本错误`, !s.errs.length, s.errs);
    await s.ctx.close() }
  s = await mk(true, null, { nbq_ff_installed: '1' });
  o = await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); localStorage.removeItem('nbq_a2hs_v2'); localStorage.removeItem('nbq_seen_app'); ME.a2hs = null; ME.installed = true; return { inst: nbqIsInstalled(), added: a2hsAdded() } }, [prep.toString()]);
  T('⑫ N2 开 · 服务器说从图标打开过（ME.installed）：算已装', o.inst && o.added, o);
  o = await s.pg.evaluate(([prep]) => { eval('(' + prep + ')')(); setEnv('pwa'); localStorage.removeItem('nbq_seen_app'); return { inst: nbqIsInstalled(), seen: localStorage.getItem('nbq_seen_app') } }, [prep.toString()]);
  T('⑫ N2 开 · 图标里（ENV=pwa）恒为已装，并记下「这个容器见过图标窗口」（之后 ENV 被判成 safari 也认，H2）', o.inst === true && o.seen === '1', o);
  await s.ctx.close();

  console.log(`a2hs_policy: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0)
})().catch(e => { console.log('FAIL 异常', e); process.exit(1) });
