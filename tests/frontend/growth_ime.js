// 手帐书写区的中文输入法回车（#992 移交 PR-7，ADR 0025 D9）。用 CDP 的 Input.imeSetComposition / insertText 驱动 Chromium 真组字，两端各一遍。
// 守三件事：组字中回车不成条；iOS 的顺序（compositionend 之后紧跟一个 isComposing=false 的回车）也不成条；书写区重画不打断组字。
// 只证明「事件来了怎么处理」，不代替 iOS 真机（待办 growth-open-device-check）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_growth', '1'));
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }) : r.fulfill({ status: 404, body: '' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(700); await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(400);
    await pg.evaluate(() => { try { closeSheet() } catch (_) { } GROWTH = { ok: true, logs: [], assess: [], skips: [] }; SZ.last = 'play'; szOpenSheet(null) }); await pg.waitForTimeout(400);
    const cdp = await ctx.newCDPSession(pg);
    const compose = async s => { await cdp.send('Input.imeSetComposition', { text: s, selectionStart: s.length, selectionEnd: s.length }) };
    const commit = s => cdp.send('Input.insertText', { text: s });
    // 输入法发来的回车：合成事件（CDP 不能让按键带上 isComposing / 229）
    const key = o => pg.evaluate(o => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...o })), o);
    const st = () => pg.evaluate(() => { const ta = document.querySelector('.sz-sh .sz-ci'); return { v: ta.value, same: ta === window.__ta, focus: document.activeElement === ta, ends: window.__ends, lines: [...document.querySelectorAll('.sz-sh .sz-nl span')].map(e => e.firstChild.textContent) } });
    await pg.focus('.sz-sh .sz-ci');
    await pg.evaluate(() => { window.__ta = document.querySelector('.sz-sh .sz-ci'); window.__ends = 0; window.__ta.addEventListener('compositionend', () => window.__ends++) });

    // 1. 组字中的回车
    await compose('fan'); await compose('fanshou');
    await key({ isComposing: true, keyCode: 229 }); let s = await st();
    T(tag('组字中回车：不成条，拼音还在框里'), s.lines.length === 0 && s.v === 'fanshou' && s.ends === 0, s);
    await key({ keyCode: 229 }); s = await st();
    T(tag('只带 229 的回车（isComposing=false）：不成条'), s.lines.length === 0 && s.v === 'fanshou', s);

    // 2. 组字途中书写区重画（自动标分项、点标签都走 szNbDraw）
    await pg.evaluate(() => szNbDraw(window.__ta.closest('.sz-nb'))); await compose('fanshouxiexian'); s = await st();
    T(tag('组字中重画：还是同一个输入框、组字没被结束、拼音接着打'), s.same && s.focus && s.ends === 0 && s.v === 'fanshouxiexian', s);

    // 3. iOS 顺序：确认拼音 → compositionend → 紧跟的回车（isComposing=false、keyCode 13）。在页面里接着 compositionend 派发，机器再忙也落在 400ms 内
    await pg.evaluate(() => window.__ta.addEventListener('compositionend', () => setTimeout(() => { const go = o => { window.__ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true, cancelable: true, ...o }));
      return { v: window.__ta.value, lines: document.querySelectorAll('.sz-sh .sz-nl').length, logs: GROWTH.logs.length } }; window.__ios = [go({}), go({ ctrlKey: true })] }, 0), { once: true }));
    await commit('反手斜线'); await pg.waitForFunction(() => window.__ios); const [plain, ctrl] = await pg.evaluate(() => window.__ios);
    T(tag('刚结束组字就来的回车：当成确认拼音，不成条、字不丢'), plain.lines === 0 && plain.v === '反手斜线', plain);
    T(tag('刚结束组字就来的 Ctrl+回车：不记下'), ctrl.logs === 0 && ctrl.v === '反手斜线', ctrl);

    // 4. 过了保护时间，真回车成一条
    await pg.waitForTimeout(500); await pg.keyboard.press('Enter'); s = await st();
    T(tag('稍后的回车：成一条、输入框清空、焦点还在'), JSON.stringify(s.lines) === '["反手斜线"]' && s.v === '' && s.focus, s);

    // 5. 第二条照样（回车成条后重画过，监听和组字状态没丢）
    await compose('wangqian'); await key({ isComposing: true, keyCode: 229 }); await commit('网前'); await pg.waitForTimeout(500); await pg.keyboard.press('Enter'); s = await st();
    T(tag('第二条：组字中不成条，确认后回车成条'), JSON.stringify(s.lines) === '["反手斜线","网前"]' && s.v === '' && s.same, s);
    T(tag('没有页面错误'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close();
  console.log(`growth_ime: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1) });
