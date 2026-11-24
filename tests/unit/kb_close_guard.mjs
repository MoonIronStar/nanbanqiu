// 发布页收起须先等键盘收完（11-24 真机：键盘未收时点「取消」/「场边」，卡片在缩小的页面里滑完又回弹、重影）。
// 机器守卫：closeCmp（取消）和 goHome（回主页）必须经过 kbDown；取消按钮必须走 closeCmp，不能直接清 S.cmp。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const f = path.join(DIR, 'src/shared/side/0070-一个_App_实例.js');
const s = fs.readFileSync(f, 'utf8');
const def = name => { const i = s.indexOf(`const ${name}=`); if (i < 0) return ''; const j = s.indexOf('\n  const ', i + 1); return s.slice(i, j < 0 ? undefined : j) };
T('找到 kbDown 定义', /const kbDown=/.test(s));
T('closeCmp 经过 kbDown', /kbDown\(/.test(def('closeCmp')), def('closeCmp').slice(0, 80));
T('goHome 经过 kbDown', /kbDown\(/.test(def('goHome')), def('goHome').slice(0, 80));
T('取消按钮走 closeCmp，不直接清 S.cmp', /if\('cx' in d\)\{closeCmp\(\);return\}/.test(s));
T('closeCmp 收起时放开键盘模式（kbDown 第二参数 true）', /,true\)\};?\s*$/.test(def('closeCmp').trim()) || /\},true\)/.test(def('closeCmp')), def('closeCmp').slice(-60));
T('goHome 收起时放开键盘模式', /\},true\)/.test(def('goHome')), def('goHome').slice(-80));
T('kbDown 的 leave 分支调用 nbqKbHold', /leave&&[^;]*nbqKbHold/.test(def('kbDown')), def('kbDown').slice(0, 200));
console.log(`\nkb_close_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
