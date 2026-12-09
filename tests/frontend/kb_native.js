// Issue #951 P1：?kbmode=native|lift 实验开关（默认关）。native = 弹层贴顶（聚焦 / 失焦各整屏跳一次）；lift = 保持贴底、底边抬到预估键盘上沿 + 过渡（无瞬移）。用 iOS 键盘保真替身（tests/lib/ios_kb_model.js）同流程对照 js / native。
// 退出标准①②的可自动化部分：native 下外壳在整个过程中一帧都不动（dT=0、dB=整屏）；弹层落在「整屏 - 键盘」之上；收起后类自己摘掉。
// js（现状）作对照：同样的替身下外壳会缩高 / 位移（证明这个测试会红，也给 P2 留基线）。替身未覆盖：真滚动 / 微信 / 真键盘曲线，真机另测（owner-todo kb-native-device-compare）。
const { chromium } = require('playwright'); const { openKbPage } = require('../lib/kb_page.js');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))) };
const shSteps = fr => Math.max(0, ...fr.slice(1).flatMap((f, i) => [Math.abs(f.sT - fr[i].sT), Math.abs(f.sB - fr[i].sB)]));
const devSteps = fr => Math.max(0, ...fr.slice(1).flatMap((f, i) => [Math.abs(f.dT - fr[i].dT), Math.abs(f.dB - fr[i].dB)]));
const cls = () => { const d = document.querySelector('.device'); return { kb: d.classList.contains('kb'), kbn: d.classList.contains('kbn'), kbl: d.classList.contains('kbl'), tf: d.style.transform, vvh: d.style.getPropertyValue('--vvh') } };
async function flow(b, model, query, tag) {
  const p = await openKbPage(b, model, query); const { E, W } = p; await E(() => { setWho('jason', true) }); await W(400);
  await E(() => { openSheet('<div style="height:600px">x</div><input id="tq">', false) }); await W(600);   // 普通弹层（非 .top）：球拍弹层本来就贴顶，量不出贴顶 / 抬升的差别
  await E(() => document.getElementById('tq').focus()); await W(60); const c0 = await E(cls); await W(2300);
  const fin = await E(() => { const r = NBQ_KBTL.log.filter(x => x.ev === 'focusin').pop(), s = document.getElementById('sheet').getBoundingClientRect(), d = document.querySelector('.device').getBoundingClientRect(); return { frames: r.frames, mode: r.mode, sT: s.top, sB: s.bottom, dT: d.top, dB: d.bottom, ih: innerHeight, sh: document.getElementById('sheet').className } });
  await E(() => document.activeElement.blur()); await W(120); const c1 = await E(cls); await W(2300);
  const out = await E(() => ({ fr: NBQ_KBTL.log.filter(x => x.ev === 'focusout').pop().frames, c: null }));
  return { ...p, c0, c1, fin, out, tag };
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium' });
  // ---- 开关：默认 js；?kbmode=native 记住；?kbmode=js 清除；存储不可用也不崩 ----
  const mk = async q => { const p = await openKbPage(b, { kind: 'tab' }, q); const m = await p.E(() => ({ m: NBQ_KBMODE, ls: localStorage.getItem('nbq_kbmode') })); await p.pg.close(); return { ...m, p } };
  let m = await mk('?dbg'); T('默认 = js，不写存储', m.m === 'js' && m.ls === null, m); await m.p.ctx.close();
  m = await mk('?dbg&kbmode=native'); const ctx = m.p.ctx; T('?kbmode=native → native，并记住', m.m === 'native' && m.ls === 'native', m);
  let lf = await mk('?dbg&kbmode=lift'); T('?dbg&kbmode=lift → lift，并记住', lf.m === 'lift' && lf.ls === 'lift', lf); await lf.p.ctx.close();
  lf = await mk('?dbg&kbmode=foo'); T('未知取值 → js，不写存储', lf.m === 'js' && lf.ls === null, lf); await lf.p.ctx.close();
  lf = await mk('?kbmode=lift'); T('不带 ?dbg 的 ?kbmode=lift：本次生效但不写存储', lf.m === 'lift' && lf.ls === null, lf); await lf.p.ctx.close();
  let nd = await mk('?kbmode=native'); T('不带 ?dbg 的 ?kbmode=native：本次生效但不写存储（别人发的链接不能永久切走正式用户）', nd.m === 'native' && nd.ls === null, nd); await nd.p.ctx.close();
  const pg2 = await openKbPage(b, {}, '?dbg', ctx); const again = await pg2.E(() => NBQ_KBMODE); T('下次不带参数仍是 native（主屏图标 / 微信里改不了网址）', again === 'native', again); await pg2.pg.close();
  const pg3 = await openKbPage(b, {}, '?dbg&kbmode=js', ctx); const back = await pg3.E(() => ({ m: NBQ_KBMODE, ls: localStorage.getItem('nbq_kbmode') })); T('?kbmode=js → 回到 js 并清除记忆', back.m === 'js' && back.ls === null, back); await pg3.pg.close(); await ctx.close();
  // ---- 记住的模式 7 天后（页面时钟是替身，时差在页面里算）自动回到 js（R002：12-03 实验模式残留在正式站，聊天弹层不见）；没有时刻的旧记录先补时刻、本次照用 ----
  const age = async (at) => { const c = await b.newContext(); await c.addInitScript(a => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('nbq_kbmode', 'native'); a === null ? localStorage.removeItem('nbq_kbmode_at') : localStorage.setItem('nbq_kbmode_at', String(Date.now() - a)) } }, at);
    const p = await openKbPage(b, {}, '?dbg', c); const r = await p.E(() => ({ m: NBQ_KBMODE, ls: localStorage.getItem('nbq_kbmode'), at: localStorage.getItem('nbq_kbmode_at'), d: Date.now() - +localStorage.getItem('nbq_kbmode_at') })); await c.close(); return r };
  let ag = await age(8 * 864e5); T('记住超过 7 天 → 回到 js 并清掉两个键', ag.m === 'js' && ag.ls === null && ag.at === null, ag);
  ag = await age(864e5); T('记住 1 天 → 仍是 native', ag.m === 'native' && ag.ls === 'native', ag);
  ag = await age(null); T('旧记录没有时刻 → 本次仍 native，并补上写入时刻（7 天后过期）', ag.m === 'native' && ag.at !== null && ag.d >= 0 && ag.d < 6e4, ag);
  // ---- 实验模式常驻「换回」按钮（R002）：不带 ?dbg 也看得见（残留在正式站时用户靠它退出），点一下回到 js 并清记忆；默认 js 没有 ----
  { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('nbq_kbmode', 'native'); localStorage.setItem('nbq_kbmode_at', String(Date.now())) } });
    const p = await openKbPage(b, {}, '?x=1', c); const has = await p.pg.isVisible('#nbqKbExit'); T('记住的实验模式、不带 ?dbg → 有「实验模式中 · 换回」按钮', has);
    if (has) { await Promise.all([p.pg.waitForNavigation(), p.pg.click('#nbqKbExit')]); await p.W(700);
      const r = await p.E(() => ({ m: NBQ_KBMODE, ls: localStorage.getItem('nbq_kbmode'), at: localStorage.getItem('nbq_kbmode_at'), btn: !!document.getElementById('nbqKbExit'), q: location.search })); T('点换回 → js、两个键清掉、按钮消失、其余参数保留', r.m === 'js' && r.ls === null && r.at === null && !r.btn && /x=1/.test(r.q), r) }
    await c.close();
    const d = await openKbPage(b, {}, '?dbg'); T('默认 js 没有换回按钮', !(await d.pg.$('#nbqKbExit'))); await d.ctx.close() }
  // ---- 同一替身、同一流程：js 对照 vs native ----
  for (const [kind, model] of [['标签页', { kind: 'tab', barH: 50 }], ['主屏+iOS26', { kind: 'standalone', stick: true }]]) {
    const js = await flow(b, model, '?dbg', 'js'), nat = await flow(b, model, '?dbg&kbmode=native', 'native'), lift = await flow(b, model, '?dbg&kbmode=lift', 'lift'); const kbH = 336;
    const jsStep = Math.max(devSteps(js.fin.frames), devSteps(js.out.fr)), natStep = Math.max(devSteps(nat.fin.frames), devSteps(nat.out.fr));
    console.log(`测量：${kind} 外壳最大单帧位移 js=${jsStep} native=${natStep}`);
    T(`${kind} 对照：js 现状下外壳会动（测试能变红）`, jsStep > 12, jsStep);
    T(`${kind} native：聚焦 → 外壳一帧都不动（聚焦与失焦全过程单帧位移 0）`, natStep === 0 && nat.fin.mode === 'native', { natStep, mode: nat.fin.mode });
    T(`${kind} native：聚焦同一刻（60ms 内、vv 还没更新）已加 .kb .kbn，不写 transform / --vvh`, nat.c0.kb && nat.c0.kbn && !nat.c0.tf && !nat.c0.vvh, nat.c0);
    T(`${kind} native：外壳 = 整屏，弹层落在键盘上方、顶部不越过状态栏`, nat.fin.dT === 0 && nat.fin.dB === nat.fin.ih && nat.fin.sB <= nat.fin.ih - kbH && nat.fin.sT >= 0, nat.fin);
    T(`${kind} native：失焦 120ms 内类摘掉（弹层回到底部），不等键盘动画`, !nat.c1.kb && !nat.c1.kbn, nat.c1);
    T(`${kind} js：默认模式行为不变（聚焦同一刻没有 .kbn；.kbn 只属于 native）`, !js.c0.kbn, js.c0);
    T(`${kind}：页面没有报错`, js.errs.length === 0 && nat.errs.length === 0, [js.errs, nat.errs]);
    // lift：同样外壳不动；聚焦同一刻加 .kbl .kbn；弹层保持贴底、底边抬到预估键盘上沿；聚焦 / 失焦全过程弹层没有「瞬移」（单帧位移远小于 native 的整屏跳）
    const liftDev = Math.max(devSteps(lift.fin.frames), devSteps(lift.out.fr)), natSh = Math.max(shSteps(nat.fin.frames), shSteps(nat.out.fr)), liftSh = Math.max(shSteps(lift.fin.frames), shSteps(lift.out.fr));
    console.log(`测量：${kind} 弹层最大单帧位移 native=${Math.round(natSh)} lift=${Math.round(liftSh)}`);
    T(`${kind} lift：外壳一帧都不动`, liftDev === 0 && lift.fin.mode === 'lift', { liftDev, mode: lift.fin.mode });
    T(`${kind} lift：聚焦同一刻已加 .kbl .kbn，不写 transform / --vvh`, lift.c0.kb && lift.c0.kbn && lift.c0.kbl && !lift.c0.tf && !lift.c0.vvh, lift.c0);
    T(`${kind} lift：弹层仍贴底，底边抬到键盘上方（≤ 整屏 - 336）`, lift.fin.sB <= lift.fin.ih - 336 && lift.fin.sB >= lift.fin.ih - 360 - 2, lift.fin);
    T(`${kind} lift：失焦 120ms 内类摘掉（.kbl 常驻）`, !lift.c1.kb && !lift.c1.kbn && lift.c1.kbl, lift.c1);
    T(`${kind} 记录器：聚焦记录的第一帧是类切换前的画面（弹层仍贴底、之后一帧才跳）——捕获阶段监听`, nat.fin.frames[0].sB >= nat.fin.ih - 1 && nat.fin.frames[1].sB < nat.fin.ih - 100, { f0: nat.fin.frames[0].sB, f1: nat.fin.frames[1].sB }); // M5：改回冒泡阶段会红
    T(`${kind} 对照：native 贴顶在聚焦 / 失焦各有一次整屏跳（弹层单帧位移 > 200，记录器能量到）`, natSh > 200, natSh);
    T(`${kind} lift：弹层没有瞬移（单帧位移 < 120，且 < native 的一半）`, liftSh < 120 && liftSh < natSh / 2, { liftSh, natSh });
    T(`${kind} lift：页面没有报错`, lift.errs.length === 0, lift.errs);
    await js.ctx.close(); await nat.ctx.close(); await lift.ctx.close();
  }
  // ---- iOS 行为：点空白 / 元素被移除时没有 focusout，键盘照收 → 静默期对账把类摘掉 ----
  let p = await openKbPage(b, { kind: 'tab' }, '?dbg&kbmode=native'); await p.open(); await p.E(() => document.getElementById('rkQ').focus()); await p.W(500);
  await p.E(() => { addEventListener('focusout', e => e.stopImmediatePropagation(), true); document.getElementById('rkQ').remove(); __iosKb.close() }); await p.W(300);
  const still = await p.E(cls); await p.W(1500); const gone = await p.E(cls);
  T('native：没有 focusout 时，键盘刚收（vv 还没更新）类先不动', still.kb, still);
  T('native：vv 更新后静默 600ms，对账摘掉 .kb .kbn（元素被移除也不卡在键盘态）', !gone.kb && !gone.kbn, gone);
  await p.ctx.close();
  // ---- 输入框之间切换：不闪、不摘 ----
  p = await openKbPage(b, { kind: 'tab' }, '?dbg&kbmode=native'); await p.open(); await p.E(() => document.getElementById('rkQ').focus()); await p.W(500);
  const sw = await p.E(async () => { const j = document.createElement('input'); j.style.cssText = 'position:absolute;top:0;opacity:.01'; document.body.appendChild(j); const seen = []; new MutationObserver(() => seen.push(document.querySelector('.device').classList.contains('kb'))).observe(document.querySelector('.device'), { attributes: true, attributeFilter: ['class'] }); j.focus(); await new Promise(x => setTimeout(x, 400)); return { kb: document.querySelector('.device').classList.contains('kb'), seen } });
  T('native：输入框之间切换，.kb 始终在（没有摘了又加）', sw.kb && sw.seen.every(Boolean), sw);
  // ---- blur 后 50ms 内聚焦另一元素（真实切换路径）：不摘类；超过 50ms 才摘 ----
  p = await openKbPage(b, { kind: 'tab' }, '?dbg&kbmode=native'); await p.open(); await p.E(() => document.getElementById('rkQ').focus()); await p.W(500);
  const race = await p.E(async () => { const D = document.querySelector('.device'), j = document.createElement('input'); j.style.cssText = 'position:absolute;top:0;opacity:.01'; document.body.appendChild(j); const seen = []; new MutationObserver(() => seen.push(D.classList.contains('kb'))).observe(D, { attributes: true, attributeFilter: ['class'] }); document.activeElement.blur(); await new Promise(x => setTimeout(x, 20)); j.focus(); await new Promise(x => setTimeout(x, 300)); const a = { kb: D.classList.contains('kb'), seen: seen.slice() }; j.blur(); await new Promise(x => setTimeout(x, 120)); return { ...a, after: D.classList.contains('kb') } });
  T('native：blur 后 20ms 内聚焦另一个输入框 → .kb 没有被摘', race.kb && race.seen.every(Boolean), race);
  T('native：真的失焦（无新聚焦）120ms 后 → .kb 摘掉', race.after === false, race);
  await p.ctx.close();
  // ---- 普通弹层 / tall 弹层贴顶（球拍弹层本来就是 .top，盖不到这条规则）----
  for (const [name, tall] of [['普通弹层', false], ['tall 弹层', true]]) {
    p = await openKbPage(b, { kind: 'standalone' }, '?dbg&kbmode=native'); await p.E(() => { setWho('jason', true) }); await p.W(400);
    await p.E(t => { openSheet('<div style="height:600px">x</div><input id="tq">', t) }, tall); await p.W(600);
    const before = await p.E(() => { const r = document.getElementById('sheet').getBoundingClientRect(); return { sT: r.top, sB: r.bottom, top: document.getElementById('sheet').classList.contains('top') } });
    await p.E(() => document.getElementById('tq').focus()); await p.W(300);
    const g = await p.E(() => { const r = document.getElementById('sheet').getBoundingClientRect(), s = getComputedStyle(document.getElementById('sheet')); return { sT: r.top, sB: r.bottom, h: r.height, ih: innerHeight, pos: s.top, top: document.getElementById('sheet').classList.contains('top') } });
    T(`native ${name}：非 .top；聚焦前贴底（底边 ≈ 整屏），聚焦后贴顶且底边 ≤ 整屏 - 键盘`, !g.top && before.sB >= g.ih - 1 && g.sB <= g.ih - 336 && g.sT >= 0, { before, g });
    if (tall) T('native tall 弹层：高度 = 整屏 - 状态栏 - 顶部留白 - 预估键盘（不超过键盘上方）', g.h <= g.ih - 360 + 1 && g.h > 300, g);
    await p.ctx.close();
  }
  // ---- lift 的 CSS 契约：过渡列表含 transform（弹层滑入 / 滑出不被覆盖）、拖拽收起时无过渡、聚焦后 max-height = --kbh、--kbh 有 220px 兜底 ----
  p = await openKbPage(b, { kind: 'standalone' }, '?dbg&kbmode=lift'); await p.E(() => { setWho('jason', true) }); await p.W(400);
  await p.E(() => { openSheet('<div style="height:600px">x</div><input id="tq">', false) }); await p.W(600);
  const css0 = await p.E(() => { const s = document.getElementById('sheet'), c = getComputedStyle(s); return { tp: c.transitionProperty, mh: c.maxHeight } });
  T('lift：.sheet 的过渡列表含 transform、bottom、max-height（弹层滑入 / 滑出动画没被覆盖）', /transform/.test(css0.tp) && /bottom/.test(css0.tp) && /max-height/.test(css0.tp), css0);
  const drag = await p.E(() => { const s = document.getElementById('sheet'); s.classList.add('drag'); const t = getComputedStyle(s).transitionProperty, d = getComputedStyle(s).transitionDuration; s.classList.remove('drag'); return { t, d } });
  T('lift：拖拽收起（.drag）时 transition 关掉，手指拖动不发黏', drag.t === 'none' || /^(0s,? ?)+$/.test(drag.d), drag);
  await p.E(() => document.getElementById('tq').focus()); await p.W(700);
  const mh = await p.E(() => { const D = document.querySelector('.device'), s = document.getElementById('sheet'); return { mh: parseFloat(getComputedStyle(s).maxHeight), kbh: parseFloat((() => { const e = document.createElement('div'); e.style.height = getComputedStyle(D).getPropertyValue('--kbh'); document.body.appendChild(e); const h = e.getBoundingClientRect().height; e.remove(); return h })()), ih: innerHeight } });
  T('lift：聚焦后弹层 max-height = --kbh（≥ 220 兜底）', Math.abs(mh.mh - mh.kbh) < 1 && mh.kbh >= 220, mh);
  await p.pg.setViewportSize({ width: 375, height: 560 }); await p.W(400);
  const small = await p.E(() => { const D = document.querySelector('.device'), e = document.createElement('div'); e.style.height = getComputedStyle(D).getPropertyValue('--kbh'); document.body.appendChild(e); const h = e.getBoundingClientRect().height; e.remove(); return h });
  T('矮屏（560 高）：--kbh 不会小于 220px 兜底', small >= 220 - 0.5, small);
  await p.ctx.close();
  // ---- 用户双指放大（scale>1.02）/ 桌面宽度：native 也保持「不动」，不加类 ----
  p = await openKbPage(b, { kind: 'tab' }, '?dbg&kbmode=native'); await p.open();
  await p.E(() => { Object.defineProperty(visualViewport, 'scale', { get: () => 1.5, configurable: true }); document.getElementById('rkQ').focus() }); await p.W(200);
  T('native：用户放大（scale 1.5）时聚焦不加 .kb', !(await p.E(cls)).kb, await p.E(cls));
  await p.ctx.close();
  // ---- Issue #951 真机第三轮：点空白时 iOS 把键盘收了、输入框仍聚焦、没有 focusout（替身 noblur）。类只在失焦时摘 → 弹层停在抬起位置，下面一大片遮罩空白 ----
  for (const m of ['lift', 'native']) {
    p = await openKbPage(b, { kind: 'tab' }, '?dbg&kbmode=' + m); await p.open(); await p.E(() => document.getElementById('rkQ').focus()); await p.W(500);
    const up = await p.E(cls); await p.E(() => { __iosKb.close() }); await p.W(1500);
    const dn = { ...(await p.E(cls)), act: await p.E(() => document.activeElement.id) };
    T(`[stuck] ${m}：键盘收了但输入框仍聚焦（无 focusout）：对账摘掉 .kb .kbn，弹层回到贴底`, up.kbn && dn.act === 'rkQ' && !dn.kb && !dn.kbn, { up, dn });
    await p.E(() => { __iosKb.open() }); await p.W(1500); const re = await p.E(cls);
    T(`[stuck] ${m}：键盘在同一输入框上重新升起（无新 focusin）：类重新加上，输入框不被盖住`, re.kb && re.kbn, re);
    await p.ctx.close();
  }
  // 硬件键盘 / 键盘从未升起（vv 一直没缩）：聚焦后遇到 vv 事件不能把类摘了再让弹层乱跳（只在「见过键盘」之后才摘）
  p = await openKbPage(b, { kind: 'standalone' }, '?dbg&kbmode=lift'); await p.open(); await p.E(() => { document.getElementById('rkQ').focus(); visualViewport.dispatchEvent(new Event('scroll')) }); await p.W(1500);
  const hw = await p.E(cls); T('[stuck] lift：从没见过键盘（vv 未缩）时遇到 vv 事件，不摘类', hw.kb && hw.kbn, hw); await p.ctx.close();
  p = await openKbPage(b, { kind: 'tab' }, '?dbg&kbmode=native'); await p.open(); await p.pg.setViewportSize({ width: 900, height: 700 }); await p.W(300);
  await p.E(() => { document.getElementById('rkQ') && document.getElementById('rkQ').focus() }); await p.W(200);
  T('native：桌面宽度（>560）聚焦不加 .kb', !(await p.E(cls)).kb, await p.E(cls));
  await p.ctx.close(); await b.close();
  console.log(`kb_native: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
