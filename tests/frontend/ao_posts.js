// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球帖子行与首页「正在约 / 大家在聊」（#1006 §9 #16）：分组与过滤、约看状态字、标签、标题转义、读失败可重试、没有帖子、窄屏不撑宽。接口一律 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }, { key: 'alc', name: '阿卡', short: '阿', color: '#8A5A1E' }], sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }], slots: [], matches: [], polls: [], places: [], guide: [], cards: [] };
const meet = (o) => ({ at: '10:45', place: 'Garden Square 入口', capacity: 6, cancelled: false, closed: false, members: 3, joined: false, people: [{ id: 'u1', is_host: true }, { id: 'u2' }], ...o });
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
      await p.route('**/api/watch/summary*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ going: { '2027-01-18:d': 9 }, fans: { zqw: 142 } }) }));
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

    p = await open(ok(POSTS));
    await p.evaluate(() => { location.hash = '#/ao/s/2027-01-18:d' }); await p.settle(500);
    let v = await p.innerText('#aoView');
    T(f + ' 场次页：顶栏、几人要去、两组帖子、底部按钮', /18 日日场/.test(v) && /11:00 开场/.test(v) && /9 位球友要去/.test(v) && /约一起看/.test(v) && /大家在聊/.test(v) && /我要去这场/.test(v), v);
    T(f + ' 场次页不重复场次标签', !/18 日日场[\s\S]*18 日日场/.test(v), v);
    await p.click('#aoView [data-ao="vback"]'); await p.settle(400);
    T(f + ' 场次页返回：回首页', await p.isVisible('#aoFeed') && !(await p.isVisible('#aoView')));
    await p.evaluate(() => { location.hash = '#/ao/c/zqw' }); await p.settle(500);
    v = await p.innerText('#aoView');
    T(f + ' 球员圈：名字、关注人数、球员条', /郑钦文/.test(v) && /142 位球友关注/.test(v) && /阿卡/.test(v), v);
    await p.click('#aoView [data-ao="swap"][data-k="alc"]'); await p.settle(500);
    T(f + ' 球员圈换人不多压历史：返回一次就回首页', p.url().endsWith('#/ao/c/alc'), p.url());
    await p.context().close();

    p = await open(ok(POSTS));
    let sent = null;
    await p.route('**/api/watch/posts/p3', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ post: { ...POSTS[2], replies_open: true }, replies: [{ id: 1, user_id: 'u1', body: '带帽子', mine: false }, { id: 2, user_id: 'u2', to_user: 'u1', body: '好的', mine: true }], profiles: PROFILES }) }));
    await p.route('**/api/watch/posts/gone', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' }));
    await p.click('#aoFeed [data-id="p3"]'); await p.settle(500);
    let d = await p.innerText('#aoView');
    T(f + ' 详情：标题、回复数、指名回复', /带什么/.test(d) && /2 条回复/.test(d) && /回复 小林：好的/.test(d), d);
    T(f + ' 自己的回复没有「回复」按钮', (await p.$$('#aoView .ao-res [data-ao="reto"]')).length === 1);
    T(f + ' 别人的回复可举报、自己的可删除', /举报/.test(await p.innerText('#aoView .ao-res li:first-child')) && /删除/.test(await p.innerText('#aoView .ao-res li:last-child')));
    await p.click('#aoView .ao-res [data-ao="reto"]'); await p.settle(200);
    T(f + ' 点「回复」才指名，× 取消', /回复 小林/.test(await p.innerText('#aoView .ao-say')));
    T(f + ' 空内容不能发', await p.$eval('#aoView .ao-say form button', e => e.disabled));
    await p.fill('#aoView .ao-say input', '我也想问');
    await p.evaluate(() => { openAuth = () => { window.__auth = 1 } });
    await p.press('#aoView .ao-say input', 'Enter'); await p.settle(200);
    T(f + ' 没登录发送 → 开登录、字还在', (await p.evaluate(() => window.__auth)) === 1 && (await p.inputValue('#aoView .ao-say input')) === '我也想问');
    await p.evaluate(() => { ME = { id: 'u1' }; window.__sent = []; aoApi = async (m, path, b) => { window.__sent.push([m, path, b]); return { ok: false, code: 'rate_limited' } } });
    await p.press('#aoView .ao-say input', 'Enter'); await p.settle(300);
    sent = await p.evaluate(() => window.__sent[0]);
    T(f + ' 发送带指名；失败保留字', sent[1] === '/api/sideline/posts/p3/replies' && sent[2].to === 'u1' && (await p.inputValue('#aoView .ao-say input')) === '我也想问', sent);
    // 输入法回车（ADR 0037、方案 §2.2，按 iOS Safari 的顺序：组字结束后紧跟一个 isComposing=false 的真回车）→ 不发送、字还在（12-27：迁 nbqComposer 前这条红）
    { const cdp = await p.context().newCDPSession(p); await p.focus('#aoView .ao-say input'); await p.evaluate(() => { window.__sent = [] });
      await p.press('#aoView .ao-say input', 'End'); await cdp.send('Input.imeSetComposition', { text: 'ni', selectionStart: 2, selectionEnd: 2 }); await cdp.send('Input.insertText', { text: '你' }); await p.keyboard.press('Enter'); await p.settle(300);
      T(f + ' 确认拼音的回车不发送（Safari 顺序）', (await p.evaluate(() => window.__sent.length)) === 0 && (await p.inputValue('#aoView .ao-say input')) === '我也想问你', await p.evaluate(() => window.__sent));
      await p.waitForTimeout(450) }
    await p.evaluate(() => { aoApi = async () => ({ ok: true, data: { id: 3 } }) });
    await p.press('#aoView .ao-say input', 'Enter'); await p.settle(400);
    T(f + ' 发成功后清空、不再指名', (await p.inputValue('#aoView .ao-say input')) === '' && !(await p.$('#aoView .ao-chip')));
    await p.click('#aoView [data-ao="vback"]'); await p.settle(400);
    T(f + ' 详情返回首页', await p.isVisible('#aoFeed') && !(await p.isVisible('#aoView')));
    await p.evaluate(() => { location.hash = '#/ao/t/gone' }); await p.settle(400);
    T(f + ' 看不到的帖子：写「不在了」', /这条帖子不在了/.test(await p.innerText('#aoView')));
    await p.context().close();

    p = await open(ok(POSTS));
    await p.evaluate(() => { ME = { id: 'u1' }; AOM.uid = 'u1'; AOM.attend = ['2027-01-18:d']; window.__sent = []; aoApi = async (m, path, b) => { if (m === 'POST') { window.__sent.push([path, b]); return window.__res } return { ok: true, data: { me: { follows: [], attends: ['2027-01-18:d'] } } } }; location.hash = '#/ao/s/2027-01-18:d' });
    await p.settle(500);
    await p.click('#aoView [data-ao="compose"]'); await p.settle(300);
    T(f + ' 发帖弹层：空内容不能发', await p.$eval('[data-aop="pub"]', e => e.disabled));
    await p.fill('#aoText', '有人一起吗'); await p.evaluate(() => { window.__res = { ok: false, code: 'watch_ticket_trade' } }); await p.click('[data-aop="pub"]'); await p.settle(300);
    T(f + ' 发布失败：提示原因、字留着', /转售/.test(await p.innerText('#toast')) && (await p.inputValue('#aoText')) === '有人一起吗');
    await p.evaluate(() => { window.__res = { ok: true, data: { id: 'n1' } } }); await p.click('[data-aop="pub"]'); await p.settle(500);
    const pub = await p.evaluate(() => window.__sent[1]);
    T(f + ' 发布带场次，成功后弹层关掉', pub[0] === '/api/watch/posts' && pub[1].session === '2027-01-18:d' && pub[1].text === '有人一起吗' && !(await p.evaluate(() => !!document.querySelector('#sheet.show #aoText, #mbg.show #aoText'))), pub);
    await p.context().close();

    p = await open(ok(POSTS));
    await p.route('**/api/watch/posts/p1', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ post: { ...POSTS[0], meet: undefined, mine: true }, replies: [], profiles: PROFILES }) }));
    await p.evaluate(() => { ME = { id: 'u1' }; AOM.uid = 'u1'; window.__sent = []; aoApi = async (m, path) => { if (m === 'DELETE') window.__sent.push(path); return { ok: true, data: {} } } });
    await p.click('#aoFeed [data-id="p1"]').catch(() => null); await p.evaluate(() => { location.hash = '#/ao/t/p1' }); await p.settle(500);
    await p.click('#aoView [data-ao="pmenu"]'); await p.settle(300);
    T(f + ' 自己的帖：菜单只有删除', (await p.$$('[data-aom="sure"]')).length === 1 && !(await p.$('[data-aom="why"]')));
    await p.click('[data-aom="sure"]'); await p.settle(200);
    T(f + ' 删除要确认，还没发请求', (await p.evaluate(() => window.__sent.length)) === 0);
    await p.click('[data-aom="del"]'); await p.settle(600);
    T(f + ' 确认后删除并退出详情', (await p.evaluate(() => window.__sent[0])) === '/api/sideline/posts/p1' && !(await p.isVisible('#aoView')), await p.evaluate(() => window.__sent));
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
