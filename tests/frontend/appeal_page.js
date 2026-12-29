// 盘查 P1-5 / 已定 7 · 真实模式（假接口 tests/lib/after_net_mock.js）：申诉页问「你到了吗」+ 球局卡片、后果点开看、一句话说明框、提交前确认、
// 提交写服务器、读回后按服务器的状态显示结果；开关关 = 原样。
const { chromium } = require('playwright'); const path = require('path');
const A = require('../lib/after_net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const on of ['1', '0']) {
    const P = (f.includes('Web') ? 'Web' : 'PWA') + ' ';
    const { pg, ctx, S, G1 } = await A.open(b, f, { DIR, flags: { appeal2: on } });
    await pg.evaluate(() => { window.__q = s => document.querySelector(`#sheet.show ${s}, #mbg.show ${s}`); window.__txt = () => __q('.uf') ? __q('.uf').innerText : '';
      window.__click = s => { const e = __q(s); if (e) e.click(); return !!e } });
    await pg.evaluate(i => { NS[nsKey(i, ME.id)] = new Set([rcOthers(GAMES.find(x => x.id === i), ME.id)[0]]) }, G1);
    const open = async () => { await pg.evaluate(i => { try { UF_CLOSE() } catch (_) { } nsAppeal(i) }, G1); await pg.settle(400) };
    const txt = () => pg.evaluate(() => __txt()), click = async s => { const ok = await pg.evaluate(x => __click(x), s); await pg.settle(300); return ok };
    await open();
    const first = await txt(), input = await pg.evaluate(() => !!__q('[data-apl="why"]'));
    if (on === '0') { T(P + '开关关：原来的申诉页', !input && /没有误会/.test(first), first); }
    else {
      const costHidden = await pg.evaluate(() => !__q('#aplCost').offsetParent);
      T(P + '第一步：问到没到、三个选项、后果默认收起', input && /你到了吗/.test(first) && /我到了/.test(first) && /申诉期间不算爽约/.test(first) && /我确实没去/.test(first) && costHidden && !/Lv3|联系你|通知你|暂停/.test(first), first);
      const card = await pg.evaluate(() => __q('.uf-g').innerText);
      await click('[data-apl="cost"]'); const cost = await txt();
      T(P + '点开看次数和等级后果', /不计入你的场次/.test(cost) && /赴约率/.test(cost) && /Lv3/.test(cost) && /Lv2/.test(cost), cost);
      await pg.evaluate(i => { const g = GAMES.find(x => x.id === i); window.__was = [g.game_type, g.capacity]; g.game_type = 'doubles'; g.capacity = 4 }, G1); await open();
      const doubles = await pg.evaluate(() => __q('.uf-g').innerText);
      await pg.evaluate(i => { const g = GAMES.find(x => x.id === i);[g.game_type, g.capacity] = __was }, G1); await open();
      T(P + '球局卡片：单打点名、双打只写人数', /单打 · 和 /.test(card) && /双打 · 4 人/.test(doubles) && !/和 /.test(doubles), [card, doubles]);
      S.log.length = 0;
      await click('[data-apl="why"][data-v="other"]'); const step2 = await txt();
      await click('[data-apl="send"]'); const otherEmpty = await pg.evaluate(() => !!__q('#aplNote')) && !S.log.length;
      await pg.evaluate(() => { __q('#aplNote').value = '路上堵车' }); await click('[data-apl="back"]'); await click('[data-apl="why"][data-v="other"]');
      const kept = await pg.evaluate(() => __q('#aplNote') && __q('#aplNote').value);
      T(P + '提交前有一步确认；「其他」要写说明；返回保留说明', /提交后不能修改/.test(step2) && otherEmpty && kept === '路上堵车', { step2, otherEmpty, kept, log: S.log });
      await click('[data-apl="send"]'); const got = await pg.until(() => pg.evaluate(i => !!NS_APPEAL[nsKey(i, ME.id)], G1), 6000);
      const rec = await pg.evaluate(i => NS_APPEAL[nsKey(i, ME.id)] && { ...NS_APPEAL[nsKey(i, ME.id)] }, G1);
      T(P + '确认后写服务器（原因和说明），读回是核实中', got && JSON.stringify(S.bodies['POST /api/games/G1/appeal']) === '{"reason":"other","note":"路上堵车"}' && rec && rec.reason === 'other' && rec.status === 'pending', [S.bodies, rec]);
      await open(); const pending = await txt();
      S.appeals[0].status = 'upheld'; await pg.evaluate(() => nbqRefresh()); await pg.settle(500); await open(); const upheld = await txt();
      S.appeals[0].status = 'rejected'; await pg.evaluate(() => nbqRefresh()); await pg.settle(500); await open(); const rejected = await txt();
      const mail = await pg.evaluate(() => !!__q('a[href="mailto:safety@nanbanqiu.app"]'));
      T(P + '按服务器的状态显示', /正在核实/.test(pending) && /申诉成立/.test(upheld) && /记为爽约/.test(rejected) && mail && !/通知/.test(pending), [pending, upheld, rejected]);
      S.appeals = []; await pg.evaluate(() => nbqRefresh()); await pg.settle(500); S.log.length = 0; await open();
      await click('.uf-q[data-apl="close"]');
      const closed = await pg.evaluate(i => !__q('.uf') && !NS_APPEAL[nsKey(i, ME.id)], G1);
      T(P + '「我确实没去」只关掉、不写服务器', closed && !S.log.length, [closed, S.log]);
    }
    T(P + on + ' 没有页面错误', pg.errs.length === 0, pg.errs);
    await ctx.close();
  }
  console.log(`appeal_page: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
