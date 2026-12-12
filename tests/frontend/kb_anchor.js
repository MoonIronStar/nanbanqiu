// Issue #951 A4：键盘收起时的滚动锚定（?kbmode=aria4|aria）。
// 真机现象（12-02，aria3 与 js 都复现）：发起球局搜索球场，点空白 / 选中球场后，输入框 / 选中的球场掉到屏幕外。
// 原因：键盘开着时表单把上方的块折起来（.kbhide），键盘收起后它们重新出现、把下面的内容推下去，Safari 没有 overflow-anchor，没人补偿 scrollTop。
// 这里在三种屏高（SE 560 / 常见 699 / 大屏 844）× 两种替身（标签页 / 主屏）下量：失焦后焦点输入框的屏幕位置不变；选中球场后选中芯片在可视区内；
// 通用性：不是发起球局专用——自造一个「折起块 + 输入框」的弹层照样锚住。对照：自造弹层里 js 会掉出屏幕（证明这组测试会红；发起球局的搜索框自 #1319 起 js 也不再掉）。
const { chromium } = require('playwright'); const { openKbPage } = require('../lib/kb_page.js');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 600))) };
const VIEW = [['SE 560', 560], ['699', 699], ['大屏 844', 844]], MODELS = [['标签页', { kind: 'tab', barH: 50 }], ['主屏', { kind: 'standalone' }]];
const sheetRect = () => { const r = document.getElementById('sheet').getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom) } };
async function open(b, model, mode, h) {
  const p = await openKbPage(b, model, '?kbmode=' + mode); await p.pg.setViewportSize({ width: 390, height: h }); await p.W(300);
  await p.E(() => { setWho('jason', true) }); await p.W(500); return p;
}
const top = id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom) } };
const chip = () => { const c = document.querySelector('.iv-chips .on'); if (!c) return null; const r = c.getBoundingClientRect(), s = document.getElementById('sheet').getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), st: Math.round(s.top), sb: Math.round(s.bottom), ih: innerHeight, rv: document.querySelectorAll('[data-reveal]').length } };
// 场景 1：搜索框聚焦 → 失焦（点空白）。返回键盘开着时 / 收起后输入框的屏幕位置。
async function blurFlow(b, model, mode, h) {
  const p = await open(b, model, mode, h); await p.E(() => { ngInit(); NG.search = true; drawCreate() }); await p.W(700);
  await p.E(() => document.getElementById('ngQ').focus()); await p.W(1600); const up = await p.pg.evaluate(top, 'ngQ'); const upv = await p.E(sheetRect);
  await p.E(() => document.activeElement.blur()); await p.W(1600); const down = await p.pg.evaluate(top, 'ngQ'); const dv = await p.E(sheetRect);
  return { p, upT: up, downT: down, upv, dv, ih: h };
}
// 场景 2：搜索 → 点结果列表里的某球场（iOS 点按钮会先让输入框失焦）→ 看选中的芯片
async function pickFlow(b, model, mode, h, ios) {
  const p = await open(b, model, mode, h); if (ios) await p.pg.addStyleTag({ content: '.sheet{overflow-anchor:none!important}' });   // ios：关掉 Chromium 自带的滚动锚定，像 Safari 一样没人补偿（#1319 三轮）
  await p.E(() => { ngInit(); NG.search = true; drawCreate() }); await p.W(700);
  await p.E(() => document.getElementById('ngQ').focus()); await p.W(1600);
  await p.E(() => { const rows = [...document.querySelectorAll('.vp-row[data-ng="pickVen"]')], mine = ngVenues(), r = rows.find(x => !mine.includes(x.dataset.v)) || rows[0]; window.__picked = r && r.dataset.v; document.activeElement.blur(); r.click() }); await p.W(1800);
  return { p, c: await p.E(chip), picked: await p.E(() => window.__picked) };
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium' });
  for (const [mn, model] of MODELS) for (const [vn, h] of VIEW) {
    const tag = `${mn} ${vn}`;
    // ---- 场景 1 ----
    const js = await blurFlow(b, model, 'js', h), a3 = await blurFlow(b, model, 'aria3', h), a4 = await blurFlow(b, model, 'aria', h);
    const moved = r => Math.abs(r.downT.t - r.upT.t), movedRel = r => Math.abs((r.downT.t - r.dv.t) - (r.upT.t - r.upv.t));   // 相对弹层顶：弹层自己收起时会下移（缝收掉），不算输入框被推走
    console.log(`测量：${tag} 失焦后搜索框位移 js=${moved(js)} aria3=${moved(a3)} aria4=${moved(a4)} 相对弹层=${movedRel(a4)}（键盘开时 y=${a4.upT.t}，收起后 js y=${js.downT.t}）`);
    // #1319（12-12）起选球场那块在失焦到摘 .kb 之间不折、失焦时锚住输入框（0270 / 0180），js / aria3 下搜索框也不再被推走（实测 js 18–32、aria3 约 50），原来「会被推走」的对照不再成立；
    // 「这组测试会红」改由下面「通用 对照 js」（自造折起块，没有选球场）证明。这里改成守住 js 的改善：位移 ≤ 50px（键盘收起时弹层自己也会挪，所以不要求 0）。
    T(`${tag} js：失焦后搜索框不再被推走（位移 ≤ 50px，#1319）`, moved(js) <= 50, { js: moved(js), a3: moved(a3) });
    T(`${tag} aria4：失焦后搜索框在弹层里的位置不变（相对弹层顶位移 ≤ 8px，不到半行）`, movedRel(a4) <= 8, { up: a4.upT, down: a4.downT });
    T(`${tag} aria4：失焦后搜索框仍在弹层可视区内`, a4.downT.t >= a4.dv.t && a4.downT.b <= a4.dv.b, { down: a4.downT, sheet: a4.dv });
    T(`${tag} aria4：没有页面报错`, a4.p.errs.length === 0, a4.p.errs);
    for (const x of [js, a3, a4]) await x.p.ctx.close();
    // ---- 场景 2 ----
    const pj = await pickFlow(b, model, 'js', h, true), pa = await pickFlow(b, model, 'aria', h);
    const vis = c => c && c.t >= c.st && c.b <= c.sb && c.b <= c.ih;
    console.log(`测量：${tag} 选中球场后芯片 js=${JSON.stringify(pj.c)} aria4=${JSON.stringify(pa.c)}`);
    T(`${tag} 选中球场：选中的芯片存在（${pa.picked}）`, !!pa.c && !!pj.c, { pa: pa.c, pj: pj.c });
    T(`${tag} aria4：选中球场后，选中的芯片完整落在弹层可视区和屏幕内`, vis(pa.c), pa.c);
    T(`${tag} aria4：data-reveal 用完即清（不遗留，下次键盘收起不会再乱滚）`, pa.c && pa.c.rv === 0, pa.c);
    // #1319 三轮（12-12 真机：搜索并选中球场后看不到它）：原来这里是「对照：js 在小屏上选中的芯片掉出可视区」；0180 失焦后把 [data-reveal] 芯片滚进弹层，js 也该看得见了，改成每种屏高都断言
    T(`${tag} js：选中球场后，选中的芯片完整落在弹层可视区和屏幕内（#1319，关掉 overflow-anchor 像 Safari）`, vis(pj.c), pj.c);
    await pj.p.ctx.close(); await pa.p.ctx.close();
  }
  // ---- 通用性：不是发起球局专用。自造「折起块 + 输入框」弹层 ----
  const G = '<div class="iv"><div class="kbhide" style="height:900px;background:#eee">上面折起的块</div><div class="iv-l">标题</div><input id="gx" style="width:100%;height:44px;box-sizing:border-box"><div style="height:300px">下面一段</div></div>';
  for (const mode of ['js', 'aria']) {
    const p = await open(b, { kind: 'tab', barH: 50 }, mode, 699); await p.pg.evaluate(h => { openSheet(h, false) }, G); await p.W(700);
    await p.E(() => { document.getElementById('sheet').scrollTop = 0 }); await p.W(100);
    await p.E(() => document.getElementById('gx').focus()); await p.W(1600); const up = await p.pg.evaluate(top, 'gx'), svUp = await p.E(sheetRect);
    await p.E(() => document.activeElement.blur()); await p.W(1600); const dn = await p.pg.evaluate(top, 'gx'), sv = await p.E(sheetRect);
    const mv = Math.abs((dn.t - sv.t) - (up.t - svUp.t));
    if (mode === 'js') T('通用 对照 js：折起块展开后输入框被推走（位移 > 50px）', mv > 50, { up, dn });
    else { T('通用 aria4：任意弹层里「折起块 + 输入框」，键盘收起后输入框没被推出屏（折起块 900px；内容到底时可以少补，位移 ≤ 弹层高的一半）', mv <= (sv.b - sv.t) / 2, { up, dn, sv }); T('通用 aria4：仍在弹层可视区内', dn.t >= sv.t && dn.b <= sv.b, { dn, sv }) }
    await p.ctx.close();
  }
  // ---- 边界 ----
  let p = await open(b, { kind: 'tab', barH: 50 }, 'aria', 699);   // 输入框不在弹层里（页面上的输入框）：不报错、不乱滚
  await p.E(() => { const i = document.createElement('input'); i.id = 'free'; i.style.cssText = 'position:fixed;left:0;top:0;width:100px'; document.body.appendChild(i); i.focus() }); await p.W(1200);
  await p.E(() => document.activeElement.blur()); await p.W(1000);
  T('边界：没有打开的弹层，键盘收起不报错', p.errs.length === 0, p.errs); await p.ctx.close();
  p = await open(b, { kind: 'tab', barH: 50 }, 'aria', 699);   // 内容不够长、不可滚动
  await p.pg.evaluate(() => { openSheet('<input id="sm" style="width:100%;height:44px"><div>短</div>', false) }); await p.W(700);
  await p.E(() => document.getElementById('sm').focus()); await p.W(1200); await p.E(() => document.activeElement.blur()); await p.W(1200);
  const st = await p.E(() => document.getElementById('sheet').scrollTop); T('边界：不可滚动的弹层，scrollTop 不被改动、不报错', st === 0 && p.errs.length === 0, { st, errs: p.errs }); await p.ctx.close();
  p = await open(b, { kind: 'tab', barH: 50 }, 'aria', 699);   // 过期的 data-reveal 不生效
  await p.E(() => { ngInit(); NG.search = true; drawCreate() }); await p.W(700); await p.E(() => document.getElementById('ngQ').focus()); await p.W(1600);
  await p.E(() => { const c = document.querySelector('.iv-chips button'); c && c.setAttribute('data-reveal', String(Date.now() - 9000)); document.activeElement.blur() }); await p.W(1600);
  const stale = await p.E(() => ({ left: document.querySelectorAll('[data-reveal]').length }));
  T('边界：超过 4 秒的 data-reveal 过期：被清掉、不触发滚动', stale.left === 0, stale); await p.ctx.close();
  p = await open(b, { kind: 'tab', barH: 50 }, 'aria', 560);   // 弹层高度动画被关掉（减少动态效果）：立即走最终一遍
  await p.E(() => { document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.sheet{transition:none!important}' })); ngInit(); NG.search = true; drawCreate() }); await p.W(700);
  await p.E(() => document.getElementById('ngQ').focus()); await p.W(1600);
  await p.E(() => { const rows = [...document.querySelectorAll('.vp-row[data-ng="pickVen"]')]; document.activeElement.blur(); rows[0].click() }); await p.W(1200);
  const nt = await p.E(chip); T('边界：无过渡动画时选中的芯片同样可见、data-reveal 已清', nt && nt.t >= nt.st && nt.b <= nt.sb && nt.rv === 0, nt); await p.ctx.close();
  // ---- 点选当刻搜索框就失焦（真机 12-02：选中球场后键盘要隔一会儿才突然收）。iOS Safari 点按钮不会让输入框失焦（按钮不是可聚焦元素），所以上面的场景里「先 blur 再 click」其实把真机会出现的状态抹掉了；这里不预先 blur ----
  for (const mode of ['aria', 'js']) {
    p = await open(b, { kind: 'tab', barH: 50 }, mode, 699);
    await p.E(() => { ngInit(); NG.search = true; drawCreate() }); await p.W(700); await p.E(() => document.getElementById('ngQ').focus()); await p.W(1600);
    const kbUp = await p.E(() => document.activeElement && document.activeElement.id);
    const nb = await p.E(() => { const calls = [], ob = HTMLElement.prototype.blur;   // 监听 blur() 调用：Chromium 移除聚焦元素时也会补发 focusout，看事件分不出「主动 blur」和「被重画挤掉」；iOS 只有后者不派发事件，所以直接看是谁调了 blur()
      HTMLElement.prototype.blur = function () { calls.push({ id: this.id, connected: this.isConnected }); return ob.apply(this, arguments) };
      const r = document.querySelector('.vp-row[data-ng="pickVen"]'); r.click(); HTMLElement.prototype.blur = ob; return { calls } });
    T(`点选不预先 blur（${mode}）：点选时主动 blur 了搜索框（在重画之前、它还在页面里），键盘当刻开始收`, kbUp === 'ngQ' && nb.calls.some(c => c.id === 'ngQ' && c.connected), { kbUp, nb }); await p.ctx.close();
  }
  // ---- 默认 js 不加载这段 ----
  p = await open(b, { kind: 'tab' }, 'js', 699);
  const dd = await p.E(() => ({ kba: document.querySelector('.device').classList.contains('kba'), m: NBQ_KBMODE })); T('js：默认模式没有 .kba（滚动锚定只在 aria4）', !dd.kba && dd.m === 'js', dd); await p.ctx.close();
  for (const v of ['aria3', 'aria4', 'aria']) { p = await open(b, { kind: 'tab' }, v, 699); const k = await p.E(() => document.querySelector('.device').classList.contains('kba')); T(`${v}：.kba ${v === 'aria3' ? '没有' : '有'}（A4 只在 aria4 / aria）`, v === 'aria3' ? !k : k, k); await p.ctx.close() }
  // ---- #1351 收键盘时折起的块淡入（开关 NBQ_KBFADE_ON；只改透明度，滚动仍归上面的锚定）----
  // 真机 12-12（MDD1102，js）：填完点键盘 ✓，折起的块一下子全出来，弹层像跳了一下。断言：外壳摘 .kb 那一帧，重新出现的块在淡入；选球场开着时那块（键盘期间一直显示）不淡入；淡入结束不留动画 / .kbback；之后重画不淡入；减少动态效果、开关关时都不淡入。
  const { iosKbInit } = require('../lib/ios_kb_model.js'), FADE = () => document.getAnimations().filter(a => a.animationName === 'ivKbIn');
  async function fadeOpen(mode, { ff = '1', rm = false, who = true } = {}) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 699 }, isMobile: true, hasTouch: true, reducedMotion: rm ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(iosKbInit({ kind: 'tab', barH: 50 })); if (ff !== null) await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_kbfade', v) } catch (e) { } }, ff);
    const q = await openKbPage(b, null, '?kbmode=' + mode, ctx); await q.pg.setViewportSize({ width: 390, height: 699 }); await q.W(300);
    if (who) { await q.E(() => { setWho('jason', true) }); await q.W(500) }
    await q.pg.evaluate(src => { const d = document.querySelector('.device'), F = (0, eval)(src); let kb = d.classList.contains('kb'); window.__fade = null;   // 摘 .kb 后的下一帧记下：在淡入的元素、其中有没有选球场那块、外壳有没有 .kbback
      new MutationObserver(() => { const k = d.classList.contains('kb'); if (kb && !k && !window.__fade) requestAnimationFrame(() => { const an = F(); window.__fade = { n: an.length, who: an.map(a => String(a.effect.target.className).split(' ')[0]), vp: an.some(a => !!a.effect.target.querySelector(':scope > .vp')), back: d.classList.contains('kbback') } }); kb = k }).observe(d, { attributes: true, attributeFilter: ['class'] }) }, FADE.toString());
    return q;
  }
  const fadeFlow = async (q, id) => { await q.pg.evaluate(i => document.getElementById(i).focus(), id); await q.W(1600); const on = await q.E(() => document.querySelector('.device').classList.contains('kb')); await q.E(() => document.activeElement.blur()); await q.W(1600); return { on, f: await q.E(() => window.__fade) } };
  for (const mode of ['js', 'aria']) {
    p = await fadeOpen(mode); await p.E(() => { ngInit(); NG.search = true; drawCreate() }); await p.W(700);
    const { on, f } = await fadeFlow(p, 'ngQ');
    const af = await p.pg.evaluate(src => { const F = (0, eval)(src), ops = [...document.querySelectorAll('.iv .kbhide')].filter(e => e.getClientRects().length).map(e => +getComputedStyle(e).opacity); return { left: F().length, back: document.querySelector('.device').classList.contains('kbback'), op: Math.min(...ops) } }, FADE.toString());
    T(`#1351 ${mode}：发起球局搜球场后收键盘，重新出现的块在淡入（开关开）`, on && !!f && f.n > 0 && f.back, { on, f });
    T(`#1351 ${mode}：选球场开着时那块不淡入（刚填的框不闪）`, !!f && !f.vp, f);
    T(`#1351 ${mode}：淡入结束不留痕（没有残留动画、.kbback 已摘、块完全不透明）`, af.left === 0 && !af.back && af.op === 1, af);
    await p.E(() => { const x = document.querySelector('.iv-days button:not(.on)'); x && x.click() }); await p.W(60);
    const re = await p.pg.evaluate(src => (0, eval)(src)().length, FADE.toString()); T(`#1351 ${mode}：之后点选项重画不再淡入`, re === 0, re);
    T(`#1351 ${mode}：没有页面报错`, p.errs.length === 0, p.errs); await p.ctx.close();
  }
  p = await fadeOpen('js', { who: false }); await p.E(() => document.querySelector('[data-demo="invsend"]').click()); await p.W(900);
  { const { on, f } = await fadeFlow(p, 'ivNote');
    T('#1351 约 TA 说一句（精简视图）：收键盘时表头 / 快捷短语 / 脚注淡入，折起的选项区不出来也不淡入', on && !!f && f.who.includes('iv-h') && !f.who.includes('kbhide'), { on, f }); await p.ctx.close() }
  p = await fadeOpen('js', { rm: true }); await p.E(() => { ngInit(); NG.search = true; drawCreate() }); await p.W(700);
  { const { on, f } = await fadeFlow(p, 'ngQ'); T('#1351 系统开了「减少动态效果」：不淡入', on && !!f && f.n === 0, { on, f }); await p.ctx.close() }
  p = await fadeOpen('js', { ff: null }); await p.E(() => { ngInit(); NG.search = true; drawCreate() }); await p.W(700);
  { const { on, f } = await fadeFlow(p, 'ngQ'); T('#1351 开关关（正式站默认）：不淡入、外壳不加 .kbback', on && !!f && f.n === 0 && !f.back, { on, f }); await p.ctx.close() }
  await b.close(); console.log(`kb_anchor: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
