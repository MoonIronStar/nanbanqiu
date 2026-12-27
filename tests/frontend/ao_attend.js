// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球我要去 + 场次页 + 票根卡（#1006 §9 #15）：我要去 / 取消 / 撤销、日期条绿勾、票根卡、场次页（地址 / 返回键）、已过去的场次点不了、刷新后还在、没登录先登录、失败回滚。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
const aoSrv = require('../lib/ao_srv.js');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-05T10:00:00+11:00');
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑' }, { key: 'sin', name: '辛纳', short: '辛' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮', dayTime: '11:00' }, { key: '2027-01-18:n', stage: '第一轮', nightTime: '19:00' }, { key: '2027-01-12:d', stage: '资格赛', dayTime: '10:00' }],
  slots: [{ player: 'zhe', sure: 'confirmed', dates: ['2027-01-18'] }, { player: 'sin', dates: ['2027-01-19'] }],
  matches: [], cards: [], polls: [], places: [], guide: [] };
(async () => {
  const b = await chromium.launch({}); const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html')), SH = W ? '#modal' : '#sheet';
    const ctx = await b.newContext({ viewport: { width: W ? 1360 : 390, height: 844 } });
    await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
    const srv = await aoSrv(ctx);
    const open = async () => { const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
      await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900); await srv.use(p); return p };
    const dot = (p, d) => p.$eval('#aoDay [data-d="' + d + '"] .ao-dot', e => e.className).catch(() => null);
    const shut = async p => { await p.evaluate(W => W ? closeModal() : closeSheet(), W); await p.settle(400) };
    const btn = p => p.$eval(SH + ' .ao-follow', e => e.textContent + e.getAttribute('aria-pressed')).catch(() => null);

    const shown = p => p.$$eval('#aoCards .ao-card', a => a.map(e => e.innerText));
    let p = await open();
    await p.evaluate(() => { ME = { id: 'u1' }; window.__auth = 0 });
    const pill = (p, k) => p.$eval('#aoDayP [data-s="' + k + '"] .ao-go', e => e.textContent + e.getAttribute('aria-pressed') + e.disabled).catch(() => null);
    await p.click('#aoDay [data-d="2027-01-18"]'); await p.settle(200);
    T(f + ' 默认：两场都是「一起去看」、没有票根卡、没有绿勾', (await pill(p, '2027-01-18:d')) === '一起去看falsefalse' && !(await shown(p)).some(t => /我的票根/.test(t)) && !(await p.$('#aoDay .ao-ck')));
    await p.click('#aoDayP [data-s="2027-01-18:n"] .ao-go'); await p.settle(300);
    T(f + ' 点夜场「一起去看」：变「已加入 ›」；别的场不变', (await pill(p, '2027-01-18:n')) === '已加入 ›truefalse' && (await pill(p, '2027-01-18:d')) === '一起去看falsefalse', await pill(p, '2027-01-18:n'));
    T(f + ' 日期条 18 日带绿勾，别的日子没有', !!(await p.$('#aoDay [data-d="2027-01-18"] .ao-ck')) && !(await p.$('#aoDay [data-d="2027-01-19"] .ao-ck')));
    const cards = await shown(p);
    T(f + ' 票根卡排第一：日期大字 + 夜场 + 开场时间 + 倒计时 + 邀朋友', /我的票根[\s\S]*18[\s\S]*1 月 · 周一[\s\S]*夜场 · 第一轮[\s\S]*13 天后 · 19:00 开场[\s\S]*邀朋友同去/.test(cards[0] || ''), cards[0]);
    await p.click('#aoDay [data-d="2027-01-20"]'); await p.click('#aoCards .ao-card:first-child [data-ao="go"]:nth-child(2)'); await p.settle(500);
    T(f + ' 票根卡「看这场」：落到 18 日并高亮夜场', (await p.$eval('#aoDay .ao-strip .on', e => e.dataset.d)) === '2027-01-18' && (await p.$eval('#aoDayP .ao-sess.hl', e => e.dataset.s)) === '2027-01-18:n');
    T(f + ' 关注写进仓库（按账号）', srv.row('u1').attends.join() === '2027-01-18:n');
    await p.reload(); await p.settle(900); await srv.use(p); await p.evaluate(() => { ME = { id: 'u1' }; AOM.uid = null; return aoMine() }); await p.settle(400);
    T(f + ' 刷新重读后还在：绿勾 + 票根卡', !!(await p.$('#aoDay [data-d="2027-01-18"] .ao-ck')) && /我的票根/.test((await shown(p))[0] || ''));
    await p.click('#aoDay [data-d="2027-01-18"]'); await p.click('#aoDayP [data-s="2027-01-18:d"] .ao-sh'); await p.settle(400);
    T(f + ' 点场次标题：进场次页，地址 #/ao/s/…，顶栏写日场和日期', p.url().endsWith('#/ao/s/2027-01-18:d') && /18 日日场/.test(await p.innerText('#aoView')) && /1 月 18 日 周一/.test(await p.innerText('#aoView')), await p.innerText('#aoView'));
    await p.click('#aoView .ao-cta'); await p.settle(300);
    T(f + ' 场次页里点「我要去」：首页同一场按钮同步，底部换成「发帖」', (await p.$eval('#aoView .ao-cta', e => e.textContent)) === '发帖' && (await pill(p, '2027-01-18:d')) === '已加入 ›truefalse');
    await p.goBack(); await p.settle(400);
    T(f + ' 返回键：回到看球首页', !(await p.isVisible('#aoView')) && /#\/ao$/.test(p.url()) && await p.isVisible('#aoDay'), p.url());
    await p.click('#aoDayP [data-s="2027-01-18:n"] .ao-go'); await p.settle(400);
    T(f + ' 已加入的再点：进场次页，不直接退', /#\/ao\/s\/2027-01-18:n$/.test(p.url()) && await p.isVisible('#aoView'), p.url());
    await p.click('#aoView [data-ao="going"]'); await p.settle(300); T(f + ' 「几位要去」弹层：看得到成员（自己写「我」）、能关闭', /位球友要去[\s\S]*我[\s\S]*不去了[\s\S]*关闭/.test(await p.innerText(SH + ' .ao-ps')) && (await p.$$(SH + ' .ao-mem>span')).length === 1, await p.innerText(SH + ' .ao-ps')); await p.click((W ? '#modal' : '#sheet') + ' [data-aop="leave"]'); await p.settle(400);
    await p.goBack(); await p.settle(400);
    T(f + ' 取消「我要去」：出撤销条', /已取消「我要去」/.test(await p.innerText('#aoUndo')));
    await p.click('#aoUndo [data-ao="unundo"]'); await p.settle(300);
    T(f + ' 撤销：夜场又是「已去」', (await pill(p, '2027-01-18:n')) === '已加入 ›truefalse');
    await p.click('#aoDay [data-d="2027-01-12"]'); await p.settle(200);
    // 把「今天」拨到 13 日：12 日的场次变成已结束
    T(f + ' 未登录点「我要去」→ 开登录、不改', await (async () => { await p.evaluate(() => { ME = null; window.__auth = 0; openAuth = () => { window.__auth++ } }); await p.click('#aoDayP .ao-go'); await p.settle(200); const a = await p.evaluate(() => window.__auth), q = await pill(p, '2027-01-12:d'); return a === 1 && q === '一起去看falsefalse' })());
    await p.evaluate(() => { ME = { id: 'u1' }; aoApi = async () => ({ ok: false, code: 'watch_session_past' }) });
    await p.click('#aoDayP .ao-go'); await p.settle(300);
    T(f + ' 服务器说已过去：回滚 + 提示', (await pill(p, '2027-01-12:d')) === '一起去看falsefalse' && /已经过去/.test(await p.innerText('#toast')));
    // 真接口的回包形状（tests/spec/api_spec.md「关注 / 我要去 / 投票」）：me.follows / me.attends
    await p.evaluate(() => { ME = { id: 'u9' }; aoApi = async () => ({ ok: true, data: { going: {}, me: { follows: ['zqw'], attends: ['2027-01-18:n'], votes: {} } } }); return aoMine() }); await p.settle(300);
    T(f + ' 读真接口形状：关注和我要去都认', await p.evaluate(() => AOM.follows.join() === 'zqw' && AOM.attend.join() === '2027-01-18:n'), await p.evaluate(() => [AOM.follows, AOM.attend]));
    await ctx.close();
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }); await c2.addInitScript(t => { Date.now = () => t }, new Date('2027-01-13T10:00:00+11:00').getTime()); await c2.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
    const q = await c2.newPage(); q.on('pageerror', x => errs.push(f + ' ' + x.message));
    await q.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML })); await q.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await q.route('https://*.supabase.co/**', r => r.abort());
    await q.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
    await q.goto('https://nanbanqiu.test/#/ao'); await q.settle(900); await q.click('#aoDay [data-d="2027-01-12"]'); await q.settle(200);
    T(f + ' 已过去的场次：按钮灰、写「已结束」', (await q.$eval('#aoDayP .ao-go', e => e.disabled + e.textContent)) === 'true已结束'); await c2.close();
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_attend: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
