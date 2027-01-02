// 静态守卫（11-29，「异步回来抢画面」出过四次后升级，见 逃逸缺陷.md）：等数据（await / .then）之后自动打开画面的代码必须走 shared 0494 的 lateBusy。
//   查什么：两端拼好的脚本里，await 之后或 .then / .catch 回调里调用打开画面的函数（OPEN），或给 UI.tab / detail / sel / selVenue / landing 赋值。
//   放行：① 所在顶层函数里有 lateBusy( ② 被调函数自己带 lateBusy ③ 下面豁免清单（用户点击发起的流程，写理由；清单过期也报错）。
//   查不到什么：等待前定义、等待后才调用的本地闭包；回调式等待（onload、定位）；名字不在 OPEN 里的包装函数；lateWatch 开始得太晚。
//     放行偏宽（独立复核实测）：顶层函数 / IIFE 源码里出现 lateBusy( 就整段放行（注释也算）；被调函数按名字放行（某个同名包装带 lateBusy 即全站放行，不看传没传 w）；
//     豁免只认「文件#顶层函数→被调名」，里面再加同名自动打开不报；IIFE 里声明的 openX 当本地同名；window.openX()、Object.assign(UI,…)。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 800) : '')) };
const OPEN = /^(open[A-Z]\w*|nbqOpen\w*|nbqLinkOpen|go|nrOpen|ntfOpen|cxDraw|select|rcOpen|bdSee|bdLogin)$/;
const UIKEY = /^(tab|detail|sel|selVenue|landing)$/;
// 键 = 源文件#顶层函数→打开的东西（顶层函数没名字记 anon）
const EXEMPT = {
  'shared/script/0651-球局单_发起.js#ngPublishDays→go': '点「发布 N 场球局」后到「我的球局」看结果',
  'shared/script/0651-球局单_发起.js#ngPublishDays→UI.tab': '同上（网页端）',
  'pwa/script/0263-添加到桌面_入口接线.js#a2pRecheck→openSheet': '点开「设置」后重读；只在设置面板还开着时原地重画',
  'pwa/script/0270-事件.js#anon→openApplied': '点「发送申请」后的结果页',
  'web/script/0270-事件.js#anon→openApplied': '点「发送申请」后的结果页',
  'shared/script/0240-修改球局.js#geApply→openDetail': '点「保存修改」后回到这一局',
  'shared/script/0240-修改球局.js#geApply→select': '点「保存修改」后回到这一局（网页端）',
  'shared/script/0490-Supabase登录.js#sbaOtpDone→openNewProfile': '用户提交验证码后的下一步',
  'shared/script/0495-接口调用.js#nbqAfterLogin→openNewProfile': '用户提交验证码后的下一步',
  'shared/script/0495-接口调用.js#openAuth→openNewProfile': '要打开登录面板时发现已验证、没资料：改开填资料（调用方是点击，或已过 lateBusy 的流程）',
  'shared/script/0495-接口调用.js#nbqSendMsg→cxDraw': '点「发送」后原地重画：cxOn 确认开着的还是这个会话才画（real_chat 有换会话 / 关层用例）',
  'shared/script/0495-接口调用.js#nbqChatLive→cxDraw': '轮询来新消息原地重画：cxOn 确认开着的还是这个会话才画（real_chat 有换会话 / 关层用例）',
  'shared/script/0496-推送引导.js#enablePush→openPushDenied': '点「开启提醒」后读一次本机通知权限（不等网络），读完打开「去设置里打开」指引',
  'shared/script/0500-球友.js#bdAdd→openCard': '点「加球友」后重画球员卡（不查卡还开没开）',
  'shared/script/0500-球友.js#bdDel→openCard': '点「移除球友」后重画球员卡（不查卡还开没开）',
};
const mods = path.join(path.resolve(process.env.NBQ_CACHE || path.join(os.homedir(), '.cache', 'nbq-tests')), 'lint', 'node_modules');
if (!fs.existsSync(path.join(mods, 'espree'))) { console.log('FAIL 没装 ESLint（run_all 会自动装到 ' + mods + '）'); process.exit(1) }
const espree = createRequire(path.join(mods, '_.js'))('espree');
const load = f => import(pathToFileURL(path.join(DIR, 'tools', f)).href);
const { assemble } = await load('build.mjs'), { scriptText } = await load('lint.mjs');
const isFn = n => /Function(Declaration|Expression)$/.test(n.type);
const kids = n => Object.values(n).flat().filter(v => v && typeof v.type === 'string');
const hasAwait = n => n.type === 'AwaitExpression' || (!isFn(n) && kids(n).some(hasAwait));   // openX(await …)、UI.tab = await …
// 返回「没放行也没豁免之前」的全部命中键 → 行号；mutate(源码) 给自检用
function scan(mutate = s => s) {
  const hits = [], guarded = new Set();
  for (const t of ['pwa', 'web']) {
    const { text, parts } = assemble(t, DIR), src = mutate(scriptText(text));
    const where = l => { const p = parts.find(p => l >= p.start && l < p.start + p.lines); return p ? [p.rel, l - p.start + 1] : ['自检', l] };   // 自检追加的代码不属于任何源文件
    const walk = (n, c) => {
      const waited = () => c.late || (c.fn && c.fn.awaits.some(e => e < n.range[0]));
      if (isFn(n)) {
        const name = n.id?.name || c.name;
        c = { late: waited(), fn: { awaits: [] }, top: c.top || { name: name || 'anon', guard: src.slice(...n.range).includes('lateBusy(') }, locals: new Set(c.locals) };
        if (c.top.guard && c.top.name !== 'anon') guarded.add(c.top.name);
        const decl = m => { if (m.type === 'VariableDeclarator' && m.id.name) c.locals.add(m.id.name); if (!isFn(m)) kids(m).forEach(decl); else if (m.id) c.locals.add(m.id.name) };
        n.params.forEach(p => p.name && c.locals.add(p.name)); decl(n.body);   // 本地同名（如重试用的 go）不算打开画面
      }
      if (n.type === 'AwaitExpression') c.fn?.awaits.push(n.range[1]);
      const add = what => { const [rel, line] = where(n.loc.start.line); hits.push({ key: `${rel}#${c.top?.name || 'anon'}→${what}`, line, what, guard: !!c.top?.guard }) };
      if (n.type === 'AssignmentExpression' && n.left.object?.name === 'UI' && UIKEY.test(n.left.property?.name) && (waited() || hasAwait(n.right)) && n.right.value !== null && n.right.value !== false) add('UI.' + n.left.property.name);
      if (n.type === 'CallExpression') {
        const f = n.callee;
        if (f.type === 'MemberExpression' && /^(then|catch|finally)$/.test(f.property.name)) {
          walk(f, c); const inner = { ...c, late: true };
          n.arguments.forEach(a => { if (a.type === 'Identifier' && OPEN.test(a.name)) add(a.name); walk(a, inner) }); return;
        }
        if (f.type === 'Identifier' && OPEN.test(f.name) && !c.locals?.has(f.name) && (waited() || n.arguments.some(hasAwait))) add(f.name);
      }
      for (const [k, v] of Object.entries(n)) {
        const cc = n.type === 'VariableDeclarator' && k === 'init' ? { ...c, name: n.id.name } : n.type === 'AssignmentExpression' && k === 'right' ? { ...c, name: n.left.name } : c;
        for (const m of [v].flat()) if (m && typeof m.type === 'string') walk(m, cc);
      }
    };
    walk(espree.parse(src, { ecmaVersion: 'latest', loc: true, range: true }), {});
  }
  const open = hits.filter(h => !h.guard && !guarded.has(h.what));
  return new Map(open.map(h => [h.key, h.line]));
}
const found = scan(), bad = [...found].filter(([k]) => !EXEMPT[k]).map(([k, l]) => `${k}（第 ${l} 行）`);
T('等数据后自动打开画面的代码都走 lateBusy（用户点击发起的：加进 EXEMPT 并写理由）', !bad.length, bad);
const stale = Object.keys(EXEMPT).filter(k => !found.has(k));
T('豁免清单没有过期项', !stale.length, stale);
// 自检：去掉现有流程的 lateBusy（历史上出过事的三处），守卫必须报出来
for (const [name, fn] of [['分享链接', 'nbqLinkOpen'], ['扫码球员卡', 'bdLandGo'], ['推送开会话', 'nbqOpenThreadFromPush']]) {
  const m = scan(s => { const i = s.indexOf(`function ${fn}(`), j = s.indexOf('\nfunction ', i + 10), k = s.indexOf('\nasync function ', i + 10), end = Math.min(...[j, k].filter(x => x > 0));
    return s.slice(0, i) + s.slice(i, end).replaceAll('lateBusy(', 'noBusy(') + s.slice(end) });
  T(`自检：${name}去掉 lateBusy 会被报出来`, [...m.keys()].some(k => k.includes(`#${fn}→`) && !EXEMPT[k]), [...m.keys()].filter(k => k.includes(fn)));
}
// 自检：等待写在实参 / 赋值右侧也要报
for (const [name, body] of [['实参里等待', 'openCard(await x())'], ['赋值右侧等待', 'UI.tab=await x()']]) {
  const m = scan(s => s + `\nasync function lateSelf(){${body}}\n`);
  T(`自检：${name}会被报出来`, [...m.keys()].some(k => k.includes('#lateSelf→')), body);
}
console.log(`late_open_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
