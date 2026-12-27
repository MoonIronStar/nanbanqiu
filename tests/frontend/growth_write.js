// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// #1223 第 3–4 步：整屏书写页（开关 NBQ_GRWRITE_ON）。三个入口（弹层 / 顶部卡 / 赛后第二步）、键盘开着时全看得见、下一条、草稿不丢、开关关着照旧。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const open = async flag => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 699 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(f => { localStorage.setItem('nbq_ff_growth', '1'); localStorage.setItem('nbq_ff_grwrite', f ? '1' : '0'); Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => window.__kbh || innerHeight }) }, flag);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }) : r.fulfill({ status: 404, body: '' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(700); await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(400);
    // 一场刚打完没记的球，进手帐页
    await pg.evaluate(() => { try { closeSheet() } catch (_) { } window.szMyGames = () => [{ id: 'g1', on: szToday(), start: new Date(Date.now() - 36e5), ended: true, cancelled: false, fmt: 'single', place: 'Royal Park', who: ['Ken'], dur: 1 }]; GROWTH = { ok: true, logs: [], assess: [], skips: [] }; go('me') });
    await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('[data-a="szGo"]').click()); await pg.waitForTimeout(500); return pg };
  const off = await open(false);
  await off.click('.sz-cd .sz-ci'); await off.waitForTimeout(150);
  T('开关关：卡里直接写（不只读、不出书写页、标签在卡上）', await off.evaluate(() => !document.querySelector('.sz-wp') && !document.querySelector('.sz-cd .sz-ci').readOnly && !!document.querySelector('.sz-cd .sz-nbt').getClientRects().length));
  const pg = await open(true);
  const kbd = h => pg.evaluate(h => { window.__kbh = h; visualViewport.dispatchEvent(new Event('resize')) }, h);
  const st = () => pg.evaluate(() => { const w = document.querySelector('.sz-wp'); if (!w) return null; const ta = w.querySelector('.sz-ci');
    return { ok: w.querySelector('.sz-wok').textContent, title: w.querySelector('.sz-wh b').textContent, focus: document.activeElement === ta, value: ta.value, chip: w.querySelector('.sz-wc').textContent, lines: [...w.querySelectorAll('.sz-nl')].map(e => e.innerText.replace(/\s+/g, ' ')) } });
  const seen = () => pg.evaluate(vis => [...document.querySelectorAll('.sz-wp .sz-wok, .sz-wp .sz-ci, .sz-wp [data-zw=next], .sz-wp [data-zk], .sz-wp [data-zs]')].filter(e => { const c = e.getBoundingClientRect(), h = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); return !(c.top >= 0 && c.bottom <= vis + 1 && (h === e || e.contains(h))) }).map(e => e.textContent || e.className), 0 + (pg.vis || 699));
  T('开关开：卡里的框只读、卡上不放标签', await pg.evaluate(() => document.querySelector('.sz-cd .sz-ci').readOnly && !document.querySelector('.sz-cd .sz-nbt').getClientRects().length));
  // —— 顶部卡入口
  await pg.click('.sz-cd .sz-ci'); let s = await st();
  T('卡 → 书写页：右上「记下」、标题带日期和球场、输入框已聚焦', s && s.ok === '记下' && /Royal Park/.test(s.title) && s.focus, s);
  T('书写页不透底（背景实色、盖住下面）', await pg.evaluate(() => { const c = getComputedStyle(document.querySelector('.sz-wp')).backgroundColor; return c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent' }));
  for (const vis of [369, 323, 300]) { pg.vis = vis; await kbd(vis); await pg.waitForTimeout(200); const miss = await seen(); T(`可视高 ${vis}：记下、输入框、下一条、3 类 6 项全看得见`, miss.length === 0, miss) }
  pg.vis = 369; await kbd(369);
  await pg.keyboard.type('反手'); await pg.click('.sz-wp [data-zs="backhand"]'); s = await st();
  T('字里提到「反手」已自动选中，点它是确认、不是取消', s.chip === '小进步 · 反手', s);
  await pg.evaluate(() => { const t = document.querySelector('.sz-wp .sz-ci'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })) });
  await pg.keyboard.type('斜线打穿两次'); s = await st();
  T('点「反手」当场有反应：小字「小进步 · 反手」，焦点不丢', s.chip === '小进步 · 反手' && s.focus && s.value === '斜线打穿两次', s);
  await pg.click('.sz-wp [data-zw=next]'); s = await st();
  T('下一条：上面多一行、输入框清空、焦点还在', s.lines.length === 1 && /斜线打穿两次 小进步 · 反手/.test(s.lines[0]) && s.value === '' && s.focus && s.chip === '', s);
  await pg.evaluate(() => document.querySelector('.sz-wp .sz-ci').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true, keyCode: 229 })));
  await pg.keyboard.type('抛球偏后'); await pg.click('.sz-wp [data-zk="fix"]'); await pg.click('.sz-wp [data-zw=back]'); await kbd(0);
  T('取消：回到卡，写过的一条和没写完的字都在', await pg.evaluate(() => !document.querySelector('.sz-wp') && document.querySelectorAll('.sz-cd .sz-nl').length === 1 && document.querySelector('.sz-cd .sz-ci').value === '抛球偏后'));
  await pg.click('.sz-cd .sz-ci'); s = await st();
  T('再进来：原样（一条 + 没写完的字 + 类别）', s.lines.length === 1 && s.value === '抛球偏后' && s.chip.startsWith('想改进'), s);
  for (let i = 0; i < 6; i++) { await pg.click('.sz-wp [data-zw=next]'); await pg.keyboard.type('第' + i + '条很长的笔记') }
  pg.vis = 323; await kbd(323); await pg.waitForTimeout(200); const many = await seen();
  T('写了很多条：只有列表滚，记下、输入框、标签仍看得见', many.length === 0, many);
  await pg.click('.sz-wp [data-zw=ok]'); await kbd(0); await pg.waitForTimeout(300);
  const log = await pg.evaluate(() => GROWTH.logs.map(l => ({ g: l.game_id, n: l.notes.length, last: l.notes[l.notes.length - 1].body })));
  T('卡里记下：存一条记录，连没回车的那句一起', log.length === 1 && log[0].n === 8 && log[0].last === '第5条很长的笔记', log);
  // —— 弹层入口：「好了」只回到表单，不替用户记下整场
  await pg.waitForTimeout(1800); await pg.evaluate(() => { SZ.last = 'play'; szOpenSheet(null) }); await pg.waitForTimeout(350);
  await pg.click('.sz-sh .sz-ci'); s = await st(); T('弹层 → 书写页：右上是「好了」', s && s.ok === '好了' && s.focus, s);
  await pg.keyboard.type('步伐慢了'); await pg.click('.sz-wp [data-zw=ok]'); await pg.waitForTimeout(150);
  T('好了：回到弹层、字带回来、还没记下', await pg.evaluate(() => !document.querySelector('.sz-wp') && document.querySelector('.sz-sh .sz-ci').value === '步伐慢了' && GROWTH.logs.length === 1));
  // —— 赛后第二步
  await pg.evaluate(() => { closeSheet(); GROWTH = { ok: true, logs: [], assess: [], skips: [] } }); await pg.waitForTimeout(300);
  await pg.evaluate(() => openSheet(rc2HTML('g1', 'push'), true)); await pg.waitForTimeout(350);
  await pg.click('.rc2 [data-z2="save"]'); s = await st(); T('第二步一个字没写点「记下」：进书写页', s && s.focus, s);
  await pg.keyboard.type('网前站远一点'); await pg.click('.sz-wp [data-zw=ok]'); await pg.waitForTimeout(300);
  T('第二步记下：存一条带 game_id 的记录', await pg.evaluate(() => GROWTH.logs.length === 1 && GROWTH.logs[0].game_id === 'g1' && GROWTH.logs[0].notes[0].body === '网前站远一点'));
  // —— 弹层里只在书写页写了字、别的格子没动：关掉弹层再开，字还在（#1222 × 书写页）
  { await pg.evaluate(() => { try { closeSheet() } catch (_) { } SZ.nd = {}; SZ.last = 'play'; document.querySelector('[data-a="szNew"]').click() }); await pg.waitForTimeout(400);
    await pg.click('.sz-sh .sz-ci'); await pg.keyboard.type('只写了笔记'); await pg.click('.sz-wp [data-zw=ok]'); await pg.waitForTimeout(200);
    await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(400); await pg.evaluate(() => document.querySelector('[data-a="szNew"]').click()); await pg.waitForTimeout(400);
    const v = await pg.evaluate(() => (document.querySelector('.sz-sh .sz-ci') || {}).value);
    T('弹层：只在书写页写的字，关掉再开还在', v === '只写了笔记', v); await pg.evaluate(() => closeSheet()) }
  // —— 连记时刚记的那条要看得见（12-27：回车记下后列表停在最早一条，像没记上）
  { const q = await open(true); const k = async h => { await q.evaluate(h => { window.__kbh = h; visualViewport.dispatchEvent(new Event('resize')) }, h); await q.waitForTimeout(250) };
    const last = () => q.evaluate(() => { const l = document.querySelector('.sz-wp .sz-nls'), e = l.lastElementChild, a = l.getBoundingClientRect(), c = e.getBoundingClientRect(); return { text: e.innerText, ok: c.top >= a.top - 1 && c.bottom <= a.bottom + 1, hi: e.classList.contains('new'), rows: [...l.children].filter(x => { const r = x.getBoundingClientRect(); return r.top >= a.top - 1 && r.bottom <= a.bottom + 1 }).length } });
    await q.click('.sz-cd .sz-ci'); await k(346);
    for (let i = 1; i <= 5; i++) { await q.keyboard.type('回车记' + i); await q.keyboard.press('Enter'); await q.waitForTimeout(80) }
    let r = await last(); T('回车记下：最新一条看得见、有高亮、能同时看到两条', r.ok && r.hi && r.rows >= 2 && /回车记5/.test(r.text), r);
    await q.keyboard.type('点下一条'); await q.click('.sz-wp [data-zw=next]'); await q.waitForTimeout(80); r = await last(); T('下一条：最新一条看得见', r.ok && /点下一条/.test(r.text), r);
    await k(0); r = await last(); T('键盘收起：最新一条看得见', r.ok, r);
    await k(346); r = await last(); T('键盘再弹出：列表跟到最新', r.ok, r);
    await q.click('.sz-wp [data-zw=back]'); await k(0); await q.click('.sz-cd .sz-ci'); await k(346); r = await last(); T('带着旧条目再进书写页：停在最新', r.ok, r);
    await q.evaluate(() => { const l = document.querySelector('.sz-wp .sz-nls'); l.scrollTop = 0 }); await q.click('.sz-wp .sz-nl:first-child .sz-nli'); await q.waitForTimeout(150);
    T('点选最早一条改分项：列表不跳回底部', await q.evaluate(() => document.querySelector('.sz-wp .sz-nls').scrollTop < 5));
    T('长句换行不横向撑出', await q.evaluate(() => { const l = document.querySelector('.sz-wp .sz-nls'); return l.scrollWidth <= l.clientWidth + 1 }));
    T('连记页面没有报错', !q.errs.length, q.errs) }
  T('页面没有报错', !pg.errs.length && !off.errs.length, [pg.errs, off.errs]);
  console.log(`growth_write: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
