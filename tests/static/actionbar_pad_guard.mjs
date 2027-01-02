// 静态守卫（12-18，见 逃逸缺陷.md「底栏高度可变而留白写死」）：与底部操作栏 .actionbar 配对的滚动区 .pscroll，
//   底部 padding 必须跟着底栏实际高度走（var(--act-h…)），不能是写死的 px；底栏高度由 0230-球局详情.js 末尾量出来写进 --act-h。
//   几何断言在 frontend/dact_overlap.js；这里只防有人把留白改回写死值、或删掉量高度的代码。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const css = fs.readFileSync(path.join(DIR, 'src/pwa/style/0100-详情.css'), 'utf8');
const rule = (css.match(/\.pscroll\{[^}]*\}/) || [''])[0];
T('.pscroll 规则存在', !!rule, rule);
T('.pscroll 底部留白用 var(--act-h…)，不是写死 px', /padding:[^;}]*var\(--act-h/.test(rule), rule);
const js = fs.readFileSync(path.join(DIR, 'src/pwa/script/0230-球局详情.js'), 'utf8');
T('0230 里有量 #dAct 高度写 --act-h 的代码', /setProperty\('--act-h'/.test(js) && /ResizeObserver/.test(js));
console.log(`actionbar_pad_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
