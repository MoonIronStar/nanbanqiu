// 一月看球帖子行与首页「正在约 / 大家在聊」（#1006 §9 #16）：分组与过滤、约看状态字、标签、标题转义、读失败可重试、没有帖子、窄屏不撑宽。接口一律 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }], sessions: [], slots: [], matches: [], polls: [], places: [], guide: [], cards: [] };
const meet = (o) => ({ at: '10:45', place: 'Garden Square 入口', capacity: 6, cancelled: false, members: 3, joined: false, people: [{ id: 'u1' }, { id: 'u2' }], ...o });
const POSTS = [
  { id: 'p1', user_id: 'u1', body: '一起进场，先占个好位置', replies: 0, player_key: 'zqw', session_key: '2027-01-18:d', meet: meet() },
  { id: 'p2', user_id: 'u2', body: '人齐了的约看', replies: 0, player_key: null, session_key: '2027-01-19:n', meet: meet({ members: 6 }) },
  { id: 'p3', user_id: 'u2', body: '<img src=x onerror=window.__x=1>带什么', replies: 2, player_key: null, session_key: '2027-01-18:d' },
  { id: 'p4', user_id: 'u9', body: '没有标签的普通帖', replies: 0, player_key: null, session_key: null }];
const PROFILES = { u1: { id: 'u1', nickname: '小林', avatar_kind: 'animal', avatar_animal: 'tiger', avatar_color: 'red' }, u2: { id: 'u2', nickname: 'Mia', avatar_kind: 'letter', avatar_color: 'paper' } };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const open = async (posts, width) => {
      const ctx = await b.newContext({ viewport: { width: width || (f === 'Web' ? 1360 : 390), height: 844 } });
      await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message)); p.api = posts;
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
      await p.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
      await p.route('**/api/watch/posts*', r => { const a = p.api(); r.fulfill({ status: a.status || 200, contentType: 'application/json', body: JSON.stringify(a.body || {}) }) });
      await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900); return p };
    const ok = list => () => ({ body: { posts: list, next: null, topics: {}, profiles: PROFILES } });

    let p = await open(ok(POSTS));
    const t = await p.innerText('#aoFeed');
    T(f + ' 两组标题', /正在约/.test(t) && /大家在聊/.test(t), t);
    T(f + ' 正在约只放还有空位的', /还差 3 人/.test(t) && !/人齐了的约看/.test(t), t);
    T(f + ' 约看行写发起人、时间、地点', /小林 · 10:45 · Garden Square 入口/.test(t), t);
    T(f + ' 标签：球员名和场次', /郑钦文/.test(t) && /18 日日场/.test(t), t);
    T(f + ' 普通帖回复数；找不到资料的写一位球友', /2 回复/.test(t) && /一位球友 · 还没有回复/.test(t), t);
    T(f + ' 标题转义，不执行', /<img/.test(t) && !(await p.evaluate(() => window.__x)), t);
    T(f + ' 帖子排在日历后、指南前', await p.evaluate(() => [...document.querySelectorAll('#aoMain>section')].map(e => e.id).join().includes('aoFeed,aoGuide')));
    await p.context().close();

    p = await open(ok([]));
    T(f + ' 没有帖子', /还没有帖子/.test(await p.innerText('#aoFeed')));
    await p.context().close();

    p = await open(() => ({ status: 500 }));
    T(f + ' 读失败出重试', /帖子没加载出来/.test(await p.innerText('#aoFeed')));
    p.api = ok(POSTS); await p.click('[data-ao="freload"]'); await p.settle(500);
    T(f + ' 重试后画出来', /正在约/.test(await p.innerText('#aoFeed')));
    await p.context().close();

    p = await open(ok(POSTS), 320);
    T(f + ' 320 宽不横向溢出', await p.evaluate(() => { const a = document.getElementById('aoPage'); return a.scrollWidth <= a.clientWidth + 1 }));
    await p.context().close();
  }
  T('页面没有报错', !errs.length, errs);
  await b.close(); console.log(`\nao_posts: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
