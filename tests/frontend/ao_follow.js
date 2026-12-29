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
    // ===== 复核探针 #1945（不合并）=====
    const pd = await p.evaluate(() => { const d0 = AOV.depth, h0 = location.hash; nrOpen(window.__wn); return { d0, d1: AOV.depth, h0, h1: location.hash } }); await p.settle(300);
    console.log('PROBE_A ' + f + ' ' + JSON.stringify(pd)); if (pd.d1 !== pd.d0) await p.evaluate(() => { AOV.depth-- });   // 已确认的不拦合并项，这轮只记录
    const pl = await p.evaluate(async (W) => { ME = ME || { id: 'u1' }; const n = Object.assign({}, window.__wn, { id: 9001, user_id: ME.id, read: false }); NOTIFS.unshift(n); window.__wn2 = n;
      location.hash = W ? '#/ao' : '#/'; await new Promise(r => setTimeout(r, 400));
      if (W) togglePop(true); else { UI.msgTab = 'ntf'; go('notif') } await new Promise(r => setTimeout(r, 500));
      const row = document.querySelector(W ? '#pop [data-wn="9001"]' : '[data-ntfo="9001"]'); return { row: !!row, txt: row ? row.innerText.replace(/\s+/g, ' ').slice(0, 80) : null } }, W);
    T(f + ' 探针B1：通知列表里这一行渲染出来、字对', pl.row && /郑钦文、辛纳 等 3 位 1月18日有比赛/.test(pl.txt) && /看这一场/.test(pl.txt), pl);
    const hit = await p.evaluate(W => { const r = document.querySelector(W ? '#pop [data-wn="9001"]' : '[data-ntfo="9001"]'); if (!r) return null; const b = r.getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!(e && r.contains(e)) }, W);
    console.log('PROBE_B_HIT ' + f + ' ' + hit);
    if (pl.row) { if (hit) await p.click(W ? '#pop [data-wn="9001"]' : '[data-ntfo="9001"]'); else await p.evaluate(W => document.querySelector(W ? '#pop [data-wn="9001"] .nb' : '[data-ntfo="9001"] .nb').click(), W); await p.settle(600) }
    const pc = await p.evaluate(() => ({ h: location.hash, vis: !document.getElementById('aoView').hidden, read: window.__wn2.read, sheet: !!document.querySelector('#sheet.show'), pop: !!document.querySelector('#pop.show') }));
    T(f + ' 探针B2：在列表里真点这一行 → 到场次页、标已读、弹层收起', pc.h === '#/ao/s/2027-01-18:d' && pc.vis && pc.read && !pc.sheet && !pc.pop, pc);
    const xs = await p.evaluate(() => { const n = nbqFromNotif({ id: 11, kind: 'watch_player', created_at: '2027-01-17T08:00:00Z', ao_players: [{ k: 'a', n: '<img src=x onerror=window.__x=1>', s: '2027-01-18:d' }] }, ME.id, {}); NOTIFS.unshift(n); return ntfText(n) });
    if (W) { await p.evaluate(() => togglePop(true)) } else { await p.evaluate(() => { UI.msgTab = 'ntf'; go('notif') }) } await p.settle(500);
    T(f + ' 探针C：球员名里的标签被转义（列表里不执行）', !(await p.evaluate(() => window.__x)) && !(await p.$('img[src="x"]')), xs);
    // ===== 探针结束 =====
    await ctx.close();
  }
  { // 探针D：看球开关关着 → 这种通知不收
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '0'));
    const p = await ctx.newPage(); const HTML = fs.readFileSync(path.join(DIR, '南伴球_PWA.html'));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML })); await p.route('https://*.supabase.co/**', r => r.abort()); await p.route('https://cdnjs.cloudflare.com/**', r => r.abort());
    await p.goto('https://nanbanqiu.test/'); await p.settle(900);
    const v = await p.evaluate(() => ({ on: NBQ_AO_ON, ok: nbqNtfOk({ id: 7, kind: 'watch_player', ao_players: [{ k: 'zhe', n: '郑钦文', s: '2027-01-18:d' }] }, new Set()) }));
    T('探针D：看球关着，watch_player 不收', v.on === false && v.ok === false, v); await ctx.close() }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_follow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
