// 第八批 F3：网页端接入场边。顶部导航 发现球局 / 我的球局 / 场边；场边页 = 设计稿 v35 的电脑版（左信息流、右边一列「此刻」），
// 放在 Shadow DOM 里，宽 1240 居中、占满导航以下；窄于 900 时右边一列收起、信息流居中；切走再回来滚动和草稿还在；
// 写操作没登录先登录（登录后接着做）、账号状态拦截同手机端；右上角菜单「我发布的场边」；
// 看不见场边时不自动冒新消息；场边事件网页端也发；动画结束不留；没有脚本错误。
// #369 D2c-2g：真实模式（nanbanqiu.app + 假接口 side_net_mock，网页端 html；夹具转成 feed 形状）；登录走真实登录流程，账号状态改 ME.status；
//   别人的新动态 = feed 轮询（MS.pendingNew）。场边通知（弹层 / 桌面横幅 / 点开）真实模式消息页还没接（#369 提案），那段搬到 side_notif.js 末尾。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))) };
const FAKE = M.NOW;   // 和假接口里的帖子同一个「现在」（24 小时内的帖子才算新鲜）
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(ts => { const off = ts - Date.now(), D = Date; class FD extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off) } static now() { return D.now() + off } } window.Date = FD; window.AN_LOG = []; localStorage.setItem('nbq_ff_avail', '0') }, FAKE);   // nbq_ff_avail=0：空日偶遇浮层（#1676）另有 avail.js 测
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const { S: MS } = await M.install(pg, { DIR, html: '南伴球_Web.html', data: M.fixtureToApi(SB_FIXTURE_JS) });
  await pg.goto('https://nanbanqiu.app/'); await pg.settle(800);
  const W = ms => pg.settle(ms), E = (f, a) => pg.evaluate(f, a);   // E2：W = 页面安静了就继续，最多等原来那么久
  const sr = s => pg.locator('#sbHost').locator(s), sh = s => E(s => document.querySelector('#sbHost').shadowRoot.querySelector(s)?.click(), s);
  const ev = n => E(n => AN_LOG.filter(e => e.ev === n).map(e => e.props), n);
  const modal = () => E(() => document.querySelector('#mbg').classList.contains('show') ? document.querySelector('#modal').textContent : '');
  const box = s => E(s => { const e = document.querySelector('#sbHost').shadowRoot.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height].map(Math.round) : null }, s);
  await E(() => { LOC.asked = true; closeModal() });

  // ---- 导航 ----
  const tabs = await E(() => [...document.querySelectorAll('#tabs [data-tab]')].map(x => x.dataset.tab));
  T('导航：发现球局 / 我的球局 / 场边（「我的」收进头像菜单）', JSON.stringify(tabs) === '["disc","mine","side"]', tabs);
  T('「场边」标签不再带 24h 角标', await E(() => { const b = document.querySelector('#tabs [data-tab="side"]'); return !!b && !b.querySelector('sup') && b.textContent.trim().startsWith('场边') && !b.textContent.includes('24h') }));
  T('三个导航按钮高度、上边一样', await E(() => new Set([...document.querySelectorAll('#tabs [data-tab]')].map(b => { const r = b.getBoundingClientRect(); return r.top + ',' + r.height })).size === 1));
  T('没打开过场边时不建 Shadow DOM', await E(() => !document.querySelector('#sbHost').shadowRoot && typeof SBV !== 'undefined' && SBV === null));
  T('真实模式（SBA.on）、没登录', await E(() => SBA.on() && !ME));
  await pg.click('#tabs [data-tab="side"]'); await pg.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && r.querySelectorAll('[data-s="home"] .ln').length > 5 }, null, { timeout: 15000, polling: 50 });
  // 真实模式没登录时首页有引导条（#introHost）；离开发现球局它收起来（nbqIntroDone away，有动画）——收完再量位置，否则场边区被往下推
  T('离开发现球局：首页引导条收起（高 0）', await pg.until(() => E(() => document.querySelector('#introHost').getBoundingClientRect().height === 0), 3000), await E(() => document.querySelector('#introHost').getBoundingClientRect().height)); await W(300);
  const s1 = await E(() => { const r = document.querySelector('#sbHost').shadowRoot, el = r.querySelector('.wb>div');
    return { tab: UI.tab, on: document.querySelector('#tabs [data-tab="side"]').classList.contains('on'), layout: document.querySelector('#layout').hidden, scr: document.querySelector('#sbScr').hidden,
      foot: getComputedStyle(document.querySelector('.foot')).display, pill: getComputedStyle(document.querySelector('#commPill')).display, desk: el.classList.contains('desk'),
      rows: r.querySelectorAll('[data-s="home"] .ln').length, phone: r.querySelectorAll('.tabs,.tabsp,.sbar,.island,[data-bell]').length, sh: document.scrollingElement.scrollHeight, ih: innerHeight } });
  T('点「场边」→ 场边页，导航「场边」亮', s1.tab === 'side' && s1.on && s1.layout && !s1.scr, s1);
  T('场边页：电脑版（desk），信息流有内容', s1.desk && s1.rows > 5, s1);
  T('没有手机才有的底栏、状态栏、右上角铃铛（网页端用导航里的）', s1.phone === 0, s1);
  T('页脚、微信群入口不显示；页面本身不滚动（信息流在里面滚）', s1.foot === 'none' && s1.pill === 'none' && s1.sh === s1.ih, s1);
  const rail = await E(() => { const r = document.querySelector('#sbHost').shadowRoot.querySelector('.rail'); return { tpc: !!r.querySelector('.rs1 .tpc'), courts: r.querySelectorAll('[data-court]').length, topics: r.querySelectorAll('[data-topic]').length, txt: r.textContent } });
  T('右边一列：今日推荐、此刻热闹的球场、大家在聊', rail.tpc && rail.courts >= 2 && rail.topics >= 1 && /此刻热闹的球场/.test(rail.txt) && /大家在聊/.test(rail.txt), rail);
  T('信息流里不插手机版的引导卡（在右边一列）', await E(() => document.querySelector('#sbHost').shadowRoot.querySelectorAll('[data-s="home"] .itm,[data-s="home"] .itc').length === 0));

  // ---- 位置 ----
  const navH = await E(() => document.querySelector('.nav').getBoundingClientRect().bottom);
  let wb = await box('.wb'), rl = await box('.rail'), bar = await box('.home .bar'), hd = await box('.home .hd');
  T('1440：场边区宽 1240 居中，从导航下沿到窗口底', wb && wb[2] === 1240 && wb[0] === 100 && wb[1] === Math.round(navH) && wb[1] + wb[3] === 900, { wb, navH });
  T('1440：右边一列在右侧、和信息流不重叠', rl && rl[0] > hd[0] + hd[2] && rl[0] + rl[2] <= wb[0] + wb[2], { rl, hd });
  T('1440：发布栏在信息流下方、不压右边一列', bar && bar[0] + bar[2] <= rl[0] && bar[1] + bar[3] <= 900, { bar, rl });
  await pg.setViewportSize({ width: 860, height: 800 }); await W(400);
  wb = await box('.wb'); rl = await box('.rail'); hd = await box('.home .hd'); bar = await box('.home .bar');
  T('860：右边一列收起', rl === null, rl);
  T('860：信息流、发布栏居中占满', hd && Math.abs(hd[0] + hd[2] / 2 - 430) <= 1 && bar && bar[2] === 860 && wb[3] === 800 - Math.round(navH), { hd, bar, wb });
  await pg.setViewportSize({ width: 1440, height: 900 }); await W(400);

  // ---- 打开详情：右边滑出；关掉不留动画 ----
  const first = await E(() => String(SBV.L.find(x => !x.mine && Date.now() - x.t < 864e5 && !(SBV.pend || []).includes(x)).id));
  await sh(`[data-s="home"] [data-ln="${first}"]`); await W(800);
  await pg.waitForFunction(() => { const r = document.querySelector('#sbHost').shadowRoot, s = r.querySelector('.sheet'); return SBV.open && !s.getAnimations().some(a => a.playState === 'running') }, null, { timeout: 3000, polling: 50 }).catch(e => { throw new Error('等详情滑出动画走完超时（R003）' + '：' + e.message) });   // 量位置前等滑出动画走完
  const sd = await E(() => { const r = document.querySelector('#sbHost').shadowRoot, s = r.querySelector('.sheet').getBoundingClientRect(); return { open: String(SBV.open), cls: r.querySelector('.wb>div').className, l: Math.round(s.left), w: Math.round(s.width) } });
  T('点一条 → 详情从右边出来（宽 420，靠右）', sd.open === first && /sheeting/.test(sd.cls) && sd.w === 420 && sd.l === 100 + 1240 - 420, sd);
  await sh('[data-shut]'); await W(900);
  T('关掉后没有挂着的动画', await E(() => document.querySelector('#sbHost').shadowRoot.getAnimations().filter(a => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition) && a.playState === 'finished').length === 0));

  // ---- 切走再回来：同一个实例，滚动、草稿还在 ----
  await sr('[data-in]').fill('草稿还在吗'); await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('[data-sc="home"]').scrollTop = 600 }); await W(100);
  const inst = await E(() => { window._sbv = SBV; return true });
  await pg.click('#tabs [data-tab="disc"]'); await W(400);
  T('切到发现球局：三栏回来，场边藏起来', await E(() => !document.querySelector('#layout').hidden && document.querySelector('#sbScr').hidden && UI.tab === 'disc' && getComputedStyle(document.querySelector('.foot')).display !== 'none'));
  const nw = { id: M.U('5'), user_id: M.U('b'), city: 'melb', body: '看不见时来的新动态', topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(M.NOW).toISOString(), balls: 0, replies: 0, mine: false, my_ball: false };
  const g0 = MS.feedGets; MS.pendingNew = nw; await E(() => { SBV.lastPoll = 0; SBV.wasVis = false }); const polled = await pg.until(() => MS.feedGets > g0, 4000);   // 到点该读（lastPoll=0、wasVis=false），按真实时间等过一拍（3 秒）以上
  T('看不见场边时不读 feed、不冒新消息', !polled && MS.feedGets === g0 && MS.pendingNew === nw, { g0, n: MS.feedGets, pending: !!MS.pendingNew });
  await pg.click('#tabs [data-tab="side"]'); await W(400);
  T('对照：回到场边后一拍内就读 feed、读到那条新动态', await pg.until(() => MS.feedGets > g0 && !MS.pendingNew, 5000), { g0, n: MS.feedGets });
  T('再回场边：同一个实例，草稿、滚动位置都在', inst && await E(() => SBV === _sbv) && await sr('[data-in]').inputValue() === '草稿还在吗' && await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('[data-sc="home"]').scrollTop) >= 590);
  await sr('[data-in]').fill('');
  // 11-17 所有者要求：网页端输入框和手机一样——点一下弹出写动态界面，不在原地输入
  const tapBox = await E(() => { const r = document.querySelector('#sbHost').shadowRoot, b = r.querySelector('.bar .box').getBoundingClientRect(), o = r.querySelector('[data-open]'), g = getComputedStyle(r.querySelector('[data-in]')); const ob = o && o.getBoundingClientRect(); return { hasOpen: !!o, cover: !!ob && Math.abs(ob.width - b.width) < 1 && Math.abs(ob.height - b.height) < 1, ghost: parseFloat(g.width) <= 1 && g.pointerEvents === 'none' } });
  T('网页端输入框：有点击层盖住整个输入框，真输入框是点不到的幽灵', tapBox.hasOpen && tapBox.cover && tapBox.ghost, tapBox);
  await sr('[data-open]').click(); await W(600);
  const tapped = await E(() => { const r = document.querySelector('#sbHost').shadowRoot; return { composing: /\bcomposing\b/.test(r.querySelector('.wb>div').className), inFocus: r.activeElement && r.activeElement.matches('[data-in]') } });
  T('网页端点输入框 → 弹出写动态界面，不在原输入框里输入', tapped.composing && !tapped.inFocus, tapped);
  await sh('[data-cx]'); await W(500);


  // ---- 没登录：第一次互动时登录，登录后接着做 ----
  const login = async () => { await pg.fill('#ph', '0412 345 678'); await pg.locator('[data-a="sendCode"]').first().click();   // 真实登录流程（假 Supabase 放行，/api/me 已注册 → 直接是 Sam）
    if (!await pg.until(() => E(() => !!document.querySelector('#otp')?.oninput), 20000)) throw new Error('登录失败：验码框没出现或没绑上输入事件');
    await pg.fill('#otp', '123456'); await pg.waitForFunction(() => ME && ME.name === 'Sam', null, { timeout: 20000 }); await W(1000); await E(() => { LOC.asked = true }) };
  await E(() => { AN_LOG.length = 0 });
  const ball = sr('[data-s="home"] [data-ball]').first(), bid = await ball.getAttribute('data-ball');
  const on0 = await E(id => !!SBV.L.find(x => String(x.id) === id).my, bid);
  await ball.click(); await W(450);
  T('没登录点网球 → 网页端登录弹窗（说明「点网球前…」）', /点网球前/.test(await modal()), await modal());
  T('登录入口记 login_open trigger = sideline', (await ev('login_open')).slice(-1)[0]?.trigger === 'sideline', await ev('login_open'));
  await login();
  T('登录后接着把网球点上，还在场边页', await E(id => !!SBV.L.find(x => String(x.id) === id).my, bid) === !on0 && await E(() => UI.tab) === 'side');
  T('sb_ball 网页端也发', (await ev('sb_ball')).length >= 1, await ev('sb_ball'));

  // ---- 账号状态 ----
  await E(() => { ME.status = 'suspended'; closeModal() }); await W(300);
  const m0 = await E(() => SBV.L.filter(x => x.mine).length);
  await sr('[data-in]').fill('暂停了还能发吗'); await sr('[data-send]').click(); await W(500);
  T('暂停的账号发布 → 拦下（account_blocked action = sb_post），没发出去', (await ev('account_blocked')).some(p => p.action === 'sb_post') && await E(() => SBV.L.filter(x => x.mine).length) === m0, await ev('account_blocked'));
  await E(() => { closeModal(); ME.status = 'active' }); await sr('[data-in]').fill(''); await W(200);

  // ---- 我发布的场边 ----
  await pg.click('#tabs [data-tab="mine"]'); await W(200);
  await E(() => toggleUmenu()); await W(200);
  T('右上角菜单有「我发布的场边」', await E(() => /我发布的场边/.test(document.querySelector('#umenu').textContent)));
  await pg.locator('#umenu [data-a="sbAlbum"]').click(); await W(700);
  T('点「我发布的场边」→ 场边页打开相册，菜单收起', await E(() => UI.tab === 'side' && !document.querySelector('#sbScr').hidden && document.querySelector('#layout').hidden && !!SBV.album && !document.querySelector('#umenu').classList.contains('show')), { tab: await E(() => UI.tab), album: await E(() => SBV.album) });
  T('sb_album_open 网页端也发', (await ev('sb_album_open')).length >= 1);

  T('没有脚本错误', errs.length === 0, errs);
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
