// 第八批 F1a：手机端接入场边（只看部分）。底栏 发现 / 球局 / ＋ / 场边 / 我的；消息移到右上角（各页同一个红点）；
// 场边页是设计稿 v35 的 App（放在 Shadow DOM 里），话题 / 今日推荐 / 底栏问题来自内置的第 1 版配置；盖在上面的页面要盖住底栏；
// 从「我的」进我发布的场边，返回回到「我的」；看不见场边时不自动冒新消息；没有脚本错误。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await ctx.addInitScript(() => { window.AN_LOG = [] });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const { S: MS, ids } = await M.install(pg, { DIR, data: M.fixtureToApi(SB_FIXTURE_JS) });   // D2c-2c：真实模式（nanbanqiu.app）+ 假接口，夹具转成 feed 形状；新动态走 feed 轮询
  await M.signIn(pg);
  await pg.evaluate(() => { for (let i = 0; i < 3; i++) NOTIFS.unshift({ id: ++NID, user_id: ME.id, kind: 'approved', game_id: null, from: null, at: Date.now() - 1000 * (i + 1), read: false }); renderBadge() });   // 真实模式的消息红点来自通知表：放 3 条未读
  const W = ms => pg.waitForTimeout(ms), E = f => pg.evaluate(f), S = f => pg.evaluate(f);   // S：在场边的 Shadow DOM 里取值
  const U = (f, a, timeout = 15000) => pg.waitForFunction(f, a, { timeout, polling: 50 });   // 等条件成立（E2：代替固定等待）
  const SR = 'document.querySelector("#sbHost").shadowRoot';

  // ---- 底栏与右上角消息 ----
  const tabs = await E(() => [...document.querySelectorAll('#tabbar > button')].map(x => x.dataset.tab || x.dataset.a));
  T('底栏：发现 / 球局 / ＋ / 场边 / 我的', JSON.stringify(tabs) === JSON.stringify(['disc', 'mine', 'create', 'side', 'me']), tabs);
  T('底栏没有「消息」', await E(() => !document.querySelector('#tabbar [data-tab="notif"]')));
  const bells = [];
  for (const t of ['disc', 'mine', 'me']) {
    await pg.click(`#tabbar [data-tab="${t}"]`); await W(200);
    const r = await pg.evaluate(t => { const x = document.querySelector(`#scr-${t} .tbell[data-tab="notif"]`), r = x && x.getBoundingClientRect(), main = document.querySelector('#nBadge'), bd = x && x.querySelector('.badge');
      return { vis: !!r && r.width > 0 && r.right > 300 && r.top < 140, same: !!bd && bd.hidden === main.hidden && bd.textContent === main.textContent, n: main.textContent } }, t);
    T(`${t}：右上角有消息，红点数字一致`, r.vis && r.same && +r.n > 0, r);
    bells.push(await pg.evaluate(t => { const d = document.querySelector('#dev').getBoundingClientRect(), x = document.querySelector(`#scr-${t} .tbell[data-tab="notif"]`), r = x.getBoundingClientRect(), s = x.querySelector('svg').getBoundingClientRect(); return [r.left - d.left, r.top - d.top, r.width, r.height, s.left - d.left, s.top - d.top, s.width].map(Math.round).join(',') }, t));
  }
  await pg.click('#tabbar [data-tab="mine"]'); await W(150); await pg.click('#scr-mine .tbell[data-tab="notif"]'); await W(250);
  T('点右上角消息 → 消息页', await E(() => UI.tab === 'notif' && !document.querySelector('#scr-notif').hidden));
  await pg.click('#scr-notif [data-a="nBack"]'); await W(250);
  T('消息页返回 → 回到刚才的页面（球局）', await E(() => UI.tab === 'mine'));

  // ---- 场边页 ----
  await pg.settle(3000); await pg.evaluate(() => { if (!NOTIFS.some(n => !n.read)) for (let i = 0; i < 3; i++) NOTIFS.unshift({ id: ++NID, user_id: ME.id, kind: 'approved', game_id: null, from: null, at: Date.now() - 1000 * (i + 1), read: false }); renderBadge() });   // 消息页的已读回写会重读通知表、把本地塞的 3 条盖掉：读完了再补
  await pg.click('#tabbar [data-tab="side"]');
  await U(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && r.querySelectorAll('[data-s="home"] .ln').length > 5 && r.querySelector('[data-hint]')?.textContent });
  const mk = (k, ph) => ({ id: M.U(String(k)), user_id: ids.MIA, city: 'melb', body: '新来的第 ' + k + ' 条', topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date().toISOString(), balls: 0, replies: 0, mine: false, my_ball: false });   // 别人的新动态（feed 形状）
  const poll = async () => { const g = MS.feedGets; await E(() => { SBV.lastPoll = 0 }); const t0 = Date.now(); while (MS.feedGets <= g && Date.now() - t0 < 9000) await W(100); await W(500) };   // 触发一次新动态轮询（每 3 秒一拍，到点才读）   // 新动态的节奏调快（原来 5.2 秒一条）：下面「看不见时不冒」「回来继续冒」不用干等
  const s1 = await E(new Function(`const r=${SR};return {root:!!r,rows:r?r.querySelectorAll('[data-s="home"] .ln').length:0,on:document.querySelector('#tabbar [data-tab="side"]').classList.contains('on'),
    tabs:r?r.querySelectorAll('.tabs').length:-1,sbar:r?r.querySelectorAll('.sbar,.island').length:-1,bell:r?r.querySelector('[data-bell] [data-bn]').textContent:'',n:document.querySelector('#nBadge').textContent}`));
  T('场边页：用 Shadow DOM，信息流有内容，底栏「场边」亮', s1.root && s1.rows > 5 && s1.on, s1);
  T('场边页：没有设计稿自带的底栏、状态栏', s1.tabs === 0 && s1.sbar === 0, s1);
  T('场边页右上角消息红点 = 其他页', s1.bell === s1.n && +s1.n > 0, s1);
  const sb = await E(() => { const d = document.querySelector('#dev').getBoundingClientRect(), x = document.querySelector('#sbHost').shadowRoot.querySelector('[data-bell]'), r = x.getBoundingClientRect(), s = x.querySelector('svg').getBoundingClientRect(); return [r.left - d.left, r.top - d.top, r.width, r.height, s.left - d.left, s.top - d.top, s.width].map(Math.round).join(',') });
  T('右上角消息：四个页面位置、大小完全一样（发现 / 球局 / 我的 / 场边）', new Set([...bells, sb]).size === 1, [...bells, sb]);
  const bs = await E(() => { const f = e => { const c = getComputedStyle(e); return [c.backgroundColor, c.color, c.font, c.borderTop, c.minWidth, c.height, c.paddingLeft].join('|') }; return [f(document.querySelector('#nBadge')), f(document.querySelector('#sbHost').shadowRoot.querySelector('[data-bn]'))] });
  T('右上角红点：场边页和其他页同一套样式', bs[0] === bs[1], bs);
  // 12-28：场边的红点曾比其他三页偏左、偏下各 1px，上面两条只比按钮坐标（还取整）和颜色字体，没拦住 → 量红点和数字本身，小数坐标，三种位数 × 有无刘海
  const bdg = await pg.evaluate(async () => {
    const dv = document.querySelector('.device'), nb = document.querySelector('#nBadge'), keep = [nb.hidden, nb.textContent, dv.style.getPropertyValue('--sb')], out = {};
    for (const sb of ['0px', '47px']) for (const n of ['3', '12', '99+']) {
      dv.style.setProperty('--sb', sb); nb.hidden = false; nb.textContent = n; await new Promise(r => setTimeout(r, 30)); const row = out[sb + ' ' + n] = {};
      for (const t of ['disc', 'mine', 'me', 'side']) {
        const scr = document.querySelector('#scr-' + t), hid = scr.hidden; scr.hidden = false;
        const e = t === 'side' ? document.querySelector('#sbHost').shadowRoot.querySelector('[data-bn]') : scr.querySelector('.tbell .badge'), g = document.createRange(); g.selectNodeContents(e);
        const d = dv.getBoundingClientRect(); row[t] = [e, g].flatMap(x => { const r = x.getBoundingClientRect(); return [r.left - d.left, r.top - d.top, r.width, r.height] }); scr.hidden = hid;
      }
    }
    keep[2] ? dv.style.setProperty('--sb', keep[2]) : dv.style.removeProperty('--sb'); nb.textContent = keep[1]; nb.hidden = keep[0]; return out });
  for (const [k, r] of Object.entries(bdg)) T(`右上角红点和数字：四页位置一致（≤0.1px，顶部留白 / 数字 = ${k}）`, r.disc[2] >= 16 && ['mine', 'me', 'side'].every(t => r[t].every((v, i) => Math.abs(v - r.disc[i]) <= 0.1)), r);
  const cfg = await E(() => { const id = SB.today(), t = SB.topics()[id]; return { id, t: t && t.t, k: t && t.k } });
  const card = await E(new Function(`const r=${SR};const c=r.querySelector('.itc');return c?c.textContent:''`));
  T('今日推荐卡片 = 配置算出的今日话题（测试时间周三 → 本周最热）', !!cfg.t && card.includes('#' + cfg.t) && card.includes('今日推荐 · 周三') && cfg.id === 'brain', { cfg, card: card.slice(0, 80) });
  const hint = await E(new Function(`return ${SR}.querySelector('[data-hint]').textContent`));
  const allow = await E(() => { const T = SB.topics(); return [...SB.hints('general').map(x => x.t), ...SB.CFG.slots.flatMap(s => s.topics).map(id => T[id] && T[id].ask), ...SB.hints('lost').map(x => x.t)] });
  T('底栏问题来自配置', allow.includes(hint), { hint });
  T('常驻话题名字 = 配置（10 个，按顺序）', await E(() => { const T = SB.topics(), ev = SB.CFG.topics.filter(t => t.kind === 'evergreen'); return ev.length === 10 && ev.every(t => T[t.id] && T[t.id].t === t.title && T[t.id].ask === t.ask && JSON.stringify(T[t.id].fills) === JSON.stringify(t.starters)) }));
  const ml = await E(new Function(`return +${SR}.querySelector('[data-in]').maxLength`));
  T('发布字数上限 = 配置 post_max_len', ml === await E(() => SB.CFG.settings.post_max_len), ml);

  // 盖在上面的页面盖住底栏
  await E(new Function(`${SR}.querySelector('[data-cam]').click()`)); await W(900);
  const cov = await E(() => { const s = document.querySelector('#scr-side'), tb = document.querySelector('#tabbar'); return { top: s.classList.contains('top'), z: +getComputedStyle(s).zIndex > +getComputedStyle(tb).zIndex } });
  T('打开发布页：盖住 App 的底栏', cov.top && cov.z, cov);
  await E(new Function(`const x=${SR}.querySelector('[data-cx]');x&&x.click()`)); await W(900);
  T('关掉发布页：底栏回来', await E(() => !document.querySelector('#scr-side').classList.contains('top')));
  // 键盘还在时点取消：先等键盘收完再下滑（不在缩小的小块里滑，免得回弹 / 重影）
  await E(new Function(`${SR}.querySelector('[data-cam]').click()`)); await W(900);
  // ADR 0030 两臂：aria 臂（默认 aria4）外壳不跟键盘缩，.kb 由 0285 按「真在打字 + 可视区变矮」管、失焦约 50ms 就摘；用真焦点 + 可视区替身，不手加 .kb
  const ARIA = await E(() => window.NBQ_KBMODE === 'aria');
  const kbUp = () => ARIA ? E(() => { const vv = visualViewport; Object.defineProperty(vv, 'height', { value: 520, configurable: true }); vv.dispatchEvent(new Event('resize')) }).then(() => W(300)) : E(() => document.querySelector('.device').classList.add('kb'));
  const kbOff = () => ARIA ? E(() => { const vv = visualViewport; Object.defineProperty(vv, 'height', { value: innerHeight, configurable: true }); vv.dispatchEvent(new Event('resize')) }) : E(() => document.querySelector('.device').classList.remove('kb'));
  await kbUp();
  if (ARIA) T('[aria] 写页聚焦 + 可视区变矮：算键盘（.kb），外壳不缩', await E(() => { const d = document.querySelector('.device'); return d.classList.contains('kb') && d.getBoundingClientRect().height === innerHeight }));
  await E(new Function(`${SR}.querySelector('[data-cx]').click()`)); await W(150);
  const kc = await E(new Function(`return {composing:!!${SR}.querySelector('.composing'),closing:!!${SR}.querySelector('.cmpclosing')}`));
  if (ARIA) T('[aria] 键盘未收时点取消：失焦即摘 .kb，不等 600ms 兜底，已收起完', !kc.closing, kc);
  else T('键盘未收时点取消：卡片先不动、标记收起中', kc.composing && kc.closing, kc);
  await kbOff(); await W(900);
  T('键盘收完后取消生效：底栏回来', await E(() => !document.querySelector('#scr-side').classList.contains('top')));
  // 键盘还在时点左上「场边」回主页：同样先等键盘收完
  await E(new Function(`${SR}.querySelector('[data-cam]').click()`)); await W(900);
  await kbUp();
  await E(new Function(`${SR}.querySelector('.compose [data-gohome]').click()`)); await W(150);
  const kh = await E(new Function(`return {composing:!!${SR}.querySelector('.composing'),closing:!!${SR}.querySelector('.cmpclosing')}`));
  if (ARIA) T('[aria] 键盘未收时点「场边」：失焦即摘 .kb，已收起完', !kh.closing, kh);
  else T('键盘未收时点「场边」：卡片先不动、标记收起中', kh.composing && kh.closing, kh);
  await kbOff(); await W(900);
  T('键盘收完后回主页生效：底栏回来', await E(() => !document.querySelector('#scr-side').classList.contains('top')));
  await E(new Function(`${SR}.querySelectorAll('[data-s="home"] .ln')[1].click()`)); await W(900);
  T('打开一条：盖住底栏', await E(() => document.querySelector('#scr-side').classList.contains('top')));
  await E(new Function(`const x=${SR}.querySelector('[data-shut]');x&&x.click()`)); await W(900);

  // 场边里的消息
  await E(new Function(`${SR}.querySelector('[data-bell]').click()`)); await W(300);
  T('场边右上角消息 → 消息页；返回回到场边', await E(() => UI.tab === 'notif') && (await pg.click('#scr-notif [data-a="nBack"]'), await W(250), await E(() => UI.tab === 'side')));

  // 看不见时不冒新消息（真实模式：不在场边页就不轮询 feed，别人的新动态一条都读不进来）
  await pg.hover('#tabbar [data-tab="side"]');
  await pg.click('#tabbar [data-tab="disc"]'); await W(100);
  const n0 = await E(new Function(`return ${SR}.querySelectorAll('[data-s="home"] .ln').length`)), g0 = MS.feedGets;
  await E(() => { SBV.wasVis = false; SBV.lastPoll = 0 });   // 让「到点就该读」的条件成立：只有「看不见就不读」这一条能拦住它
  MS.pendingNew = mk(1); await W(3600);   // 超过一拍（3 秒）
  const n1 = await E(new Function(`return ${SR}.querySelectorAll('[data-s="home"] .ln').length`)), g1 = MS.feedGets;
  T('不在场边页时，不自动冒新消息（期间读 feed 0 次、新动态没被读进来）', n1 === n0 && g1 === g0 && !!MS.pendingNew, [n0, n1, g0, g1]);
  await pg.click('#tabbar [data-tab="side"]');
  const n2 = await U(() => (SBV.pend || []).length > 0, null, 12000).then(() => E(() => (SBV.pend || []).length)).catch(() => 0);
  T('回到场边页，新消息继续进来（#344：攒着、亮胶囊，不自己插进列表）', n2 > 0 && await E(new Function(`return ${SR}.querySelectorAll('[data-s="home"] .ln').length`)) === n1, [n1, n2]);

  // 新动态的气泡：底是单独一层（.bb），褪去后连同 bub 一起移除；动画结束后不留 fill（WAAPI 动画全部释放）
  // 真实模式里别人的新动态攒着、点胶囊才放进来（走另一套入场动画）；气泡动画（birth）只给「自己刚发的」：发一条文字、一条带照片的来看
  const sr = x => pg.locator('#sbHost').locator(x);
  const jpg = Buffer.from(await E(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillRect(0, 0, 600, 400); return c.toDataURL('image/jpeg', .9).split(',')[1] }), 'base64');
  // 记录气泡底（.bb）：冒出来的时间、断开（移除）的时间、是不是在带照片的那条里。MutationObserver 只管「冒出来」（整行被换掉时 .bb 不会单独通知移除），断开用 50 毫秒一扫看 isConnected
  await E(() => { const root = document.querySelector('#sbHost').shadowRoot, L = window.__lk = { n: 0, pcN: 0, born: new Map(), max: 0 };
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(e => { if (e.nodeType !== 1) return; [...(e.classList.contains('bb') ? [e] : []), ...e.querySelectorAll('.bb')].forEach(x => { if (!L.born.has(x)) { L.born.set(x, performance.now()); L.n++; if (x.closest('.pc')) L.pcN++ } }) }))).observe(root, { childList: true, subtree: true });
    setInterval(() => { const now = performance.now(); L.born.forEach((t, e) => { if (!e.isConnected) { L.max = Math.max(L.max, now - t); L.born.delete(e) } }) }, 50) });
  await sr('[data-open]').click(); await W(900); await sr('[data-ctext]').fill('场边测试：自己发一条文字'); await sr('[data-cgo]').click(); await W(1500);
  await sr('[data-open]').click(); await W(900); await pg.setInputFiles('#sbHost >> [data-cfile]', [{ name: 'p.jpg', mimeType: 'image/jpeg', buffer: jpg }]); await W(2500); await sr('[data-cgo]').click();
  await pg.waitForFunction(() => window.__lk.n >= 2 && window.__lk.pcN >= 1 && window.__lk.born.size === 0, null, { timeout: 16000, polling: 100 }).catch(() => { });   // 看到 2 个以上（含带照片的）且都已移除就结束，最多 16 秒 ；有意吞超时：这是观察窗口上限，结果由下面对 lk 的断言判
  const lk = await E(() => { const root = document.querySelector('#sbHost').shadowRoot, L = window.__lk, idle = root.getAnimations().filter(a => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition) && a.playState === 'finished');
    return { n: L.n, pcN: L.pcN, max: Math.round(L.max), live: L.born.size, idle: idle.length, bub: [...root.querySelectorAll('.tx.bub')].filter(t => !t.querySelector(':scope>.bb')).length,
      blurOnText: [...root.querySelectorAll('.tx')].filter(t => getComputedStyle(t).backdropFilter !== 'none').length } });
  T('新动态气泡：每个气泡底 4 秒内移除，没有留下的 bub', lk.n >= 2 && lk.live === 0 && lk.max < 4000 && lk.bub === 0, lk);
  T('新动态气泡：动画结束后不留 fill（没有已结束还挂着的动画）', lk.idle === 0, lk);
  T('带照片的新动态：毛玻璃只在气泡底那一层，文字本身不带', lk.pcN >= 1 && lk.blurOnText === 0, lk);

  // 从「我的」进相册
  await pg.click('#tabbar [data-tab="me"]'); await W(250);
  T('「我的」页有我发布的场边入口', await E(() => !!document.querySelector('#scr-me [data-a="sbAlbum"]')));
  await pg.click('#scr-me [data-a="sbAlbum"]'); await W(1000);
  const al = await E(new Function(`const r=${SR};return {tab:UI.tab,in:r.querySelector('.dev').classList.contains('inalbum'),top:document.querySelector('#scr-side').classList.contains('top'),n:r.querySelectorAll('.album [data-ln],.album .tn,.album img,.album .ag>*').length}`));
  T('点「我发布的场边」→ 场边的相册（盖住底栏）', al.tab === 'side' && al.in && al.top, al);
  await E(new Function(`${SR}.querySelector('[data-aback]').click()`)); await W(800);
  T('相册返回 → 回到「我的」', await E(() => UI.tab === 'me'));

  // 埋点：切到场边记 page_view
  const pv = await E(() => AN_LOG.filter(e => e.ev === 'page_view').map(e => e.props.screen));
  T('切到场边记 page_view（screen = side）', pv.includes('side'), pv);
  T('没有脚本错误', !errs.length, errs.slice(0, 3));
  await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
