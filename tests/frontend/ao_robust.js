// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球健壮性（#1006 §9 #6 补项 ①②④）：未登录直开 #/ao 能看｜看球出任何错都不挡首页｜上海 / 洛杉矶手机时区各测一次（日期、夜场、倒计时都按墨尔本）｜旧格式缓存当没有。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-18T20:30:00+11:00');   // 墨尔本 18 日晚 8:30：上海 17:30 同日，洛杉矶 17 日 1:30（差一天）
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zhe', name: '郑钦文', short: '郑' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮', dayTime: '11:00' }, { key: '2027-01-18:n', stage: '第一轮', nightTime: '19:00' }],
  slots: [], matches: [], polls: [], places: [], guide: [],
  cards: [{ id: 'c1', order: 1, tone: 1, eyebrow: '倒计时', title: '决赛', big: { kind: 'countdown', value: '2027-01-31' }, body: { kind: 'line', text: '' }, buttons: [] }] };
(async () => {
  const b = await chromium.launch({});
  const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const open = async ({ hash = '#/ao', tz, api, cache, flag = true, ls = [] } = {}) => {
      const ctx = await b.newContext({ viewport: { width: W ? 1360 : 390, height: 844 }, timezoneId: tz });
      await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());
      if (flag) await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
      if (cache !== undefined) await ctx.addInitScript(c => localStorage.setItem('nbq_ao_doc', c), typeof cache === 'string' ? cache : JSON.stringify(cache));
      for (const [k, v] of ls) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [k, v]);
      const p = await ctx.newPage(); p.on('pageerror', x => p.errs.push(x.message)); p.errs = [];
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/content*', r => { const a = api ? api() : { body: { version: 1, doc: DOC } }; if (a === 'abort') return r.abort(); r.fulfill({ status: a.status || 200, contentType: a.type || 'application/json', body: typeof a.body === 'string' ? a.body : JSON.stringify(a.body) }) });
      await p.goto('https://nanbanqiu.test/' + hash); await p.settle(900); return p };
    const home = p => p.evaluate(() => { const e = document.querySelector('#feed,#home,.feed,[data-tab="home"]'); return !!document.body && document.body.innerText.length > 50 });
    const close = p => p.context().close();

    // ① 未登录（没有任何登录态）直开 #/ao：能看，不被踢去登录
    let p = await open();
    T(f + ' 未登录直开 #/ao：页面显示、有大卡', (await p.evaluate(() => { const e = document.getElementById('aoPage'); return !!(e && !e.hidden && e.offsetHeight > 200) })) && !!(await p.$('#aoCards')));
    T(f + ' 未登录直开 #/ao：没有登录弹层盖住', !(await p.$('.login-sheet:not([hidden]), #loginModal:not([hidden])')));
    T(f + ' 没有登录态也没被写入登录数据', !(await p.evaluate(() => localStorage.getItem('nbq_sb')))); await close(p);

    // ② 出错不挡首页
    p = await open({ hash: '', api: () => ({ body: '{坏json', type: 'application/json' }) });
    T(f + ' 接口回坏 JSON：首页照常', await home(p) && !p.errs.length, p.errs); await close(p);
    p = await open({ hash: '', api: () => 'abort' });
    T(f + ' 接口断开：首页照常', await home(p) && !p.errs.length, p.errs); await close(p);
    p = await open({ hash: '', api: () => ({ body: { version: 2, doc: { event: { start: '2027-01-11', end: '2027-01-31' }, cards: 'x', sessions: 5, players: { a: 1 }, matches: null } } }) });
    T(f + ' 内容形状全错：首页照常、没有未捕获错误', await home(p) && !p.errs.length, p.errs);
    await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(700);
    T(f + ' 内容形状全错：看球页自己写「出错」，不白屏', /出错|没连上|整理/.test(await p.innerText('#aoPage')) && !p.errs.length, [await p.innerText('#aoPage'), p.errs]); await close(p);
    p = await open({ hash: '', cache: '{坏的', api: () => 'abort' });
    T(f + ' 缓存是坏 JSON：首页照常', await home(p) && !p.errs.length, p.errs); await close(p);
    p = await open({ flag: false, hash: '#/ao' });
    T(f + ' 开关关：首页照常', await home(p)); await close(p);

    // ③ 旧格式缓存（没有 sv / sv 不对）当没有：去拉新的，不用旧内容
    for (const [name, c] of [['没有 sv', { version: 9, doc: { ...DOC, cards: [{ ...DOC.cards[0], title: '旧缓存' }] } }], ['sv 不对', { sv: 99, version: 9, doc: { ...DOC, cards: [{ ...DOC.cards[0], title: '旧缓存' }] } }]]) {
      p = await open({ cache: c });
      const tx = await p.innerText('#aoPage');
      T(f + ' 缓存' + name + '：不用旧内容、用服务器的', /决赛/.test(tx) && !/旧缓存/.test(tx), tx);
      T(f + ' 缓存' + name + '：重写成新格式', await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('nbq_ao_doc')); return o.sv === 1 && o.version === 1 }));
      await close(p) }

    // ④ 手机时区：上海、洛杉矶、墨尔本三个下，日期条选中日、夜场时间、倒计时完全一样
    const seen = {};
    for (const tz of ['Asia/Shanghai', 'America/Los_Angeles', 'Australia/Melbourne']) {
      p = await open({ tz });
      const sel = await p.$eval('#aoDay .ao-strip .on', e => e.dataset.d).catch(() => null), pan = await p.innerText('#aoDayP'), card = await p.innerText('#aoCards');
      seen[tz] = [sel, /日场\s*11:00/.test(pan), /夜场\s*19:00/.test(pan), /13\s*天后/.test(card)].join();
      T(f + ' ' + tz + '：今天按墨尔本 = 18 日、夜场 19:00、倒计时 13 天', seen[tz] === '2027-01-18,true,true,true', seen[tz]);
      T(f + ' ' + tz + '：没有页面报错', !p.errs.length, p.errs); await close(p) }
    T(f + ' 三个时区结果完全一致', new Set(Object.values(seen)).size === 1, seen);
  }
  await b.close(); console.log(`\nao_robust: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
