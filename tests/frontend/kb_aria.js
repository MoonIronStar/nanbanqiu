// Issue #951 二期：?kbmode=aria1|aria2|aria3|aria（= aria3）——借鉴 Base UI / React Aria 的做法，分三步累加，每步可单独上真机：
//   A1 touchend 里同步 focus + 输入框瞬间离屏 + preventScroll（CSS 沿用 lift，聚焦当刻仍加 .kbn）
//   A2 不预估 360：聚焦当刻不移动弹层，等 vv resize 后实测 inset（innerHeight - vv 底边）一次到位
//   A3 页面滚动归零并锁 + 键盘自己收了仍聚焦时，再点输入框强制 blur+focus 叫回键盘
// 对照用 H8 替身（tests/lib/ios_kb_model.js 的 h8:true，【未验证假设】：键盘出现过程中输入框位置变了 → 键盘放弃）。替身只能证明「若假设成立哪种做法躲得开」，是否真如此靠真机（见 PR 描述）。
const { chromium } = require('playwright'); const { openKbPage } = require('../lib/kb_page.js');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))) };
const SHEET = '<input id="tq" style="width:100%;height:44px;box-sizing:border-box"><div style="height:600px">x</div>';
const cls = () => { const d = document.querySelector('.device'); return { kb: d.classList.contains('kb'), kbn: d.classList.contains('kbn'), kbl: d.classList.contains('kbl'), kbest: d.style.getPropertyValue('--kbest') } };
const MODELS = [['标签页', { kind: 'tab', barH: 50, h8: true }], ['主屏', { kind: 'standalone', h8: true }]];
async function setup(b, model, mode) {
  const p = await openKbPage(b, model, '?kbmode=' + mode);   // 不带 ?dbg：调试浮层会盖住弹层顶部、挡住真实 tap
   await p.E(() => { setWho('jason', true) }); await p.W(400);
  await p.pg.evaluate(h => { openSheet(h, false) }, SHEET); await p.W(600);
  await p.E(() => { window.__ev = []; const el = document.getElementById('tq'); addEventListener('focusin', e => { if (e.target === el) __ev.push({ ev: 'focusin', top: Math.round(el.getBoundingClientRect().top), tf: el.style.transform }) }, true); addEventListener('focusout', e => { if (e.target === el) __ev.push({ ev: 'focusout' }) }, true); el.addEventListener('click', () => __ev.push({ ev: 'click' })) });
  return p;
}
const snap = () => { const s = document.getElementById('sheet').getBoundingClientRect(), v = visualViewport; return { sT: s.top, sB: s.bottom, vvB: v.height + v.offsetTop, ih: innerHeight, act: document.activeElement.id, gave: __iosKb.S.gaveUp === true, vvMoved: __iosKb.S.h != null, ev: __ev.slice(), tf: document.getElementById('tq').style.transform, op: document.getElementById('tq').style.opacity } };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium' });
  // ---- 开关取值 ----
  const mk = async q => { const p = await openKbPage(b, { kind: 'tab' }, q); const m = await p.E(() => ({ m: NBQ_KBMODE, ls: localStorage.getItem('nbq_kbmode') })); await p.ctx.close(); return m };
  for (const v of ['aria', 'aria1', 'aria2', 'aria3']) { const m = await mk('?dbg&kbmode=' + v); T(`?dbg&kbmode=${v} → ${v}，并记住`, m.m === v && m.ls === v, m) }
  let m = await mk('?dbg&kbmode=aria9'); T('未知 aria9 → js，不写存储', m.m === 'js' && m.ls === null, m);
  m = await mk('?kbmode=aria'); T('不带 ?dbg 的 ?kbmode=aria：本次生效但不写存储', m.m === 'aria' && m.ls === null, m);
  // ---- 默认来源（ADR 0030 决定 2、3）：开关 NBQ_KBARIA_ON 给默认；网址 > 记住的模式 > 开关默认；默认 aria 时退出（js）也要记住、换回按钮只在非默认时出现 ----
  //   12-16 起开关各环境默认开（S4）；这里仍显式写本机强制键 nbq_ff_kbaria=1，不依赖默认值（各环境默认值由 unit/kb_js_hash J3 在沙盒里真跑验证）。
  //   Chromium 不是 iOS WebKit（CSS 不认 -webkit-touch-callout）→ 默认只给 iOS（ADR 0030 R6）；iOS 臂用 ios:true 把 CSS.supports 对这个属性改成认。
  { const seeded = async (seed, ios = true) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c.addInitScript(([x, ios]) => { for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v); if (ios) { const o = CSS.supports.bind(CSS); CSS.supports = (p, v) => p === '-webkit-touch-callout' || o(p, v) } }, [seed, ios]); return c };
    const look = async (c, q) => { const p = await openKbPage(b, {}, q, c); await p.W(300); const r = await p.E(() => ({ m: NBQ_KBMODE, def: NBQ_KBDEF, ls: localStorage.getItem('nbq_kbmode'), btn: !!document.getElementById('nbqKbExit'), line: ([...document.querySelectorAll('pre')].map(x => x.textContent).find(t => t.startsWith('请求')) || '').split('\n')[0] })); return { ...r, p } };
    const ON = { nbq_ff_kbaria: '1' };
    let c = await seeded(ON), r = await look(c, '?dbg');
    T('开关开、不带参数 → 默认 aria，不写存储、没有换回按钮，浮层写「请求 默认(开关开) → 实际 aria」', r.m === 'aria' && r.def === 'aria' && r.ls === null && !r.btn && r.line === '请求 默认(开关开) → 实际 aria', r); await c.close();
    c = await seeded({ ...ON, nbq_off: JSON.stringify(['off_kbaria']) }); r = await look(c, '?dbg');
    T('开关开但后台熄灭 off_kbaria → 回到 js、没有换回按钮', r.m === 'js' && r.def === 'js' && !r.btn, r); await c.close();
    c = await seeded(ON, false); r = await look(c, '?dbg');
    T('开关开但不是 iOS（安卓 / 电脑）→ 默认仍 js、没有换回按钮，浮层「请求 默认(非 iOS) → 实际 js」', r.m === 'js' && r.def === 'js' && !r.btn && r.line === '请求 默认(非 iOS) → 实际 js', r); await r.p.pg.close();
    r = await look(c, '?dbg&kbmode=aria'); T('不是 iOS 时手动 ?dbg&kbmode=aria 仍可试（记住 + 出换回按钮）', r.m === 'aria' && r.ls === 'aria' && r.btn, r); await c.close();
    c = await seeded({ nbq_ff_kbaria: '0' }); r = await look(c, '?dbg'); T('本机强制关 nbq_ff_kbaria=0 → js', r.m === 'js' && r.def === 'js', r); await c.close();
    c = await seeded(ON); r = await look(c, '?dbg&kbmode=aria'); T('开关开时 ?dbg&kbmode=aria = 默认本身 → 不写存储', r.m === 'aria' && r.ls === null && !r.btn, r); await r.p.pg.close();
    r = await look(c, '?dbg&kbmode=js'); T('开关开时 ?dbg&kbmode=js → js 并记住（默认变了，退出也要能记住），出现换回按钮', r.m === 'js' && r.ls === 'js' && r.btn, r); await r.p.pg.close();
    r = await look(c, '?dbg'); T('下次不带参数仍是 js（记住的退出优先于开关默认），浮层「请求 js → 实际 js」', r.m === 'js' && r.line === '请求 js → 实际 js', r);
    await Promise.all([r.p.pg.waitForNavigation(), r.p.pg.click('#nbqKbExit')]); await r.p.W(700);
    const back = await r.p.E(() => ({ m: NBQ_KBMODE, ls: localStorage.getItem('nbq_kbmode'), btn: !!document.getElementById('nbqKbExit'), q: location.search }));
    T('点换回 → 走 ?kbmode=default 回到开关默认 aria、清掉记忆、按钮消失', back.m === 'aria' && back.ls === null && !back.btn && /kbmode=default/.test(back.q), back); await c.close() }
  for (const [kind, model] of MODELS) {
    // ---- 对照：lift 在 H8 替身下（聚焦当刻就移动弹层）键盘被放弃；js 默认不受影响（不加类）----
    let p = await setup(b, model, 'lift'); await p.pg.locator('#tq').tap(); await p.W(900); let s = await p.E(snap);
    T(`${kind} 对照 lift：聚焦当刻移动弹层 → H8 替身下键盘被放弃（证明这组测试会红）`, s.gave && !s.vvMoved && s.act === 'tq', s); await p.ctx.close();
    // ---- A1：同步聚焦 + 离屏 ----
    p = await setup(b, model, 'aria1'); await p.pg.locator('#tq').tap(); await p.W(120); s = await p.E(snap);
    T(`${kind} A1：tap 当下输入框已聚焦（同步在 touchend 里），没有补发 click`, s.act === 'tq' && !s.ev.some(e => e.ev === 'click'), s);
    const fi = s.ev.find(e => e.ev === 'focusin');
    T(`${kind} A1：聚焦那一刻输入框在屏幕外（top < -1000，Safari 看不见它）`, fi && fi.top < -1000, fi);
    T(`${kind} A1：下一帧起输入框放回原处（transform / opacity 还原，不留痕）`, s.tf === '' && s.op === '', s);
    await p.W(900); s = await p.E(snap);
    T(`${kind} A1：只改聚焦方式、弹层仍在聚焦当刻抬起 → H8 替身下仍被放弃（预测：A1 单独不够，所以要 A2）`, s.gave, s); await p.ctx.close();
    // 滑动 / 不可聚焦的东西不被劫持
    p = await setup(b, model, 'aria1'); const drag = await p.E(() => { const el = document.getElementById('tq'), r = el.getBoundingClientRect(), x = r.left + 20, y = r.top + 20, T = (t, yy) => new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: yy })], changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: yy })] }); el.dispatchEvent(T('touchstart', y)); el.dispatchEvent(T('touchmove', y + 40)); const ev = T('touchend', y + 40); el.dispatchEvent(ev); return { act: document.activeElement.id, prevented: ev.defaultPrevented } });
    T(`${kind} A1：手指滑过（>10px）不当作点击聚焦，也不拦截`, drag.act !== 'tq' && !drag.prevented, drag);
    const ro = await p.E(() => { const c = document.createElement('input'); c.type = 'checkbox'; const r = document.createElement('input'); r.readOnly = true; document.getElementById('sheet').append(c, r); const out = []; for (const el of [c, r]) { const x = el.getBoundingClientRect(); const T = t => new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [new Touch({ identifier: 2, target: el, clientX: 5, clientY: 5 })], changedTouches: [new Touch({ identifier: 2, target: el, clientX: 5, clientY: 5 })] }); el.dispatchEvent(T('touchstart')); const e = T('touchend'); el.dispatchEvent(e); out.push(e.defaultPrevented) } return out });
    T(`${kind} A1：复选框 / 只读输入框不拦截（不弹键盘的不碰）`, ro.every(x => x === false), ro); await p.ctx.close();
    // ---- A2：聚焦当刻不动，实测 inset ----
    for (const v of ['aria2', 'aria']) {
      p = await setup(b, model, v);
      // 「聚焦当刻」在页面里聚焦后 30ms 读（主屏替身 50ms 就更新 vv）：同一套定时器、先建先到，机器忙也不会读晚；从外面等 40ms 再读会读到更新之后（#1280）
      await p.E(`addEventListener('focusin', () => setTimeout(() => { window.__at = { c: (${cls})(), s: (${snap})() } }, 30), { capture: true, once: true })`);
      await p.pg.locator('#tq').tap(); await p.W(60); const { c: c0, s: s0 } = await p.E(() => window.__at); await p.W(900); const c1 = await p.E(cls); s = await p.E(snap);
      T(`${kind} ${v}：聚焦当刻（vv 还没更新）不加 .kbn、弹层仍贴底`, !c0.kbn && !s0.vvMoved && s0.sB >= s0.ih - 1, { c0, sB: s0.sB, moved: s0.vvMoved });
      T(`${kind} ${v}：H8 替身下键盘没被放弃（vv 更新到了，输入框仍聚焦）`, !s.gave && s.vvMoved && s.act === 'tq', s);
      T(`${kind} ${v}：vv 更新后加 .kb .kbn，--kbest = 实测 inset（不是静态 360）`, c1.kbn && c1.kb && Math.abs(parseFloat(c1.kbest) - (s.ih - s.vvB)) <= 1 && c1.kbest !== '360px', { c1, ih: s.ih, vvB: s.vvB });
      T(`${kind} ${v}：弹层底边 = 可视区底边（缝 ≤ 2px；lift 预估 360 会差一截）`, Math.abs(s.sB - s.vvB) <= 2, { sB: s.sB, vvB: s.vvB });
      await p.E(() => document.activeElement.blur()); await p.W(900); const c2 = await p.E(cls);
      T(`${kind} ${v}：失焦后类与 --kbest 都摘掉`, !c2.kb && !c2.kbn && c2.kbest === '', c2); await p.ctx.close();
    }
    // 对照：A1 的弹层缝（静态 360）> 0，证明上面「缝 ≤ 2」量得出差别
    p = await setup(b, { ...model, h8: false }, 'lift'); await p.pg.locator('#tq').tap(); await p.W(900); s = await p.E(snap);
    T(`${kind} 对照 lift：静态 360 与实测可视区底边的缝 > 5px`, Math.abs(s.sB - s.vvB) > 5, { sB: s.sB, vvB: s.vvB }); await p.ctx.close();
    // ---- A3：滚动锁 ----
    for (const [v, want] of [['aria2', false], ['aria3', true]]) {
      p = await setup(b, model, v); await p.pg.locator('#tq').tap(); await p.W(900);
      const sc = await p.E(() => { let calls = 0; const o = window.scrollTo; window.scrollTo = (...a) => { calls++ }; Object.defineProperty(window, 'scrollY', { get: () => 68, configurable: true }); dispatchEvent(new Event('scroll')); window.scrollTo = o; return calls });
      T(`${kind} ${v}：打字时 window 滚动（iOS 自己 pan 的 68）${want ? '立刻回 0' : '不处理（A3 才有）'}`, want ? sc >= 1 : sc === 0, sc); await p.ctx.close();
    }
    p = await setup(b, model, 'aria3'); const tm = await p.E(() => { const sh = document.getElementById('sheet'), el = document.createElement('div'); el.style.cssText = 'height:30px'; sh.appendChild(el); const T = (t, y) => new TouchEvent(t, { bubbles: true, cancelable: true, touches: [new Touch({ identifier: 3, target: el, clientX: 9, clientY: y })], changedTouches: [new Touch({ identifier: 3, target: el, clientX: 9, clientY: y })] }); const typing = (document.getElementById('tq').focus(), true); const ev = T('touchmove', 20); document.querySelector('.device').dispatchEvent(ev); return { prevented: ev.defaultPrevented, typing } });
    T(`${kind} A3：打字时在不可滚动区域拖动被拦（不让页面被 pan）`, tm.prevented === true, tm);
    // 聊天框长句挪光标：正在打字且有字的框，手指拖不拦；空框照旧拦
    const cur = await p.E(() => { const el = document.getElementById('tq'); el.focus(); const drag = v => { el.value = v; const T = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [new Touch({ identifier: 9, target: el, clientX: 30, clientY: 9 })] }); el.dispatchEvent(T); return T.defaultPrevented }; const out = { text: drag('场地定在哪里比较方便呢'), empty: drag('') }; return out });
    T(`${kind} A3：正在打字的框里有字，拖动挪光标不拦（空框照旧拦）`, cur.text === false && cur.empty === true, cur);
    const ok = await p.E(() => { const sh = document.getElementById('sheet'); sh.style.overflowY = 'auto'; const el = document.createElement('div'); el.style.cssText = 'height:3000px;width:5px'; sh.appendChild(el); const T = (t, y) => new TouchEvent(t, { bubbles: true, cancelable: true, touches: [new Touch({ identifier: 4, target: el, clientX: 9, clientY: y })], changedTouches: [new Touch({ identifier: 4, target: el, clientX: 9, clientY: y })] }); const ev = T('touchmove', 20); el.dispatchEvent(ev); return ev.defaultPrevented });
    T(`${kind} A3：弹层内部能滚动的内容照常滑（不拦）`, ok === false, ok); await p.ctx.close();
    // ---- A3：键盘自己收了、输入框仍聚焦 → 再点输入框叫回键盘 ----
    for (const [v, want] of [['aria2', false], ['aria3', true]]) {
      p = await setup(b, { ...model, h8: false }, v); await p.pg.locator('#tq').tap(); await p.W(900); await p.E(() => { __iosKb.close() }); await p.W(1500);
      const dn = { ...(await p.E(cls)), ...(await p.E(snap)) };
      T(`${kind} ${v}：键盘收了但仍聚焦：对账摘类（R2d 不变）`, dn.act === 'tq' && !dn.kb && !dn.kbn, dn);
      const n0 = dn.ev.filter(e => e.ev === 'focusin').length; await p.pg.locator('#tq').tap(); await p.W(900); const up = { ...(await p.E(cls)), ...(await p.E(snap)) };
      const n1 = up.ev.filter(e => e.ev === 'focusin').length;
      T(`${kind} ${v}：再点已聚焦的输入框 ${want ? '→ 强制 blur+focus，键盘叫回来、弹层重新抬到实测位置' : '→ 不处理（A3 才有）'}`, want ? n1 === n0 + 1 && up.vvMoved && up.kbn && Math.abs(up.sB - up.vvB) <= 2 && up.act === 'tq' : n1 === n0 && !up.kbn, { n0, n1, up });
      await p.ctx.close();
    }
    // 外接键盘：键盘从没出现（vv 不变）时，再点输入框是放光标，不能 blur+focus
    p = await setup(b, { ...model, h8: false }, 'aria3'); await p.E(() => { __iosKb.open = () => { }; }); await p.pg.locator('#tq').tap(); await p.W(1200);
    const hn0 = (await p.E(snap)).ev.filter(e => e.ev === 'focusin').length; await p.pg.locator('#tq').tap(); await p.W(600); const hs = await p.E(snap);
    T(`${kind} A3：vv 从没缩过（外接键盘）时再点输入框 = 放光标，不 blur/focus`, hs.ev.filter(e => e.ev === 'focusin').length === hn0 && !hs.ev.some(e => e.ev === 'focusout'), hs); await p.ctx.close();
  }
  // ---- 页内输入框（aria4，0285 pageReveal；#1471 独立复核建议 1）：两条原本没有测试守着的路径 ----
  //   a 页底留白：内容刚好一屏、框在页底 → 键盘开着时 .scr 底部要留出键盘高的空白，否则滚不上去（去掉 0030 的 .device.kba.kb .scr 规则应红）
  //   b 打字长高：多行框随输入长高后仍在键盘上方（去掉 0285 的 input 监听应红）
  for (const [kind, model] of [['标签页', { kind: 'tab', barH: 50 }], ['主屏', { kind: 'standalone' }]]) {
    const pr = await openKbPage(b, model, '?kbmode=aria'); await pr.E(() => { setWho('jason', true) }); await pr.W(400);
    const put = html => pr.pg.evaluate(h => { const v = [...document.querySelectorAll('.scr')].find(x => x.getBoundingClientRect().height > 0 && getComputedStyle(x).display !== 'none'); if (!v) return false; let sc = document.getElementById('tscr'); if (!sc) { sc = document.createElement('div'); sc.id = 'tscr'; sc.className = 'scr'; sc.style.zIndex = 999; v.parentElement.appendChild(sc) } sc.scrollTop = 0; sc.innerHTML = h.replace('$H', sc.clientHeight - parseFloat(getComputedStyle(sc).paddingBottom) - 44); return getComputedStyle(sc).overflowY === 'auto' }, html);   // 自建一个标准 .scr（首页 .scr.disc 是 flex 列且不滚，借它量不准），放在当前页旁边、盖在上面
    const vis = id => pr.pg.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(), v = visualViewport; return { b: Math.round(r.bottom), h: Math.round(r.height), vvB: Math.round(v.height + v.offsetTop), kb: document.querySelector('.device').classList.contains('kb'), act: document.activeElement.id } }, id);
    T(`${kind} 页底留白：建好一个能滚的标准 .scr`, await put('<div style="height:$Hpx"></div><input id="tpb" style="display:block;width:100%;height:44px;box-sizing:border-box">'));
    await pr.E(() => document.getElementById('tpb').focus({ preventScroll: true })); await pr.W(700);
    let r = await vis('tpb'); T(`${kind} 页底留白：内容刚好一屏、框在页底，键盘开着时框滚到键盘上方`, r.kb && r.act === 'tpb' && r.b <= r.vvB + 1, r);
    await pr.E(() => document.activeElement.blur()); await pr.W(600);
    await put('<div style="height:1500px"></div><textarea id="tgr" rows="1"></textarea><div style="height:900px"></div>');
    await pr.E(() => { const t = document.getElementById('tgr'), H = n => { for (const [k, v] of [['display', 'block'], ['width', '100%'], ['box-sizing', 'border-box'], ['height', n + 'px'], ['min-height', '0'], ['max-height', 'none']]) t.style.setProperty(k, v, 'important') };
      H(40); t.addEventListener('input', () => H(40 + 30 * (t.value.split('\n').length - 1))) });   // 长高逻辑用 addEventListener 挂（CSP 不许 oninput）；高度确定地按行数算、!important 压过页面自带的 textarea 样式
    await pr.E(() => document.getElementById('tgr').focus({ preventScroll: true })); await pr.W(700);
    await pr.E(() => { const t = document.getElementById('tgr'), sc = t.closest('.scr'), v = visualViewport; sc.scrollTop += t.getBoundingClientRect().bottom - (v.height + v.offsetTop - 20) }); await pr.W(200);   // 键盘开着：把框底放在键盘上沿上方 20px，再长 240px 就会钻到键盘下面，除非长高时重新挪
    const r0 = await vis('tgr');
    // 用程序改值 + 派发 input 事件模拟打字长高：Chromium 真按键会自己把光标滚进视野（iOS 上这一步滚的是被 A3 锁住的 window，帮不上忙），会把缺陷盖住
    for (let i = 0; i < 8; i++) { await pr.E(() => { const t = document.getElementById('tgr'); t.value += '\n行'; t.dispatchEvent(new Event('input', { bubbles: true })) }); await pr.W(60) } await pr.W(300);
    r = await vis('tgr'); T(`${kind} 打字长高：多行框输入 8 行、长高 120px 以上后仍在键盘上方`, r0.b <= r0.vvB + 1 && r.h >= r0.h + 120 && r.b <= r.vvB + 1, { r0, r });
    T(`${kind} 页内输入框：页面没有报错`, pr.errs.length === 0, pr.errs); await pr.ctx.close();
  }
  // ---- 默认 js 不受影响：没有 touchend 劫持，tap 走原生点击聚焦 ----
  let p = await setup(b, { kind: 'tab' }, 'js'); await p.pg.locator('#tq').tap(); await p.W(500); let s = await p.E(snap); const fi = s.ev.find(e => e.ev === 'focusin');
  T('js：默认模式行为不变（tap 原生聚焦，输入框不离屏，没有 .kbl）', s.act === 'tq' && fi && fi.top > 0 && !(await p.E(cls)).kbl, { s, fi });
  T('页面没有报错', p.errs.length === 0, p.errs); await p.ctx.close();
  // 桌面宽度：不劫持
  p = await setup(b, { kind: 'tab' }, 'aria'); await p.pg.setViewportSize({ width: 900, height: 700 }); await p.W(300);
  const dk = await p.E(() => { const el = document.getElementById('tq'); const T = t => new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [new Touch({ identifier: 5, target: el, clientX: 5, clientY: 5 })], changedTouches: [new Touch({ identifier: 5, target: el, clientX: 5, clientY: 5 })] }); el.dispatchEvent(T('touchstart')); const e = T('touchend'); el.dispatchEvent(e); return e.defaultPrevented });
  T('aria：桌面宽度（>560）不拦截 touchend', dk === false, dk); await p.ctx.close(); await b.close();
  console.log(`kb_aria: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
