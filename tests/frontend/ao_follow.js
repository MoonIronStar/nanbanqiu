// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球关注 + 日历橙点（#1006 §9 #14）：关注 / 取消 / 撤销、橙点实心空心、刷新后还在、没登录先登录、失败回滚且有提示、切账号不串。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
const aoSrv = require('../lib/ao_srv.js');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-05T10:00:00+11:00');
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑' }, { key: 'sin', name: '辛纳', short: '辛' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮', dayTime: '11:00' }],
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

    let p = await open();
    const hasMe = await p.evaluate(() => !!ME);
    T(f + ' 没有任何关注：没有橙点', (await dot(p, '2027-01-18')) === null);
    if (hasMe) await p.evaluate(() => { ME = null; });
    await p.evaluate(() => { window.__auth = 0; openAuth = () => { window.__auth++ } });
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(300);
    await p.click(SH + ' .ao-follow'); await p.settle(300);
    T(f + ' 没登录：点关注 → 打开登录，不改关注', (await p.evaluate(() => window.__auth)) === 1 && (await btn(p)) === '关注郑钦文false', await btn(p));

    await p.evaluate(() => { ME = { id: 'u1' } });
    await p.click(SH + ' .ao-follow'); await p.settle(300);
    T(f + ' 登录后关注：按钮变「已关注」', (await btn(p)) === '已关注郑钦文true', await btn(p));
    T(f + ' 关注提示不分性别（不写「他 / 她」）', /有比赛的日子会标橙点/.test(await p.innerText('#toast')) && !/[他她]/.test(await p.innerText('#toast')), await p.innerText('#toast'));
    T(f + ' 确定出场的那天是实心橙点', (await dot(p, '2027-01-18')) === 'ao-dot sure', await dot(p, '2027-01-18'));
    T(f + ' 没关注的球员那天没有点', (await dot(p, '2027-01-19')) === null);
    await shut(p); await p.click('#aoDay [data-d="2027-01-18"]'); await p.settle(200);
    T(f + ' 选中那天：日历下写「郑钦文出场」', /郑钦文出场/.test(await p.innerText('#aoKey')), await p.innerText('#aoKey'));
    T(f + ' 关注写进了仓库（按账号）', srv.row('u1').follows.join() === 'zhe');

    await p.reload(); await p.settle(900); await srv.use(p); await p.evaluate(() => { ME = { id: 'u1' } });
    await p.evaluate(() => { AOM.uid = null; return aoMine() }); await p.settle(300);
    T(f + ' 刷新、重读后关注还在（橙点还在）', (await dot(p, '2027-01-18')) === 'ao-dot sure', await dot(p, '2027-01-18'));
    await p.evaluate(() => { AOM.uid = null; ME = { id: 'u2' }; return aoMine() }); await p.settle(300);
    T(f + ' 换账号：关注不串', (await dot(p, '2027-01-18')) === null);

    await p.evaluate(() => { ME = { id: 'u1' }; AOM.uid = null; return aoMine() }); await p.settle(300);
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(300);
    await p.click(SH + ' .ao-follow'); await p.settle(300); await shut(p);
    T(f + ' 取消关注：橙点没了、出现撤销条', (await dot(p, '2027-01-18')) === null && /已取消关注 郑钦文/.test(await p.innerText('#aoUndo')));
    await p.click('#aoUndo [data-ao="unundo"]'); await p.settle(300);
    T(f + ' 点撤销：关注回来、条消失', (await dot(p, '2027-01-18')) === 'ao-dot sure' && await p.$eval('#aoUndo', e => e.hidden));

    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(300);
    await p.evaluate(() => { aoApi = async () => ({ ok: false, code: 'db_unavailable' }) });
    await p.click(SH + ' .ao-follow'); await p.settle(300);
    T(f + ' 接口失败：回滚（仍已关注）+ 有提示', (await btn(p)) === '已关注郑钦文true' && (await dot(p, '2027-01-18')) === 'ao-dot sure' && /没成功/.test(await p.innerText('#toast')), await btn(p));
    const wn = await p.evaluate(() => { const r = { id: 7, kind: 'watch_player', created_at: '2027-01-17T08:00:00Z', ao_players: [{ k: 'zhe', n: '郑钦文', s: '2027-01-18:d' }, { k: 'sin', n: '辛纳', s: '2027-01-18:n' }, { k: 'x', n: '阿尔卡拉斯', s: '2027-01-18:n' }] };
      const n = nbqFromNotif(r, 'u1', {}); window.__wn = n; return { ok: nbqNtfOk(r, new Set()), none: nbqNtfOk({ ...r, ao_players: [] }, new Set()), text: ntfText(n) } });
    T(f + ' 关注球员有比赛的通知（E4）：收下、几位合成一句、写日期，不分性别；没有球员的不收', wn.ok && !wn.none && wn.text[0] === '郑钦文、辛纳 等 3 位 1月18日有比赛' && !/[他她]/.test(wn.text.join('')), wn);
    await shut(p).catch(() => { }); await p.evaluate(() => nrOpen(window.__wn)); await p.settle(500);
    T(f + ' 点这条通知：标已读、到那一场的场次页', p.url().endsWith('#/ao/s/2027-01-18:d') && await p.isVisible('#aoView') && await p.evaluate(() => window.__wn.read === true), p.url());
    const d1 = await p.evaluate(() => AOV.depth); await p.evaluate(() => nrOpen(window.__wn)); await p.settle(300);
    T(f + ' 已在这一场再点同一条通知：不多记一层（返回不会跳出看球）', (await p.evaluate(() => AOV.depth)) === d1 && p.url().endsWith('#/ao/s/2027-01-18:d'), [d1, await p.evaluate(() => AOV.depth)]);
    { const c2 = await b.newContext({ viewport: { width: W ? 1360 : 390, height: 844 } }); await c2.addInitScript(() => localStorage.setItem('nbq_ff_ao', '0'));
      const p2 = await c2.newPage(); p2.on('pageerror', x => errs.push(f + ' off ' + x.message));
      await p2.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML })); await p2.route('https://*.supabase.co/**', r => r.abort()); await p2.route('https://cdnjs.cloudflare.com/**', r => r.abort());
      await p2.goto('https://nanbanqiu.test/'); await p2.waitForTimeout(600);
      const off = await p2.evaluate(() => ({ on: NBQ_AO_ON, ok: nbqNtfOk({ id: 8, kind: 'watch_player', ao_players: [{ k: 'zhe', n: '郑钦文', s: '2027-01-18:d' }] }, new Set()) }));
      T(f + ' 看球关着：这种通知不进消息列表', off.on === false && off.ok === false, off); await c2.close() }
    await ctx.close();
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_follow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
