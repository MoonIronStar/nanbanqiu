// 弹层关闭时和键盘的配合（11-24：场边发布页点「取消」下滑卡顿，排查同类 → 所有手机弹层都一样：关了弹层输入框还留着焦点、键盘不收、外壳还缩在键盘上方）。
// 公共出口：closeSheet() → nbqLayerLeave（0155）→ 输入框失焦 + nbqKbHold（0285）立刻放开键盘模式，键盘收起这段时间不再缩回去。
// 查：每个带输入框的手机弹层（约 TA / 发布球局的「说一句」、举报、登录、申请加入）键盘开着时点遮罩关闭：① 点击到达后第一帧起输入框已失焦、没有 .kb；
//    ② 下滑的 400ms 里 .kb 没有冒出来；③ 关一层后马上开下一层并聚焦输入框，外壳及时缩到键盘上方（保持被新的聚焦取消，不会把新弹层留在键盘后面）。
// 查不到：真机 iOS 键盘的真实时序，须真机看（真机清单.md）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const FLOWS = [
  ['约 TA · 说一句', `newInvite('han')`, '#ivNote'],
  ['发布球局 · 说一句', `openCreate()`, '#ngNote'],
  ['举报', `repOpen('user','han','card')`, '#repNote'],
  ['登录', `openAuth(null)`, '#ph'],
  ['申请加入', `openApply(GAMES.find(g=>g.host_id!==ME.id&&g.status!=='cancelled').id)`, '#applyMsg'],
];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
  await pg.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  const W = ms => pg.waitForTimeout(ms);
  await pg.goto('https://nanbanqiu.test/'); await W(900); await pg.evaluate(() => setWho('jason', true)); await W(400);
  const SAMPLE = () => { window.__f = []; const t0 = performance.now(); (function s() { const d = document.querySelector('.device'), a = document.activeElement; __f.push({ t: Math.round(performance.now() - t0), kb: d.classList.contains('kb'), foc: !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) }); if (performance.now() - t0 < 1200) requestAnimationFrame(s) })(); if (!window.__cl) { window.__cl = 1; document.addEventListener('click', () => { window.__f.push({ click: true }) }, true) } };
  for (const [name, js, inp] of FLOWS) {
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.evaluate(() => { document.querySelector('.device').classList.remove('kb'); try { closeSheet() } catch (_) { } }); await W(500);
    await pg.evaluate(j => (0, eval)(j), js); await W(500);
    if (!(await pg.evaluate(i => !!document.querySelector(i), inp))) { T(`${name}：能打开、有输入框`, false, inp); continue }
    await pg.evaluate(i => document.querySelector(i).focus(), inp); await pg.setViewportSize({ width: 390, height: 470 }); await W(700);
    T(`${name}：键盘开着时处于键盘模式（前提）`, await pg.evaluate(() => document.querySelector('.device').classList.contains('kb')));
    // A：输入框还有焦点时直接关（iOS 点空白不会让输入框失焦，也是滑动手势 / 返回键走的路）；B：真实点遮罩（浏览器会先让输入框失焦，再触发点击）——弹层盖满屏的没有遮罩可点，只测 A
    for (const via of ['A', 'B']) {
      if (via === 'B') { await pg.setViewportSize({ width: 390, height: 844 }); await pg.evaluate(() => { document.querySelector('.device').classList.remove('kb'); try { closeSheet() } catch (_) { } }); await W(500); await pg.evaluate(j => (0, eval)(j), js); await W(500); await pg.evaluate(i => document.querySelector(i).focus(), inp); await pg.setViewportSize({ width: 390, height: 470 }); await W(700) }
      const top = await pg.evaluate(() => document.querySelector('#sheet').getBoundingClientRect().top); if (via === 'B' && top < 40) continue;
      const N = `${name} · ${via === 'A' ? '焦点还在时关' : '点遮罩关'}`;
      await pg.evaluate(SAMPLE); await W(60);
      if (via === 'A') await pg.evaluate(() => { window.__f.push({ click: true }); closeSheet() }); else await pg.touchscreen.tap(195, Math.min(20, top / 2));
      await W(800);
      const all = await pg.evaluate(() => window.__f), ci = all.findIndex(f => f.click), fc = all.slice(ci + 1).filter(f => f.t !== undefined);
      T(`${N}：弹层关上了`, !(await pg.evaluate(() => document.querySelector('#sheet').classList.contains('show'))), { ci });
      T(`${N}：关闭后第一帧起输入框已失焦、没有 .kb`, fc.length > 2 && fc.slice(0, 2).every(f => !f.foc && !f.kb), fc.slice(0, 3));
      const slide = fc.filter(f => f.t < fc[0].t + 400);
      T(`${N}：下滑的 400ms 里 .kb 没有冒出来`, slide.length > 5 && slide.every(f => !f.kb), slide.filter(f => f.kb).slice(0, 3));
    }
  }
  // 关一层马上开下一层（登录发码后接着输验证码这类）：新聚焦取消「保持」，外壳 150ms 内缩到键盘上方
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.evaluate(() => { document.querySelector('.device').classList.remove('kb'); try { closeSheet() } catch (_) { } }); await W(500);
  await pg.evaluate(() => newInvite('han')); await W(500); await pg.evaluate(() => document.querySelector('#ivNote').focus()); await pg.setViewportSize({ width: 390, height: 470 }); await W(700);
  const t = await pg.evaluate(async () => { closeSheet(); openSheet('<div class="x1"><b>下一层</b><input id="nx" placeholder="x"></div>'); document.getElementById('nx').focus(); const t0 = performance.now(); while (performance.now() - t0 < 300) { if (document.querySelector('.device').classList.contains('kb')) return Math.round(performance.now() - t0); await new Promise(r => setTimeout(r, 10)) } return -1 });
  T('关一层马上开下一层并聚焦：外壳 300ms 内缩到键盘上方（保持被新的聚焦取消）', t >= 0, t);
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`layer_close_kb: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
