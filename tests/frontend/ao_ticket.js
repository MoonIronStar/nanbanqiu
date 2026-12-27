// 一起看澳网「我的票根」（澳网梳理 E6，开关 NBQ_AO_TICKET_ON 默认关）：开关关着什么都没有；登录了标过「我要去」才有入口；
//   票根页写去了几场 / 关注几位 / 发了几条，每张票根写日期 · 日夜场 · 这一场的比赛 · 我发了几条，还没到的标出来；返回回首页；点「看这一场」去场次页。
//   真实模式（tests/lib/net_mock.js：页面开在 nanbanqiu.app、假登录、假 /api/*），看球接口由下面的 watch 处理函数喂。
const { chromium } = require('playwright'); const path = require('path');
const net = require('../lib/net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-20T10:00:00+11:00');
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }, { key: 'sin', name: '辛纳', short: '辛' }],
  sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }, { key: '2027-01-25:n', dayTime: '19:00' }],
  matches: [{ id: 'm1', session: '2027-01-18:d', court: 'Rod Laver Arena', order: 1, a: 'zqw', b: 'sin', status: 'over', source: 'https://ausopen.com/x' }],
  slots: [], cards: [], polls: [], places: [], guide: [] };
const MINE = [{ id: 'p1', session_key: '2027-01-18:d', body: 'a' }, { id: 'p2', session_key: '2027-01-18:d', body: 'b' }, { id: 'p3', player_key: 'zqw', body: 'c' }];
const watch = async c => { if (!c.p.startsWith('/api/watch/')) return;
  const authed = !!c.r.request().headers().authorization;
  if (c.p === '/api/watch/content') return c.J(200, { version: 1, doc: DOC });
  if (c.p === '/api/watch/summary') return c.J(200, { going: {}, fans: {}, votes: {}, ...(authed ? { me: { follows: ['zqw'], attends: ['2027-01-18:d', '2027-01-25:n'], votes: {} } } : {}) });
  if (c.p === '/api/watch/posts') return c.J(200, c.u.searchParams.get('mine') === '1' && authed ? { posts: MINE, next: null, profiles: {} } : { posts: [], next: null, profiles: {} });
  return c.J(404, { error: 'not_found' }) };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) {
    for (const on of [false, true]) {
      const ctx = await b.newContext(f === 'Web' ? { viewport: { width: 1360, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());
      await ctx.addInitScript(on => { localStorage.setItem('nbq_ff_ao', '1'); if (on) localStorage.setItem('nbq_ff_ao_ticket', '1') }, on);
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await net.install(p, { DIR, html: '南伴球_' + f + '.html', handlers: [watch] });
      await p.goto('https://nanbanqiu.app/#/ao'); await p.settle(900);
      const login = async () => { await net.signIn(p, 'https://nanbanqiu.app/#/ao'); await p.evaluate(() => { if (!aoAt()) location.hash = '#/ao' }); await p.settle(900); await p.evaluate(() => aoMine()); await p.settle(300) };
      if (!on) {
        await login(); await p.settle(300);
        T(f + ' 开关关着：没有入口、没有票根区块', !(await p.$('#aoTkE')) && !(await p.$('#aoTicket')));
        await p.evaluate(() => { location.hash = '#/ao/ticket' }); await p.settle(400);
        T(f + ' 开关关着：#/ao/ticket 不出票根，首页照常', !(await p.$('#aoTicket')) && await p.isVisible('#aoGuide'));
        await ctx.close(); continue;
      }
      T(f + ' 没登录：没有入口', !(await p.$('#aoTkE')));
      await login(); await p.settle(400);
      T(f + ' 登录了、标过我要去：现场指南前有「我的票根 · 标了 2 场」', /我的票根[\s\S]*标了 2 场/.test(await p.innerText('#aoTkE')) && await p.evaluate(() => document.getElementById('aoTkE').nextElementSibling.id === 'aoGuide'));
      await p.click('#aoTkE'); await p.settle(600);
      const t = await p.innerText('#aoTicket');
      T(f + ' 打开票根：地址 #/ao/ticket、别的区块藏起来、入口也藏起来', p.url().endsWith('#/ao/ticket') && await p.isVisible('#aoTicket') && !(await p.isVisible('#aoGuide')) && !(await p.isVisible('#aoTkE')));
      T(f + ' 票根页：去了 1 场（还没到的不算）· 关注 1 位 · 发了 3 条', /去了 1 场 · 关注 1 位 · 发了 3 条/.test(t), t);
      T(f + ' 票根：日期 · 日场 · 这一场的比赛 · 我在这一场发了 2 条', /1 月 18 日\s*日场/.test(t) && /郑钦文 对 辛纳 · Rod Laver Arena/.test(t) && /这一场你发了 2 条/.test(t), t);
      T(f + ' 还没到的场次标出来', /1 月 25 日\s*夜场 · 还没到/.test(t) && await p.evaluate(() => document.querySelectorAll('#aoTicket .ao-tk.soon').length === 1), t);
      await p.click('#aoPage [data-ao="back"]'); await p.settle(400);
      T(f + ' 返回：回到看球首页，票根藏起来、入口回来', /#\/ao$/.test(p.url()) && !(await p.isVisible('#aoTicket')) && await p.isVisible('#aoGuide') && await p.isVisible('#aoTkE'), p.url());
      await p.evaluate(() => { location.hash = '#/ao/ticket' }); await p.settle(500);
      await p.click('#aoTicket [data-ao="sess"][data-s="2027-01-18:d"]'); await p.settle(600);
      T(f + ' 点「看这一场」：到场次页', p.url().endsWith('#/ao/s/2027-01-18:d') && await p.isVisible('#aoView'), p.url());
      await ctx.close();
    }
  }
  T('没有脚本错误', !errs.length, errs);
  console.log(`\nao_ticket: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0) })();
