// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球日期条 + 当天面板（#1006 §9 #8 前半）：默认选今天（按墨尔本，不读手机时区）、赛期外选首 / 末天、点选只换面板不重画整页、
// 日 / 夜场块、对阵按球场顺序、改时间标出、没公布的写法、「当天还有」、大卡与球员弹层的「看赛程」落到对的日子、转义、窄屏。接口用 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-05T10:00:00+11:00');
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑' }, { key: 'sin', name: '辛纳<b>x</b>', short: '辛' }, { key: 'alc', name: '阿尔卡拉斯', short: '阿' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮', dayTime: '11:00' }, { key: '2027-01-18:n', stage: '第一轮', nightTime: '19:00', extra: [{ kind: '活动', title: '球迷日<i>' }] }, { key: '2027-01-19:d', stage: '第二轮', dayTime: '11:00' },
    { key: '2027-01-21:d', stage: '正赛 · 预计R2 第二轮' }, { key: '2027-01-21:n', stage: '正赛 · 预计R2 第二轮' }],   // A1：官方没公布时间的日场 / 夜场
  slots: [{ player: 'zhe', sure: 'confirmed', dates: ['2027-01-18'] }],
  matches: [{ id: 'm2', session: '2027-01-18:d', court: 'Margaret Court Arena', order: 1, round: '第一轮', a: 'alc', b: 'sin', status: 'set' },
    { id: 'm1', session: '2027-01-18:d', court: 'Rod Laver Arena', order: 2, notBefore: '13:00', round: '第一轮', a: 'sin', b: 'zhe', status: 'moved', was: '1月18日 夜场' },
    { id: 'm0', session: '2027-01-18:d', court: 'Rod Laver Arena', order: 1, a: 'zhe', b: 'alc', status: 'set' }],
  cards: [{ id: 'c1', tone: 1, title: '看赛程', big: { kind: 'text', value: '!' }, body: { kind: 'line', text: '' }, buttons: [{ label: '去 19 日', to: { kind: 'day', value: '2027-01-19' } }, { label: '去夜场', to: { kind: 'session', value: '2027-01-18:n' } }] }],
  polls: [], places: [], guide: [] };
(async () => {
  const b = await chromium.launch({});
  const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html')), SH = W ? '#modal' : '#sheet';
    const open = async ({ hash = '#/ao', width, now = NOW } = {}) => {
      const ctx = await b.newContext({ viewport: { width: width || (W ? 1360 : 390), height: 844 }, timezoneId: 'America/Los_Angeles' });
      await ctx.addInitScript(t => { Date.now = () => t }, now.getTime());
      await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
      await p.goto('https://nanbanqiu.test/' + hash); await p.settle(900); return p };
    const on = p => p.$eval('#aoDay .ao-strip .on', e => e.dataset.d).catch(() => null);
    const panel = p => p.innerText('#aoDayP');
    const close = p => p.context().close();

    // 手机时区是洛杉矶；UTC 17 日 23:00 = 墨尔本 18 日 10:00 → 默认选 18 日
    let p = await open({ now: new Date('2027-01-17T23:00:00Z') });
    T(f + ' 赛期每天一格（11~31 日共 21 格）', (await p.$$('#aoDay .ao-strip [data-d]')).length === 21);
    T(f + ' 默认选墨尔本的今天（不读手机时区）', (await on(p)) === '2027-01-18', await on(p));
    let tx = await panel(p);
    T(f + ' 日场：开始时间、阶段；夜场：开始时间', /日场\s*11:00\s*第一轮/.test(tx) && /夜场\s*19:00/.test(tx), tx);
    T(f + ' 对阵按时间、同一时间按球场和第几场排', tx.indexOf('Margaret Court Arena') < tx.indexOf('Rod Laver Arena · 第 1 场') && tx.indexOf('Rod Laver Arena · 第 1 场') < tx.indexOf('Rod Laver Arena · 第 2 场') && /13:00\s*后/.test(tx), tx);
    T(f + ' 改时间标出原时间；名字转义', /时间有变（原 1月18日 夜场）/.test(tx) && /辛纳<b>x<\/b> 对 郑钦文/.test(tx), tx);
    T(f + ' 夜场没有比赛写「对阵还没公布」；「当天还有」转义', /对阵还没公布/.test(tx) && /当天还有[\s\S]*球迷日<i>/.test(tx), tx);
    await p.evaluate(() => { document.getElementById('aoCards').dataset.keep = '1' });
    await p.click('#aoDay [data-d="2027-01-19"]'); await p.settle(200);
    tx = await panel(p);
    T(f + ' 点另一天：面板换、没有夜场块', (await on(p)) === '2027-01-19' && /1 月 19 日 周二/.test(tx) && /第二轮/.test(tx) && !/夜场/.test(tx), tx);
    T(f + ' 点选只换面板：大卡节点没被重画', await p.evaluate(() => document.getElementById('aoCards').dataset.keep === '1'));
    await p.click('#aoDay [data-d="2027-01-20"]'); await p.settle(200);
    T(f + ' 没有场次的一天写「还没公布」', /这天的赛程还没公布/.test(await panel(p)));
    await p.click('#aoDay [data-d="2027-01-21"]'); await p.settle(200); tx = await panel(p);
    T(f + ' 没公布时间的日场 / 夜场写「待官方公布」，不出 undefined', /日场\s*待官方公布/.test(tx) && /夜场\s*待官方公布/.test(tx) && !/undefined|null/.test(tx), tx);
    await p.evaluate(() => { location.hash = '#/ao/s/2027-01-21:n' }); await p.settle(500);
    tx = await p.innerText('#aoView');
    T(f + ' 场次页顶栏：21 日夜场 · 开场时间待官方公布，能点「我要去这场」', /21 日夜场/.test(tx) && /开场时间待官方公布/.test(tx) && !/undefined/.test(tx) && /我要去这场/.test(tx), tx);
    await p.evaluate(() => { history.back() }); await p.settle(500);
    await p.click('#aoCards [data-ao="go"]:not(.pri)'); await p.settle(500);
    T(f + ' 大卡「去夜场」：选到 18 日并高亮夜场块', (await on(p)) === '2027-01-18' && (await p.$eval('#aoDayP .ao-sess.hl', e => e.dataset.s)) === '2027-01-18:n');
    await p.click('#aoCards [data-ao="go"].pri'); await p.settle(500);
    T(f + ' 大卡「去 19 日」', (await on(p)) === '2027-01-19', await on(p));
    await close(p);

    p = await open({ now: new Date('2027-01-05T10:00:00+11:00') });
    T(f + ' 开赛前：选第一天（11 日）', (await on(p)) === '2027-01-11', await on(p)); await close(p);
    p = await open({ now: new Date('2027-02-10T10:00:00+11:00') });
    T(f + ' 赛后：选最后一天（31 日）', (await on(p)) === '2027-01-31', await on(p));
    await p.click('#aoDay [data-d="2027-01-21"]'); await p.settle(200);
    T(f + ' 赛后：过去的场次没时间就不写「待官方公布」', !/待官方公布/.test(await panel(p)) && /夜场/.test(await panel(p)), await panel(p)); await close(p);

    p = await open({ hash: '#/ao/p/zhe', now: new Date('2027-01-10T10:00:00+11:00') });
    T(f + ' 球员弹层有「看赛程」', /看赛程/.test(await p.innerText(SH)));
    await p.click(SH + ' .ao-mini'); await p.settle(600);
    T(f + ' 看赛程：他的日子点亮、其他变淡、列出他的比赛，可收起', await p.evaluate(() => !!document.querySelector('#aoDay .ao-strip.focus [data-d].fx') && !!document.querySelector('#aoKey .ao-his .ao-when li')));
    await p.click('#aoKey [data-ao="unfocus"]'); await p.settle(200);
    T(f + ' 收起后日历恢复', !(await p.$('#aoDay .ao-strip.focus')) && !(await p.$('#aoKey .ao-his')));
    T(f + ' 点后弹层关、日历落在他最近的一天（18 日）', (await on(p)) === '2027-01-18' && !(await p.evaluate(W => document.getElementById(W ? 'mbg' : 'sheet').classList.contains('show'), W)), await on(p)); await close(p);

    if (!W) {
      p = await open({ width: 320 });
      T(f + ' 320 宽：页面不变宽', (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
      T(f + ' 日期条自己横滑', await p.$eval('#aoDay .ao-strip', e => e.scrollWidth > e.clientWidth)); await close(p);
    }
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_calendar: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
