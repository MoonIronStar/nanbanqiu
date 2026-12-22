// #906（1、5）：两类「改了别处就静默失效」的写法，机器拦。
//   ① 前台挂到 body 的浮层：使用途中登录失效 / 点推送入口时 sbaDropLayers() 要能收掉它。新增一处 = 要么在 sbaDropLayers 里收，要么在下面登记为什么不用收。
//      已出过两次（#bdgFx、#bdChip），年度回顾 .sz-yv 是第三次。
//   ② typeof 名字==='function' 的守卫：名字改了、守卫静默走 false（#900 改名后 #902 的浮层收起失效）。守卫里的名字在 src 里必须有定义。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), SRC = path.join(DIR, 'src');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(SRC).filter(f => /\.(js|html)$/.test(f)).map(f => ({ rel: path.relative(SRC, f).split(path.sep).join('/'), s: fs.readFileSync(f, 'utf8') }));

// ① 登记表：文件 → [挂到 body 的处数, 这些东西为什么没问题]。「收」= sbaDropLayers 里点名收掉；其余写明不用收的理由
const BODY = {
  'shared/page/0010-页面.html': [1, '系统太旧的整页提示：脚本都跑不了，没有登录态'],
  'shared/script/0030-城市.js': [1, '城市未开放整页：没有登录态也显示'],
  'shared/script/0210-埋点_v2_核心.js': [1, '下载链接，当场移除'],
  'shared/script/0300-徽章.js': [2, '收：bdgClose；另一处是下载链接'],
  'shared/script/0310-徽章_好评_赴约_球友等级.js': [2, '收：bdgClose（#bdgFx）'],
  'shared/script/0470-分享球员卡.js': [2, '离屏画图当场移除；收：#imgSaveBox'],
  'shared/script/0495-接口调用.js': [2, '版本更新条、维护页：和登录无关'],
  'shared/script/0504-手帐_演示.js': [1, '演示环境角标'],
  'shared/script/0508-手帐_足迹.js': [1, '收：szYvX（年度回顾）'],
  'pwa/script/0260-分享球员卡.js': [3, '离屏画图，当场移除'],
  'pwa/script/0261-NbqFlow.js': [1, '收：closeSheet → NbqFlow.close'],
  'pwa/script/0285-视口.js': [1, '?dbg 调试读数'],
  'pwa/script/0286-键盘时间线.js': [2, '键盘实验开关的调试条'],
  'web/script/0260-分享球员卡.js': [1, '离屏画图，当场移除'],
};
const ATTACH = /body\)?\s*\.\s*(?:appendChild|append|prepend|insertBefore|insertAdjacentHTML|insertAdjacentElement)\s*\(/g;
const got = Object.fromEntries(files.filter(f => !f.rel.startsWith('admin/')).map(f => [f.rel, (f.s.match(ATTACH) || []).length]).filter(x => x[1]));
const extra = Object.entries(got).filter(([f, n]) => n > (BODY[f]?.[0] ?? 0)), stale = Object.entries(BODY).filter(([f, [n]]) => (got[f] || 0) < n);
T('前台挂到 body 的浮层都登记过（新增的：让 sbaDropLayers 能收掉它，或在本文件登记理由）', !extra.length, extra);
T('登记表没有过期项（处数变少要同步改小）', !stale.length, stale.map(([f, [n]]) => [f, n, got[f] || 0]));
const drop = (files.find(f => f.rel === 'shared/script/0490-Supabase登录.js')?.s.match(/function sbaDropLayers\(\)\{[\s\S]*?\n(?=function )/) || [''])[0];
const need = ['closeSheet', 'closeModal', 'bdgClose', 'lateChipOff', 'szYvX', '#imgSaveBox'];
T('登记为「收」的都在 sbaDropLayers 里', need.every(x => drop.includes(x)), need.filter(x => !drop.includes(x)));

// ② typeof 守卫
const all = files.map(f => f.s).join('\n');
const BUILTIN = new Set(['setTimeout', 'dispatchEvent', 'ResizeObserver', 'MutationObserver', 'IntersectionObserver', 'AbortController', 'ErrorEvent', 'fetch', 'structuredClone', 'requestIdleCallback', 'matchMedia', 'createImageBitmap', 'queueMicrotask']);
const guarded = new Set([...all.matchAll(/typeof\s+([A-Za-z_$][\w$]*)\s*[!=]==?\s*['"]function['"]/g)].map(m => m[1]));
const defined = x => { const e = x.replace(/\$/g, '\\$'); return new RegExp(`function\\s*\\*?\\s+${e}(?![\\w$])|(?:const|let|var)\\s+(?:[^;\\n]*?,\\s*)?${e}\\s*=|window\\.${e}\\s*=|[;{}\\n,]\\s*${e}\\s*=(?![=>])`).test(all) };
const missing = [...guarded].filter(x => !BUILTIN.has(x) && !defined(x));
T(`typeof 守卫里的 ${guarded.size} 个函数名在 src 里都有定义`, guarded.size > 50 && !missing.length, missing);
console.log(`float_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
