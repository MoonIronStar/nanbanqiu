// 脚本聚焦守卫（Issue #951 K2c，排期 v2 §6.2 / §3.2）：前台代码里每个 .focus() 调用要么带 {preventScroll:true}，要么登记在 tests/spec/focus_baseline.json。
// 为什么：iOS 里脚本聚焦不带 preventScroll，浏览器会先把输入框「滚进视野」——整页 / 固定容器里这一下滚动与我们自己的键盘处理叠加，就是「验证码页上移 37 再落回」这类
//   偶发抖动的候选机制（审计：项目文档《审计_…整页输入与脚本聚焦同类隐患清单》）。此前没有任何静态守卫，新增一处就多一个候选；这里把「新增」挡在门外、把「历史点位」摆在明处。
// 规则
//   F1 逐个调用（不是逐行）：`.focus(`、`?.focus(`、`['focus'](`、`.focus.call/apply(` 的参数里必须含 preventScroll:true，否则必须在登记表里有一条完全匹配的记录。
//      接收者就是 window / self / top / parent / globalThis 的（窗口聚焦，通知点击用）不是元素聚焦，豁免。
//   F2 不许出现 autofocus（页面加载时无手势的静默聚焦，会和键盘处理抢）。目前 0 处，零登记。
//   F3 登记表只许减：条目必须与代码里的某个未带 preventScroll 的调用一一对应（ctx = 调用前 28 个字符 + 调用本身，空白归一）；
//      代码改了 / 已修好 = 条目失效 = 红，逼着删条目或更新说明（和 ime_input_guard 一样「数字偏大也红，免得名额被占着」）；条目数不得超过表里的 max。
//   范围：src 下除 admin（桌面后台，独立构建）外的所有 .js；admin 排除是显式的（下面自测钉住）。
// 自测先行：规则写错（永远绿）比没有规则更糟，所以先用合成样本证明「会红」，再扫真源码。
import fs from 'fs'; import path from 'path';
const DIR = process.argv.slice(2).find(a => !a.startsWith('--')) || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// ---- 扫描器 ----
// 注释盖掉（保持字符位置不变）：块注释可跨行；行注释要求 // 前是空白或行首，免得吃掉 "https://"。
const blank = t => t.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[ \t])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
const CALL = [/(?:\?\.|\.)\s*focus\s*(?:\?\.)?\s*\(/g, /\[\s*['"`]focus['"`]\s*\]\s*(?:\?\.)?\s*\(/g, /\.focus\s*\.\s*(?:call|apply)\s*\(/g];
const WIN = /(?<![\w$.])(?:window|self|top|parent|globalThis)\s*$/;   // 接收者恰好是窗口对象（this.window.focus 之类不算，保守当元素处理）；整段前缀判断，长标识符被截断不会误判
const args = (t, i) => { let d = 1, j = i, q = ''; for (; j < t.length && j < i + 400; j++) { const c = t[j];
  if (q) { if (c === '\\') j++; else if (c === q) q = ''; continue }
  if (c === '"' || c === "'" || c === '`') q = c; else if (c === '(') d++; else if (c === ')' && --d === 0) break }
  return t.slice(i, j) };
// → { calls:[{ctx, safe, win, at}], autofocus:[ctx] }
export function scan(text) {
  const t = blank(text), seen = new Set(), calls = [], autofocus = [];
  for (const re of CALL) { re.lastIndex = 0; let m; while ((m = re.exec(t))) { const at = m.index; if (seen.has(at)) continue; seen.add(at);
    const a = args(t, m.index + m[0].length), end = m.index + m[0].length;
    const win = WIN.test(t.slice(0, at));
    calls.push({ at, win, safe: /preventScroll\s*:\s*true/.test(a), ctx: t.slice(Math.max(0, at - 28), end).replace(/\s+/g, ' ').trim() }) } }
  const af = /\bautofocus\b/gi; let m; while ((m = af.exec(t))) autofocus.push(t.slice(Math.max(0, m.index - 28), m.index + 9).replace(/\s+/g, ' ').trim());
  return { calls: calls.sort((x, y) => x.at - y.at), autofocus } }
const unsafe = text => scan(text).calls.filter(c => !c.win && !c.safe);

// ---- 自测：红（扫描器必须抓得到）----
T('自测 红：el.focus() 无参数', unsafe('a.focus()').length === 1);
T('自测 红：preventScroll:false 不算', unsafe('a.focus({preventScroll:false})').length === 1);
T('自测 红：别的选项不算（只有 focusVisible）', unsafe('a.focus({focusVisible:true})').length === 1);
T('自测 红：可选链 a?.focus()', unsafe('a?.focus()').length === 1);
T('自测 红：可选链调用 a.focus?.()', unsafe('a.focus?.()').length === 1);
T('自测 红：空白变体 a.focus ()  / a . focus()', unsafe('a.focus ()').length === 1 && unsafe('a\n  .focus()').length === 1);
T('自测 红：括号写法 a["focus"]()', unsafe('a["focus"]()').length === 1);
T('自测 红：.focus.call(a)', unsafe('HTMLElement.prototype.focus.call(a)').length === 1);
T('自测 红：一行两个调用，一个带一个不带 → 只红不带的（逐调用，不是逐行）', (() => { const u = unsafe('a.focus({preventScroll:true});b.focus()'); return u.length === 1 && /b\.focus/.test(u[0].ctx) })());
T('自测 红：参数里嵌套括号：找对参数尾，preventScroll 在第二个参数也认', unsafe('a.focus(f(1,(2)))').length === 1 && unsafe('a.focus(f(1,(2)),{preventScroll:true})').length === 0);
T('自测 红：模板字符串 / 内联事件里的 focus 也算', unsafe('h=`<input onclick="this.focus()">`').length === 1);
T('自测 红：autofocus 属性', scan('<input autofocus>').autofocus.length === 1 && scan('i.autofocus=true').autofocus.length === 1);
T('自测 红：名字像 window 但不是（mywindow / 很长的标识符以 window 结尾 / $window）', unsafe('mywindow.focus()').length === 1 && unsafe('a'.repeat(60) + 'window.focus()').length === 1 && unsafe('$window.focus()').length === 1 && unsafe('o.window.focus()').length === 1);
// ---- 自测：绿（不能误伤）----
T('自测 绿：带 {preventScroll:true}（含空白 / 换行 / 多个选项）', ['a.focus({preventScroll:true})', 'a.focus({ preventScroll : true })', 'a.focus({\n preventScroll:true,\n})', 'a?.focus({preventScroll:true})', 'try{a.focus({preventScroll:true})}catch(e){}'].every(s => unsafe(s).length === 0));
T('自测 绿：window.focus() / self.focus() / top.focus()（窗口聚焦，不是元素）', ['window.focus()', 'n.onclick=()=>{window.focus();x()}', 'self.focus()', 'top.focus()', ';window . focus ()'].every(s => unsafe(s).length === 0));
T('自测 绿：注释里的不算（行注释 / 块注释 / 跨行块注释）', ['// a.focus()', 'x=1; // a.focus()', '/* a.focus() */', '/*\n * a.focus()\n */ y=2'].every(s => unsafe(s).length === 0 && scan(s).autofocus.length === 0));
T('自测 绿：字符串里的 // 不被当成注释吃掉后面的真调用', unsafe('u="https://x.y/z";a.focus()').length === 1);
T('自测 绿：同名但不是调用（focus 作属性 / 事件名 / 方法名）', ['a.addEventListener("focus",f)', 'x.onfocus=f', 'a.focused=1', 'const focus=1', 'a.focus=function(){}', 'a.blur()'].every(s => unsafe(s).length === 0));
T('自测 登记键稳定：前面加几行 / 换行，ctx 不变（不靠行号）', (() => { const pad = 'abcdefghijklmnopqrstuvwxyz0123;q&&'; return unsafe('x=1;\n' + pad + 'q.focus()')[0].ctx === unsafe('\n\n\n\ny=2;\n\n' + pad + 'q.focus()')[0].ctx })());

// ---- 真源码 ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const rel = f => path.relative(DIR, f).split(path.sep).join('/');
const all = walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js')).map(rel);
const SKIP = /^src\/admin\//;   // 桌面后台：独立构建（admin.list），不在手机 / 电脑前台里
T('范围：admin 被显式排除，且 src/admin 确实存在（目录改名会让排除失效，这里先红）', all.some(f => SKIP.test(f)) && all.filter(f => !SKIP.test(f)).length > 50);
const files = all.filter(f => !SKIP.test(f));
const reg = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/focus_baseline.json'), 'utf8'));
const found = [], afs = []; let safeN = 0, winN = 0;
for (const f of files) { const r = scan(fs.readFileSync(path.join(DIR, f), 'utf8'));
  for (const c of r.calls) { if (c.win) winN++; else if (c.safe) safeN++; else found.push({ file: f, ctx: c.ctx }) }
  for (const a of r.autofocus) afs.push(f + ' ' + a) }
if (process.argv.includes('--list')) { console.log(JSON.stringify(found, null, 1)); process.exit(0) }   // 登记时用：node tests/unit/kb_focus_guard.mjs --list 取每个未带 preventScroll 调用的 file / ctx
T('扫描器自检：真源码里看得见带 preventScroll 的点位和 window.focus 点位（扫描器没瞎）', safeN >= 1 && winN >= 1, { safeN, winN });
T('F2 没有 autofocus', afs.length === 0, afs);
// F1 / F3：登记表与代码一一对应（多重集匹配）
const key = (f, c) => f + '\u0000' + c, left = new Map(); for (const x of found) left.set(key(x.file, x.ctx), (left.get(key(x.file, x.ctx)) || 0) + 1);
const stale = [], dup = [];
for (const e of reg.entries) { const k = key(e.file, e.ctx), n = left.get(k) || 0; if (!n) { stale.push(e.file + ' ' + e.ctx); continue } left.set(k, n - 1) }
const missing = [...left].filter(([, n]) => n > 0).map(([k]) => k.replace('\u0000', ' '));
T('F1 没有未登记的 .focus()：每个元素聚焦要么带 {preventScroll:true}，要么到 tests/spec/focus_baseline.json 登记（写 risk / note，说明为什么现在不能加）', missing.length === 0, missing);
T('F3 登记表没有失效条目（代码改了或已修好 → 删掉 / 更新这一条）', stale.length === 0, stale);
T('F3 登记表条目数 ≤ max（只许减；要加先在评审里说理由）', reg.entries.length <= reg.max, [reg.entries.length, reg.max]);
T('F3 max 与条目数一致（数字偏大也红，免得名额被占着）', reg.entries.length === reg.max, [reg.entries.length, reg.max]);
T('登记表每条都写了 risk（低 / 中 / 不涉及键盘）和 note', reg.entries.every(e => ['低', '中', '不涉及键盘'].includes(e.risk) && e.note && e.note.length >= 8 && e.plan), reg.entries.filter(e => !(['低', '中', '不涉及键盘'].includes(e.risk) && e.note && e.note.length >= 8 && e.plan)));
console.log(`\nkb_focus_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
