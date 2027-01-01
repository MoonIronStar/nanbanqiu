// #906 第 1 项：改了别处就静默失效的写法，机器拦（第 5 项 typeof 守卫见 typeof_fn_guard.mjs）。
//   前台挂到 body 的浮层：使用途中登录失效 / 点推送入口时 sbaDropLayers() 要能收掉它。新增一处 = 要么在 sbaDropLayers 里收，要么在下面登记为什么不用收。
//   已出过两次（#bdgFx、#bdChip），年度回顾 .sz-yv 是第三次。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), SRC = path.join(DIR, 'src');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(SRC).filter(f => /\.(js|html)$/.test(f)).map(f => ({ rel: path.relative(SRC, f).split(path.sep).join('/'), s: fs.readFileSync(f, 'utf8') }));

// 登记表：文件 → [挂到 body 的处数, 这些东西为什么没问题]。「收」= sbaDropLayers 里点名收掉；其余写明不用收的理由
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
  'shared/script/0161-选文件.js': [1, '选文件的一次性隐藏 input（nbqPick，ADR 0037）：选完 / 取消当场移除，没结算的由下一次开选收掉；不可见、不挡操作，和登录无关'],
  'shared/script/0650-球局单.js': [1, '本周球局单的整页（/b/<码>，网页端）：不登录也要能看，登录失效时本来就该留着'],
  'shared/script/0652-写名字加入.js': [1, '写个名字就加入的整页（/b/<码>，网页端）：不登录也要能看，登录失效时本来就该留着'],
  'shared/script/0513-时刻.js': [3, '收：momClose（时刻卡、顶部提示条、第一次的小动作）'],
  'shared/script/0515-时刻回看.js': [2, '收：momHistClose；另一处是下载链接'],
  'shared/script/0625-留个时间_页面.js': [2, '图标渐变定义（零尺寸、看不见）；飞向「我的」的小图标，动画放完当场移除'],
  'shared/script/0618-看球_墙大图.js': [1, '现场墙送球的小动画，动画放完当场移除'],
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
const need = ['momHistClose', 'momClose', 'closeSheet', 'closeModal', 'bdgClose', 'lateChipOff', 'szYvX', '#imgSaveBox'];
T('登记为「收」的都在 sbaDropLayers 里', need.every(x => drop.includes(x)), need.filter(x => !drop.includes(x)));

console.log(`float_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
