// 看球「我要去 / 关注」边界（独立复核补测，叠在 #1475 上）：手动放行（hold-response）假接口回包，钉住竞态与口径。
//   M4 今天的场次可点（与 aoPast 同口径）· M5 过去的场次不进票根卡 · M3 换号时旧 summary 不覆盖 · M10 写进行中换号旧回包不改新账号
//   M11 连点只发一次 PUT（我要去 / 关注）· P4 summary 慢时先点关注，最终「已关注」且 PUT on:true
// 已知缺口（不在这里断言，写在 PR 描述）：P1 summary 500 后不再重读；P2 真接口 404 回退本机假仓库 nbq_ao_fake。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-18T10:00:00+11:00');   // 「今天」= 18 日；18 日日场 11:00 还没开
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑' }, { key: 'sin', name: '辛纳', short: '辛' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮', dayTime: '11:00' }, { key: '2027-01-18:n', stage: '第一轮', nightTime: '19:00' }, { key: '2027-01-12:d', stage: '资格赛', dayTime: '10:00' }],
  slots: [{ player: 'zhe', sure: 'confirmed', dates: ['2027-01-18'] }], matches: [], cards: [], polls: [], places: [], guide: [] };
const SUM = (follows, attend) => ({ ok: true, data: { mine: { follows, attend } } });
(async () => {
  const b = await chromium.launch({}); const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html')), SH = W ? '#modal' : '#sheet';
    const ctx = await b.newContext({ viewport: { width: W ? 1360 : 390, height: 844 } });
    await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
    // 每个用例一页新页面；aoApi 换成「挂住」的：每个请求进 H，由测试手动 rel() 放行
    const open = async () => { const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
      await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900);
      await p.evaluate(() => { window.H = []; window.aoApi = (m, path, b) => new Promise(r => H.push({ m, path, b, r })) });   // 先于登录，免得真读走假仓库
      return p };
    const hold = (p, m) => p.evaluate(m => H.filter(h => h.m === m).length, m);
    const rel = (p, i, v) => p.evaluate(([i, v]) => { H.splice(i, 1)[0].r(v) }, [i, v]);   // 放行第 i 个挂住的请求
    const login = async (p, id) => { await p.evaluate(id => { ME = { id } }, id); await p.evaluate(() => { aoMine() }); await p.settle(100) };
    const st = p => p.evaluate(() => ({ f: AOM.follows.join(), a: AOM.attend.join() }));
    const pill = (p, k) => p.$eval('#aoDayP [data-s="' + k + '"] .ao-go', e => e.textContent + e.disabled).catch(() => null);

    // M4：今天的场次可点（口径同 aoPast：按日期 day<今天；若 #12 的 watch_session_past 按开始时刻判，这里要同口径）
    let p = await open(); await login(p, 'u1'); await rel(p, 0, SUM([], []));
    await p.click('#aoDay [data-d="2027-01-18"]'); await p.settle(200);
    T(f + ' M4 今天的场次：「我要去」可点（现行口径：按日期，今天算没过去）', (await pill(p, '2027-01-18:d')) === '我要去false', await pill(p, '2027-01-18:d'));
    await p.click('#aoDayP [data-s="2027-01-18:d"] .ao-go'); await p.settle(100);
    T(f + ' M4 点今天的场次：发出 PUT attend on:true', await p.evaluate(() => { const h = H.find(h => h.m === 'PUT'); return !!h && h.path === '/api/watch/attend' && h.b.on === true && h.b.session === '2027-01-18:d' }));
    await p.click('#aoDay [data-d="2027-01-12"]'); await p.settle(200);
    T(f + ' M4 昨天以前的场次：灰、写「已结束」', (await pill(p, '2027-01-12:d')) === '已结束true', await pill(p, '2027-01-12:d'));
    await p.close();

    // M5：过去的场次即使在 mine.attend 里，也不进票根卡
    p = await open(); await login(p, 'u1'); await rel(p, 0, SUM([], ['2027-01-12:d'])); await p.settle(300);
    T(f + ' M5 只有过去的场次：aoNextGo 为空、没有票根卡', await p.evaluate(() => aoNextGo() === null && !/我的票根/.test((document.getElementById('aoCards') || { innerText: '' }).innerText)));
    await p.evaluate(() => { AOM.attend = ['2027-01-12:d', '2027-01-18:n']; aoDraw() }); await p.settle(200);
    T(f + ' M5 过去的 + 将来的：票根是将来那场', await p.evaluate(() => aoNextGo()) === '2027-01-18:n');
    await p.close();

    // M3：换号时，上一个账号慢回来的 summary 不能覆盖新账号
    p = await open(); await login(p, 'u1');   // u1 的 summary 挂着
    await p.evaluate(() => { ME = { id: 'u2' }; aoMine() }); await p.settle(100);   // 换号，u2 的 summary 也挂着
    await rel(p, 0, SUM(['zhe'], ['2027-01-18:n']));   // u1 的慢回包先到
    await p.settle(200);
    T(f + ' M3 换号后旧账号的 summary 回来：不覆盖新账号（follows / attend 仍空）', JSON.stringify(await st(p)) === '{"f":"","a":""}', await st(p));
    await rel(p, 0, SUM(['sin'], []));
    await p.settle(200);
    T(f + ' M3 新账号自己的 summary 回来：正常生效', (await st(p)).f === 'sin', await st(p));
    await p.close();

    // M10：写（PUT）进行中换号，旧账号的回包不能改新账号的列表
    p = await open(); await login(p, 'u1'); await rel(p, 0, SUM([], []));
    await p.evaluate(() => { aoFollow('zhe', true) }); await p.settle(100);   // u1 的 PUT 挂着
    await p.evaluate(() => { ME = { id: 'u2' }; aoMine() }); await p.settle(100);
    await rel(p, 1, SUM(['zhe', 'sin'], []));   // u2 的 summary（H 里 PUT 在 0、summary 在 1）
    await p.settle(200);
    await rel(p, 0, { ok: false, code: 'db_unavailable' });   // u1 的 PUT 失败回包：回滚若误改 u2 的列表，zhe 会被删
    await p.settle(200);
    T(f + ' M10 写进行中换号：旧账号的失败回包不改新账号的列表，也不弹失败提示', (await st(p)).f === 'zhe,sin' && !/没成功/.test(await p.innerText('#toast')), [await st(p), await p.innerText('#toast')]);
    await p.close();

    // M11：连点两下只发一次 PUT（我要去 / 关注）
    p = await open(); await login(p, 'u1'); await rel(p, 0, SUM([], []));
    await p.click('#aoDay [data-d="2027-01-18"]'); await p.settle(200);
    await p.click('#aoDayP [data-s="2027-01-18:n"] .ao-go'); await p.click('#aoDayP [data-s="2027-01-18:n"] .ao-go'); await p.settle(200);
    T(f + ' M11 「我要去」连点两下：只发一次 PUT', (await hold(p, 'PUT')) === 1, await hold(p, 'PUT'));
    await rel(p, 0, { ok: true, data: {} }); await p.settle(100);
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(300);
    await p.click(SH + ' .ao-follow'); await p.click(SH + ' .ao-follow'); await p.settle(200);
    T(f + ' M11 「关注」连点两下：只发一次 PUT', (await hold(p, 'PUT')) === 1, await hold(p, 'PUT'));
    await p.close();

    // P4：summary 慢（1.5s）时先点「关注」，最终「已关注」且 PUT on:true（慢回包不能盖掉乐观更新）
    p = await open(); await p.evaluate(() => { window.PUTS = []; window.aoApi = (m, path, b) => m === 'GET' ? new Promise(r => setTimeout(() => r({ ok: true, data: { mine: { follows: [], attend: [] } } }), 1500)) : (PUTS.push(b), Promise.resolve({ ok: true, data: {} })) });
    await p.evaluate(() => { ME = { id: 'u1' }; aoMine() }); await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(300);
    await p.click(SH + ' .ao-follow'); await p.settle(2200);
    T(f + ' P4 summary 慢时先点关注：最终「已关注」、PUT on:true', (await p.$eval(SH + ' .ao-follow', e => e.textContent + e.getAttribute('aria-pressed'))) === '已关注true' && (await p.evaluate(() => JSON.stringify(PUTS))) === '[{"player":"zhe","on":true}]', await p.evaluate(() => JSON.stringify(PUTS)));
    await p.close(); await ctx.close();
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_attend_edge: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
