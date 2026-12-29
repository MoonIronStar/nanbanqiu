// 「这场没打成 / 我没去」（开关 NBQ_CALLOFF_ON）· 真实模式（假接口 tests/lib/after_net_mock.js）：入口只在开打后 48 小时内、写服务器后读回、回执带撤销、场次不计、关开关时没有
const { chromium } = require('playwright'); const path = require('path');
const A = require('../lib/after_net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const P = f.includes('Web') ? 'Web ' : 'PWA ';
    const { pg, ctx, S, G1, ids, count } = await A.open(b, f, { DIR, flags: { calloff: '1' } });
    const pass_ = () => pg.evaluate(i => passHTML(V(GAMES.find(x => x.id === i))), G1);
    const stat = () => pg.evaluate(() => grPlayed(ME.id).length);
    const sheet = () => pg.evaluate(() => { const e = [...document.querySelectorAll('.pv-sheet')].pop(); return e ? e.textContent.replace(/\s+/g, ' ') : '' });
    const tap = async sel => { await pg.locator(sel).first().click({ timeout: 6000 }); await pg.settle(600) };
    const n0 = await stat();
    T(P + '打完后有两个入口', /这场没打成/.test(await pass_()) && /我没去/.test(await pass_()), await pass_());
    await pg.evaluate(i => NBQ_CALLOFF.open(i, 'rain'), G1); await pg.settle(400);
    T(P + '发起人有两个选项', /我这场没打成/.test(await sheet()) && /全场没打成/.test(await sheet()) && /不记任何人爽约/.test(await sheet()), await sheet());
    S.log.length = 0; await tap('.pv-sheet [data-co="do"][data-v="rain"]');
    T(P + '写服务器：POST optout rain', S.log.includes('POST /api/games/G1/optout') && S.bodies['POST /api/games/G1/optout'].kind === 'rain', [S.log, S.bodies]);
    T(P + '回执带球局票根、写明撤销到期时刻', /前能撤销/.test(await sheet()) && await count('.pv-sheet .uf-g') > 0, await sheet());
    T(P + '回执带撤销', /从你的记录里拿掉了/.test(await sheet()) && /撤销/.test(await sheet()), await sheet());
    T(P + '读回后场次不算、不再请你评', (await stat()) === n0 - 1 && await pg.evaluate(i => !rcEligible(GAMES.find(x => x.id === i), ME.id), G1), [n0, await stat()]);
    S.log.length = 0; await tap('.pv-sheet [data-co="undo"]');
    T(P + '撤销：DELETE optout，读回后算回来', S.log.includes('DELETE /api/games/G1/optout') && (await stat()) === n0, [S.log, await stat()]);
    await pg.evaluate(i => { NBQ_CALLOFF.open(i, 'me') }, G1); await pg.settle(400);
    T(P + '我没去：说清按临时退出算', /按临时退出算，不算爽约/.test(await sheet()), await sheet());
    await tap('.pv-sheet [data-co="do"]');
    T(P + '我没去：写服务器（kind=me），场次不算，详情里可撤销', S.bodies['POST /api/games/G1/optout'].kind === 'me' && (await stat()) === n0 - 1 && /你说过这场没去/.test(await pass_()), [S.bodies, await pass_()]);
    S.fail = 'optout_closed'; S.log.length = 0;
    await pg.evaluate(() => { UF_CLOSE() }); await pg.evaluate(i => NBQ_CALLOFF.open(i, 'rain'), G1); await pg.settle(400);
    const before = await pg.evaluate(i => OPTOUT[ME.id + '|' + i], G1);
    await tap('.pv-sheet [data-co="do"][data-v="rain"]'); S.fail = null;
    T(P + '写失败：页面不改（还是「我没去」）', S.log.includes('POST /api/games/G1/optout') && before === 'me' && await pg.evaluate(i => OPTOUT[ME.id + '|' + i], G1) === 'me', [before, S.log]);
    await pg.evaluate(() => { UF_CLOSE() });
    await pg.evaluate(i => { const g = GAMES.find(x => x.id === i); g.starts_at = new Date(Date.now() - 80 * 36e5).toISOString() }, G1);
    T(P + '48 小时后没有入口', !/这场没打成 ·|data-co="rain"/.test(await pass_()), await pass_());
    const ntf = await pg.evaluate(([i, other]) => {
      const n = { kind: 'game_cancelled', game_id: i, from: other }, was = OPTOUT[ME.id + '|' + i]; delete OPTOUT[ME.id + '|' + i]; const before = ntfText(n)[0]; OPTOUT[ME.id + '|' + i] = 'off'; const after = ntfText(n)[0]; OPTOUT[ME.id + '|' + i] = was; return { before, after } }, [G1, ids.HOST]);
    T(P + '全场没打成的通知不说「取消了球局」，真取消的照旧', /取消了球局$/.test(ntf.before) && /说这场没打成$/.test(ntf.after), ntf);
    T(P + '无页面错误', !pg.errs.length, pg.errs);
    await ctx.close();
    const off = await A.open(b, f, { DIR, flags: { calloff: '0' } });
    T(P + '开关关：没有入口、没有钩子', await off.pg.evaluate(i => !passHTML(V(GAMES.find(x => x.id === i))).includes('data-co') && !NBQ_CALLOFF, off.G1));
    T(P + '开关关：无页面错误', !off.pg.errs.length, off.pg.errs);
    await off.ctx.close();
  }
  await b.close();
  console.log(`calloff: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
