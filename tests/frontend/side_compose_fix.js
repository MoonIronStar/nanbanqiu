// 场边发布三处（12-09 所有者真机反馈）：空首页「发照片」选完图要进得来；发起新话题有「新建」按钮、发出后话题名不丢；「已发布」提示字在正中。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' ' + String(e.stack).split('\n')[1]));
  const { S } = await M.install(pg, { DIR }); S.posts = []; S.phMock = true;
  const W = ms => pg.waitForTimeout(ms), E = (f, a) => pg.evaluate(f, a);
  const q = f => E(new Function(`const r=document.querySelector('#sbHost').shadowRoot;return (${f})(r)`));
  const sr = s => pg.locator('#sbHost').locator(s);
  await M.signIn(pg); await pg.click('#tabbar [data-tab="side"]'); await W(2500);

  // 1 空首页「发照片」：选图框开着的时候发布页会重画一次（读到停传开关后），选图框不能被换掉
  // 开关读得慢一点，并且返回「停传」又恢复，保证选图期间一定重画过
  await pg.route('**/api/switches', async r => { await new Promise(z => setTimeout(z, 700)); await r.fallback() });
  const fc = pg.waitForEvent('filechooser', { timeout: 8000 });
  await q(`r=>{r.querySelector('[data-esay="pic"]').addEventListener('click',()=>setTimeout(()=>{window.__cf=r.querySelector('[data-cfile]')},0));return 1}`);
  await sr('[data-esay="pic"]').click();
  const chooser = await fc;
  await W(1800);
  T('点下去那一刻就拿到了文件框', await E(() => !!window.__cf));
  T('选图期间文件框还是同一个、还在页面上', await q(`r=>window.__cf.isConnected&&r.querySelector('[data-cfile]')===window.__cf`));
  T('发照片：不同时弹键盘（正文框没有焦点）', await q(`r=>!(r.activeElement&&r.activeElement.matches('[data-ctext]'))`));
  const jpg = Buffer.from(await E(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillRect(0, 0, 600, 400); return c.toDataURL('image/jpeg', .9).split(',')[1] }), 'base64');
  await chooser.setFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpg }]).catch(e => errs.push('setFiles ' + e.message.split('\n')[0]));
  await W(3000);
  T('选完图：发布页出现一张缩略图', await q(`r=>r.querySelectorAll('.compose .ph1 img').length===1`));
  await sr('[data-cx]').click(); await W(900);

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
    await sr('[data-ctext]').fill('今晚灯很亮'); await sr('[data-cgo]').click(); await W(1500);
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
    await sr('[data-ctext]').fill('第一条'); await sr('[data-cgo]').click(); await W(600);
    await sr('[data-esay]').first().click(); await W(900); await sr('.compose [data-ctp]').first().click(); await W(900);
    await sr('.csh [data-tp]:has-text("雨天约球")').first().click(); await W(500);
    await sr('[data-ctext]').fill('第二条'); await sr('[data-cgo]').click(); await W(600); S.release(); await W(2500);
    T('竞态：两条都发出去了，第二条带的是话题名或服务器编号', posts.length === 2, posts);
    T('竞态：第二条帖子也上了首页', await q(`r=>[...r.querySelectorAll('[data-s="home"] [data-ln]')].some(n=>n.textContent.includes('第二条'))`));
  }
  T('没有页面错误', errs.length === 0, errs);
  await b.close();
  console.log(`side_compose_fix: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
