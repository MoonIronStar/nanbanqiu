// Issue #951 P0：键盘逐帧时间线记录器（src/pwa/script/0286）+ iOS 键盘保真替身（tests/lib/ios_kb_model.js）。只测量，不改行为。
// ① 逐条验证替身的真实性清单（用例名里的 [id] 被 tests/unit/ios_kb_model 守着）；② 在当前代码（kbmode=js）上跑出基线数字（"测量：" 行，不设阈值，P1/P2 对照用）。
// 口径守卫：reversals / grayVV / grayIdle / endFull / settleMs 的算法由 tests/unit/ios_kb_model 的合成帧守；本文件只证明记录器在真页面里录得出、摘要字段有限。
// 替身未覆盖：真滚动 / 真键盘动画 / 微信 WKWebView（只有真机）；Chromium 聚焦不会平移页面。
const { chromium } = require('playwright'); const { openKbPage } = require('../lib/kb_page.js');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))) };
async function run(b, opts, tag) {
  const { ctx, pg, E, W, errs, open } = await openKbPage(b, opts, '?dbg'); await open();
  const vvNow = () => E(() => ({ h: visualViewport.height, top: visualViewport.offsetTop, n: __iosKb.log.length }));
  const base = await vvNow();
  await E(() => document.getElementById('rkQ').focus()); await W(100); const at100 = await vvNow(); await W(450); const after = await vvNow();
  await W(1900); const open2 = await E(() => { const r = NBQ_KBTL.log.filter(x => x.ev === 'focusin').pop(); return r && { sum: r.sum, n: r.frames.length, act: r.act, env: r.env, mode: r.mode } });
  return { ctx, pg, E, W, vvNow, base, at100, after, open: open2, errs, tag };
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium' });
  // ---- 标签页：晚到 + 离散 + 平移 + 地址栏不计入 ----
  let r = await run(b, { kind: 'tab', barH: 50 }, 'tab'); let { E, W } = r;
  T('[late] 标签页：聚焦后 100ms vv 还没变（晚到）', r.at100.h === r.base.h && r.at100.n === 0, [r.base, r.at100]);
  T('[late] 标签页：动画结束后才更新', r.after.h !== r.base.h, r.after);
  T('[discrete] 开键盘只更新一次，不是逐帧', r.after.n === 1, r.after);
  T('[pan] 开键盘后 offsetTop = 平移 18', r.after.top === 18, r.after);
  T('[bar] vv.height = 844 - 336 - 50（地址栏不计入）', r.after.h === 844 - 336 - 50, r.after);
  T('记录器：聚焦后录到 2 秒的逐帧（≥60 帧）、活动元素 = INPUT#rkQ、环境 = safari-tab', r.open && r.open.n >= 60 && r.open.act === 'INPUT#rkQ' && r.open.env === 'safari-tab' && r.open.mode === 'js', r.open);
  T('记录器：摘要字段齐全且都是有限数', r.open && ['maxStep', 'reversals', 'grayVV', 'grayIdle', 'settleMs', 'scrMax', 'scrRev', 'panMax', 'scrollJump'].every(k => Number.isFinite(r.open.sum[k])), r.open);
  T('[M14] 记录器：替身平移 18px 在摘要里量得到（panMax = 18，屏幕位移 scrMax ≥ 17），记录头带过渡属性与类名', r.open.sum.panMax === 18 && r.open.sum.scrMax >= 17 && await E(() => { const x = NBQ_KBTL.log.filter(l => l.ev === 'focusin').pop(); return typeof x.tr === 'string' && typeof x.cls0 === 'string' && typeof x.cls1 === 'string' }), r.open.sum);
  T('[M15] 记录器浮层带「过渡 / 类 / 终帧缝」三项读数（真机截图即可读，不必复制 JSON）', await E(() => { const t = [...document.querySelectorAll('pre')].map(x => x.textContent).find(t => t.includes('最大单帧')) || ''; return /过渡\S* 类\S*→\S*/.test(t) && /终帧 弹层下沿-?\d+ 可视区-?\d+\+-?\d+ 缝-?\d+/.test(t) }), await E(() => [...document.querySelectorAll('pre')].map(x => x.textContent).find(t => t.includes('最大单帧')) || ''));
  console.log('测量：标签页 聚焦', JSON.stringify(r.open.sum));
  // ---- K2a：浮层「请求→实际」；点选类（键盘开着点非输入框）；整页流程容器的滚动 ----
  const line1 = await E(() => [...document.querySelectorAll('pre')].map(x => x.textContent).find(t => t.includes('最大单帧')).split('\n')[0]);
  T('[K2a] 浮层第一行 = 请求 默认(非 iOS) → 实际 js，没有回落警告（12-16 起开关各环境默认开，只对 iOS 生效；这里替身不是 iOS；ADR 0030 S4）', line1 === '请求 默认(非 iOS) → 实际 js', line1);
  await E(() => { const x = document.createElement('button'); x.id = 'tapx'; x.className = 'pick-row on'; x.textContent = 'x'; document.body.appendChild(x); document.getElementById('rkQ').focus() }); await W(60);
  const nTap0 = await E(() => NBQ_KBTL.log.filter(l => l.ev === 'tap').length);
  await E(() => document.getElementById('tapx').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await W(2200);
  const tap = await E(() => { const t = NBQ_KBTL.log.filter(l => l.ev === 'tap'); const x = t[t.length - 1]; return { n: t.length, tgt: x && x.tgt, frames: x ? x.frames.length : 0, sum: !!(x && x.sum), act: x && x.act } });
  T('[K2a] 键盘开着点按钮：多一条 tap 记录，tgt = BUTTON#tapx.pick-row（标签#id.首个类），录满 2 秒并出摘要，活动元素仍是输入框', tap.n === nTap0 + 1 && tap.tgt === 'BUTTON#tapx.pick-row' && tap.frames >= 60 && tap.sum && tap.act === 'INPUT#rkQ', tap);
  await E(() => document.getElementById('rkQ').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await W(50);
  T('[K2a] 点输入框自己不算点选（交给 focusin 记录）', await E(() => NBQ_KBTL.log.filter(l => l.ev === 'tap').length) === tap.n);
  await E(() => document.activeElement.blur()); await W(100);
  await E(() => document.getElementById('tapx').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await W(50);
  T('[K2a] 没有输入框聚焦时点按钮不录（键盘没开，零干扰）', await E(() => NBQ_KBTL.log.filter(l => l.ev === 'tap').length) === tap.n);
  await E(() => { const n = document.createElement('div'); n.id = 'nbqflow'; n.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:100px;overflow:auto;opacity:.01'; n.innerHTML = '<div style="height:1000px"></div>'; document.body.appendChild(n); document.getElementById('rkQ').focus() }); await W(200);
  await E(() => { document.getElementById('nbqflow').scrollTop = 150 }); await W(2100);
  const fl = await E(() => { const x = NBQ_KBTL.log.filter(l => l.ev === 'focusin').pop(); return x && x.sum && { j: x.sum.flowJump, e: x.sum.flowEnd, sj: x.sum.scrollJump } });
  T('[K2a] #nbqflow 内部滚动 150：flowJump = 150、flowEnd = 150，window 的 scrollJump 看不见（= 0）', fl && fl.j === 150 && fl.e === 150 && fl.sj === 0, fl);
  await E(() => document.getElementById('nbqflow').remove());
  // [noblur]：不经任何 focus 事件把键盘收掉（点空白 / 输入框被移除）——记录器仍要在下一次聚焦 / 失焦时才开录，替身自己要能收
  // Chromium 移除焦点元素时会补发 focusout（iOS 不会，所以这里不能靠它）：先移除并等事件落定，再清零计数，只数「替身收键盘」自己引发的 focus 事件
  await E(() => { document.getElementById('rkQ').remove() }); await W(100);
  await E(() => { window.__fev = 0; addEventListener('focusin', () => __fev++); addEventListener('focusout', () => __fev++); __iosKb.close() }); await W(450); const gone = await r.vvNow();
  T('[noblur] 元素被移除、无 focusout，替身仍能收键盘（vv 回到 844、偏移归零）', gone.h === 844 && gone.top === 0, gone);
  T('[noblur] 替身收键盘本身不派发任何 focusin / focusout', await E(() => window.__fev) === 0);
  await r.ctx.close();
  {   // 请求本构建没有的模式（aria9；aria/aria1–3 自 K1a-2 #1081 起已存在）：静默回落 js——浮层必须点明（12-02 13:17 两臂同代码的教训）
    const q = await openKbPage(b, { kind: 'tab' }, '?dbg&kbmode=aria9'); await q.open();
    const l = await q.E(() => [...document.querySelectorAll('pre')].map(x => x.textContent).find(t => t.includes('键盘时间线') || t.includes('请求')).split('\n')[0]);
    const rec = await q.E(() => { document.getElementById('rkQ').focus(); return 1 }); await q.W(2300);
    const rr = await q.E(() => { const x = NBQ_KBTL.log.filter(l => l.ev === 'focusin').pop(); return x && { req: x.req, mode: x.mode } });
    T('[K2a] ?kbmode=aria9（本构建没有）：浮层写「请求 aria9 → 实际 js ⚠回落」，记录头 req=aria9 / mode=js', /^请求 aria9 → 实际 js\s+⚠回落/.test(l) && rr && rr.req === 'aria9' && rr.mode === 'js', [l, rr]);
    await q.ctx.close();
  }
  // ---- 标签页：先聚焦、再失焦（走 focusout），测收起侧；并记基线 ----
  r = await run(b, { kind: 'tab' }, 'tab2'); ({ E, W } = r);
  await E(() => document.activeElement.blur()); await W(2400);
  const out = await E(() => { const x = NBQ_KBTL.log.filter(x => x.ev === 'focusout').pop(); return x && { sum: x.sum, n: x.frames.length } });
  T('记录器：失焦后也录 2 秒并出摘要', out && out.n >= 60 && !!out.sum, out);
  console.log('测量：标签页 失焦', JSON.stringify(out && out.sum));
  await r.ctx.close();
  // ---- 切换输入框：键盘不收 ----
  r = await run(b, { kind: 'tab' }, 'sw'); ({ E, W } = r);
  const sw = await E(async () => { const seen = []; addEventListener('focusout', () => seen.push(__iosKb.S.open)); const i = document.querySelector('#sheet input, #sheet textarea'); const j = document.createElement('input'); j.id = 'x2'; j.style.cssText = 'position:absolute;top:0;left:0;opacity:.01'; document.body.appendChild(j); j.focus(); await new Promise(x => setTimeout(x, 200)); await new Promise(x => setTimeout(x, 500)); return { open: __iosKb.S.open, n: __iosKb.log.length, seen, closes: __iosKb.log.filter(l => l.kind === 'close').length } });
  T('[switch] 输入框之间切换：键盘不收、不多出一次更新', sw.open && sw.n === 1 && sw.closes === 0 && sw.seen.length > 0 && sw.seen.every(Boolean), sw);   // seen = 每次 focusout 当刻键盘是否仍算开着：删掉 50ms 判定会变 false
  await r.ctx.close();
  // ---- M13：外壳节点被换掉（重渲染）——记录器每帧重新取节点并先断言它还在页面里，不读已脱离节点的 0 值 ----
  r = await run(b, { kind: 'tab' }, 'swap'); ({ E, W } = r);
  await E(() => { const x = document.createElement('input'); x.id = 'kbx'; x.style.cssText = 'position:absolute;top:0;left:0;opacity:.01'; document.body.appendChild(x); x.focus() }); await W(50);
  await E(() => { const o = document.querySelector('.device'), n = document.createElement('div'); n.className = o.className; n.style.cssText = o.style.cssText; while (o.firstChild) n.appendChild(o.firstChild); o.replaceWith(n) }); await W(2300);
  const sw2 = await E(() => { const x = NBQ_KBTL.log.filter(x => x.ev === 'focusin').pop(); return x && { sum: x.sum, miss: x.miss | 0, n: x.frames.length, zero: x.frames.filter(f => f.dB === 0).length } });
  T('[M13] 外壳被换掉后：没有读到脱离节点的 0 值帧，灰底帧为 0', sw2 && sw2.zero === 0 && sw2.sum.grayVV === 0, sw2);
  await r.ctx.close();
  // ---- 主屏：当刻更新；stick：收起后偏移不归零 ----
  r = await run(b, { kind: 'standalone', stick: true }, 'sa'); ({ E, W } = r);
  T('[late] 主屏：聚焦后 100ms 内已更新', r.at100.h !== r.base.h, [r.base, r.at100]);
  await E(() => document.activeElement.blur()); await W(2400);
  const st = await E(() => ({ top: visualViewport.offsetTop, h: visualViewport.height, rec: NBQ_KBTL.log.filter(x => x.ev === 'focusout').pop().sum }));
  T('[stick] 收起后 vv.height 回到 844 但 offsetTop 仍 = 18，摘要 endVvTop = 18', st.h === 844 && st.top === 18 && st.rec.endVvTop === 18, st);
  console.log('测量：主屏+stick 失焦', JSON.stringify(st.rec));
  // ---- [M16] 键盘自己收了：聚焦着、键盘升起过、又收了，没有 focusout（真机第四轮）。浮层要说出来，并带距聚焦毫秒数与此前最近事件；正常失焦收键盘不算 ----
  let g = await openKbPage(b, { kind: 'tab', barH: 50 }, '?dbg'); await g.open(); await g.E(() => document.getElementById('rkQ').focus()); await g.W(800);
  await g.E(() => { __iosKb.close() }); await g.W(400);
  const kg = await g.E(() => { const x = NBQ_KBTL.log.filter(l => l.ev === 'kbgone').pop(), t = [...document.querySelectorAll('pre')].map(e => e.textContent).find(s => s.includes('键盘自己收了')) || ''; return { x: x && { since: x.since, act: x.act, n: x.trail.length, kinds: x.trail.map(y => y.k) }, t } });
  T('[M16] 键盘自己收了（仍聚焦、无 focusout）：记一条 kbgone，带距聚焦毫秒数、此前最近事件，浮层说出来', kg.x && kg.x.act === 'INPUT#rkQ' && kg.x.since > 0 && kg.x.n >= 2 && kg.x.kinds.includes('focusin') && kg.x.kinds.includes('vvR') && /键盘自己收了：聚焦后\d+ms/.test(kg.t) && /此前：/.test(kg.t), kg);
  await g.ctx.close();
  g = await openKbPage(b, { kind: 'tab', barH: 50 }, '?dbg'); await g.open(); await g.E(() => document.getElementById('rkQ').focus()); await g.W(800);
  await g.E(() => document.activeElement.blur()); await g.W(800);
  const norm = await g.E(() => NBQ_KBTL.log.filter(l => l.ev === 'kbgone').length);
  T('[M16] 正常失焦收键盘（有 focusout）不记 kbgone', norm === 0, norm);
  await g.ctx.close();
  // ---- [pick] 点选后键盘收得多快（X1 的数字口径，#951）：tap 记录的摘要有 点下→失焦 / 摘 .kb / 键盘下去；读数不能被随后的 focusout 记录盖掉 ----
  g = await openKbPage(b, { kind: 'tab', barH: 50 }, '?dbg'); await g.open();
  const sy = await g.E(() => { const f = (t, typing, vvH, kb) => ({ t, vvH, vvTop: 0, innerH: 800, dT: 0, dB: 800, sT: 0, sB: 800, typing, y: 0, kb }); const a = NBQ_KBTL.analyze([f(0, true, 450, true), f(100, false, 450, true), f(250, false, 450, false), f(300, false, 800, false)]), n = NBQ_KBTL.analyze([f(0, true, 450, true), f(100, true, 450, true)]); return [a.blurMs, a.kbOffMs, a.vvBackMs, n.blurMs, n.kbOffMs, n.vvBackMs] });
  T('[pick] 摘要口径：失焦 100 / 摘 .kb 250 / 键盘下去 300；没发生记 -1', JSON.stringify(sy) === '[100,250,300,-1,-1,-1]', sy);
  await g.E(() => { const x = document.createElement('button'); x.id = 'pickx'; x.textContent = 'x'; document.body.appendChild(x); document.getElementById('rkQ').focus() }); await g.W(800);
  await g.E(() => { const x = document.getElementById('pickx'); x.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); setTimeout(() => document.activeElement.blur(), 80) }); await g.W(2600);
  const pk = await g.E(() => { const t = [...document.querySelectorAll('pre')].map(e => e.textContent).find(s => s.includes('最大单帧')) || '', r = NBQ_KBTL.log.filter(l => l.ev === 'tap').pop(); return { head: t.split('\n')[1], line: t.split('\n').find(l => l.startsWith('点选')), s: r && r.sum && [r.sum.blurMs, r.sum.kbOffMs, r.sum.vvBackMs] } });
  T('[pick] 点选后失焦：tap 摘要三个时刻都量到（≥0），键盘下去不早于失焦', pk.s && pk.s.every(v => v >= 0) && pk.s[2] >= pk.s[0], pk);
  T('[pick] 浮层主体已换成 focusout 记录时，「点选」那行仍在、带三个毫秒数', /^focusout/.test(pk.head || '') && /^点选 BUTTON#pickx：.*失焦\d+ms 摘kb\d+ms 键盘下去\d+ms$/.test(pk.line || ''), pk);
  const cp = await g.E(() => { let got = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: v => { got = v; return Promise.resolve() } } }); document.getElementById('rkQ').focus(); const n0 = NBQ_KBTL.log.filter(l => l.ev === 'tap').length, c = [...document.querySelectorAll('pre button')].pop(); c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); const n1 = NBQ_KBTL.log.filter(l => l.ev === 'tap').length; c.click(); const j = JSON.parse(got || '{}'); return { added: n1 - n0, tgt: j.pick && j.pick.tgt, sum: !!(j.pick && j.pick.sum) } });
  T('[pick] 「复制」带上最近一次点选（pick.tgt / pick.sum）；点浮层自己的按钮不算点选', cp.added === 0 && cp.tgt === 'BUTTON#pickx' && cp.sum, cp);
  await g.ctx.close();
  T('页面没有报错', r.errs.length === 0, r.errs);
  await r.ctx.close(); await b.close();
  console.log(`kb_timeline: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
