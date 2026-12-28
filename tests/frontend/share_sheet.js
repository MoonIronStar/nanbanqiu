// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 统一分享浮层 NbqShare（src/shared/script/0465-分享浮层.js）：球员卡、徽章共用的「微信 / 小红书」标签浮层。
//   背景（11-24）：切标签整块重建 + 埋点层又重新 html2canvas，手机上切一次几秒到十几秒。这里钉住新组件的约定，防止回退：
//   ① 外壳只建一次：切标签后根节点、各个预览面板还是同一个 DOM 节点；切换在一帧内完成（不依赖生图）
//   ② 每个渠道只生图一次（二维码带渠道，各渠道各一张），来回切不重复生；任何时刻最多一个生图在跑（排队）
//   ③ 图没好：主按钮「生成中…」且不可点、预览是骨架；图好了：按钮放开、预览是 <img>（生成好的那张）
//   ④ 浮层关了，排队中还没开始的任务不再开始；生成失败给「重试」，重试会再生一次；超过 8 秒按钮放开走退路，图稍后补上
//   ⑤ 小红书分享图不含二维码；朋友圈保留渠道二维码。球员卡小红书版只生成竖版正面。
//   ⑥ 键盘：标签上左右键切换；标签有 role=tab / aria-selected；对外只通过 `nbqshare` 事件报状态（埋点听它）
//   ⑦ 徽章同一套：两个渠道各生成一次（bdgPoster2），预览是图，文案 / 提示随渠道变
//   ⑧ 生图要等浮层滑入动画走完才开始（动画中生图会占住主线程，浮层停在半路）
//   手机、电脑两端都跑；html2canvas 用假的（可控耗时、可数调用），所以只测组件的行为，不测画得好不好看（那是 shot_fallback / 截图）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const fakeQR = () => { window.QRCode = Object.assign(function () { this._oQRCode = { getModuleCount: () => 25, isDark: (y, x) => (x + y) % 2 === 0 } }, { CorrectLevel: { M: 0 } }) };   // 假二维码库：少一个库就不出图（0455，见 lib_lazy）
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = W ? '电脑端' : '手机端';
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(600); await pg.evaluate(fakeQR);
    // 假 html2canvas：记录调用（时间、目标里二维码的链接）、同时在跑的个数；耗时 window.__ms，失败次数 window.__failN
    await pg.evaluate(() => {
      window.__h2c = { calls: [], inflight: 0, max: 0 }; window.__ms = 250; window.__failN = 0;
      window.html2canvas = (el, o) => { const h = window.__h2c, q=el.querySelector('[data-qr]'),r=el.getBoundingClientRect(); h.calls.push({ t: performance.now(), top: (document.getElementById('nbqs') || { getBoundingClientRect: () => ({ top: -1 }) }).getBoundingClientRect().top, qr: q&&q.dataset.qr||'',scale:o.scale,w:r.width,h:r.height,shot:el.classList.contains('shot')?{w:r.width,h:r.height,fronts:el.querySelectorAll('.fw').length,backs:el.querySelectorAll('.bw').length,qrs:el.querySelectorAll('[data-qr]').length}:null }); h.inflight++; h.max = Math.max(h.max, h.inflight);
        return new Promise((ok, no) => setTimeout(() => { h.inflight--; if (window.__failN > 0) { window.__failN--; return no(new Error('boom')) }
          const c = document.createElement('canvas'); c.width = Math.ceil(r.width * o.scale); c.height = Math.ceil(r.height * o.scale); c.getContext('2d').fillRect(0, 0, c.width, c.height); ok(c) }, window.__ms)) };
      window.__ev = []; document.addEventListener('nbqshare', e => window.__ev.push(e.detail.type + ':' + (e.detail.ch || '')));
      ME = USERS.han; navigator.canShare = () => false;
    });
    const st = () => pg.evaluate(() => NbqShare.current());
    const ready = k => pg.until(async () => (await st()).a[k].st === 'ok', 8000);

    // ① ③ 打开：外壳、按钮状态、骨架
    await pg.evaluate(() => { window.__ms = 600; saveCard('han') }); await pg.settle(200);
    const o = await pg.evaluate(() => { const r = document.getElementById('nbqs'); return { tabs: [...r.querySelectorAll('[role="tab"]')].map(x => x.textContent + ':' + x.getAttribute('aria-selected')), panes: [...r.querySelectorAll('.nbqs-pane')].map(p => p.dataset.ch + (p.hidden ? ':hidden' : ':shown')),
      go: (({ disabled, textContent }) => ({ disabled, textContent }))(r.querySelector('[data-nbqs="go"]')), sk: !!r.querySelector('.nbqs-pane:not([hidden]) .nbqs-sk'), img: !!r.querySelector('.nbqs-pane:not([hidden]) img.sc-img, .nbqs-pane:not([hidden]) .nbqs-m img'),
      save: r.querySelector('[data-nbqs="sub"][data-k="save"]').disabled, link: r.querySelector('[data-nbqs="sub"][data-k="link"]').disabled, heavy: !!r.querySelector('.shot,.pc-grain') } });
    // ⑧ 生图（占主线程）要等浮层滑入动画走完才开始：开始时浮层的位置 = 最终位置（11-25 真机：动画中生图，浮层停在半路、等生完才弹出）
    await ready('moments'); const mv = await pg.evaluate(() => ({ t: __h2c.calls[0].top, f: document.getElementById('nbqs').getBoundingClientRect().top }));
    T(`${tag} 生图在浮层滑入到位之后才开始`, Math.abs(mv.t - mv.f) < 1.5, mv);
    T(`${tag} 打开：两个标签（微信选中）、两个面板（小红书隐藏）`, JSON.stringify(o.tabs) === '["微信:true","小红书:false"]' && JSON.stringify(o.panes) === '["moments:shown","xhs:hidden"]', o);
    T(`${tag} 没生好：主按钮「生成中…」且不可点，保存图片不可点、复制链接可点，预览是骨架`, o.go.disabled && /生成中/.test(o.go.textContent) && o.save && !o.link && o.sk && !o.img, o);
    T(`${tag} 预览里没有活的球员卡（整张卡 + SVG 滤镜重画就是卡顿的来源）`, !o.heavy, o);
    T(`${tag} 图生好后：按钮放开、预览是 <img>（生成好的那张）、保存图片可点`, await ready('moments') && await pg.evaluate(() => { const r = document.getElementById('nbqs'), g = r.querySelector('[data-nbqs="go"]'); return !g.disabled && /分享到微信/.test(g.textContent) && !!r.querySelector('.nbqs-pane:not([hidden]) .nbqs-m img[src^="blob:"]') && !r.querySelector('[data-nbqs="sub"][data-k="save"]').disabled }));

    // 当前这张好了之后，另一个渠道在后台自己生好：切过去直接是图，没有骨架闪一下
    if (!(await pg.until(async () => (await st()).a.xhs.st === 'ok', 8000))) throw new Error('等小红书图生成好超时（R003）');
    T(`${tag} 另一个渠道后台预生成：没点之前就好了`, (await st()).a.xhs.st === 'ok');
    // ① ② ⑤ 切到小红书：节点不变、立刻切换、触发一次生成、二维码带 xhs
    const mark = await pg.evaluate(() => { const r = document.getElementById('nbqs'); r.__m = 1; r.querySelectorAll('.nbqs-pane').forEach(p => p.__m = 1); return window.__h2c.calls.length });
    const tSw = await pg.evaluate(async () => { const t = performance.now(); document.querySelector('[data-nbqs="to"][data-v="xhs"]').click(); await new Promise(r => requestAnimationFrame(() => r())); return performance.now() - t });
    const sw = await pg.evaluate(() => { const r = document.getElementById('nbqs'); return { same: r.__m === 1 && [...r.querySelectorAll('.nbqs-pane')].every(p => p.__m === 1), tabs: [...r.querySelectorAll('[role="tab"]')].map(x => x.getAttribute('aria-selected')).join(), panes: [...r.querySelectorAll('.nbqs-pane')].map(p => p.hidden ? 'h' : 's').join(), go: r.querySelector('[data-nbqs="go"]').textContent, dataCh: r.dataset.ch } });
    T(`${tag} 切标签：根节点和面板还是同一批 DOM（没有整块重建），标签 / 面板 / 状态跟着换`, sw.same && sw.tabs === 'false,true' && sw.panes === 'h,s' && sw.dataCh === 'xhs', sw);
    T(`${tag} 切标签在一帧内完成（不等生图，< 120ms）`, tSw < 120, tSw);
    T(`${tag} 切过去立刻是图，没有骨架`, await pg.evaluate(() => !!document.querySelector('.nbqs-pane:not([hidden]) .nbqs-m img') && !document.querySelector('.nbqs-pane:not([hidden]) .nbqs-sk')));
    const heights = () => pg.evaluate(async () => { const out = []; for (const k of ['moments', 'xhs', 'moments']) { document.querySelector('[data-nbqs="to"][data-v="' + k + '"]').click(); await new Promise(r => requestAnimationFrame(() => r())); out.push(document.querySelector('#nbqs').offsetHeight) } return out });
    { const hh = await heights(); T(`${tag} 球员卡：切标签浮层高度不变`, hh[0] === hh[1] && hh[1] === hh[2], hh); await pg.evaluate(() => document.querySelector('[data-nbqs="to"][data-v="xhs"]').click()) }
    T(`${tag} 切过去按钮就是「发到小红书」，不再多生一次图（后台已生好）`, /发到小红书/.test(sw.go) && (await pg.evaluate(() => window.__h2c.calls.length)) === mark, [sw.go, mark]);
    const shots = await pg.evaluate(() => window.__h2c.calls.map(c => c.shot).filter(Boolean));
    T(`${tag} 球员卡小红书图只有正面、无二维码，输出竖版比例`, shots.length >= 2 && shots[0].fronts === 1 && shots[0].backs === 1 && shots[0].qrs === 1 && Math.abs(shots[1].w/shots[1].h-.75)<.01 && shots[1].fronts === 1 && shots[1].backs === 0 && shots[1].qrs === 0, shots);
    const previewRatio = await pg.evaluate(() => {const r=document.querySelector('.nbqs-pane[data-ch="xhs"] .nbqs-m').getBoundingClientRect();return r.width/r.height});
    T(`${tag} 小红书球员卡预览使用与导出相同的竖版比例`,Math.abs(previewRatio-.75)<.01,previewRatio);
    const cardText = await pg.evaluate(() => scText('han','xhs'));
    T(`${tag} 球员卡小红书文案不含二维码、扫码引导或外链`, !/(二维码|扫码|https?:\/\/|www\.|nanbanqiu\.app)/i.test(cardText.title+cardText.body), cardText);
    // 来回切：不再生图
    const n0 = await pg.evaluate(() => window.__h2c.calls.length);
    await pg.evaluate(async () => { for (let i = 0; i < 3; i++) { document.querySelector('[data-nbqs="to"][data-v="moments"]').click(); await new Promise(r => requestAnimationFrame(() => r())); document.querySelector('[data-nbqs="to"][data-v="xhs"]').click(); await new Promise(r => requestAnimationFrame(() => r())) } });
    await pg.settle(400);
    T(`${tag} 来回切 6 次：不再生图，按钮立即可用`, (await pg.evaluate(() => window.__h2c.calls.length)) === n0 && await pg.evaluate(() => !document.querySelector('[data-nbqs="go"]').disabled), n0);
    T(`${tag} 任何时刻最多一个生图在跑（排队）`, (await pg.evaluate(() => window.__h2c.max)) === 1);

    // ⑥ 键盘 + 事件
    await pg.evaluate(() => document.querySelector('[data-nbqs="to"][aria-selected="true"]').focus()); await pg.keyboard.press('ArrowLeft'); await pg.settle(100);
    T(`${tag} 标签上按左键切到前一个（微信），焦点跟过去`, await pg.evaluate(() => NbqShare.current().ch === 'moments' && document.activeElement.dataset.v === 'moments'));
    const ev = await pg.evaluate(() => window.__ev.join(' '));
    T(`${tag} 对外只报 nbqshare 事件：open / render / select 都有`, /open:moments/.test(ev) && /render:moments/.test(ev) && /select:xhs/.test(ev) && /render:xhs/.test(ev), ev);

    // 主按钮：没有系统分享时 = 复制文案 + 保存图片退路，不抛错
    await pg.evaluate(() => { window.__imgSave = 0; imgSave = () => { window.__imgSave++ }; document.querySelector('[data-nbqs="go"]').click() }); await pg.settle(200);
    T(`${tag} 主按钮（没有系统分享）：走保存图片 + 提示，不抛错`, await pg.evaluate(() => window.__imgSave === 1 && /文案已复制/.test((document.querySelector('.toast,#toast') || {}).textContent || '')) && errs.length === 0, errs);

    // ④ 生成失败 → 重试；关掉浮层后排队的不再开始
    await pg.evaluate(() => { window.__failN = 3; window.__ms = 100; saveCard('jason') }); if (!(await pg.until(async () => (await st()).a.moments.st === 'fail', 4000))) throw new Error('等朋友圈图进入失败态超时（R003）');
    const fl = await pg.evaluate(() => ({ retry: !!document.querySelector('.nbqs-pane:not([hidden]) [data-nbqs="retry"]'), go: document.querySelector('[data-nbqs="go"]').disabled }));
    T(`${tag} 生成失败：预览处给「重试」，主按钮放开（走退路）`, fl.retry && !fl.go, fl);
    const nf = await pg.evaluate(() => window.__h2c.calls.length);
    await pg.evaluate(() => document.querySelector('[data-nbqs="retry"]').click());
    T(`${tag} 点重试：再生一次并成功`, await ready('moments') && (await pg.evaluate(() => window.__h2c.calls.length)) > nf);
    await pg.evaluate(() => { window.__ms = 700; saveCard('han') }); await pg.settle(100);
    await pg.evaluate(() => { document.querySelector('[data-nbqs="to"][data-v="xhs"]').click(); typeof closeSheet === 'function' ? closeSheet() : closeModal() });
    const nc = await pg.evaluate(() => window.__h2c.calls.length); await pg.waitForTimeout(2500);
    T(`${tag} 点了小红书又立刻关掉浮层：排队中的小红书那张不再开始（只剩已经在跑的那一张）`, (await pg.evaluate(() => window.__h2c.calls.length)) <= nc + 1 && (await pg.evaluate(() => window.__h2c.max)) === 1, nc);

    // ⑦ 徽章
    const code = await pg.evaluate(() => { ME = USERS.han; const b = stats('han').badges.find(x => x.got); window.__pc = 0; window.__qrTexts=[]; const oldQR=qrImage; qrImage=function(u){window.__qrTexts.push(u);return oldQR(u)}; const o = bdgPoster2; bdgPoster2 = function () { window.__pc++; return o.apply(this, arguments) }; return b && b.code });
    if (code) {
      await pg.evaluate(c => { bdgShare('han', c) }, code); if (!(await pg.until(async () => (await st()).a.moments.st === 'ok', 8000))) throw new Error('等朋友圈图生成好超时（R003）');
      const bo = await pg.evaluate(() => { const r = document.getElementById('nbqs'); return { key: r.dataset.key, tabs: r.querySelectorAll('[role="tab"]').length, img: !!r.querySelector('.nbqs-pane:not([hidden]) .nbqs-m img[src^="blob:"]'), copy: r.querySelector('[data-nbqs="sub"][data-k="copy"] em.t').textContent, tip: r.querySelector('.sc-fine').textContent, cls: r.classList.contains('bsh') } });
      T(`${tag} 徽章：同一个组件（两个标签、预览是图、「复制文案」）`, bo.key === 'badge' && bo.tabs === 2 && bo.img && bo.copy === '复制文案' && bo.cls, bo);
      { const hh = await heights(); T(`${tag} 徽章：切标签浮层高度不变`, hh[0] === hh[1] && hh[1] === hh[2], hh) }
      await pg.evaluate(() => document.querySelector('[data-nbqs="to"][data-v="xhs"]').click());
      const bx = await pg.evaluate(async code => { let got = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { got = t } }, configurable: true }); document.querySelector('[data-nbqs="sub"][data-k="copy"]').click(); await new Promise(r => setTimeout(r, 80)); const t = bshText('han', code, 'xhs'); return { ch: NbqShare.current().ch, ok: got === t.title + '\n\n' + t.body, got } }, code);
      T(`${tag} 徽章切小红书：「复制文案」复制的是小红书的标题 + 正文`, bx.ch === 'xhs' && bx.ok, bx);
      if (!(await pg.until(async () => (await st()).a.xhs.st === 'ok', 8000))) throw new Error('等小红书图生成好超时（R003）'); await pg.evaluate(async () => { for (let i = 0; i < 3; i++) { document.querySelector('[data-nbqs="to"][data-v="moments"]').click(); await new Promise(r => requestAnimationFrame(() => r())); document.querySelector('[data-nbqs="to"][data-v="xhs"]').click(); await new Promise(r => requestAnimationFrame(() => r())) } });
      T(`${tag} 徽章：两个渠道各生成一次，来回切不重画（bdgPoster2 共 2 次）`, (await pg.evaluate(() => window.__pc)) === 2, await pg.evaluate(() => window.__pc));
      const badge = await pg.evaluate(code => ({qr:window.__qrTexts, text:bshText('han',code,'xhs')}),code);
      T(`${tag} 徽章小红书海报和文案均无二维码、扫码引导或外链；朋友圈仍保留二维码`, badge.qr.length===1 && /moments/.test(badge.qr[0]) && !/xhs/.test(badge.qr[0]) && !/(二维码|扫码|https?:\/\/|www\.|nanbanqiu\.app)/i.test(badge.text.title+badge.text.body), badge);
    } else T(`${tag} 徽章：演示用户有已获得的徽章`, false);
    // ⑧ 球局「发到小红书」（手机端，单渠道）：同一个组件，不画标签，有返回；生图一次；点主按钮 = 复制文案 + 系统分享带图
    const gid = await pg.evaluate(() => GAMES.find(g => g.share_code).id);
    const shareLabel = await pg.evaluate(([id, web]) => {
      if (web) closeModal(); else closeSheet();
      const g = GAMES.find(x => x.id === id); g.host_id = ME.id; g.status = 'open'; g.starts_at = new Date(Date.now() + 24 * 36e5).toISOString();
      if (web) select(id); else openDetail(id);
      return document.querySelector(web ? '#colR .dp-f [data-a="share"]' : '#dAct [data-a="share"]')?.textContent.trim();
    }, [gid, W]);
    T(`${tag} 球局详情分享入口文案不预设渠道`, shareLabel === '分享球局', shareLabel);
    const ticket = await pg.evaluate(id => {const c=api.get(id),d=document.createElement('div');d.innerHTML=ogAHTML(c);return {html:d.innerHTML,text:xhsText(c),otherText:shareText(c)}},gid);
    T(`${tag} 球局小红书文案不含外链`, !/(https?:\/\/|www\.|nanbanqiu\.app|\/g\/)/i.test(ticket.text), ticket.text);
    T(`${tag} 非小红书球局文案仍保留分享链接`, /https?:\/\//i.test(ticket.otherText), ticket.otherText);
    if (!W) {
      T(`${tag} 球局小红书票面没有二维码票根，文案没有扫码引导`, !/data-qr|t-qr|t-stub|<svg[^>]*qr/i.test(ticket.html) && !/二维码|扫码/.test(ticket.text), ticket);
      const n1 = await pg.evaluate(() => window.__h2c.calls.length);
      await pg.evaluate(id => { window.__shared = null; navigator.canShare = () => true; navigator.share = d => { window.__shared = d; return Promise.resolve() }; openPoster(id) }, gid);
      T(`${tag} 球局海报：同一个组件、单渠道不画标签、有「返回」`, await pg.evaluate(() => { const r = document.getElementById('nbqs'); return r.dataset.key === 'game' && !r.querySelector('[role="tab"]') && !!r.querySelector('[data-a="share"]') }));
      T(`${tag} 球局海报：生成好后预览是图，只多生成一次`, await pg.until(async () => (await st()).a.xhs.st === 'ok', 8000) && (await pg.evaluate(() => window.__h2c.calls.length)) === n1 + 1);
      const ticketShot = await pg.evaluate(i => window.__h2c.calls[i], n1);
      T(`${tag} 球局海报导出宽度至少 1080px`, ticketShot && Math.ceil(ticketShot.w * ticketShot.scale) >= 1080, ticketShot);
      await pg.evaluate(() => { window.__xhsCopied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__xhsCopied = t } }, configurable: true }); document.querySelector('[data-nbqs="go"]').click() }); await pg.settle(200);
      const copied = await pg.evaluate(() => window.__xhsCopied);
      T(`${tag} 球局主按钮复制的小红书文案不含外链`, copied === ticket.text && !/(https?:\/\/|www\.|nanbanqiu\.app|\/g\/)/i.test(copied), copied);
      T(`${tag} 球局海报：主按钮 = 系统分享带图片 + 文案`, await pg.evaluate(() => !!window.__shared && window.__shared.files[0].type === 'image/png' && window.__shared.text === undefined), await pg.evaluate(() => window.__shared && window.__shared.text));
    } else {
      await pg.evaluate(id => openShare(id), gid);
      const sections = await pg.evaluate(() => {const ss=[...document.querySelectorAll('.shr section')],x=ss.find(s=>s.querySelector('.si.xhs')),w=ss.find(s=>s.querySelector('.si.wx'));return {xhsQr:!!x&&!!x.querySelector('.shr-qr'),xhsImageQr:x&&x.querySelectorAll('[data-qr],.t-qr,.t-stub').length,wxQr:!!w&&!!w.querySelector('.shr-qr')}});
      T(`${tag} 球局分享面板只在微信区显示扫码入口，小红书预览与操作区无二维码`, sections.xhsQr===false && sections.xhsImageQr===0 && sections.wxQr, sections);
      const copied = await pg.evaluate(id => { let got = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { got = t } }, configurable: true }); document.querySelector(`[data-sx="xhsCopy"][data-g="${id}"]`).click(); return got }, gid);
      T(`${tag} 球局「复制文案」不含外链`, copied === ticket.text && !/(https?:\/\/|www\.|nanbanqiu\.app|\/g\/)/i.test(copied), copied);
      const n = await pg.evaluate(() => window.__h2c.calls.length);
      await pg.evaluate(() => { imgSave = () => {}; document.querySelector('[data-sx="dlPoster"]').click() });
      const started = await pg.until(async () => (await pg.evaluate(() => window.__h2c.calls.length)) > n, 3000);
      T(`${tag} 球局保存图片触发截图`, started, n);
      const ticketShot = started ? await pg.evaluate(() => window.__h2c.calls.at(-1)) : null;
      T(`${tag} 球局保存图导出宽度至少 1080px`, ticketShot && Math.ceil(ticketShot.w * ticketShot.scale) >= 1080, ticketShot);
    }
    T(`${tag} 全程没有页面错误`, errs.length === 0, errs);
    await ctx.close();
  }
  // ④ 超过 8 秒：按钮放开走退路，图稍后补上（只在手机端跑一遍，耗时约 10 秒）
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(600); await pg.evaluate(fakeQR);
    await pg.evaluate(() => { ME = USERS.han; navigator.canShare = () => false; window.__ev = []; document.addEventListener('nbqshare', e => window.__ev.push(e.detail.type + ':' + (e.detail.reason || '')));
      window.html2canvas = () => new Promise(ok => setTimeout(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 52; c.getContext('2d').fillRect(0, 0, 64, 52); ok(c) }, 9000)); saveCard('han') });
    if (!(await pg.until(() => pg.evaluate(() => NbqShare.current().a.moments.st === 'slow'), 10500))) throw new Error('等朋友圈图进入慢状态超时（R003）');
    const sl = await pg.evaluate(() => ({ st: NbqShare.current().a.moments.st, go: document.querySelector('[data-nbqs="go"]').disabled, ev: window.__ev.join(' ') }));
    T('超过 8 秒：状态 slow、主按钮放开（走退路）、报 error:timeout', sl.st === 'slow' && !sl.go && /error:timeout/.test(sl.ev), sl);
    T('慢的图稍后好了：状态变 ok，预览补上 <img>', await pg.until(() => pg.evaluate(() => NbqShare.current().a.moments.st === 'ok' && !!document.querySelector('.nbqs-m img[src^="blob:"]')), 4000));
    T('慢的场景没有页面错误', errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`share_sheet: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
