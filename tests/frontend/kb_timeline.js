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
  // [noblur]：不经任何 focus 事件把键盘收掉（点空白 / 输入框被移除）——记录器仍要在下一次聚焦 / 失焦时才开录，替身自己要能收
  // Chromium 移除焦点元素时会补发 focusout（iOS 不会，所以这里不能靠它）：先移除并等事件落定，再清零计数，只数「替身收键盘」自己引发的 focus 事件
  await E(() => { document.getElementById('rkQ').remove() }); await W(100);
  await E(() => { window.__fev = 0; addEventListener('focusin', () => __fev++); addEventListener('focusout', () => __fev++); __iosKb.close() }); await W(450); const gone = await r.vvNow();
  T('[noblur] 元素被移除、无 focusout，替身仍能收键盘（vv 回到 844、偏移归零）', gone.h === 844 && gone.top === 0, gone);
  T('[noblur] 替身收键盘本身不派发任何 focusin / focusout', await E(() => window.__fev) === 0);
  await r.ctx.close();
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
  // ---- [pick] 点选类记录：打字时点了别的东西（搜索结果）才开录；摘要里有「点选→失焦 / 键盘下去 / 摘 .kb」三个时刻 ----
  g = await openKbPage(b, { kind: 'tab', barH: 50 }, '?dbg&kbmode=aria'); await g.open(); await g.E(() => document.getElementById('rkQ').focus()); await g.W(800);
  await g.E(() => { const x = document.querySelector('#rkLs button'); x && x.click() }); await g.W(2300);
  const pk = await g.E(() => { const x = NBQ_KBTL.log.filter(l => /^click:/.test(l.ev)).pop(); return x && { ev: x.ev, n: x.frames.length, s: x.sum } });
  T('[pick] 打字时点搜索结果：记一条 click: 开头的记录，摘要有 blurMs / vvBackMs / kbOffMs 三个字段', pk && pk.n >= 60 && ['blurMs', 'vvBackMs', 'kbOffMs'].every(k => Number.isFinite(pk.s[k])), pk);
  const nIn = await g.E(() => { const q = document.getElementById('rkQ'); q.focus(); const n0 = NBQ_KBTL.log.filter(l => /^click:/.test(l.ev)).length; q.click(); return NBQ_KBTL.log.filter(l => /^click:/.test(l.ev)).length - n0 });
  T('[pick] 点输入框自己不算点选（不开 click: 记录）', nIn === 0, nIn);
  // 摘要口径：合成帧（blur 在 t=100，键盘下去在 t=300，摘类在 t=250）
  const sy = await g.E(() => { const f = (t, typing, vvH, kb) => ({ t, vvH, vvTop: 0, innerH: 800, dT: 0, dB: 800, sT: 0, sB: 800, typing, y: 0, kb }); return NBQ_KBTL.analyze([f(0, true, 450, true), f(100, false, 450, true), f(250, false, 450, false), f(300, false, 800, false)]) });
  T('[pick] 摘要口径：blurMs=100、kbOffMs=250、vvBackMs=300', sy.blurMs === 100 && sy.kbOffMs === 250 && sy.vvBackMs === 300, sy);
  await g.ctx.close();
  T('页面没有报错', r.errs.length === 0, r.errs);
  await r.ctx.close(); await b.close();
  console.log(`kb_timeline: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
