// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球投票卡与邀朋友（#1006 §9 #20）：没投不给比例、投了长柱子、改票、失败回滚、没登录去登录、深链直接打开、邀朋友复制场次链接。接口一律 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }], sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }],
  polls: [{ id: 'champ', title: '男单冠军是谁？', options: ['阿尔卡拉斯 卫冕', '辛纳', '另有其人'] }],
  cards: [{ id: 'c1', order: 1, tone: 1, eyebrow: '猜冠军', title: '男单冠军是谁？', big: { kind: 'text', text: 'VS' }, body: { kind: 'poll', poll: 'champ' }, buttons: [{ label: '看讨论', to: { kind: 'post', value: '11111111-1111-1111-1111-111111111111' } }] }] };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const ctx = await b.newContext({ viewport: { width: f === 'Web' ? 1360 : 320, height: 844 } });
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
    const json = o => r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    await p.route('**/api/watch/content*', json({ version: 1, doc: DOC }));
    await p.route('**/api/watch/posts*', json({ posts: [], next: null, profiles: {} }));
    await p.route('**/api/watch/summary*', json({ going: {}, fans: {} }));
    await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900);
    const card = () => p.innerText('#aoCards [data-i]:has(.ao-vs)');
    let t = await card();
    T(f + ' 没投：VS、投一票、没有百分比', /VS/.test(t) && /投一票/.test(t) && !/%/.test(t), t);
    T(f + ' 三个选项不撑宽', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.ao-vs button')].every(b => b.scrollWidth <= b.clientWidth + 1)));
    await p.evaluate(() => { openAuth = () => { window.__auth = 1 } });
    await p.click('.ao-vs [data-i="1"]'); await p.settle(200);
    T(f + ' 没登录点投票 → 开登录', (await p.evaluate(() => window.__auth)) === 1 && !/%/.test(await card()));
    await p.evaluate(() => { ME = { id: 'u1' }; window.__sent = []; window.__res = { ok: true, data: {} }; aoApi = async (m, path, b) => { if (m === 'PUT') { window.__sent.push([path, b]); return window.__res } return { ok: true, data: { me: { follows: [], attends: ['2027-01-18:d'], votes: {} }, votes: { champ: { 0: 1, 1: 2 } } } } } });
    await p.click('.ao-vs [data-i="1"]'); await p.settle(900);
    t = await card();
    T(f + ' 投了：我这项的比例是大字', /75%/.test(t) && /和你一样/.test(t) && /25%/.test(t) && /0%/.test(t), t);
    const sent = await p.evaluate(() => window.__sent[0]);
    T(f + ' 发的是第几项（从 0 起）', sent[0] === '/api/watch/vote' && sent[1].poll === 'champ' && sent[1].choice === 1, sent);
    T(f + ' 选中态', (await p.getAttribute('.ao-vs [data-i="1"]', 'aria-pressed')) === 'true');
    const foot = () => p.innerText('#aoCards [data-i]:has(.ao-vs) .ao-cf');
    T(f + ' 投票卡底行：票数 + 看讨论', /4 人投了[\s\S]*看讨论/.test(await foot()), await foot());
    await p.evaluate(() => { window.__res = { ok: false, code: 'watch_vote_limit' } });
    await p.click('.ao-vs [data-i="0"]'); await p.settle(400);
    T(f + ' 改票失败回滚', (await p.getAttribute('.ao-vs [data-i="1"]', 'aria-pressed')) === 'true' && /75%/.test(await card()), await card());
    await p.evaluate(() => { navigator.clipboard.writeText = async s => { window.__copied = s }; location.hash = '#/ao/s/2027-01-18:d' }); await p.settle(500);
    await p.click('#aoView [data-ao="invite"]'); await p.settle(200);
    const url = await p.evaluate(() => window.__copied);
    T(f + ' 邀朋友复制场次链接 /a/<码>（E5：服务器给这一场自己的分享卡片）', /^https:\/\/nanbanqiu\.app\/a\/20270118d\?s=copy/.test(url) && !url.includes('#'), url);
    await p.goto('https://nanbanqiu.test/a/20270118d?s=copy'); await p.settle(1200);
    T(f + ' /a/<码> 直接打开：到场次页，地址换成 #/ao/s/', await p.isVisible('#aoView') && /18 日日场/.test(await p.innerText('#aoView')) && await p.evaluate(() => location.pathname === '/melbourne/' && location.hash === '#/ao/s/2027-01-18:d' && location.search === '?s=copy'), p.url());
    await p.goto('https://nanbanqiu.test/?s=copy#/ao/s/2027-01-18:d'); await p.reload(); await p.settle(1200);
    T(f + ' 链接直接打开就到场次页', await p.isVisible('#aoView') && /18 日日场/.test(await p.innerText('#aoView')), p.url());
    await ctx.close();
  }
  T('没有脚本错误', !errs.length, errs);
  console.log(`\nao_vote: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0) })();
