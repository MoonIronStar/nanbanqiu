// 现场墙（ADR 0035）：开关、版面四种宽度不撑宽、0/1/多张、转义、新照片只出胶囊且不挪位置、大图 / 放映、发布失败不丢字、服务端关闭。接口一律 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), SHOT = process.env.AOW_SHOT;
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [], sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }], slots: [], matches: [], polls: [], places: [], guide: [], cards: [] };
const svg = c => `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="${c}"/><circle cx="400" cy="420" r="180" fill="#ffffff55"/></svg>`;
const COL = ['#2F6F8F', '#B4472F', '#3E7B4F', '#8A5A1E', '#5B4B8A', '#1F5C5C'];
const post = (i, o) => ({ id: '00000000-0000-4000-8000-' + String(i).padStart(12, '0'), user_id: 'u' + (i % 2 + 1), body: i % 3 ? '' : '看台的风很舒服', balls: i % 4, replies: 0, spot: 'stand', onsite: i === 1, publish_at: new Date(Date.now() - i * 9 * 60e3).toISOString(), photos: [{ t: 'https://img.test/' + (i % 6), url: 'https://img.test/' + (i % 6), w: 800, h: 1000 }], ...o });
const PROFILES = { u1: { id: 'u1', nickname: '小林', avatar_kind: 'letter', avatar_color: 'paper' }, u2: { id: 'u2', nickname: 'Mia', avatar_kind: 'letter', avatar_color: 'red' } };
const json = (b, status) => ({ status: status || 200, contentType: 'application/json', body: JSON.stringify(b) });
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const open = async (list, width, o = {}) => {
      const ctx = await b.newContext({ viewport: { width: width || (f === 'Web' ? 1280 : 375), height: 800 }, deviceScaleFactor: SHOT ? 2 : 1 });
      await ctx.addInitScript(w => { localStorage.setItem('nbq_ff_ao', '1'); if (w) localStorage.setItem('nbq_ff_ao_wall', '1') }, !o.off && !o.url);
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message)); p.list = list; p.ver = 1;
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
      await p.route('https://img.test/**', r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg(COL[+r.request().url().slice(-1)] || COL[0]) }));
      await p.route('**/api/watch/content*', r => r.fulfill(json({ version: 1, doc: DOC })));
      await p.route('**/api/watch/posts*', r => r.fulfill(json({ posts: [], next: null, topics: {}, profiles: {} })));
      await p.route('**/api/watch/summary*', r => r.fulfill(json({ going: {}, fans: {} })));
      await p.route('**/api/watch/wall**', r => r.request().url().includes('/head') ? r.fulfill(json({ v: String(p.ver), today: p.list.length }, o.status)) : r.fulfill(json({ posts: p.list, next: null, profiles: PROFILES }, o.status)));
      await p.goto('https://nanbanqiu.test/' + (o.url ? '?aowall=1' : '') + '#/ao'); await p.settle(900);
      if (!o.off) { await p.click('#aoMain .aow-seg [data-k="live"], .aow-seg [data-k="live"]').catch(() => {}); await p.settle(500) }
      return p };
    const wide = p => p.evaluate(() => { const e = document.getElementById('aoPage'); return e.scrollWidth - e.clientWidth });
    const MANY = Array.from({ length: 30 }, (_, i) => post(i + 1));

    const u = await open(MANY.slice(0, 2), 0, { url: true });
    T(f + ' 预览地址带 ?aowall=1：出现分段和墙', !!(await u.$('.aow-seg')) && !!(await u.$('#aoWall')));
    await u.context().close();

    let p = await open(MANY, 0, { off: true });
    T(f + ' 开关关着：没有分段、没有墙', !(await p.$('.aow-seg')) && !(await p.$('#aoWall')));
    await p.context().close();

    for (const w of f === 'Web' ? [1280, 1440] : [320, 375]) for (const n of [0, 1, 30]) {
      p = await open(MANY.slice(0, n), w);
      T(`${f} ${w}px ${n} 张：不撑宽`, await wide(p) <= 0, await wide(p));
      T(`${f} ${w}px ${n} 张：主角唯一`, (await p.$$('#aoWall .aow-hero')).length === (n ? 1 : 0) && (await p.$$('#aoWall .aow-t')).length === Math.max(0, n - 1));
      if (!n) T(f + ' 空态有话说', /第一张，等你/.test(await p.innerText('#aoWall')));
      if (SHOT) await p.screenshot({ path: `${SHOT}/${f}-${w}-${n}.png` });
      await p.context().close();
    }

    p = await open([post(1, { body: '<img src=x onerror=window.__x=1>' }), post(2), post(3)]);
    T(f + ' 文字转义不执行', /<img/.test(await p.innerText('#aoWall')) && !(await p.evaluate(() => window.__x)));
    await p.evaluate(() => aowPoll()); p.list = [post(0), ...p.list]; p.ver = 2;
    await p.evaluate(() => { aowPoll() }); await p.settle(600);
    T(f + ' 新照片只出胶囊，不插队', /1 张新的/.test(await p.innerText('#aowPill').catch(() => '')) && (await p.$$('#aoWall .aow-t')).length === 2);
    await p.click('#aowPill'); await p.settle(300);
    T(f + ' 点胶囊才插进来', !(await p.$('#aowPill')) && (await p.$$('#aoWall .aow-t')).length === 3);
    await p.evaluate(() => { document.getElementById('aoPage').scrollTop = 200; window.__y = document.getElementById('aoPage').scrollTop });
    p.list = [post(31), ...p.list]; p.ver = 3; await p.evaluate(() => aowPoll()); await p.settle(400);
    T(f + ' 新照片到了，正在看的位置不动', await p.evaluate(() => document.getElementById('aoPage').scrollTop === window.__y));
    const left = await p.evaluate(() => { AOW.posts = [{ id: 'x', publish_at: new Date().toISOString(), photos: [] }]; AOW.uid = 'someone-else'; aoDraw(); return AOW.posts.length });
    T(f + ' 换账号后墙的缓存清掉重拉', left === 0, left); await p.settle(500);
    const stay = await p.evaluate(async () => { AOW.posts = [{ id: 'y', publish_at: new Date().toISOString(), photos: [] }]; AOW.uid = 'someone-else'; aowTick(1); await new Promise(r => setTimeout(r, 300)); return AOW.posts.some(x => x.id === 'y') });
    T(f + ' 停在墙页换账号：定时器里也清掉', !stay); await p.settle(500);
    await p.click('#aoWall .aow-hero'); await p.settle(400);
    T(f + ' 大图打开、地址带帖子号', !!(await p.$('#aowOv')) && /#\/ao\/i\//.test(p.url()), p.url());
    if (SHOT) await p.screenshot({ path: `${SHOT}/${f}-view.png` });
    const src = () => p.$eval('#aowOv .aow-stage img', e => e.src), s0 = await src();
    await p.evaluate(() => { const d = document.createElement('div'); d.className = 'ao-sheet'; d.hidden = true; document.body.append(d) });   // 弹层关掉后内容还留在 #sheet 里
    await p.keyboard.press('ArrowRight'); await p.settle(200);
    T(f + ' 方向键换下一张', await src() !== s0);
    await p.keyboard.press('Escape'); await p.settle(400);
    T(f + ' Esc 关掉、回到墙', !(await p.$('#aowOv')) && await p.isVisible('#aoWall'), p.url());
    await p.click('#aoWall [data-ao="aowplay"]:visible'); await p.settle(400);
    T(f + ' 放映有暂停', /#\/ao\/(play|screen)/.test(p.url()) && !!(await p.$('#aowOv')), p.url());
    await p.click('#aowOv [data-aow="x"]'); await p.settle(400);

    await p.evaluate(() => aowOpen('#/ao/i/' + AOW.posts[0].id)); await p.settle(300);
    await p.evaluate(() => aowPoll());   // 换账号用例清过版本号，先记一次再改版本
    p.list = []; p.ver = 9; await p.evaluate(() => aowPoll()); await p.settle(600);
    T(f + ' 正在看的照片被撤下：大图关掉', !(await p.$('#aowOv')));
    await p.context().close();

    p = await open(MANY.slice(0, 3), 0, { url: true });   // 和真机清单一样只靠预览地址 ?aowall=1 打开开关
    const id = MANY[1].id;
    await p.goto('https://nanbanqiu.test/?aowall=1#/ao/i/' + id); await p.reload(); await p.settle(1500);
    T(f + ' 直接打开大图链接（预览地址 ?aowall=1）', !!(await p.$('#aowOv')), p.url());
    await p.context().close();

    p = await open(MANY.slice(0, 3), 0, { url: true });   // 和真机清单一样从预览地址 ?aowall=1 进来发照片
    await p.evaluate(() => { ME = { id: 'u1' } });
    await p.click('#aoWall [data-ao="aowcam"]:visible'); await p.settle(300);
    T(f + ' 发布弹层：没照片不能发', await p.$eval('.aow-form [data-aof="pub"]', e => e.disabled));
    if (f === 'Web') T(f + ' 发布弹层四边留白', await p.$eval('.aow-form h3', e => e.getBoundingClientRect().left - e.closest('.modal').getBoundingClientRect().left >= 16));
    await p.fill('#aowText', '排队中');
    await p.evaluate(() => { AOWF.items.push({ id: '1', st: 'ok', url: 'https://img.test/1', name: 'n1', w: 800, h: 1000 }); aowFormDraw(); aoApi = async (m, u, body) => { window.__sent = body; return { ok: false } } });
    await p.click('.aow-form [data-aof="pub"]'); await p.settle(300);
    const sent = await p.evaluate(() => window.__sent);
    T(f + ' 发布带墙标记和图键，不带坐标', sent && sent.wall === true && sent.photos[0].key === 'sb/u1/n1.jpg' && !('lat' in sent), sent);
    T(f + ' 发不出去：字和图都留着', (await p.inputValue('#aowText')) === '排队中' && !!(await p.$('.aow-picks img')) && /重试/.test(await p.innerText('.aow-form')));
    if (SHOT) await p.screenshot({ path: `${SHOT}/${f}-pub.png` });
    await p.evaluate(() => aowFormClose()); await p.settle(300);   // 误触背景关掉（UI.sheetBack 走的就是这条）
    await p.click('#aoWall [data-ao="aowcam"]:visible'); await p.settle(300);
    T(f + ' 草稿：误关后再点相机，字、图都还在', (await p.inputValue('#aowText')) === '排队中' && (await p.$$('.aow-picks img')).length === 1);
    await p.click('.aow-form [data-aof="x"]'); await p.settle(200);
    await p.click('#aoWall [data-ao="aowcam"]:visible'); await p.settle(300);
    T(f + ' 草稿：点「取消」就清掉', (await p.inputValue('#aowText')) === '' && !(await p.$('.aow-picks img')));
    await p.evaluate(() => { AOWF.text = '换账号前'; aowFormClose(); ME = { id: 'u2' } }); await p.settle(200);
    await p.click('#aoWall [data-ao="aowcam"]:visible'); await p.settle(300);
    T(f + ' 草稿：换了账号不带出上一个人的草稿', (await p.inputValue('#aowText')) === '');
    await p.click('.aow-form [data-aof="x"]'); await p.settle(200);
    await p.route('**/api/watch/posts/' + p.list[0].id, r => r.fulfill(json({ post: { ...p.list[0], replies_open: true }, replies: [], profiles: PROFILES })));
    await p.evaluate(id => { location.hash = '#/ao/t/' + id }, p.list[0].id); await p.settle(600);
    T(f + ' 看球帖详情（回复通知落点）带照片', (await p.$$('#aoView .aow-ph img')).length === 1);
    await p.context().close();
    // 大屏在公开场合播：审核中（打码）的照片跳过，哪怕是自己的；全是审核中就不开
    { const held = post(1, { mine: true, photos: [{ t: 'https://img.test/1', url: 'https://img.test/1', w: 800, h: 1000, state: 'blurred' }] });
      p = await open([held, post(2), post(3)]);
      const shown = () => p.$eval('#aowOv .aow-stage img', e => e.getAttribute('src')).catch(() => null), seen = [];
      await p.evaluate(() => aowOpen('#/ao/screen')); await p.settle(500); seen.push(await shown());
      for (let k = 0; k < 3; k++) { await p.evaluate(() => aowStep(1)); await p.settle(150); seen.push(await shown()) }
      T(f + ' 大屏：轮播跳过审核中的照片', seen.every(x => x && x !== 'https://img.test/1'), seen);
      await p.evaluate(() => aowOpen('#/ao/screen')); await p.settle(300);
      const from = await shown(); await p.keyboard.press('ArrowLeft'); await p.settle(150);
      const back1 = await shown(); await p.keyboard.press('ArrowLeft'); await p.settle(150);
      T(f + ' 大屏：往回翻越过审核中的照片，不弹回原地', back1 !== from && back1 !== 'https://img.test/1' && await shown() === from, [from, back1, await shown()]);
      await p.context().close();
      p = await open([held]);
      await p.evaluate(() => aowOpen('#/ao/screen')); await p.settle(500);
      T(f + ' 大屏：全是审核中的照片就不开', !(await p.$('#aowOv')), p.url());
      await p.evaluate(() => aowOpen('#/ao/play')); await p.settle(500);
      T(f + ' 手机放映（只自己看）：自己审核中的照片照常显示', !!(await p.$('#aowOv')));
      await p.context().close(); }

    p = await open([], 0, { status: 403 });
    T(f + ' 服务端关着：说明白、赛程照常', /暂时关闭/.test(await p.innerText('#aoWall')));
    await p.context().close();
  }
  // 发现页看球大入口的现场小图（只有手机端有入口卡）：赛期、开关开、今天有照片 → 最新 3 张，打码的不上；开关关 / 读失败 → 什么都不加
  {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_PWA.html')), NOW = new Date('2027-01-20T14:00:00+11:00').getTime();
    const home = async (wall, o = {}) => {
      const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
      await ctx.addInitScript(([t, w]) => { const D = Date.now; const d0 = D(); Date.now = () => t + (D() - d0); localStorage.setItem('nbq_ff_ao', '1'); if (w) localStorage.setItem('nbq_ff_ao_wall', '1') }, [NOW, wall]);
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push('entry ' + x.message)); p.walls = 0;
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
      await p.route('https://img.test/**', r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg(COL[0]) }));
      const list = [post(1, { photos: [{ t: 'https://img.test/1', w: 800, h: 1000, state: 'blurred' }] }), post(2), post(3), post(4), post(5)];
      await p.route('**/api/watch/wall**', r => { p.walls++; return r.request().url().includes('/head') ? r.fulfill(json({ v: '1', today: 5 }, o.status)) : r.fulfill(json({ posts: list, next: null, profiles: PROFILES }, o.status)) });
      await p.goto('https://nanbanqiu.test/'); await p.settle(1500); return p };
    let p = await home(true);
    const th = await p.$$eval('.ao-entry .ao-th img', l => l.map(e => e.getAttribute('src')));
    T('发现页入口：赛期有照片 → 3 张小图、跳过打码的', th.length === 3 && !th.includes('https://img.test/1'), th);
    T('发现页入口：写明今天张数', /现场今天 5 张/.test(await p.innerText('.ao-entry')));
    T('发现页入口：小图不撑宽', await p.$eval('.ao-entry', e => e.scrollWidth <= e.clientWidth + 1));
    if (SHOT) await p.screenshot({ path: `${SHOT}/entry-thumbs.png`, clip: { x: 0, y: 0, width: 375, height: 260 } });
    await p.context().close();
    p = await home(false);
    T('发现页入口：开关关 → 不加小图、不读墙', !(await p.$('.ao-entry .ao-th')) && p.walls === 0, p.walls);
    await p.context().close();
    p = await home(true, { status: 403 });
    T('发现页入口：服务端关着 → 不加小图、入口照常', !(await p.$('.ao-entry .ao-th')) && !!(await p.$('.ao-entry')));
    await p.context().close();
  }
  T('页面没有脚本错误', !errs.length, errs.slice(0, 3));
  await b.close();
  console.log(`ao_wall: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
