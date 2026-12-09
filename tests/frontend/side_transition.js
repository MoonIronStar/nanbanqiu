// 场边首页「空 ↔ 有内容」的状态迁移（11-27 用户真机：空首页发第一条后，上面还停着话题邀请；#811 修了自己发的这一路）。
// 状态测试只看静止画面会漏掉「怎么进入、怎么离开」，这里按事件测过渡（见 docs 方案：空状态到有内容的状态迁移类缺陷）：
//   A 空首页 → 别人发了一条（轮询攒着、亮胶囊）→ 点胶囊：邀请消失、居中样式去掉、新动态在列表里；
//   B 只有一条 → 它从服务器消失（到期 / 删除，轮询读不到）→ 回到空状态邀请，不是一片空白；
//   D 空首页发第一条被服务器拒绝、回滚 → 回到邀请；
//   C 有一条 → 它消失后再来一条别人的 → 点胶囊：列表正确（B 之后还能 A）。
// 不变式：空首页 ⟺ (list.emp 且有 .sbe 且没有 [data-ln])，非空首页 ⟺ (没有 emp、没有 .sbe、有 [data-ln])。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const SR = "document.querySelector('#sbHost').shadowRoot";
const st = pg => pg.evaluate(new Function(`const r=${SR},l=r.querySelector('[data-s=home]');return {emp:l.classList.contains('emp'),sbe:r.querySelectorAll('[data-s=home] .sbe').length,rows:l.querySelectorAll('[data-ln]').length,text:l.textContent.slice(0,80)}`));
const isEmpty = s => s.emp && s.sbe === 1 && s.rows === 0, isFull = s => !s.emp && s.sbe === 0 && s.rows > 0;
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const boot = async posts => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    const d = M.fixtureToApi(SB_FIXTURE_JS); d.posts = posts(d.posts);
    const { S, ids } = await M.install(pg, { DIR, data: d }); await M.signIn(pg);
    await pg.evaluate(() => { ME.home_club_ids = [Object.keys(VEN)[0]] });
    await pg.click('#tabbar [data-tab="side"]'); await pg.evaluate(() => { Object.defineProperty(SBV, 'hintAt', { get: () => Date.now() + 1e9, set() { } }) }); await pg.settle(1200);
    const poll = async () => { const g = S.feedGets; await pg.evaluate(() => { SBV.lastPoll = 0; SBV.wasVis = true }); if (!(await pg.until(() => S.feedGets > g, 9000))) throw new Error('等场边列表再读一次超时（R003）'); await pg.settle(600) };
    return { ctx, pg, S, ids, errs, poll };
  };
  const other = (ids, body) => ({ id: '00000000-0000-4000-8000-000000009991', user_id: ids ? ids.JAY : undefined, city: 'melb', body, topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(+new Date('2026-10-14T15:10:00+11:00')).toISOString(), balls: 0, replies: 0, mine: false, my_ball: false });
  // A：空 → 别人发一条 → 点胶囊
  { const k = await boot(() => []); const { pg, S, ids } = k;
    T('A 起点：空首页（邀请 + emp，没有动态）', isEmpty(await st(pg)), await st(pg));
    S.pendingNew = other(ids, '空首页收到别人的动态'); await k.poll();
    T('A 轮询读到别人的：先攒着、亮胶囊', await pg.evaluate(new Function(`return ${SR}.querySelector('[data-more]').classList.contains('show')`)), await st(pg));
    await pg.evaluate(new Function(`${SR}.querySelector('[data-more]').click()`)); await pg.settle(1500);
    const s = await st(pg); T('A 点胶囊后：邀请消失、居中样式去掉、新动态在列表里', isFull(s) && /空首页收到别人的动态/.test(s.text + ''), s);
    T('A 无脚本错误', k.errs.length === 0, k.errs); await k.ctx.close() }
  // B：一条 → 服务器上没了 → 回到空状态
  { const k = await boot(p => p.slice(0, 1)); const { pg, S } = k;
    const s0 = await st(pg); T('B 起点：一条动态的首页', isFull(s0), s0);
    S.posts = []; await k.poll(); await pg.settle(800);
    const s1 = await st(pg); T('B 唯一一条消失后：回到空状态邀请，不是空白', isEmpty(s1), s1);
    T('B 无脚本错误', k.errs.length === 0, k.errs); await k.ctx.close() }
  // C：一条 → 消失 → 再来别人的一条 → 点胶囊
  { const k = await boot(p => p.slice(0, 1)); const { pg, S, ids } = k;
    S.posts = []; await k.poll(); await pg.settle(800);
    S.pendingNew = other(ids, '消失之后又来一条'); await k.poll();
    await pg.evaluate(new Function(`const m=${SR}.querySelector('[data-more]');if(m)m.click()`)); await pg.settle(1500);
    const s = await st(pg); T('C 消失后再来一条、点胶囊：列表正确', isFull(s) && /消失之后又来一条/.test(s.text + ''), s);
    T('C 无脚本错误', k.errs.length === 0, k.errs); await k.ctx.close() }
  // D：空首页发第一条 → 服务器拒绝（限频）→ 回滚：回到空状态邀请（真实模式用快速输入栏发）
  { const k = await boot(() => []); const { pg, S } = k;
    S.failPost = 'sb_post_hourly_limit';
    await pg.evaluate(new Function(`const r=${SR};r.querySelector('[data-in]').focus()`));
    await pg.fill('#sbHost >> [data-in]', '这条会被拒绝'); await pg.click('#sbHost >> [data-send]'); await pg.settle(2500);
    const s = await st(pg); T('D 发第一条被服务器拒绝、回滚后：回到空状态邀请', isEmpty(s), s);
    T('D 无脚本错误', k.errs.length === 0, k.errs); await k.ctx.close() }
  await b.close(); console.log(`side_transition: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
