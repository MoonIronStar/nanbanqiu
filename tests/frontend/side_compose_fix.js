// 场边发布三处（12-09 所有者真机反馈）：空首页「发照片」选完图要进得来；发起新话题有「新建」按钮、发出后话题名不丢；「已发布」提示字在正中。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' ' + String(e.stack).split('\n')[1]));
  const { S } = await M.install(pg, { DIR }); S.posts = []; S.phMock = true;
  // 不写死等待：W = 页面安静就走（最多 ms）；要等接口 / 照片处理的地方另用 until 或等响应（#1212 B5）
  const W = ms => pg.settle(ms), E = (f, a) => pg.evaluate(f, a);
  const q = f => E(new Function(`const r=document.querySelector('#sbHost').shadowRoot;return (${f})(r)`));
  const sr = s => pg.locator('#sbHost').locator(s);
  await M.signIn(pg); await pg.click('#tabbar [data-tab="side"]'); await sr('[data-esay]').first().waitFor();

  // 等条件成立；等不到记一条红（不吞超时）
  const must = async (page, what, fn, ms) => { const ok = await page.until(fn, ms); if (!ok) T('等到：' + what, false) };
  // 1 空首页「发照片」：选图框开着时读到停传开关。开关值没变就不重画；值变了会重画，但选图框不能被换掉
  // 开关读得慢一点，保证回来时选图框已经开着
  await pg.route('**/api/switches', async r => { await new Promise(z => setTimeout(z, 700)); await r.fallback() });
  const fc = pg.waitForEvent('filechooser', { timeout: 8000 });
  await q(`r=>{r.querySelector('[data-esay="pic"]').addEventListener('click',()=>setTimeout(()=>{window.__cf=r.querySelector('[data-cfile]');window.__top=r.querySelector('.compose .cmp-top')},0));return 1}`);
  const sw = pg.waitForResponse('**/api/switches');
  await sr('[data-esay="pic"]').click();
  const chooser = await fc;
  await sw; await W(1800);
  T('点下去那一刻就拿到了文件框', await E(() => !!window.__cf));
  T('选图期间文件框还是同一个、还在页面上', await q(`r=>window.__cf.isConnected&&r.querySelector('[data-cfile]')===window.__cf`));
  T('开关值没变：选图期间发布页不重画', await q(`r=>!!window.__top&&window.__top.isConnected`));
  T('发照片：不同时弹键盘（正文框没有焦点）', await q(`r=>!(r.activeElement&&r.activeElement.matches('[data-ctext]'))`));
  const jpg = Buffer.from(await E(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillRect(0, 0, 600, 400); return c.toDataURL('image/jpeg', .9).split(',')[1] }), 'base64');
  await chooser.setFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpg }]).catch(e => errs.push('setFiles ' + e.message.split('\n')[0]));
  await must(pg, '缩略图', () => q(`r=>r.querySelectorAll('.compose .ph1 img').length===1`), 8000); await W(1500);
  T('选完图：发布页出现一张缩略图', await q(`r=>r.querySelectorAll('.compose .ph1 img').length===1`));
  await sr('[data-cx]').click(); await W(900);
  // 1b 这次开关读回「停传」：选图期间一定重画一次
  S.paused = true; const fc2 = pg.waitForEvent('filechooser', { timeout: 8000 });
  const sw2 = pg.waitForResponse('**/api/switches'); await sr('[data-esay="pic"]').click(); await fc2; await sw2; await W(1800);
  T('开关值变了：发布页确实重画过', await q(`r=>!!window.__top&&!window.__top.isConnected`));
  T('重画后文件框还是同一个、还在页面上', await q(`r=>window.__cf.isConnected&&r.querySelector('[data-cfile]')===window.__cf`));
  await sr('[data-cx]').click(); await W(900);
  S.paused = false; await sr('[data-esay]').first().click(); await W(1800); await sr('[data-cx]').click(); await W(900);   // 开关恢复，不影响后面几段

  // 2 发起新话题
  await sr('[data-esay]').first().click(); await W(900);
  await sr('.compose [data-ctp]').first().click(); await W(900);
  await sr('[data-tq]').fill('周末夜场'); await W(300);
  const hasNew = await q(`r=>!!r.querySelector('.csh [data-tnew]')`);
  T('输入新话题名：有「新建 #周末夜场」按钮', hasNew);
  if (hasNew) {
    await sr('.csh [data-tnew]').click(); await W(900);
    T('点新建：话题带到发布页', await q(`r=>r.querySelector('.compose .ctop b').textContent==='周末夜场'`));
    await pg.route('**/api/sideline/posts', async r => { if (r.request().method() !== 'POST') return r.fallback(); S.newBody = JSON.parse(r.request().postData());
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: M.U('7'), topic_id: 'u_0a1b2c3d', floor: 1, new_topic: true, publish_at: new Date(M.NOW).toISOString() }) }) });
    await sr('[data-ctext]').fill('今晚灯很亮'); await sr('[data-cgo]').click(); await must(pg, '发布请求和提示条', () => S.newBody && q(`r=>!!r.querySelector('.undo.show span')`)); await W(900);
    T('发布带 topic_title，不带本机临时编号', S.newBody && S.newBody.topic_title === '周末夜场' && !S.newBody.topic_id, S.newBody);
    T('发出后卡片上还是这个话题名（不变成「话题」）', await q(`r=>[...r.querySelectorAll('[data-s="home"] [data-ln]')].some(n=>n.textContent.includes('#周末夜场'))`), await q(`r=>r.querySelector('[data-s="home"]').textContent.slice(0,300)`));
    // 3 「已发布」居中
    const g = await q(`r=>{const u=r.querySelector('.undo.show'),s=u&&u.querySelector('span');if(!s)return null;const a=u.getBoundingClientRect(),c=s.getBoundingClientRect();return{l:c.left-a.left,rt:a.right-c.right,t:s.textContent}}`);
    T('「已发布」左右留白相等', g && g.t === '已发布' && Math.abs(g.l - g.rt) <= 1, g);
  }
  // 4 同名新话题的竞态（独立复核发现）：第一条还没回来，第二条草稿已选了同一个临时话题，响应到达时不能报错、第二条也要发得出去
  if (hasNew) {
    const posts = [];
    await pg.route('**/api/sideline/posts', async r => { if (r.request().method() !== 'POST') return r.fallback(); posts.push(JSON.parse(r.request().postData())); if (posts.length === 1) await new Promise(z => { S.release = z });
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: M.U('8' + posts.length), topic_id: 'u_0a1b2c3e', floor: posts.length, new_topic: posts.length === 1, publish_at: new Date(M.NOW).toISOString() }) }) });
    await sr('[data-esay]').first().click(); await W(900); await sr('.compose [data-ctp]').first().click(); await W(900);
    await sr('[data-tq]').fill('雨天约球'); await W(300); await sr('.csh [data-tnew]').click(); await W(900);
    let lost = 0, got = 0; pg.on('requestfailed', r => { if (r.url().includes('/api/sideline/posts')) lost++ }); pg.on('response', r => { if (r.url().includes('/api/sideline/posts') && r.request().method() === 'POST') got++ });
    await sr('[data-ctext]').fill('第一条'); await sr('[data-cgo]').click(); await must(pg, '第一条请求发出', () => posts.length === 1); await W(600);
    // 第二条从底部输入框进：首页这时已有第一条，空首页按钮不在了（以前点它会一直等到第一条超时被中止，根本没造出竞态）
    await sr('.bar .box').click({ timeout: 4000 }); await W(900); await sr('.compose [data-ctp]').first().click({ timeout: 4000 }); await W(900);
    await sr('.csh [data-tp]:has-text("雨天约球")').first().click({ timeout: 4000 }); await W(500);
    await sr('[data-ctext]').fill('第二条');
    // 第二条草稿还开着时放行第一条的响应。假动态流里没有这两条，刷新会把乐观帖冲掉（早晚看机器），所以从这里起让刷新直接失败
    S.feedDown = true; S.release(); await must(pg, '第一条响应送达', () => got === 1); await W(1500);
    T('竞态：第一条的响应是在第二条草稿开着时送达的', got === 1 && lost === 0 && posts.length === 1, { got, lost, n: posts.length });
    await sr('[data-cgo]').click(); await must(pg, '第二条上首页', () => posts.length === 2 && q(`r=>r.querySelector('[data-s="home"]').textContent.includes('第二条')`)); await W(2500);
    T('竞态：两条都发出去了，第二条带的是服务器话题编号', posts.length === 2 && posts[1].topic_id === 'u_0a1b2c3e' && !posts[1].topic_title, posts);
    T('竞态：第二条帖子也上了首页', await q(`r=>[...r.querySelectorAll('[data-s="home"] [data-ln]')].some(n=>n.textContent.includes('第二条'))`));
  }
  // 5 第一条响应落在另外两个时刻（复核 653cc3a 实测丢帖）：话题面板开着时；点第二条「发布」后的提交延迟里。每种用干净页面
  for (const when of ['panel', 'delay']) {
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p2 = await c2.newPage(), er2 = [], posts = [];
    p2.on('pageerror', e => er2.push(e.message));
    const { S: S2 } = await M.install(p2, { DIR }); S2.posts = [];
    const W2 = ms => p2.settle(ms), s2 = s => p2.locator('#sbHost').locator(s), tap = s => s2(s).first().click({ timeout: 4000 });
    const q2 = f => p2.evaluate(new Function(`const r=document.querySelector('#sbHost').shadowRoot;return (${f})(r)`));
    const sid = 'u_0a1b2c3f', first = M.U('91'); let release;
    await M.signIn(p2); await p2.click('#tabbar [data-tab="side"]'); await s2('[data-esay]').first().waitFor();
    await p2.route('**/api/sideline/posts', async r => { if (r.request().method() !== 'POST') return r.fallback(); posts.push(JSON.parse(r.request().postData())); const n = posts.length; if (n === 1) await new Promise(z => { release = z });
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: M.U('9' + n), topic_id: sid, floor: n, new_topic: n === 1, publish_at: new Date(M.NOW).toISOString() }) }) });
    const landed = async () => { S2.feedDown = true; release(); await p2.waitForFunction(id => !!document.querySelector('#sbHost').shadowRoot.querySelector(`[data-s="home"] [data-ln="${id}"]`), first, { timeout: 5000 }) };
    await tap('[data-esay]'); await W2(900); await tap('.compose [data-ctp]'); await W2(900);
    await s2('[data-tq]').fill('雾天约球'); await W2(300); await tap('.csh [data-tnew]'); await W2(900);
    await s2('[data-ctext]').fill('第一条'); await tap('[data-cgo]'); await must(p2, '第一条请求发出', () => posts.length === 1); await W2(600);
    await tap('.bar .box'); await W2(900); await tap('.compose [data-ctp]'); await W2(900);
    if (when === 'panel') {
      await landed();
      // 底栏进来时默认带什么话题随轮换提示变（看过了多久），这里只要求「还没选这个新话题」
      T('面板时序：响应到达时话题面板开着、第二条还没选话题', await q2(`r=>!!r.querySelector('.csh [data-tp]')&&r.querySelector('.compose .ctop b').textContent!=='雾天约球'`));
      await tap('.csh [data-tp]:has-text("雾天约球")'); await W2(700);
      T('面板时序：点旧行后话题名在发布页上', await q2(`r=>r.querySelector('.compose .ctop b').textContent==='雾天约球'`), er2);
      await s2('[data-ctext]').fill('第二条'); await tap('[data-cgo]'); await must(p2, '第二条请求发出', () => posts.length === 2); await W2(1500);
    } else {
      await tap('.csh [data-tp]:has-text("雾天约球")'); await W2(700);
      await s2('[data-ctext]').fill('第二条');
      await p2.evaluate(() => { const st = window.setTimeout; window.__held = []; window.setTimeout = function (f, ms, ...a) { if (window.__hold && (ms === 420 || ms === 480)) { window.__held.push(() => f(...a)); return 0 } return st.call(window, f, ms, ...a) }; window.__hold = true });
      await tap('[data-cgo]'); await p2.evaluate(() => { window.__hold = false });
      await landed();
      T('延迟时序：响应到达时第二条的两个延迟回调都还没跑', await p2.evaluate(() => window.__held.length === 2) && posts.length === 1 && await q2(`r=>!r.querySelector('[data-s="home"]').textContent.includes('第二条')`));
      await p2.evaluate(() => window.__held.forEach(f => { try { f() } catch (e) { setTimeout(() => { throw e }) } })); await must(p2, '第二条请求发出', () => posts.length === 2); await W2(1500);
    }
    const n = when === 'panel' ? '面板时序' : '延迟时序';
    T(n + '：第二条发出去了，带服务器话题编号', posts.length === 2 && posts[1].topic_id === sid && !posts[1].topic_title, posts);
    T(n + '：第二条在首页且带话题名', await q2(`r=>[...r.querySelectorAll('[data-s="home"] [data-ln]')].some(x=>x.textContent.includes('第二条')&&x.textContent.includes('#雾天约球'))`));
    // 换号之后新开一份草稿：列表和搜索里同名话题都只有服务器那一个
    await tap('.bar .box'); await W2(900); await tap('.compose [data-ctp]'); await W2(900);
    const rows = () => q2(`r=>[...r.querySelectorAll('.csh [data-tp] b')].filter(b=>b.textContent==='雾天约球').length`);
    T(n + '：话题面板同名只有一行', await rows() === 1, await rows());
    // 服务器话题不带发起人名字：那一行不能写成「由  发起」（#1212 另议项）
    const by = await q2(`r=>[...r.querySelectorAll('.csh [data-tp]')].find(x=>x.querySelector('b').textContent==='雾天约球').querySelector('small').textContent`);
    T(n + '：话题行没有发起人名字时写「大家发起」', /大家发起 · \d+ 人发过/.test(by) && !/由\s+发起/.test(by), by);
    await s2('[data-tq]').fill('雾天约球'); await W2(300);
    T(n + '：搜同名只有一行、不再给「新建」', await rows() === 1 && await q2(`r=>!r.querySelector('.csh [data-tnew]')`), await rows());
    T(n + '：没有页面错误', er2.length === 0, er2);
    await c2.close();
  }
  T('没有页面错误', errs.length === 0, errs);
  await b.close();
  console.log(`side_compose_fix: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
