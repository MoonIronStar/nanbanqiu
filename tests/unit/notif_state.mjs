// 通知状态唯一判断 + 环境×状态表（src/shared/script/0494，纯函数，空沙盒载入）
//   ① 和 12-12 之前的 pushState 逐组合等价（收口不改行为）  ② 环境矩阵逐行核对状态
//   ③ 表完整：每个状态 × 每个入口都有定义  ④ 每个环境下各入口说法不自相矛盾（浏览器标签不叫人「开启通知」、开着的不再催、动作同一类）
//   ⑤ 快照函数 nbqNotifSnap（0496）在假 window 下逐个环境取对快照
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 600))); };
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0494-通知状态表.js'), 'utf8');
const ctx = vm.createContext({ Object, JSON }); vm.runInContext(src + '\n;this.X={nbqNotifState,nbqNotifCell,NBQ_NOTIF_UI,NBQ_NOTIF_STATES,NBQ_NOTIF_ENVS};', ctx);
const { nbqNotifState: S, nbqNotifCell: C, NBQ_NOTIF_UI: UI, NBQ_NOTIF_STATES: STATES, NBQ_NOTIF_ENVS: ENVS } = ctx.X;
const ENTRIES = ['me', 'set', 'nrmob', 'card', 'applied'];

// ① 旧 pushState（12-12 之前 0496 的原文，按快照改写）：收口后每个组合结果一样
const old = s => { if (s.env === 'wechat') return 'wechat'; if (s.push) return 'on'; if (s.env === 'safari') return s.added ? 'installed' : 'need_install'; if (!s.api) return 'unsupported'; if (s.perm === 'denied') return 'denied'; return 'ask'; };
const diff = [];
for (const env of ['pwa', 'safari', 'wechat', '']) for (const push of [false, true]) for (const added of [false, true]) for (const api of [false, true]) for (const perm of ['default', 'granted', 'denied', 'none']) {
  const s = { env, push, added, api, perm }; if (S(s) !== old(s)) diff.push(s); }
T('与原来的 pushState 逐组合等价（4 环境 × 订阅 × 已放桌面 × 有无推送接口 × 4 种权限 = 128 组）', diff.length === 0, diff);
T('空快照 / 没传：按不支持处理，不报错', S() === 'unsupported' && S({}) === 'unsupported');

// ② 环境矩阵
const fam = (st, a) => !a ? '' : a === 'enablePush' ? { ask: 'enable', need_install: 'a2hs', denied: 'denied', wechat: 'wx' }[st] || '?' : { a2hs: 'a2hs', nrSet: 'enable', pushDenied: 'denied', wxguide: 'wx', a2hsBm: 'bm' }[a] || '?';   // enablePush 按环境分流（0260）：浏览器标签 → 放到桌面，微信 → 换浏览器
const ids = ENVS.map(e => e.id);
T('环境矩阵至少有：Safari 标签、书签图标、桌面 App、微信内置浏览器、安卓标签；id 不重复', ['ios_safari_tab', 'ios_bookmark', 'app_ask', 'app_on', 'app_denied', 'wechat', 'android_chrome_tab'].every(i => ids.includes(i)) && new Set(ids).size === ids.length, ids);
for (const e of ENVS) {
  const st = S(e.snap), cells = Object.fromEntries(ENTRIES.map(k => [k, C(st, k, { oldIos: !!e.oldIos, ios26: !!e.ios26 })]));
  T(`${e.name} → ${e.st}`, st === e.st, st);
  console.log('      ' + ENTRIES.map(k => `${k}: ${cells[k] ? [cells[k].t, cells[k].b, cells[k].p].filter(Boolean).join(' / ') + (cells[k].a ? ` → ${cells[k].a}` : '') : '（不显示）'}`).join(' · '));
  const acts = ENTRIES.map(k => cells[k] && fam(st, cells[k].a)).filter(Boolean);
  T(`${e.id}：各入口点了去的是同一件事`, new Set(acts).size <= 1 && !acts.includes('?'), acts);
  const words = ENTRIES.map(k => cells[k] ? [cells[k].t, cells[k].s, cells[k].b, cells[k].p].join(' ') : '').join(' | ');
  if (e.snap.env === 'safari') T(`${e.id}：浏览器标签里不叫人「开启 / 打开通知」（开不了）`, !/打开通知|开启提醒|>?开启$|开启通知/.test(words) && !ENTRIES.some(k => cells[k] && cells[k].b === '开启'), words);
  if (['on', 'installed', 'wechat', 'unsupported'].includes(st)) T(`${e.id}：「我的」页不再催`, cells.me === null);
  if (st === 'on') T(`${e.id}：已开启 → 没有任何按钮，设置写「已开启」`, ENTRIES.every(k => !cells[k] || !cells[k].a) && cells.set.ok && cells.set.t === '已开启', cells);
  if (e.oldIos) T(`${e.id}：iOS 16.4 以下不承诺「马上知道」`, !/马上知道/.test(words), words);
  if (st === 'installed') T(`${e.id}：已放到桌面却在浏览器标签里 → ${e.ios26 ? 'iOS 26 给书签图标的引导（浮层手机行 + 申请后浮层都去 a2hsBm）' : '没有书签引导（iOS 26 以前没有「作为网页 App 打开」开关）'}`,
    e.ios26 ? cells.nrmob.a === 'a2hsBm' && cells.applied.a === 'a2hsBm' && !/从桌面图标打开才收得到/.test(cells.set.t) : ENTRIES.every(k => !cells[k] || cells[k].a !== 'a2hsBm'), cells);
  if (st === 'unsupported') T(`${e.id}：桌面 App 里系统太旧 → 不说「浏览器」（用户不在浏览器里）`, !/浏览器/.test(words), words);
}
{const bs=ENVS.flatMap(e=>ENTRIES.map(k=>(C(S(e.snap),k,{oldIos:!!e.oldIos,ios26:!!e.ios26})||{}).b)).filter(Boolean);T('按钮直接说动作，不写「怎么开 / 怎么换 / 怎么打开」这类问句（12-28）',bs.length>0&&!bs.some(b=>/怎么/.test(b)),bs)}
T('环境矩阵里有 iOS 26 书签图标和 iOS 26 以前在 Safari 标签里的已放桌面两行', ENVS.some(e => e.id === 'ios_bookmark' && e.ios26 && e.st === 'installed') && ENVS.some(e => e.st === 'installed' && !e.ios26));

// ③ 表完整、不认识的值关闭失败
const holes = STATES.flatMap(st => ENTRIES.filter(k => !UI[st] || !(k in UI[st])).map(k => st + '.' + k));
T('每个状态 × 每个入口都有定义（null = 明确不显示）', holes.length === 0 && Object.keys(UI).sort().join() === [...STATES].sort().join(), holes);
T('设置「提醒方式」行和浮层手机行在所有状态下都有说法', STATES.every(st => UI[st].set && UI[st].set.t && UI[st].nrmob && UI[st].nrmob.t));
T('有按钮就有去处，有去处就有字', STATES.every(st => ENTRIES.every(k => { const c = UI[st][k]; return !c || (!!c.b === !!c.a || k === 'me') && (!c.a || c.t || c.b); })));
T('不认识的状态 / 入口 → null', C('x', 'me') === null && C('ask', 'x') === null && C(undefined, undefined) === null);
const a = C('need_install', 'card'); a.t = 'x';
T('查表返回副本：改了不污染表；带上 st；old 字段不外泄', UI.need_install.card.t !== 'x' && a.st === 'need_install' && !('old' in a));
const b26 = C('installed', 'nrmob', { ios26: true }), b0 = C('installed', 'nrmob');
T('ios26 字段只在 o.ios26 时换上，不外泄', b26.a === 'a2hsBm' && b26.t === UI.installed.nrmob.t && !('ios26' in b26) && !b0.a && !('ios26' in b0), [b26, b0]);
// ⑤ 快照函数 nbqNotifSnap（0496）：用假 window / ENV / PUSH / a2hsAdded / Notification 逐个环境调一次（#1369 第 4 条）
const s96 = fs.readFileSync(path.join(DIR, 'src/shared/script/0496-推送引导.js'), 'utf8');
const snapSrc = (s96.match(/function nbqNotifSnap\(\)\{[\s\S]*?\n[^\n]*\}\}/) || [''])[0];
T('0496 里找得到 nbqNotifSnap 的源码', /^function nbqNotifSnap/.test(snapSrc), snapSrc.slice(0, 80));
const snap = o => { const win = {}; if (o.api) { win.Notification = { permission: o.perm }; win.PushManager = function () {}; }
  const c = vm.createContext({ window: win, PUSH: { enabled: !!o.push }, a2hsAdded: () => !!o.added, ...(o.env === undefined ? {} : { ENV: o.env }), ...(o.api ? { Notification: win.Notification } : {}) });
  vm.runInContext(snapSrc + '\n;this.R=nbqNotifSnap();', c); return JSON.parse(JSON.stringify(c.R)); };
const SNAP = [
  ['Safari 标签，没放到桌面', { env: 'safari', api: false }, { env: 'safari', push: false, added: false, api: false, perm: 'none' }],
  ['Safari 标签，说已放到桌面', { env: 'safari', added: true, api: false }, { env: 'safari', push: false, added: true, api: false, perm: 'none' }],
  ['桌面 App，没问过', { env: 'pwa', api: true, perm: 'default' }, { env: 'pwa', push: false, added: false, api: true, perm: 'default' }],
  ['桌面 App，已订阅', { env: 'pwa', push: true, api: true, perm: 'granted' }, { env: 'pwa', push: true, added: false, api: true, perm: 'granted' }],
  ['桌面 App，被拒', { env: 'pwa', api: true, perm: 'denied' }, { env: 'pwa', push: false, added: false, api: true, perm: 'denied' }],
  ['桌面 App，系统太旧没有推送接口', { env: 'pwa', api: false }, { env: 'pwa', push: false, added: false, api: false, perm: 'none' }],
  ['微信内置浏览器（a2hsAdded 说 true 也不算已放桌面）', { env: 'wechat', added: true, api: false }, { env: 'wechat', push: false, added: false, api: false, perm: 'none' }],
  ['Safari 标签已订阅（a2hsAdded 不再问）', { env: 'safari', push: true, added: true, api: true, perm: 'granted' }, { env: 'safari', push: true, added: false, api: true, perm: 'granted' }],
  ['没有 ENV（网页端）', { api: true, perm: 'default' }, { env: '', push: false, added: false, api: true, perm: 'default' }],
];
for (const [n, o, want] of SNAP) { let got; try { got = snap(o) } catch (e) { got = String(e) } T(`快照：${n}`, JSON.stringify(got) === JSON.stringify(want), got); }
T('快照接上判断：Safari 标签已放桌面 → installed；桌面 App 系统太旧 → unsupported', S(snap({ env: 'safari', added: true })) === 'installed' && S(snap({ env: 'pwa', api: false })) === 'unsupported');
// ⑥ 环境诊断一行 nbqEnvDiag（0496，§13 T3b）：只拼枚举，不带 UA 原文 / 构建号里的怪字符
const diagSrc = (s96.match(/function nbqEnvDiag\(\)\{[\s\S]*?join\(' · '\)\}/) || [''])[0];
T('0496 里找得到 nbqEnvDiag 的源码', /^function nbqEnvDiag/.test(diagSrc), diagSrc.slice(0, 80));
const diag = (o, ua, sa, build) => { const c = vm.createContext({ nbqNotifSnap: () => o, nbqNotifState: S, navigator: { userAgent: ua, standalone: false }, matchMedia: () => ({ matches: !!sa }), ...(build === undefined ? {} : { NBQ_BUILD: build }) });
  vm.runInContext(diagSrc + '\n;this.R=nbqEnvDiag();', c); return c.R; };
const IOS26 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
T('诊断：iOS 26 Safari 标签 → safari · browser · perm none · need_install · os 18.6 · ver 26 · b 构建号前 7 位', diag({ env: 'safari', push: false, added: false, api: false, perm: 'none' }, IOS26, 0, 'abc1234def') === 'safari · browser · perm none · need_install · os 18.6 · ver 26 · b abc1234', diag({ env: 'safari', push: false, added: false, api: false, perm: 'none' }, IOS26, 0, 'abc1234def'));
T('诊断：桌面 App 已订阅、没有构建号、读不到版本 → 只列读到的', diag({ env: 'pwa', push: true, added: false, api: true, perm: 'granted' }, 'X', 1) === 'pwa · standalone · perm granted · on');
T('诊断：构建号里的尖括号、引号被去掉，不进页面', !/[<>"']/.test(diag({ env: '', push: false, added: false, api: true, perm: 'default' }, 'X', 0, '<img"x')));
console.log(`notif_state: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
