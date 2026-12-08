// iOS 键盘 / visualViewport 保真替身（Issue #951 P0）。取代「280ms 逐帧平滑」的假视口——那等于把我们的错误假设写进测试。
// 只模拟 vv：Chromium 本身不会随键盘改任何数；替身在聚焦 / 失焦时按 iOS 的方式「晚到、离散」地改 vv.height / vv.offsetTop 并派发事件。
// 用法：ctx.addInitScript(iosKbInit({ kind: 'tab' }))；页面里 window.__iosKb.{open,close,log}；close() 不派发任何 focus 事件（点空白 / 元素被移除）。
// 真实性清单 FIDELITY：每一条 = 平台已知行为 → 替身怎么做 → 来源。没出现在清单里的用例不能当「真机通过」的依据（tests/unit/ios_kb_model 逐条有用例）。
const FIDELITY = [
  { id: 'late', fact: '标签页（工具栏展开）vv 只在键盘开 / 收动画结束后才更新；主屏 / 工具栏收起时立即更新', how: "kind:'tab' 延迟 animMs 才改；'standalone' 当刻改", src: 'WebKit 265578' },
  { id: 'discrete', fact: 'vv 是一次性离散更新，不是逐帧平滑', how: '每次开 / 收只改一次 vv（各派发一次 resize + scroll）', src: 'WebKit 265578' },
  { id: 'pan', fact: '键盘弹出时布局视口不变，Safari 平移可视视口（offsetTop≠0）', how: 'open 时 offsetTop = panY', src: 'Chrome 团队 viewport-resize-behavior' },
  { id: 'stick', fact: 'iOS 26 键盘收起后 offsetTop 不归零', how: 'stick:true 时 close 后 offsetTop 仍 = panY', src: 'Apple 论坛 800125 / WebKit 300523' },
  { id: 'bar', fact: 'vv.height 不含键盘上方的地址栏胶囊', how: 'open 后 vv.height = H - kbH - barH', src: 'WebKit 229876' },
  { id: 'noblur', fact: '点非交互元素不派发 blur；元素被移除不触发 focusout，键盘仍会收', how: '__iosKb.close() 直接收键盘，不经任何 focus 事件', src: '技能 keyboard-jitter-debug' },
  { id: 'switch', fact: '输入框之间切换，键盘不收', how: 'focusout 后 50ms 内又聚焦到输入框则不收', src: '实测 / 常识' },
];
// h8:true = 【假设 H8，未验证，不在 FIDELITY 里，只用于「若假设成立，哪种做法会躲开」的红绿对照】键盘出现过程中（聚焦起到 vv 更新那一刻）被聚焦的输入框位置变了 → 键盘放弃（vv 不更新，输入框仍聚焦）。
// 位置基线 = 触摸开始时（有）或聚焦当刻的输入框 top；开着 h8 时 vv 更新至少晚 50ms（留出 rAF 把离屏的输入框放回来）。真机是否如此只能靠真机。
const IOS_KB_DEFAULT = { kind: 'tab', H: 0, kbH: 336, barH: 0, panY: 18, animMs: 300, stick: false, h8: false };
// 纯函数：一次开 / 收产生哪些 vv 更新（t = 触发后多少毫秒生效）。页面里的安装器与单测共用这一个。
function iosKbPlan(o, kind) { const t = o.kind === 'tab' ? o.animMs : 0; return kind === 'open' ? [{ t, h: o.H - o.kbH - o.barH, top: o.panY }] : [{ t, h: o.H, top: o.stick ? o.panY : 0 }]; }
function install(o, plan) {
  const vv = visualViewport, P = Object.getPrototypeOf(vv), g = k => Object.getOwnPropertyDescriptor(P, k).get, S = { h: null, top: null, open: false }, log = [], timers = [];   // null = 还没被替身改过，读真实值（安装时页面还没排版，innerHeight 不可信，所以不在这里取）
  Object.defineProperty(vv, 'height', { get: () => S.h == null ? g('height').call(vv) : S.h, configurable: true }); Object.defineProperty(vv, 'offsetTop', { get: () => S.top == null ? g('offsetTop').call(vv) : S.top, configurable: true });
  const run = kind => { const O = Object.assign({}, o, { H: o.H || innerHeight }); window.__iosKb.plan = O; timers.splice(0).forEach(clearTimeout); S.open = kind === 'open'; plan(O, kind).forEach(u => timers.push(setTimeout(() => { if (O.h8 && kind === 'open' && S.base && S.base.el.isConnected && Math.abs(S.base.el.getBoundingClientRect().top - S.base.top) > 2) { S.gaveUp = true; log.push({ t: Math.round(performance.now()), kind: 'gaveup' }); return } S.h = u.h; S.top = u.top; log.push({ t: Math.round(performance.now()), kind, h: u.h, top: u.top }); vv.dispatchEvent(new Event('resize')); vv.dispatchEvent(new Event('scroll')) }, O.h8 && kind === 'open' ? Math.max(u.t, 50) : u.t))); };
  const isIn = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) };
  let down = null; addEventListener('touchstart', e => { const el = e.target && e.target.closest && e.target.closest('input,textarea'); down = el ? { el, top: el.getBoundingClientRect().top, t: performance.now() } : null }, true);
  const aim = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a };
  addEventListener('focusin', () => { if (isIn() && !S.open) { const a = aim(); S.gaveUp = false; S.base = down && down.el === a && performance.now() - down.t < 1500 ? { el: a, top: down.top } : { el: a, top: a.getBoundingClientRect().top }; run('open') } });
  addEventListener('focusout', () => setTimeout(() => { if (!isIn() && S.open) run('close') }, 50));
  window.__iosKb = { S, log, plan: o, open: () => run('open'), close: () => run('close') };
}
const iosKbInit = opts => `(${install.toString()})(${JSON.stringify(Object.assign({}, IOS_KB_DEFAULT, opts))},${iosKbPlan.toString()})`;
module.exports = { FIDELITY, IOS_KB_DEFAULT, iosKbPlan, iosKbInit };
