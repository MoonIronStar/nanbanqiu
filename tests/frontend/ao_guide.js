// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球全部场次页、现场指南、页脚（#1006 §9 #8 后半）：#/ao/schedule 压一层历史、返回键与左上角返回只退一层、直接打开链接、
// 打开时其余区块藏起来、「看这天」落到日历、三段指南可折叠、页脚官方链接、窄屏。接口用 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-05T10:00:00+11:00');
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑' }, { key: 'alc', name: '阿尔卡拉斯', short: '阿' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮', dayTime: '11:00' }, { key: '2027-01-18:n', nightTime: '19:00' }, { key: '2027-01-20:d', stage: '第二轮', dayTime: '11:00' }],
  slots: [], matches: [{ id: 'm1', session: '2027-01-20:d', court: 'Rod Laver Arena', order: 1, a: 'zhe', b: 'alc', status: 'set' }],
  cards: [], polls: [], places: [], guide: [] };
(async () => {
  const b = await chromium.launch({});
  const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const open = async ({ hash = '#/ao', width } = {}) => {
      const ctx = await b.newContext({ viewport: { width: width || (W ? 1360 : 390), height: 844 } });
      await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());
      await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
      await p.goto('https://nanbanqiu.test/' + hash); await p.settle(900); return p };
    const hash = p => p.evaluate(() => location.hash);
    const vis = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!(e && e.offsetParent !== null) }, sel);
    const shown = p => p.evaluate(() => { const e = document.getElementById('aoPage'); return !!(e && !e.hidden) });
    const on = p => p.$eval('#aoDay .ao-strip .on', e => e.dataset.d).catch(() => null);
    const close = p => p.context().close();

    let p = await open({ hash: '' });
    await p.evaluate(() => { if (typeof closeSheet === 'function') closeSheet() }); await p.settle(300);
    await p.click('[data-ao="open"]'); await p.settle(600);
    T(f + ' 平时不显示全部场次', !(await vis(p, '#aoSched')) && (await vis(p, '#aoDay')));
    await p.click('#aoDay .ao-more'); await p.settle(300);
    const tx = await p.innerText('#aoSched');
    T(f + ' 展开全部场次：地址 #/ao/schedule、其余区块藏起来', (await hash(p)) === '#/ao/schedule' && (await vis(p, '#aoSched')) && !(await vis(p, '#aoDay')) && !(await vis(p, '#aoGuide')), await hash(p));
    T(f + ' 只列有场次的日子（18、20 日），没有 19 日', /1 月 18 日[\s\S]*1 月 20 日/.test(tx) && !/1 月 19 日/.test(tx), tx);
    T(f + ' 表里有时间、对阵', /夜场\s*19:00/.test(tx) && /郑钦文 对 阿尔卡拉斯/.test(tx), tx);
    await p.goBack(); await p.settle(300);
    T(f + ' 返回键：回 #/ao，日历回来', (await hash(p)) === '#/ao' && (await vis(p, '#aoDay')) && !(await vis(p, '#aoSched')) && (await shown(p)), await hash(p));
    await p.click('#aoDay .ao-more'); await p.settle(300);
    await p.click('#aoPage [data-ao="back"]'); await p.settle(300);
    T(f + ' 左上角返回：只退一层，仍在看球页', (await hash(p)) === '#/ao' && (await shown(p)) && !(await vis(p, '#aoSched')), await hash(p));
    await p.click('#aoDay .ao-more'); await p.settle(300);
    await p.click('#aoSched [data-d="2027-01-20"]'); await p.settle(500);
    T(f + ' 「看这天」：回到日历并选中那天', (await on(p)) === '2027-01-20' && (await vis(p, '#aoDay')) && !(await vis(p, '#aoSched')), await on(p));
    await p.goBack(); await p.settle(300);
    T(f + ' 之后再按返回：离开看球页（没多留层）', !(await shown(p)), await hash(p));
    await close(p);

    p = await open({ hash: '#/ao/schedule' });
    T(f + ' 直接打开 #/ao/schedule：显示全部场次', (await vis(p, '#aoSched')) && !(await vis(p, '#aoDay')));
    await p.click('#aoPage [data-ao="back"]'); await p.settle(300);
    T(f + ' 直接进来的返回：换成 #/ao，不退出站', (await hash(p)) === '#/ao' && (await shown(p)) && (await vis(p, '#aoDay')), await hash(p)); 

    const g = await p.$$eval('#aoGuide details', a => a.map(e => [e.querySelector('summary').firstChild.textContent, e.open]));
    T(f + ' 现场指南三段、默认折叠', g.map(x => x[0]).join() === '怎么去,买什么票,带什么' && g.every(x => !x[1]), g);
    await p.click('#aoGuide details:first-of-type summary'); await p.settle(100);
    T(f + ' 点标题展开', await p.$eval('#aoGuide details:first-of-type', e => e.open));
    const a = await p.$eval('.ao-foot a', e => [e.href, e.target, e.rel]);
    T(f + ' 页脚：碰头安全、看官方赛程、官方链接新窗口', /人多的地方碰头[\s\S]*不要私下转账买票/.test(await p.innerText('.ao-foot')) && /官方赛程/.test(await p.innerText('.ao-foot')) && a[0] === 'https://ausopen.com/schedule' && a[1] === '_blank' && /noopener/.test(a[2]), a);
    await close(p);
    if (!W) {
      p = await open({ width: 320, hash: '#/ao/schedule' });
      T(f + ' 320 宽：全部场次页不变宽', (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0); await close(p);
    }
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_guide: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
