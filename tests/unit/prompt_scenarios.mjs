// T7（#1431）：提示与弹层「首次冷启动」场景矩阵（docs/提示与弹层系统梳理 §8.2 的 12 行）× 三种开关组合。
//   C1 = 正式站现状（协调器关，N3 / N4 读 tests/spec/release_contract.json）；C2 = 协调器开 + N3/N4 开；C3 = 协调器开 + N4 关。
//   每行两组：「关」= C1 下和现在一字不差；「开」= C2、C3 下达到目标。目标还要等 T6（#1430）某一片接线的，记成挂起（pending）：
//   ① 挂起项必须真的还没过（已经转绿就红：去掉挂起）② prompts.json 里那个提示已经 coord:true 还挂着就红 ③ 过了 NBQ_PROMPT_COORD_ON 的 review_by 就红。没有无限期跳过。
//   用的是真代码：0495 协调器、0496 推送引导（pnAfterLogin 那一段）、0501 引导条规则、0262 添加到桌面规则、0263 nbqIsInstalled、0120 go() 里自动问定位那一句；
//   页面只换成内存假件（弹层 = 记一笔），时钟是假时钟。两个提示同一刻到只出一个：见 prompt_coord ①②。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url'; import { loadReleaseContract } from '../lib/release_contract.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8'), RC = loadReleaseContract(DIR), PR = JSON.parse(rd('tests/spec/prompts.json')).prompts;
let pass = 0, fail = 0, pend = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const cut = (src, a, b, f) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i) : src.length; if (i < 0 || j < 0) { T('找到要测的代码：' + f + ' 「' + a + '」', false); process.exit(1) } return src.slice(i, j) };
const S0496 = rd('src/shared/script/0496-推送引导.js'), S0263 = rd('src/pwa/script/0263-添加到桌面_入口接线.js'), S0120 = rd('src/pwa/script/0120-渲染.js');
const PUSH_SRC = cut(S0496, "const PN_ASK_KEY=", '// 锁屏通知的样子', '0496'), INST_SRC = cut(S0263, 'function nbqIsInstalled', 'function a2pDecide', '0263');
const GEO_SRC = cut(S0120, "if(tab==='disc'&&!NBQ_JOURNEY_ON", 'render()}', '0120 go()');
const SRC = [['src/shared/script/0495-提示协调器.js'], ['src/shared/script/0501-首页引导条_规则.js'], ['src/pwa/script/0262-添加到桌面_提示规则.js']].map(([f]) => [f, rd(f)])
  .concat([['0496 片段', PUSH_SRC], ['0263 片段', INST_SRC], ['0120 片段', 'function geoGo(tab,quiet){' + GEO_SRC + '}']]);
// 组合：C1 照正式站开关表
const PROD = { coord: RC.flags.NBQ_PROMPT_COORD_ON === true, n3: RC.flags.NBQ_PN_NORETRY_ON, n4: RC.flags.NBQ_SYS_BUDGET_ON };
const COMBOS = { C1: PROD, C2: { coord: true, n3: true, n4: true }, C3: { coord: true, n3: true, n4: false } };
T('C1 = 正式站现状：协调器关、N3 N4 开（release_contract 变了这里跟着变，断言跟着复核）', PROD.coord === false && PROD.n3 === true && PROD.n4 === true, PROD);
// 一次冷启动：o = { combo, login, intro（今天还没出过引导条）, deep, geoClose（定位弹层几毫秒后关；null = 一直开着）, installed:{ env, n2, search } }
function boot(o) {
  const cb = COMBOS[o.combo], ls = {}, timers = [], shown = []; let now = 1e12, sheet = null;
  const ff = { NBQ_PROMPT_COORD_ON: cb.coord, NBQ_PN_NORETRY_ON: cb.n3, NBQ_SYS_BUDGET_ON: cb.n4 };
  const c = { NBQ_ENV: 'prod', NBQ_A2HS2_ON: true, AN_BUILD: 'pwa', ENV: 'pwa', NBQ_JOURNEY_ON: !!o.journey, ME: o.login ? { id: 'u1' } : null, UI: { detail: null }, LOC: { asked: !!o.locAsked }, NBQ_INTRO: { deep: !!o.deep }, quiet: false, closeSheet: () => { sheet = null },
    nbqFF: (k, v) => (k in ff ? ff[k] : v), pushState: () => 'ask', render: () => {}, pnSampleHTML: () => '', console,
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v) } },
    window: { Notification: { permission: 'default' } }, Notification: { permission: 'default' },
    document: { activeElement: null, querySelector: () => (sheet ? {} : null), getElementById: id => (id === 'sheet' && sheet ? { classList: { contains: k => k === 'show' } } : null) }, Date: { now: () => now },
    setTimeout: (fn, ms) => { timers.push({ at: now + ms, fn }); return timers.length }, clearTimeout: () => {} };
  c.nbqIntroShowing = () => shown.includes('intro_bar') && !o.introGone;
  c.openLocSheet = () => { c.LOC.asked = true; sheet = 'geo'; shown.push('geo_auto'); if (o.geoClose != null) c.setTimeout(() => c.closeSheet(), o.geoClose) };   // 关定位弹层走 closeSheet（0496 包过一层，会让出 geo_auto）
  c.openSheet = () => { sheet = 'push'; shown.push('push_auto') };
  const ctx = vm.createContext(c); for (const [f, s] of SRC) vm.runInContext(s, ctx, { filename: f });
  // 首页引导条：规则 + 0502 的接线（协调器开时先占名额，见 prompt_coord ④）
  if (o.intro && vm.runInContext('nbqIntroDecide', ctx)({ on: true, deep: !!o.deep, surface: 'pwa', today: 'd', days: {}, audience: 'all' }) === 'show')
    if (!cb.coord || vm.runInContext('nbqPromptTake', ctx)({ id: 'intro_bar', level: 3 }).ok) shown.push('intro_bar');
  vm.runInContext('geoGo', ctx)('disc', false);                                                         // 启动进发现页
  if (o.login) c.setTimeout(() => vm.runInContext('pnAfterLogin', ctx)(), 5000);                        // 0496 末尾：读到推送状态 5 秒后看一眼
  for (let k = 0; k < 50 && timers.length; k++) { timers.sort((a, b) => a.at - b.at); const t = timers.shift(); now = t.at; t.fn() }
  const P = JSON.parse(JSON.stringify(vm.runInContext('NBQ_PROMPT', ctx)));
  return { shown, sys: shown.filter(x => x === 'geo_auto' || x === 'push_auto').length, P, ctx };
}
// 挂起：等 T6 哪一片接线。prompts.json 里该提示 coord:true 或目标已经达成都要求去掉；过 review_by 一律红
const SLICE = { push_auto: 'T6 推送片（#1430）', geo_auto: 'T6 定位片（#1430）' }, DUE = RC.flag_meta.NBQ_PROMPT_COORD_ON.review_by;
function on(n, ok, wait, x) {
  if (!wait) return T(n, ok, x);
  if (PR.find(p => p.id === wait)?.coord) return T(n + ' —— ' + wait + ' 已接协调器，去掉挂起', false);
  if (ok) return T(n + ' —— 已经达成，去掉挂起（' + SLICE[wait] + '）', false);
  if (new Date().toISOString().slice(0, 10) > DUE) return T(n + ' —— 挂起超过 ' + DUE + '（NBQ_PROMPT_COORD_ON review_by）', false);
  pend++; console.log('  … ' + n + ' —— 挂起，等 ' + SLICE[wait]);
}
const both = (n, f, waitBy = {}) => ['C2', 'C3'].forEach(k => on(n + ' [' + k + ']', f(k), waitBy[k]));
const ONE_AT_A_TIME = r => !(r.shown.includes('intro_bar') && r.shown.length > 1) || r.P.held === null;   // 引导条占着名额时别的提示不该再上台
const A = vm.createContext({ console }); vm.runInContext(rd('src/pwa/script/0262-添加到桌面_提示规则.js'), A);
const dec = vm.runInContext('nbqA2hsDecide', A), NOW = 1e12, DAY = 864e5, ALL = ['gate', 'card', 'notif', 'applied', 'invite', 'wx', 'wxbar'];
const a2 = (c, st = {}) => ALL.map(entry => dec({ entry, kind: 'ios_safari', env: 'safari', now: NOW, st, ...c }));

// S1 iOS 图标、首次冷启动、已登录：无 A2HS；最多 1 个系统权限；同一时刻只一个提示（优先级由协调器排）
{ const r = boot({ combo: 'C1', login: true, intro: true });
  T('S1 关 [C1]：现状 = 引导条 + 5 秒后推送引导，两个同时在台上；不问定位（引导条在）', JSON.stringify(r.shown) === '["intro_bar","push_auto"]', r.shown);
  T('S1 关 [C1]：图标里所有入口都不出 A2HS（in_app）', a2({ env: 'pwa', standalone: true }).every(d => !d.show && d.reason === 'in_app'));
  both('S1 开：系统权限 ≤1，且引导条占着时推送不再上台', k => (r => r.sys <= 1 && ONE_AT_A_TIME(r))(boot({ combo: k, login: true, intro: true })));
  const q = boot({ combo: 'C1', login: true, intro: false, geoClose: 2000 });
  T('S1 关 [C1]：今天已出过引导条 → 300ms 问定位，用户 2 秒关掉，5 秒时推送因 N4 放弃', JSON.stringify(q.shown) === '["geo_auto"]', q.shown);
  both('S1 开：定位答完后推送不补上（系统权限 ≤1）', k => boot({ combo: k, login: true, intro: false, geoClose: 2000 }).sys <= 1); }
// S2 iOS 图标、首次冷启动、未登录：无 A2HS；不自动问推送。定位：12-15 决定 A5「定位时机不改」，仍在发现页问
{ const r = boot({ combo: 'C1', login: false, intro: false });
  T('S2 关 [C1]：未登录不问推送；定位照常问（A5）', JSON.stringify(r.shown) === '["geo_auto"]', r.shown);
  both('S2 开：未登录不问推送，定位照 A5 不变', k => JSON.stringify(boot({ combo: k, login: false, intro: false }).shown) === '["geo_auto"]'); }
// S3 iOS 图标、confirmed=false 但网址带 source=pwa：判为已装。这一行的开关是 N2（NBQ_INSTALLED_ON，正式站关）
{ const inst = n2 => { const x = vm.createContext({ NBQ_INSTALLED_ON: n2, ENV: 'web', ME: { installed: false }, matchMedia: () => ({ matches: false }), navigator: {}, location: { search: '?source=pwa' }, localStorage: { getItem: () => null, setItem() {} } });
    vm.runInContext(INST_SRC, x); return vm.runInContext('nbqIsInstalled()', x) };
  T('S3 关 [N2 关 = 正式站]：现状只认 ENV，判成没装（还会出 A2HS）', RC.flags.NBQ_INSTALLED_ON === false && inst(false) === false && dec({ entry: 'card', kind: 'ios_safari', env: 'safari', standalone: inst(false), now: NOW, st: {} }).show === true);
  T('S3 开 [N2 开]：source=pwa 判为已装 → A2HS 全部 in_app', inst(true) === true && a2({ standalone: inst(true) }).every(d => !d.show && d.reason === 'in_app')); }
// S4–S7、S11：添加到桌面的判定（0262 纯函数）。被动入口不经协调器（prompts.json coord:false），所以开 / 关两组同一结果；申请结果页的「放到桌面」（a2hs_applied）是情境卡，0262 判定之外再过协调器（T6 情境片，见 prompt_coord ⑥），判定本身不变
{ const S4 = a2({}, { confirmed: true }), S5 = a2({}, { claimed_at: NOW - 10 * DAY }), first = a2({}, {}), fifth = a2({}, { passive_count: 4, last_passive_at: NOW - 9 * DAY });
  const cases = [
    ['S4 Safari 标签、服务器 confirmed=true：没有一个入口出安装引导（设置页只显示「已添加」）', S4.every((d, i) => ALL[i] === 'settings' || !d.show) && dec({ entry: 'settings', kind: 'ios_safari', env: 'safari', now: NOW, st: { confirmed: true } }).screen === 'installed'],
    ['S5 Safari 标签、自述在有效期内：不出', S5.every(d => !d.show && d.reason === 'claimed')],
    ['S6 Safari 标签、没装、第 1 次：可以出；第 5 次（出过 4 次）：终身封顶', first[1].show && first[1].screen === 'guide' && ['gate', 'card', 'notif', 'applied', 'invite', 'wx'].every((e, i) => fifth[i].reason === 'lifetime_cap')],
    ['S7 微信、封顶以后：只剩横条 + 申请 / 邀约（30 天滚动）', (w => w(31).filter(d => d.show).length === 3 && w(31)[6].show && w(31)[3].show && w(31)[4].show && !w(29)[3].show && w(29)[6].show)(days => a2({ env: 'wechat', kind: 'inapp' }, { passive_count: 4, last_passive_at: NOW - days * DAY }))],
    ['S11 安卓 Chrome：没有 beforeinstallprompt 不主动提示，有就可以', a2({ kind: 'android' }).every((d, i) => ALL[i] === 'wxbar' || d.reason === 'no_install_event') && dec({ entry: 'card', kind: 'android', env: 'safari', hasInstallEvent: true, now: NOW, st: {} }).show]];
  for (const [n, ok] of cases) { T(n.replace(/：/, ' 关 [C1]：'), ok); both(n.replace(/：.*/, ' 开：与关相同（被动入口不经协调器）'), () => ok) }
  T('S4–S7、S11：A2HS 相关提示除情境卡 a2hs_applied 外在 prompts.json 都是 coord:false（再接别的就要回来改这几行）', PR.filter(p => p.id.startsWith('a2hs') && p.id !== 'a2hs_applied').every(p => p.coord === false) && PR.find(p => p.id === 'a2hs_applied').coord === true); }
// S8 同一次打开已放出一个 P2：其余 P2 记 sys_budget
{ const r = boot({ combo: 'C1', login: true, intro: false, geoClose: 1000 });
  T('S8 关 [C1]：定位之后推送当次放弃（N4），协调器一次没动', r.sys === 1 && r.P.held === null && JSON.stringify(r.P.why) === '{}', r);
  both('S8 开：只 1 个系统权限，且协调器记下推送 sys_budget', k => (r => r.sys === 1 && r.P.why.push_auto === 'sys_budget')(boot({ combo: k, login: true, intro: false, geoClose: 1000 })));
  T('S8 判定本身（协调器开）：已放过系统权限 → 推送 sys_budget', boot({ combo: 'C2' }).ctx.nbqPromptDecide([{ id: 'push_auto', level: 2 }], { sysUsed: true }).reasons.push_auto === 'sys_budget'); }
{ const r = boot({ combo: 'C2', login: true, intro: false, locAsked: true }), held = r.P.held; r.ctx.closeSheet();
  T('S8 开 [C2]：推送询问上台时占着名额，关掉（closeSheet）就让出，预算不退', JSON.stringify(r.shown) === '["push_auto"]' && held === 'push_auto' && vm.runInContext('NBQ_PROMPT.held===null&&NBQ_PROMPT.sysUsed', r.ctx), [r.shown, held]); }
{ const S0240 = rd('src/pwa/script/0240-Sheets.js'), i = S0240.indexOf('function closeSheet'), j = S0240.indexOf('\n', S0240.indexOf("$('#sbg').onclick", i)), w = S0496.indexOf('if(typeof closeSheet==='), w2 = S0496.indexOf('\n', S0496.indexOf('function nbqPromptSheetGone')), cls = () => ({ classList: { remove() {}, contains: () => false } });
  const el = { '#sheet': cls(), '#sbg': cls() }, x = vm.createContext({ NBQ_ENV: 'prod', nbqFF: (k, v) => (k === 'NBQ_PROMPT_COORD_ON' ? true : v), localStorage: { getItem: () => null }, $: s => el[s], UI: { sheetBack: null }, sbaBlur() {}, document: { getElementById: () => el['#sheet'] } });
  T('S8 找到 0240 的 closeSheet 和遮罩接线、0496 的包装', i >= 0 && j > i && w >= 0);
  for (const [f, src] of [[SRC[0][0], SRC[0][1]], ['0240 片段', S0240.slice(i, j)], ['0496 包装', S0496.slice(w, w2)]]) vm.runInContext(src, x, { filename: f });
  vm.runInContext("nbqPromptTake({id:'push_auto',level:2})", x); el['#sbg'].onclick();
  T('S8 开 [C2]：点遮罩收起推送询问也让出名额（遮罩点击走包装后的 closeSheet）', vm.runInContext('NBQ_PROMPT.held===null', x)); }
// T6 定位片：定位询问上台时占着 geo_auto，关掉（closeSheet）让出；有提示占着时 N4 的 nbqSysTake 也不给名额（#1534 复核）
{ const r = boot({ combo: 'C2', login: false, intro: false }), held = r.P.held; r.ctx.closeSheet();
  T('定位 开 [C2]：定位询问上台时占着 geo_auto，关掉就让出，预算不退', JSON.stringify(r.shown) === '["geo_auto"]' && held === 'geo_auto' && vm.runInContext('NBQ_PROMPT.held===null&&NBQ_PROMPT.sysUsed', r.ctx), [r.shown, held]);
  const q = boot({ combo: 'C2', login: false, intro: false, locAsked: true }).ctx; vm.runInContext("nbqPromptTake({id:'intro_bar',level:3})", q);
  T('nbqSysTake [C2]：有提示占着时不给系统权限名额，也不记 sysUsed', vm.runInContext('nbqSysTake()===false&&!NBQ_PROMPT.sysUsed', q)); }
// T6 情境片（#1535 复核建议）：弹层真的收起才让出名额。返回上一层（UI.sheetBack 换成上一屏）、只关盖在上面的登录整页时底下的询问还开着，不让；
//   登录整页 / 资料页直接摘 show（不走 closeSheet）的两处也让出
{ const r = boot({ combo: 'C2', login: true, intro: false, locAsked: true }); r.ctx.closeSheet = () => {};   // 假 closeSheet 什么也没收（= 返回上一层又开了一屏）：#sheet 还在
  const w = S0496.indexOf('if(typeof closeSheet==='), w2 = S0496.indexOf('\n', S0496.indexOf('function nbqPromptSheetGone'));   // 载入 0496 的真包装（不手抄，复核 7795017613）
  T('情境片 找到 0496 的 closeSheet 包装和 nbqPromptSheetGone', w >= 0 && w2 > w); vm.runInContext(S0496.slice(w, w2), r.ctx, { filename: '0496 包装' }); vm.runInContext('closeSheet()', r.ctx);
  T('情境片 [C2]：closeSheet 后弹层还开着（返回上一层 / 只关了登录整页）→ 推送询问的名额不让', vm.runInContext("NBQ_PROMPT.held==='push_auto'", r.ctx));
  const S0261 = rd('src/pwa/script/0261-NbqFlow.js'), a = S0496.slice(S0496.indexOf('function authAnyway'), S0496.indexOf('openAuth(p.next', S0496.indexOf('function authAnyway')));
  T('情境片：直接摘 show 的两处（0261 资料页、0496 authAnyway）都调 nbqPromptSheetGone', /classList\.remove\('show'\);if\(typeof nbqPromptSheetGone==='function'\)nbqPromptSheetGone\(\)/.test(S0261) && /nbqPromptSheetGone\(\)\}\}/.test(a)); }
// S9 定位弹层开着、推送到期：推送放弃，定位关了也不补位
{ T('S9 关 [C1]：定位一直开着 → 推送放弃，之后不补（N3）', JSON.stringify(boot({ combo: 'C1', login: true, intro: false, geoClose: 8000 }).shown) === '["geo_auto"]');
  both('S9 开：同上', k => JSON.stringify(boot({ combo: k, login: true, intro: false, geoClose: 8000 }).shown) === '["geo_auto"]'); }
// S10 深链 / 推送进入：不放引导条、不问定位
{ const r = boot({ combo: 'C1', login: false, intro: true, deep: true });
  T('S10 关 [C1]：引导条不放；但自动问定位的条件不看入口，深链落到发现页照样问（现状）', !r.shown.includes('intro_bar') && r.shown.includes('geo_auto'), r.shown);
  both('S10 开：深链进入不问定位', k => !boot({ combo: k, login: false, intro: true, deep: true }).shown.includes('geo_auto')); }
// S12 开关关闭 = 与现状一字不差（回滚验证）：C1 下协调器状态从不变化；协调器开关显式关时结果和 C1 一样
{ const runs = [{ login: true, intro: true }, { login: true, intro: false, geoClose: 2000 }, { login: false, intro: true, deep: true }];
  T('S12 C1 下几种启动，协调器名额 / 原因都没被碰过', runs.every(o => (r => r.P.held === null && !r.P.sysUsed && JSON.stringify(r.P.why) === '{}')(boot({ combo: 'C1', ...o }))));
  T('S12 开关关时引导条照旧直接显示，不去占协调器名额', (r => r.shown[0] === 'intro_bar' && r.P.held === null)(boot({ combo: 'C1', login: false, intro: true }))); }
// S13 提醒 v2（NBQ_JOURNEY_ON）：进发现页不再自动弹定位层（定位改为发现页一行 + 点地图才问）；开关关时上面各行不变
{ const r = boot({ combo: 'C2', login: false, intro: false, journey: true });
  T('S13 开 [journey]：进发现页不自动问定位', !r.shown.includes('geo_auto'), r.shown);
  T('S13 关：照旧自动问', boot({ combo: 'C1', login: false, intro: false }).shown.includes('geo_auto')); }
console.log(`prompt_scenarios: ${pass} passed, ${fail} failed（挂起 ${pend} 项，等 T6 各片接线后转成必过）`); process.exit(fail ? 1 : 0);
