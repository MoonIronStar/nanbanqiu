// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球数据层 + 大卡（#1006 §9 #6）：四态（加载中 / 有 / 空 / 失败，失败分有无缓存）、缓存带版本号、大卡按墨尔本时间过滤与倒计时、
// 按钮只画做好了去向的、页签跟着滑、标题转义、窄屏不变宽。接口一律 page.route 喂，不连服务器。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-05T10:00:00+11:00');   // 墨尔本 1 月 5 日上午：离正赛 1 月 17 日 12 天
const DOC = (cards) => ({ event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [], sessions: [], slots: [], matches: [], polls: [], places: [], guide: [], cards });
const CARDS = [
  { id: 'c1', order: 1, tone: 2, eyebrow: '资格赛', title: '<img src=x onerror=window.__x=1>资格赛开打', big: { kind: 'countdown', value: '2027-01-11' }, unit: '', body: { kind: 'line', text: '免费入场' },
    buttons: [{ label: '看赛程', to: { kind: 'day', value: '2027-01-11' } }, { label: '官网', to: { kind: 'url', value: 'https://ausopen.com/schedule' } }] },
  { id: 'c2', order: 2, tone: 3, eyebrow: '小贴士', title: '带帽子', big: { kind: 'text', value: '35°' }, unit: '最高', body: { kind: 'poll', poll: 'p1' }, buttons: [] },
  { id: 'c3', order: 3, tone: 1, title: '已经过期', big: { kind: 'text', value: 'x' }, body: { kind: 'line', text: '' }, to: '2027-01-01T00:00', buttons: [] },
  { id: 'c4', order: 4, tone: 1, title: '几人要去', big: { kind: 'sessionGoing', value: '2027-01-17:n' }, body: { kind: 'line', text: '' }, buttons: [] }];
(async () => {
  const b = await chromium.launch({});
  const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    // api：每次请求调一次，返回 {status, body} 或 'hang' / 'abort'；asks 记下请求的地址
    const open = async ({ api, cache, width, tz, flag = true } = {}) => {
      const ctx = await b.newContext({ viewport: { width: width || (W ? 1360 : 390), height: 844 }, timezoneId: tz });
      await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());   // 只定住 Date.now（page.clock 和测试预载的计时器补丁冲突）
      if (flag) await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
      if (cache) await ctx.addInitScript(c => localStorage.setItem('nbq_ao_doc', c), JSON.stringify({ sv: 1, ...cache }));
      await ctx.route('https://ausopen.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: 'ao' }));   // 官网链接：新窗口不出网
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message)); p.asks = [];
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/posts*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"posts":[],"profiles":{}}' }));   // #16 起首页还读帖子
      await p.route('**/api/watch/content*', async r => { p.asks.push(r.request().url()); const a = await (p.api || api)();
        if (a === 'hang') return; if (a === 'abort') return r.abort();
        r.fulfill({ status: a.status || 200, contentType: 'application/json', body: JSON.stringify(a.body) }) });
      await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900); return p };
    const text = p => p.innerText('#aoMain');
    const close = p => p.context().close();
    const ok = (cards = CARDS, version = 3) => () => ({ body: { version, published_at: '2027-01-01T00:00:00Z', doc: DOC(cards) } });

    let p = await open({ api: ok() });
    const cards = await p.$$eval('#aoCards .ao-card', a => a.map(e => e.innerText));
    T(f + ' 有：只画该出现的卡（过期的不画，人数卡读不到人数时照画但没有数字）', cards.length === 3 && !cards.some(t => /已经过期/.test(t)), cards);
    T(f + ' 倒计时按墨尔本日期', /6\s*天后/.test(cards[0]), cards[0]);
    T(f + ' 人数卡没有数字', /几人要去/.test(cards[2]) && !(await p.$('#aoCards .ao-card:nth-child(3) .ao-big')), cards[2]);
    T(f + ' 左右分栏：说明在标题右栏里', !!(await p.$('#aoCards .ao-card:first-child .ao-br .ao-cbody')));
    T(f + ' 卡底：开赛前是资格赛入口，帖子读回来是空的就写没人', /资格赛 11 日起/.test(cards[0]) && /还没人报名/.test(cards[0]), cards[0]);
    T(f + ' 投票卡不画投票（第二批）', !/○/.test(cards[1]) && /35°/.test(cards[1]), cards[1]);
    T(f + ' 标题转义，不执行', /<img/.test(cards[0]) && !(await p.evaluate(() => window.__x)), cards[0]);
    const btns = await p.$$eval('#aoCards .ao-card:first-child [data-ao="go"]', a => a.map(e => e.textContent));
    T(f + ' 按钮只画做好了去向的（post 第二批才有）', btns.join() === '看赛程,官网', btns);
    T(f + ' 写明非官方', /非赛事官方/.test(await p.innerText('#aoPage')));
    T(f + ' 存进缓存', JSON.parse(await p.evaluate(() => localStorage.getItem('nbq_ao_doc'))).version === 3);
    const pop = p.context().waitForEvent('page', { timeout: 3000 });
    await p.click('#aoCards .ao-card:first-child [data-ao="go"]:last-child'); const np = await pop; await np.waitForLoadState();
    T(f + ' 官网按钮开新窗口', !!np && /^https:\/\/ausopen\.com\/schedule/.test(np.url()), np && np.url());
    T(f + ' 三张卡三个页签，第一个亮', (await p.$$eval('.ao-dots [data-ao="dot"]', a => a.map(e => e.className.includes('on')))).join() === 'true,false,false');
    await p.click('.ao-dots [data-i="2"]'); await p.waitForFunction(() => document.getElementById('aoCards').scrollLeft >= document.getElementById('aoCards').scrollWidth - document.getElementById('aoCards').clientWidth - 2, null, { timeout: 4000 });
    await p.waitForFunction(() => document.querySelector('.ao-dots [data-i="2"]').classList.contains('on'), null, { timeout: 3000 }).then(() => 0, () => 0);   // 滚动事件最后一帧可能晚到；到时没亮下面照样判红
    const at = await p.evaluate(() => { const s = document.getElementById('aoCards'); return [s.scrollLeft > 0, s.scrollLeft, s.firstElementChild.offsetWidth, s.scrollWidth, [...document.querySelectorAll('.ao-dots [data-i]')].findIndex(e => e.classList.contains('on'))] });
    T(f + ' 点页签：滚到那张、那个页签亮', at[0] && at[4] === 2, at); await close(p);

    p = await open({ api: () => ({ body: { version: 3, same: true } }), cache: { version: 3, doc: DOC(CARDS.slice(1, 2)) } });
    T(f + ' 有缓存：带版本号问，没变就照画缓存', /\?v=3$/.test(p.asks[0]) && /带帽子/.test(await text(p)) && !(await p.$('.ao-fail')), p.asks);
    await close(p);
    p = await open({ api: ok(CARDS.slice(0, 1), 4), cache: { version: 3, doc: DOC(CARDS.slice(1, 2)) } });
    T(f + ' 有新版本：换成新的并存缓存', /资格赛开打/.test(await text(p)) && !/带帽子/.test(await text(p)) && JSON.parse(await p.evaluate(() => localStorage.getItem('nbq_ao_doc'))).version === 4); await close(p);

    p = await open({ api: () => 'hang' });
    T(f + ' 加载中：骨架', !!(await p.$('#aoMain .ao-skel'))); await close(p);
    p = await open({ api: () => ({ body: { version: 0 } }) });
    T(f + ' 空：从没发布过', /赛程还在整理/.test(await text(p))); await close(p);
    p = await open({ api: () => ({ status: 503, body: { error: 'db_unavailable' } }) });
    T(f + ' 失败且没缓存：失败卡带重试', /没连上/.test(await text(p)) && !(await p.$('#aoCards')));
    p.api = ok(); await p.click('#aoMain [data-ao="retry"]'); await p.settle(600);
    T(f + ' 点重试：成功后正常画', !!(await p.$('#aoCards')) && !(await p.$('.ao-fail'))); await close(p);
    p = await open({ api: () => 'abort', cache: { version: 3, doc: DOC(CARDS.slice(1, 2)) } });
    T(f + ' 失败但有缓存：照画缓存 + 顶部一条', /上次的赛程/.test(await text(p)) && /带帽子/.test(await text(p))); await close(p);

    p = await open({ api: ok([]) });
    T(f + ' 一张卡都没有：退回正赛倒计时', /澳网正赛开打/.test(await text(p)) && /12\s*天后/.test(await text(p)) && !(await p.$('.ao-dots')), await text(p)); await close(p);
    p = await open({ api: ok(), tz: 'America/Los_Angeles' });
    T(f + ' 手机时区不是墨尔本：倒计时一样', /6\s*天后/.test(await p.innerText('#aoCards .ao-card'))); await close(p);
    if (!W) {
      const wide = async flag => { const q = await open({ api: ok(), width: 320, flag }); const n = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); await close(q); return n };
      const [w0, w1] = [await wide(false), await wide(true)];
      T(f + ' 320 宽：页面没有变宽', w1 <= w0, [w0, w1]);
    }
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_home: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
