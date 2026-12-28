// 前端统一模块的静态守卫（ADR 0037「守它的测试」；方案 docs/design/前端统一模块_方案与复盘.md §四）。
// G1 共用代码（src/shared/script）里手写的两端弹层分支 `typeof openSheet` 只许减：新代码用 nbqLayer（0158）。
// G2 nbqConfirm 的操作按钮写动词，不许「确定 / 确认 / 是 / 好」。
// G3 发送输入条：监听 submit 的共用文件，必须走 nbqComposer（0159）或自己过 nbqImeEnter，否则 iOS 确认拼音的回车会触发 form 隐式提交、把半句话发出去（方案 §2.2）。
// G4 两端 list 都引用统一模块文件。
// G5 共用代码里不再手写 file 输入框：选文件用 nbqPick（0161）。场边 src/shared/side 是独立模块，不在扫描范围（方案 §五 P6 再迁）。
// G1、G3 的历史遗留登记在 BASELINE（文件 → 条数）：只许减、不许增；改好一个就把数字改小 / 删行（数字偏大也红，免得名额被占着）。
// 扫描器盲区（文本层，不是 AST）：把 openSheet 存进变量再判断、拼接出来的函数名、在 shell 外壳文件（src/pwa、src/web）里的分支——外壳文件本来就只有一端，不算。下面有合成自测。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { blank } from '../lib/src_scan.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };

export const KIT = ['src/shared/script/0158-弹层与确认.js', 'src/shared/script/0161-选文件.js'];
const BASELINE_G1 = { '0230-约满后不再公开_没凑齐的球局.js': 1, '0260-邮件提醒.js': 1, '0498-我的球拍.js': 1, '0499-我的UTR.js': 1, '0500-球友.js': 1, '0507-手帐.js': 2 };
const BASELINE_G3 = { '0612-看球_帖子详情.js': 1, '0617-看球_组聊天.js': 1 };

export const g1 = t => (blank(t).match(/typeof\s+openSheet\s*===?\s*['"]function['"]/g) || []).length;
export const g2 = t => [...blank(t).matchAll(/nbqConfirm\s*\(\s*\{[^}]*?\bok\s*:\s*(['"`])(确定|确认|是|好)\1/g)].map(m => m[2]);
export const g5 = t => (blank(t).match(/type\s*=\s*\\?['"]?file\b/g) || []).length;
export const g3 = t => { const s = blank(t); const n = (s.match(/addEventListener\(\s*['"]submit['"]/g) || []).length; return n && !/nbqComposer|nbqImeEnter/.test(s) ? n : 0 };

// 合成自测：扫描器认得出 / 不误报
T('自测 g1：认 ===、== 和双引号；注释里的不算', g1(`typeof openSheet==='function';typeof openSheet == "function";/* typeof openSheet==='function' */`) === 2);
T('自测 g2：抓「确定」，放过「删除」', JSON.stringify(g2(`nbqConfirm({title:'x',ok:'确定'});nbqConfirm({ok:"删除"})`)) === '["确定"]');
T('自测 g5：认 type="file" / type=file，注释里的不算', g5(`<input type="file" accept=x><input type=file>/* type="file" */`) === 2);
T('自测 g3：submit 没有输入法保护才算；有 nbqComposer / nbqImeEnter 不算', g3(`addEventListener('submit',f)`) === 1 && g3(`addEventListener('submit',f);nbqComposer.bind(x)`) === 0 && g3(`addEventListener("submit",e=>{if(nbqImeEnter(e))return})`) === 0);

const dir = path.join(ROOT, 'src/shared/script'), own = new Set(KIT.map(f => path.basename(f)));
const files = fs.readdirSync(dir).filter(f => f.endsWith('.js') && !own.has(f)).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
const cmp = (name, fn, base, hint) => { const got = {}; for (const [f, t] of files) { const n = fn(t); if (n) got[f] = n }
  for (const k of [...new Set([...Object.keys(got), ...Object.keys(base)])].sort()) { const a = got[k] || 0, b = base[k] || 0;
    T(`${name} ${k}：${a} 处（登记 ${b}）`, a === b, a > b ? `新增了写法：${hint}` : '已经改好了，把 BASELINE 的数字改小 / 删掉这一行') } };
cmp('G1 两端弹层分支', g1, BASELINE_G1, '用 nbqLayer.open / close / shell（0158）');
const bad = files.flatMap(([f, t]) => g2(t).map(w => f + '：' + w));
T('G2 nbqConfirm 的操作按钮写动词（不写确定 / 确认 / 是 / 好）', !bad.length, bad);
cmp('G3 form 提交没有输入法回车保护', g3, BASELINE_G3, '用 nbqComposer（0159），或在 keydown 里 if(nbqImeEnter(e)) e.preventDefault()');
// 0618 现场墙发照片是 main 上先有的 label 包 input 写法（#1738 那条线），登记为起点，方案 §五 P6 迁到 nbqPick.img 后清零。
cmp('G5 手写 file 输入框', g5, {'0618-看球_墙发布.js':1}, '用 nbqPick（0161）');
for (const l of ['src/pwa.list', 'src/web.list']) { const t = fs.readFileSync(path.join(ROOT, l), 'utf8');
  for (const f of KIT) T(`G4 ${l} 引用 ${path.basename(f)}`, t.split('\n').includes(f.replace(/^src\//, ''))) }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
