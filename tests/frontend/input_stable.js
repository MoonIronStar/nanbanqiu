// 点输入框时页面不许「抖」：先往下再往上、迟到的一大跳（12-01 所有者真机：发布球局里搜索球场点一下输入框，页面先下后上乱一下）。
// input_visible 只断言「最终」看得见，不看过程；这里逐帧录输入框相对可视区的位置，断言过程：
//   ① 位置没有方向折返（先上后下 / 先下后上，容差 3px）② 键盘动画结束（约 400ms）后不再有大于 12px 的单帧位移（原来 450ms 的 scrollIntoView 是最后一跳）③ 最终整个输入框在可视区内。
// 模拟（Chromium 没有 iOS 键盘）：注入假的 visualViewport —— 聚焦 40ms 后键盘用 280ms 升起（高度逐帧缩小），iOS 随之把可视区平移 offsetTop 让输入框露出；页面里跑的是真实代码（0285-视口 / 弹层 CSS）。
// 只证明代码侧的时序和重排；iOS 自己的滚动只有真机能验（见 .claude/skills/frontend-state-ui-consistency/弹层键盘分享.md 第九节）。
// 新增弹层输入框：把打开方式加到 FLOWS。
const { chromium } = require('playwright'); const { pinOldProfile } = require('../lib/np_profile.js');
const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const KB = 336, VH = 844;
const FLOWS = [
  ['发布球局 · 搜索球场 ngQ', `openCreate(); setTimeout(()=>{const b=document.querySelector('[data-ng="more"]'); b&&b.click()},50)`, '#ngQ'],
  ['约 TA · 搜索球场 ivQ', `newInvite('han'); document.querySelector('[data-iv="more"]').click()`, '#ivQ'],
  ['发布球局 · 备注 ngNote', `openCreate()`, '#ngNote'],
  ['约 TA · 说一句 ivNote', `newInvite('han')`, '#ivNote'],
  ['申请加入 applyMsg', `openApply(GAMES.find(g=>g.host_id!==ME.id&&g.status!=='cancelled').id)`, '#applyMsg'],
  ['举报 repNote', `repOpen('user','han','card')`, '#repNote'],
  ['位置搜索 sbQ', `openSuburbPicker()`, '#sbQ'],
  ['我的 Club clQ', `openClubs()`, '#clQ'],
  ['邮件提醒 emSet', `emSettings()`, '#emSet'],
  ['婉拒申请 snNote', `SOFT_OPEN(softNoHTML(GAMES.find(g=>g.host_id===ME.id)?GAMES.find(g=>g.host_id===ME.id).id:GAMES[0].id,'han'))`, '#snNote'],
  ['聊天 cxIn', `openThread((typeof THREADS!=='undefined'&&THREADS[0]&&THREADS[0].id)||'t1')`, '#cxIn'],
  ['登录手机号 ph', `openAuth(null)`, '#ph'],
];
const INIT = `(()=>{const vv=new EventTarget();Object.assign(vv,{height:${VH},width:390,offsetTop:0,offsetLeft:0,scale:1,pageTop:0});
 Object.defineProperty(window,'visualViewport',{value:vv,configurable:true});
 window.__kb=(open,el)=>{const t0=performance.now(),from=vv.height,to=open?${VH - KB}:${VH};let P=0;
  if(open&&el){const d=document.querySelector('.device'),m=/translateY\\(([-\\d.]+)px\\)/.exec((d&&d.style.transform)||'');const lb=el.getBoundingClientRect().bottom-(m?parseFloat(m[1]):0);P=Math.max(0,Math.min(${KB},lb+16-(${VH - KB})))}
  const P0=vv.offsetTop,step=()=>{const k=Math.min(1,(performance.now()-t0)/280),e=1-Math.pow(1-k,3);vv.height=from+(to-from)*e;vv.offsetTop=open?P0+(P-P0)*e:P0*(1-e);vv.dispatchEvent(new Event('resize'));if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)};
 document.addEventListener('focusin',e=>{if(window.__nokb)return;const el=e.target;if(/^(INPUT|TEXTAREA)$/.test(el.tagName)&&!/^(checkbox|radio|range|file)$/.test(el.type))setTimeout(()=>window.__kb(true,el),40)},true);
})()`;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  let tested = 0, errs = [];
  for (const [name, js, sel] of FLOWS) {
    const ctx = await b.newContext({ viewport: { width: 390, height: VH }, hasTouch: true, isMobile: true }); await pinOldProfile(ctx); await ctx.addInitScript(INIT);
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(800);
    await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
    const ok = await pg.evaluate(j => { try { (0, eval)(j); return true } catch (e) { return String(e) } }, js); await pg.waitForTimeout(700);
    const has = await pg.evaluate(s => !!document.querySelector(s), sel);
    if (ok !== true || !has) { T(`${name}：能打开（找不到就是打开方式失效）`, false, ok !== true ? ok : '找不到 ' + sel); await ctx.close(); continue }
    const rows = await pg.evaluate(async s => {
      const el = document.querySelector(s), vv = window.visualViewport, rows = [], t0 = performance.now();
      const snap = () => { const r = el.getBoundingClientRect(); rows.push({ t: performance.now() - t0, y: r.top - vv.offsetTop, h: r.height, vh: vv.height }) };
      snap(); el.focus({ preventScroll: true });
      await new Promise(res => { const f = () => { snap(); if (performance.now() - t0 < 1100) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) });
      return rows }, sel);
    // ① 方向折返：把位置压成「变化序列」（忽略 ≤3px 的抖动），统计上 / 下方向反转
    let last = rows[0].y, dir = 0, rev = 0; const seq = [Math.round(last)];
    for (const r of rows) { const d = r.y - last; if (Math.abs(d) <= 3) continue; const sg = Math.sign(d); if (dir && sg !== dir) rev++; dir = sg; last = r.y; seq.push(Math.round(r.y)) }
    // ② 键盘动画结束后（t > 330ms）不许再有大位移
    let late = 0; for (let i = 1; i < rows.length; i++) if (rows[i].t > 400) late = Math.max(late, Math.abs(rows[i].y - rows[i - 1].y));
    const end = rows[rows.length - 1];
    tested++;
    T(`${name}：点输入框位置不折返（先下后上 / 先上后下）`, rev === 0, { rev, path: seq.join('→') });
    T(`${name}：键盘升起后没有迟到的单帧大跳（≤12px）`, late <= 12, { late, path: seq.join('→') });
    T(`${name}：最终整个输入框在可视区内`, end.y >= 0 && end.y + end.h <= end.vh + 1, { y: end.y, h: end.h, vh: end.vh });
    await ctx.close();
  }
  // ④ 键盘没升起（外接键盘 / 点了立刻没键盘）：预进入的 .kb 必须自己摘掉，不能卡在键盘布局
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: VH }, hasTouch: true, isMobile: true }); await pinOldProfile(ctx); await ctx.addInitScript(INIT); await ctx.addInitScript('window.__nokb=1');
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(800);
    await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
    await pg.evaluate(() => { openCreate() }); await pg.waitForTimeout(700);
    await pg.evaluate(() => document.querySelector('#ngNote').focus({ preventScroll: true })); await pg.waitForTimeout(300);
    const during = await pg.evaluate(() => document.querySelector('.device').classList.contains('kb'));
    await pg.waitForTimeout(1300);
    const after = await pg.evaluate(() => document.querySelector('.device').classList.contains('kb'));
    T('键盘没升起：聚焦后先预进入键盘布局（300ms 内）', during === true, during);
    T('键盘没升起：1.6s 后 .kb 已自动摘掉，不卡在键盘布局', after === false, after);
    await ctx.close();
  }
  // ⑤ 键盘收起后视口事件迟到 / 不来（真机：点输入框再点别处，卡片上方出现空白 = 外壳还停在键盘时的缩高 + 位移）：没有任何输入框聚焦 0.7s 后必须自己恢复
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: VH }, hasTouch: true, isMobile: true }); await pinOldProfile(ctx); await ctx.addInitScript(INIT); await ctx.addInitScript('window.__stuck=1');
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(800);
    await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
    await pg.evaluate(() => { openCreate() }); await pg.waitForTimeout(700);
    await pg.evaluate(() => document.querySelector('#ngNote').focus({ preventScroll: true })); await pg.waitForTimeout(700);
    const up = await pg.evaluate(() => { const d = document.querySelector('.device'); return { kb: d.classList.contains('kb'), vvh: d.style.getPropertyValue('--vvh') } });
    await pg.evaluate(() => { document.activeElement.blur(); window.visualViewport.dispatchEvent(new Event('resize')) });   // 键盘已升起；收起时视口高度不再回到原值、也不再有事件
    await pg.waitForTimeout(2000);
    const after = await pg.evaluate(() => { const d = document.querySelector('.device'); return { kb: d.classList.contains('kb'), vvh: d.style.getPropertyValue('--vvh'), tf: d.style.transform, top: Math.round(d.getBoundingClientRect().top), h: Math.round(d.getBoundingClientRect().height) } });
    T('键盘收起事件不来：聚焦后确实进入过键盘布局（前提）', up.kb === true, up);
    T('键盘收起事件不来：失焦 2s 后外壳恢复整屏（没有 .kb / --vvh / 位移，顶 0 高 844）', after.kb === false && !after.vvh && !after.tf && after.top === 0 && after.h === VH, after);
    await ctx.close();
  }
  // ⑧ 键盘开着点遮罩（卡片上方的空白）：只收键盘，不能同时退回上一层（真机表现为「闪跳到别的页面」）
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: VH }, hasTouch: true, isMobile: true }); await pinOldProfile(ctx); await ctx.addInitScript(INIT);
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(800);
    await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
    await pg.evaluate(() => { openCreate() }); await pg.waitForTimeout(700);
    await pg.evaluate(() => { window.__back = 0; UI.sheetBack = () => { window.__back++ }; document.querySelector('#ngNote').focus({ preventScroll: true }) }); await pg.waitForTimeout(500);
    await pg.evaluate(() => document.querySelector('#sbg').click()); await pg.waitForTimeout(300);
    const r1 = await pg.evaluate(() => ({ back: window.__back, shown: document.querySelector('#sheet').classList.contains('show'), focus: document.activeElement.id }));
    T('键盘开着点遮罩：只失焦，不退层、不关弹层', r1.back === 0 && r1.shown && r1.focus !== 'ngNote', r1);
    await pg.evaluate(() => document.querySelector('#sbg').click()); await pg.waitForTimeout(200);
    const r2 = await pg.evaluate(() => window.__back);
    T('键盘已收起再点遮罩：照常退层', r2 === 1, r2);
    await ctx.close();
  }
  // ⑥ 输入框被从页面里移除（选完球场后搜索框消失）：浏览器不触发 focusout，也没有最后一次视口事件，外壳不能卡在键盘布局
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: VH }, hasTouch: true, isMobile: true }); await pinOldProfile(ctx); await ctx.addInitScript(INIT); await ctx.addInitScript('window.__stuck=1');
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(800);
    await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
    await pg.evaluate(() => { openCreate() }); await pg.waitForTimeout(700);
    await pg.evaluate(() => document.querySelector('#ngNote').focus({ preventScroll: true })); await pg.waitForTimeout(1000);
    const up = await pg.evaluate(() => document.querySelector('.device').classList.contains('kb'));
    await pg.evaluate(() => { document.addEventListener('focusout', e => e.stopImmediatePropagation(), true); document.querySelector('#ngNote').remove() });
    await pg.waitForTimeout(2000);
    const after = await pg.evaluate(() => { const d = document.querySelector('.device'); return { kb: d.classList.contains('kb'), vvh: d.style.getPropertyValue('--vvh'), tf: d.style.transform, top: Math.round(d.getBoundingClientRect().top), h: Math.round(d.getBoundingClientRect().height), active: document.activeElement && document.activeElement.tagName } });
    T('输入框被移除：此前确实在键盘布局（前提）', up === true, up);
    T('输入框被移除且没有 focusout：2s 后外壳恢复整屏', after.kb === false && !after.vvh && !after.tf && after.top === 0 && after.h === VH, after);
    await ctx.close();
  }
  // ⑦ 收键盘：弹层要滑下去，不能一帧跳到位（真机「点别处卡片下降不丝滑」：外壳高度瞬间切换，iOS 键盘要 ~250ms 才收完，弹层底边一帧跳 240px）
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: VH }, hasTouch: true, isMobile: true }); await pinOldProfile(ctx); await ctx.addInitScript(INIT);
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(800);
    await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
    await pg.evaluate(() => { openCreate() }); await pg.waitForTimeout(700);
    await pg.evaluate(() => document.querySelector('#ngNote').focus({ preventScroll: true })); await pg.waitForTimeout(1200);
    const r = await pg.evaluate(async () => { const sh = document.getElementById('sheet'), rows = [], t0 = performance.now(); const snap = () => rows.push(sh.getBoundingClientRect().bottom); snap(); document.activeElement.blur();
      await new Promise(res => { const f = () => { snap(); if (performance.now() - t0 < 1200) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) });
      let m = 0, n = 0; for (let i = 1; i < rows.length; i++) { const d = Math.abs(rows[i] - rows[i - 1]); if (d > m) m = d; if (d > 1) n++ } return { maxStep: Math.round(m), frames: n, from: Math.round(rows[0]), to: Math.round(rows[rows.length - 1]) } });
    T('收键盘：弹层底边最大单帧位移 ≤ 120px（不是一帧跳到位）', r.maxStep <= 120, r);
    T('收键盘：弹层底边最终回到整屏底部', r.to === VH, r);
    await ctx.close();
  }
  // ⑨ 点空白收键盘（真机四轮截图：kb true typing false vvTop 157 blur 0.4s，键盘已收、外壳还停在缩高 + 下移 157px = 卡片上方 / 下方露灰底；之后清位移时底边先瞬间上跳再滑下 = 抖一下）
  //   模拟：键盘升起后把可视区平移定在 157px（iOS 为了露出输入框），失焦后视口数值停在旧值（__stuck，数值要等动画结束才更新）
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: VH }, hasTouch: true, isMobile: true }); await pinOldProfile(ctx); await ctx.addInitScript(INIT); await ctx.addInitScript('window.__stuck=1');
    const pg = await ctx.newPage();
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(800);
    await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
    await pg.evaluate(() => { openCreate() }); await pg.waitForTimeout(700);
    await pg.evaluate(() => document.querySelector('#ngNote').focus({ preventScroll: true })); await pg.waitForTimeout(900);
    await pg.evaluate(() => { const vv = window.visualViewport; vv.offsetTop = 157; vv.dispatchEvent(new Event('resize')) }); await pg.waitForTimeout(300);
    const r = await pg.evaluate(async () => { const d = document.querySelector('.device'), sh = document.getElementById('sheet'), rows = [], t0 = performance.now();
      const snap = () => rows.push({ t: performance.now() - t0, top: d.getBoundingClientRect().top, b: sh.getBoundingClientRect().bottom }); snap();
      const pre = { top: Math.round(d.getBoundingClientRect().top), tf: d.style.transform }; document.activeElement.blur();
      await new Promise(res => { const f = () => { snap(); if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) });
      let up = 0; for (let i = 1; i < rows.length; i++) up = Math.max(up, rows[i - 1].b - rows[i].b);   // 底边向上跳的最大单帧
      const at = rows.filter(x => x.t >= 250)[0];
      return { pre, up: Math.round(up), topAt250: Math.round(at.top), end: Math.round(rows[rows.length - 1].top) } });
    T('点空白收键盘：前提——外壳确实停在位移状态', r.pre.top === 157, r.pre);
    T('点空白收键盘：250ms 后外壳顶边已回 0（上方不再露灰底）', r.topAt250 === 0, r);
    T('点空白收键盘：弹层底边不向上跳（≤3px/帧，不是「先上跳再下滑」）', r.up <= 3, r);
    await ctx.close();
  }
  T('检查到的输入框数量合理（防止检查失效）', tested >= 11, tested);
  T('无脚本错误', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`input_stable: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
