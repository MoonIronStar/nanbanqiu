// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球球员圆圈 + 弹层（#1006 §9 #7）：圆圈画法、弹层内容（出场日、已公布比赛、改时间）、地址 #/ao/p/<键> 与返回键、
// 自己关弹层不多留一层历史、直接打开链接、大卡「球员」按钮、转义与颜色只认 #hex、窄屏一行。接口用 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-05T10:00:00+11:00');
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑', latin: 'Zheng Qinwen', color: '#C0392B', cn: true }, { key: 'sin', name: '辛纳<b>x</b>', short: '辛', color: 'red;background:url(//evil)' },
    { key: 'alc', name: '阿尔卡拉斯', short: '阿' }, { key: 'aa', name: 'A' }, { key: 'bb', name: 'B' }, { key: 'cc', name: 'C' }, { key: 'dd', name: 'D' }, { key: 'ee', name: 'E' }],
  sessions: [{ key: '2027-01-18:d' }, { key: '2027-01-19:n' }],
  slots: [{ player: 'zhe', sure: 'maybe', dates: ['2027-01-20', '2027-01-18'] }, { player: 'zhe', sure: 'confirmed', dates: ['2027-01-18'] }],
  matches: [{ id: 'm1', session: '2027-01-19:n', court: 'Rod Laver Arena', order: 2, round: '第一轮', a: 'sin', b: 'zhe', status: 'moved', was: '1月19日 日场', source: 'https://ausopen.com/x' }],
  cards: [{ id: 'c1', tone: 1, title: '郑钦文来了', big: { kind: 'text', value: '!' }, body: { kind: 'line', text: '' }, buttons: [{ label: '看球员', to: { kind: 'player', value: 'zhe' } }] }],
  polls: [], places: [], guide: [] };
(async () => {
  const b = await chromium.launch({});
  const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html')), SH = W ? '#modal' : '#sheet';
    const open = async ({ hash = '#/ao', width, flag = true } = {}) => {
      const ctx = await b.newContext({ viewport: { width: width || (W ? 1360 : 390), height: 844 } });
      await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());
      if (flag) await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
      await p.goto('https://nanbanqiu.test/' + hash); await p.settle(900); return p };
    const sheet = p => p.evaluate(W => { const e = document.getElementById(W ? 'mbg' : 'sheet'); return !!(e && e.classList.contains('show')) }, W);
    const shown = p => p.evaluate(() => { const e = document.getElementById('aoPage'); return !!(e && !e.hidden) });
    const hash = p => p.evaluate(() => location.hash);
    const close = p => p.context().close();

    let p = await open({ hash: '' });   // 从首页点入口进来，返回键能退出看球页
    await p.evaluate(() => { if (typeof closeSheet === 'function') closeSheet() }); await p.settle(300);
    await p.click('[data-ao="open"]'); await p.settle(600);
    const stars = await p.$$eval('#aoPlayers [data-ao="player"]', a => a.map(e => [e.querySelector('i').textContent, e.querySelector('span').textContent, getComputedStyle(e.querySelector('i')).color, !!e.querySelector('img')]));
    T(f + ' 圆圈：浅底彩字（原型 v36）：圆里简称、下面名字、颜色来自数据、没有照片', stars[0].join() === '郑,郑钦文,rgb(192, 57, 43),false', stars[0]);
    T(f + ' 名字转义；颜色不是 #hex 就用默认色', stars[1][1] === '辛纳<b>x</b>' && !/url|255, 0, 0/.test(stars[1][2]), stars[1]);
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(400);
    const tx = await p.innerText(SH);
    T(f + ' 点圆圈：地址 #/ao/p/zhe，弹层打开', (await hash(p)) === '#/ao/p/zhe' && (await sheet(p)), await hash(p));
    T(f + ' 弹层：名字、英文名', /郑钦文/.test(tx) && /zheng qinwen/i.test(tx), tx);
    T(f + ' 出场日按日期排，确定优先', /1 月 18 日 周一 · 确定出场[\s\S]*1 月 20 日 周三 · 可能出场/.test(tx), tx);
    T(f + ' 已公布比赛：夜场、球场、对手、改时间', /1 月 19 日 周二 夜场 · Rod Laver Arena 第 2 场 · 第一轮/.test(tx) && /对 辛纳<b>x<\/b>/.test(tx) && /时间有变（原 1月19日 日场）/.test(tx), tx);
    T(f + " 弹层里有「看赛程」", /看赛程/.test(tx));
    await p.goBack(); await p.settle(400);
    T(f + ' 返回键：关弹层，留在看球页', !(await sheet(p)) && (await shown(p)) && (await hash(p)) === '#/ao', await hash(p));
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(400);
    await p.evaluate(W => W ? closeModal() : closeSheet(), W); await p.settle(400);
    T(f + ' 自己关弹层：地址退回 #/ao', !(await sheet(p)) && (await shown(p)) && (await hash(p)) === '#/ao', await hash(p));
    await p.goBack(); await p.settle(400);
    T(f + ' 再按一次返回就离开看球页（没多留一层）', !(await shown(p)) && p.url().startsWith('https://nanbanqiu.test/'), p.url());
    await close(p);

    p = await open();
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(400);
    if (W) T(f + ' 网页端只有弹窗自己那一个关闭键', !(await p.isVisible(SH + ' [data-ao="pclose"]')));
    else { await p.click(SH + ' [data-ao="pclose"]'); await p.settle(400);
      T(f + ' 弹层头上的 ×：关掉并退回 #/ao', !(await sheet(p)) && (await hash(p)) === '#/ao', await hash(p)); }
    await close(p);

    p = await open();
    await p.click('#aoCards [data-ao="go"]'); await p.settle(400);
    T(f + ' 大卡「看球员」按钮：打开那个球员', (await hash(p)) === '#/ao/p/zhe' && (await sheet(p))); await close(p);

    p = await open({ hash: '#/ao/p/alc' });
    T(f + ' 直接打开球员链接：弹层开、没出场日写「还没公布」', (await sheet(p)) && /阿尔卡拉斯[\s\S]*还没公布/.test(await p.innerText(SH)));
    await p.evaluate(W => W ? closeModal() : closeSheet(), W); await p.settle(400);
    T(f + ' 直接进来的关弹层：留在看球页', !(await sheet(p)) && (await shown(p)) && (await hash(p)) === '#/ao', await hash(p)); await close(p);
    p = await open({ hash: '#/ao/p/nobody' });
    T(f + ' 没有这个球员：不开弹层', !(await sheet(p)) && (await shown(p))); await close(p);

    if (!W) {
      p = await open({ width: 320 });
      const r = await p.evaluate(() => { const a = [...document.querySelectorAll('#aoPlayers [data-ao="player"]')].map(e => e.getBoundingClientRect().top); return [new Set(a).size, document.documentElement.scrollWidth - document.documentElement.clientWidth] });
      T(f + ' 320 宽：圆圈一行不换行，页面不变宽', r[0] === 1 && r[1] <= 0, r); await close(p);
    }
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_players: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
