// #1280：点「↑ N 条新动态」后要先滚回顶部（最长约 1s）才把卡片插进列表；这一秒里切了话题 / 球场，
// 列表已按新筛选重画，插入必须按新筛选来：不属于它的不许插，重画时已经画出来的不许再插一张。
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
  const today = await E(() => SB.today());

  // 攒一条别人的新动态，滚到下面，点胶囊，同一拍里做 during（此时回顶动画刚开始），等动画和插入都做完
  let k = 0;
  const run = async during => {
    const id = M.U(String(++k));
    MS.pendingNew = { id, user_id: ids.MIA, city: 'melb', body: '新来的第 ' + k + ' 条', topic_id: today, floor: 40 + k, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date().toISOString(), balls: 0, replies: 0, mine: false, my_ball: false };
    await E(() => { SBV.lastPoll = 0 });
    await pg.waitForFunction(id => (SBV.pend || []).some(x => String(x.id) === id), id, { timeout: 15000, polling: 100 });
    await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('[data-sc="home"]').scrollTop = 600 }); await W(300);
    const clicked = await E(during => { const r = document.querySelector('#sbHost').shadowRoot, go = e => e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window })); const from = r.querySelector('[data-sc="home"]').scrollTop; go(r.querySelector('[data-more]')); if (!during) return { from, ok: true }; const t = r.querySelector('[data-s="home"] ' + during); if (t) go(t); return { from, ok: !!t } }, during);
    await W(2500);
    const n = await E(id => document.querySelector('#sbHost').shadowRoot.querySelectorAll('[data-s="home"] [data-ln="' + id + '"]').length, id);
    return { ...clicked, n, f: await E(() => SBV.f && SBV.f.k) };
  };

  let r = await run('');
  T('不切换：滚回顶部后放进来一次', r.from > 100 && r.n === 1, r);
  r = await run('.tpc[data-topic]');
  T('回顶途中切到它所在的话题：只出现一次（不重复插）', r.ok && r.from > 100 && r.f === 'topic' && r.n === 1, r);
  await E(() => { const r = document.querySelector('#sbHost').shadowRoot; r.querySelector('[data-fx]').click() }); await W(600);
  r = await run('.ln [data-court]');
  T('回顶途中切到别的球场：这条没有球场，不许插进球场列表', r.ok && r.from > 100 && r.f === 'court' && r.n === 0, r);

  T('没有页面报错', errs.length === 0, errs);
  console.log(`\nside_flush_switch: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
