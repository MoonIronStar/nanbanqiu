// Issue #951 P0：iOS 键盘保真替身（tests/lib/ios_kb_model.js）的计划函数 + 逐帧摘要 nbqKbAnalyze（src/pwa/script/0286）。
// 守卫：真实性清单每一条都必须在浏览器测试 tests/frontend/kb_timeline.js 里有名为 [<id>] 的用例；没有 = 替身有声明没验证。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
const M = createRequire(import.meta.url)(path.join(DIR, 'tests/lib/ios_kb_model.js'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const src = fs.readFileSync(path.join(DIR, 'src/pwa/script/0286-键盘时间线.js'), 'utf8').split('(function(){')[0];   // 只取纯函数部分
const ctx = vm.createContext({ Math }); vm.runInContext(src + '\n;this.A=nbqKbAnalyze;', ctx); const A = ctx.A;
const o = { ...M.IOS_KB_DEFAULT, H: 844 };
const p = (k, kind) => M.iosKbPlan({ ...o, ...k }, kind);
T('标签页：开键盘晚到 animMs 才更新，且只有一次', p({ kind: 'tab' }, 'open').length === 1 && p({ kind: 'tab' }, 'open')[0].t === o.animMs);
T('主屏：当刻更新（t=0）', p({ kind: 'standalone' }, 'open')[0].t === 0);
T('开键盘：vv.height = H - 键盘 - 地址栏，offsetTop = 平移', (() => { const u = p({ barH: 50 }, 'open')[0]; return u.h === 844 - 336 - 50 && u.top === 18 })());
T('收键盘：默认 offsetTop 归零、高度回 H', (() => { const u = p({}, 'close')[0]; return u.h === 844 && u.top === 0 })());
T('收键盘：stick 时 offsetTop 不归零（iOS 26）', p({ stick: true }, 'close')[0].top === 18);
const f = (t, dT, dB, sT = 500, sB = 844, ex = {}) => ({ t, vvH: 844, vvTop: 0, innerH: 844, dT, dB, sT, sB, typing: false, y: 0, ...ex });
let s = A([f(0, 0, 844), f(16, 0, 844), f(32, 0, 844)]);
T('摘要：静止 = 0 位移 0 折返 0 灰底，终态整屏', s.maxStep === 0 && s.reversals === 0 && s.grayVV === 0 && s.grayIdle === 0 && s.endFull && s.settleMs === 0, s);
s = A([f(0, 0, 844, 500), f(16, 0, 844, 540), f(32, 0, 844, 500), f(48, 0, 844, 500)]);
T('摘要：弹层下去又回来 = 1 次折返，最大单帧 40，稳定在 32ms', s.reversals === 1 && s.maxStep === 40 && s.settleMs === 32, s);
s = A([f(0, 0, 844), f(16, 18, 300, 500, 844, { vvH: 369, vvTop: 18, typing: true })]);
T('摘要：外壳底边 300 < 可视区底 387 = 1 个灰底帧；输入中不算空闲灰底', s.grayVV === 1 && s.grayIdle === 0, s);
s = A([f(0, 18, 387), f(16, 18, 387)]);
T('摘要：没聚焦却不是整屏 = 空闲灰底 2 帧，终态未满', s.grayIdle === 2 && !s.endFull, s);
s = A([f(0, 0, 844, 500), f(16, 0, 844, 501.5), f(32, 0, 844, 500)]);
s = A([f(0, 0, 844, 500), f(16, 0, 844, 510), f(32, 0, 844, 510)]);
T('摘要：10px 的位移（2~30px）也算「还没稳定」：settleMs = 16（守住阈值 1px）', s.settleMs === 16 && s.maxStep === 10, s);
T('摘要：<2px 的抖动不算折返', s.reversals === 0, s);
// v2：iOS 平移可视视口 = 页面内坐标不动、屏幕上整体移动（只看 maxStep 会漏）
s = A([f(0, 0, 844, 500, 844), f(16, 0, 844, 500, 844, { vvTop: 77 }), f(32, 0, 844, 500, 844, { vvTop: 77 })]);
T('[M14] 平移 77px：页内 maxStep = 0，屏幕 scrMax = 77，平移量 panMax = 77', s.maxStep === 0 && s.scrMax === 77 && s.panMax === 77 && s.scrKey !== '', s);
s = A([f(0, 0, 844, 500, 844), f(16, 0, 844, 500, 844, { vvTop: 77 }), f(32, 0, 844, 500, 844, { vvTop: 0 })]);
T('[M14] 平移上去又回来 = 屏幕折返 ≥1 次，而页内折返为 0', s.scrRev >= 1 && s.reversals === 0, s);
s = A([f(0, 0, 844, 500, 844), f(16, 0, 844, 560, 844)]);
T('[M14] 页内坐标跳 60：maxKey 指出是弹层上沿 sT', s.maxStep === 60 && s.maxKey === 'sT', s);
s = A([f(0, 0, 844, 500, 844, { y: 0 }), f(16, 0, 844, 500, 844, { y: 77 })]);
T('[M14] scrollY 0→77：scrollJump = 77', s.scrollJump === 77, s);
s = A([f(0, 0, 844), f(16, 0, 844)]);
T('[M14] 静止时新字段全为 0 / 空', s.scrMax === 0 && s.scrRev === 0 && s.panMax === 0 && s.scrollJump === 0 && s.maxKey === '' && s.scrKey === '', s);
// K2a：整页流程（#nbqflow）自己滚动，window 的 scrollY 看不见——flowJump / flowEnd 读帧里的 fs（scrollTop）
s = A([f(0, 0, 844, 500, 844, { fs: 0 }), f(16, 0, 844, 500, 844, { fs: 37 }), f(32, 0, 844, 500, 844, { fs: 300 })]);
T('[K2a] 流程容器 scrollTop 0→37→300：flowJump = 263，flowEnd = 300，而 window 的 scrollJump 仍是 0', s.flowJump === 263 && s.flowEnd === 300 && s.scrollJump === 0, s);
s = A([f(0, 0, 844), f(16, 0, 844)]);
T('[K2a] 帧里没有 fs（旧数据 / 没开流程）：flowJump = flowEnd = 0，不出 NaN', s.flowJump === 0 && s.flowEnd === 0, s);
T('摘要：空输入不崩', A([]).n === 0);
const fe = fs.readFileSync(path.join(DIR, 'tests/frontend/kb_timeline.js'), 'utf8');
for (const x of M.FIDELITY) T(`真实性清单 [${x.id}] 在浏览器测试里有用例，且有来源`, fe.includes(`[${x.id}]`) && !!x.src && !!x.how);
console.log(`ios_kb_model: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
