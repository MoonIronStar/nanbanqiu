// 场边页「整页被带起来 / 卡顿」的回归：手机端外壳钉在视口上（页面本身不能滚）、键盘弹出时外壳缩到可视区并收走底栏、
// 输入框 ≥16px（iOS 不自动放大）、读到一半时别人的新动态不能硬跳滚动位置（先攒着亮「↑ N 条新动态」，回到顶部停稳后再放进来）、呼吸点不再动 box-shadow。
// #369 D2c-2d：真实模式（nanbanqiu.app + 假接口 side_net_mock，夹具转成 feed 形状）；别人的新动态 = feed 轮询读到（MS.pendingNew），不再靠演示夹具的 INCOMING。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const { S: MS, ids } = await M.install(pg, { DIR, data: M.fixtureToApi(SB_FIXTURE_JS) });
  await M.signIn(pg);
  const E = (f, a) => pg.evaluate(f, a), W = ms => pg.settle(ms);
  await pg.click('#tabbar [data-tab="side"]');
  await pg.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && r.querySelectorAll('[data-s="home"] .ln').length > 5 }, null, { timeout: 15000, polling: 50 });
  await W(300);

  // ---- 外壳钉在视口上，页面本身不能滚 ----
  const sh = await E(() => { const d = document.querySelector('.device'), r = d.getBoundingClientRect(); return { pos: getComputedStyle(d).position, top: r.top, h: r.height, ih: innerHeight, docH: document.documentElement.scrollHeight, ov: getComputedStyle(document.documentElement).overflow } });
  T('手机端外壳 position:fixed、高度 = 视口', sh.pos === 'fixed' && sh.top === 0 && sh.h === sh.ih, sh);
  T('页面本身不能滚（文档高度 = 视口，overflow:hidden）', sh.docH <= sh.ih && sh.ov === 'hidden', sh);
  await E(() => scrollTo(0, 500)); await W(100);
  T('即使被程序滚了，也立刻回到 0', await E(() => scrollY) === 0);

  // ---- 键盘弹出：外壳缩到可视区，底栏收走；收起后恢复 ----
  const fake = (h, top) => E(([h, top]) => { const vv = visualViewport; Object.defineProperty(vv, 'height', { value: h, configurable: true }); Object.defineProperty(vv, 'offsetTop', { value: top, configurable: true }); vv.dispatchEvent(new Event('resize')) }, [h, top]);
  const geo = () => E(() => { const d = document.querySelector('.device'), r = d.getBoundingClientRect(); return { kb: d.classList.contains('kb'), top: r.top, h: r.height, tab: document.querySelector('#tabbar').getBoundingClientRect().top, box: document.querySelector('#sbHost').shadowRoot.querySelector('.box').getBoundingClientRect().bottom, host: Math.round(document.querySelector('#sbHost').getBoundingClientRect().bottom), rin: (e => e ? Math.round(e.getBoundingClientRect().bottom) : null)(document.querySelector('#sbHost').shadowRoot.querySelector('[data-rin]')) } });
  // ADR 0030 两臂：aria 臂（NBQ_KBARM=aria → 默认 aria4）外壳不跟可视区动，键盘只在真在打字时算数；场边整块（#sbHost）停在键盘上沿
  const ARIA = await E(() => window.NBQ_KBMODE === 'aria');
  await fake(520, 0); await W(400); let g = await geo();
  if (ARIA) {
    T('[aria] 没在打字时可视区变矮：外壳不动、不当成键盘', !g.kb && g.top === 0 && g.h === 844 && g.host === 844, g);
    await fake(520, 90); await W(300); g = await geo();
    T('[aria] 可视区被顶上去 90px：外壳仍不动', !g.kb && g.top === 0 && g.h === 844, g);
  } else {
  T('键盘弹出：外壳高度 = 可视区', g.kb && g.h === 520, g);
  T('键盘弹出：底栏收到可视区外，输入框贴着键盘上沿', g.tab >= 520 && g.box <= 520 && g.box > 440, g);
  await fake(520, 90); await W(300); g = await geo();
  T('iOS 把页面顶上去 90px：外壳跟着平移，仍然等于可视区', g.top === 90 && g.h === 520, g);
  }
  await fake(844, 0); await W(400); g = await geo();
  T('键盘收起：外壳回到整屏、底栏回来', !g.kb && g.top === 0 && g.h === 844 && g.tab < 844, g);

  // ---- 输入框 ≥ 16px ----
  const fs = await E(() => ['.box input', '.cin input', '.tq input'].map(s => { const e = document.querySelector('#sbHost').shadowRoot.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : null }));
  T('场边发布栏输入框字号 ≥ 16px', fs[0] >= 16, fs);

  // ---- 呼吸点：动画的是伪元素的 transform / opacity，不是 box-shadow ----
  const dot = await E(() => { const d = document.querySelector('#sbHost').shadowRoot.querySelector('.dot'); const a = getComputedStyle(d, '::after'), s = getComputedStyle(d); return { after: a.animationName, self: s.animationName } });
  T('呼吸点：动画在 ::after 上（合成层），本体不再动 box-shadow', dot.after === 'pu' && dot.self === 'none', dot);

  // ---- 读到一半时来了新动态：不跳、不插，只亮提示；回到顶部停稳后再放进来 ----
  const mk = k => ({ id: M.U(String(k)), user_id: ids.MIA, city: 'melb', body: '新来的第 ' + k + ' 条', topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date().toISOString(), balls: 0, replies: 0, mine: false, my_ball: false });   // 别人的新动态（feed 形状）
  await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('[data-sc="home"]').scrollTop = 600 }); await W(300);
  const g0 = MS.feedGets; MS.pendingNew = mk(1); await E(() => { SBV.lastPoll = 0 });   // 触发一次 feed 轮询（每 3 秒一拍，到点才读）
  await pg.waitForFunction(() => (SBV.pend || []).length >= 1, null, { timeout: 15000, polling: 100 }).catch(e => { throw new Error('等新动态攒到待显示队列超时（R003）' + '：' + e.message) });
  T('读到一半时确实读了一次 feed、新动态被读进来', MS.feedGets > g0 && !MS.pendingNew, [g0, MS.feedGets]);
  const mid = await E(() => { const r = document.querySelector('#sbHost').shadowRoot; return { st: r.querySelector('[data-sc="home"]').scrollTop, pend: (SBV.pend || []).length, pill: r.querySelector('[data-more]').classList.contains('show'), txt: r.querySelector('[data-more]').textContent } });
  T('读到一半：滚动位置一动不动（没有硬跳）', mid.st === 600, mid);
  T('读到一半：新动态先攒着，亮「↑ N 条新动态」', mid.pend >= 1 && mid.pill && /条新动态/.test(mid.txt), mid);
  await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('[data-sc="home"]').scrollTop = 0 }); await W(900);
  const held = await E(() => (SBV.pend || []).length);
  T('回到顶部停稳后：攒着的新动态仍攒着，不自己放进来（#344）', held >= 1, held);
  await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('[data-more]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window })) }); await W(500);
  const top = await E(() => { const r = document.querySelector('#sbHost').shadowRoot; return { pend: SBV.pend ? SBV.pend.length : 0, pill: r.querySelector('[data-more]').classList.contains('show'), rows: r.querySelectorAll('[data-s="home"] .ln').length } });
  T('点提示条后：攒着的新动态放进列表，提示条收起', top.pend === 0 && !top.pill, top);

  // ---- 帖子卡片：手机上有关闭按钮，能下滑关闭（顶部条拖 / 内容在最上面时下拉），短拖弹回，内容滚下去后下拉不关 ----
  const cdp = await ctx.newCDPSession(pg);
  const drag = async (x, y0, dy, steps = 10) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] }); for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + dy * i / steps }] }); await pg.waitForTimeout(16) } };
  const rel = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const pid = await E(() => { const r = document.querySelector('#sbHost').shadowRoot; return (r.querySelector('[data-s="home"] .ln.pc') || r.querySelector('[data-s="home"] .ln')).dataset.ln });
  MS.replies[pid] = Array.from({ length: 30 }, (_, k) => ({ id: 7000 + k, user_id: ids.JAY, to_user: null, body: '回复第 ' + (k + 1) + ' 条，内容够长才能把卡片撑到可以往下滚', created_at: new Date(M.NOW - (30 - k) * 6e4).toISOString(), mine: false, hidden: false }));   // 详情要能滚下去 200px（下面「内容已滚下去后下拉不关」）
  const open = async () => { await E(pid => { document.querySelectorAll('.banner.show').forEach(b => b.classList.remove('show'));  const r = document.querySelector('#sbHost').shadowRoot; SBV.api.open(pid) }, pid); await W(900) };
  const sst = () => E(() => { const r = document.querySelector('#sbHost').shadowRoot, sh = r.querySelector('.sheet'); return { open: SBV.open, top: Math.round(sh.getBoundingClientRect().top), tf: sh.style.transform, x: r.querySelector('.shx') ? r.querySelector('.shx').getBoundingClientRect().width : 0 } });
  await open(); let ss = await sst();
  T('帖子卡片：手机上有可见的关闭按钮（X）', ss.x >= 28, ss);
  await drag(200, 60, 60); ss = await sst(); T('从顶部条往下拖：卡片跟手', ss.top > 40 && /translateY/.test(ss.tf), ss);
  await rel(); await W(700); ss = await sst(); T('拖得不够远松手：弹回原位，不关', ss.open && ss.top < 20 && ss.tf === '', ss);
  await drag(200, 60, 200); await rel(); await W(900); ss = await sst(); T('拖得够远松手：卡片收起', !ss.open && ss.top > 800, ss);
  await open(); await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('.shx').click()); await W(800); ss = await sst(); T('点 X：卡片收起', !ss.open, ss);
  await open(); await drag(200, 500, 220, 12); await rel(); await W(900); ss = await sst(); T('内容在最上面时往下拉：卡片收起', !ss.open, ss);
  await open(); await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('.sh-sc').scrollTop = 200 }); await drag(200, 500, 220, 12); await rel(); await W(900); ss = await sst(); T('内容已经滚下去后往下拉：只是滚内容，不关卡片', ss.open && ss.top < 20, ss);
  await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('.shx').click()); await W(600);

  // ---- 键盘 + 回复框：正在输入时，高度少一截（≥120）就算键盘；没输入时要少 ≥200 才算（地址栏收放不误判）----
  await open(); await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('[data-rin]').focus()); await W(200);
  await fake(560, 0); await W(400); g = await geo();
  if (ARIA) T('[aria] 回复框获得焦点 + 键盘：外壳不动，场边整块停在键盘上沿，回复框在键盘上方', g.kb && g.h === 844 && g.host === 560 && g.rin <= 560 && g.rin > 400, g);
  else T('回复框获得焦点 + 键盘：外壳缩到可视区，回复框在键盘上方', g.kb && g.h === 560 && g.box <= 560 && g.box > 400, g);
  await E(() => document.activeElement.blur && document.querySelector('#sbHost').shadowRoot.activeElement && document.querySelector('#sbHost').shadowRoot.activeElement.blur()); await fake(844, 0); await W(500); g = await geo();
  T('收起键盘：外壳回到整屏', !g.kb && g.h === 844 && (!ARIA || g.host === 844), g);
  await fake(760, 0); await W(300); g = await geo(); T('只是地址栏收放（少 84px、没在输入）：不当成键盘', !g.kb, g);
  await fake(844, 0); await E(() => SBV.api.setHome && 0); await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('.shx').click()); await W(600);

  T('没有页面报错', errs.length === 0, errs);
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
