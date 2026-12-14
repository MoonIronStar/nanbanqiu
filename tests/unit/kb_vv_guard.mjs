// 键盘 / 视口「只在一处」守卫（Issue #951 方案 §3：页面代码不得自己读 visualViewport / 用 innerHeight 算键盘）。
//   G1 `visualViewport` 只许出现在键盘层的具名文件（下面 LAYER）。别处要知道键盘多高，订阅 NbqKb 事件 / 读 --kb-inset，不自己量。
//   G3 `--kb-inset` 只许键盘层写（页面里只能 var(--kb-inset…) 读）。
//   G4 0285 是登记在案的已知偏差（ADR 0026 INV-7）：它读 visualViewport / innerHeight 的次数只许减，少了就同步改 BASELINE。
//   键盘层新增文件（例如拆分出 0281～0284）：在同一个 PR 里把文件名加进 LAYER。
//   G2 `innerHeight` 同上（全站目前一处都没有：写死零，新增就红）。
//   G5 按职责（台账 R005）：页面里 focusin / focusout 监听滚动（scrollTop / scrollIntoView / scrollTo / scrollBy）、挂 ResizeObserver、切 class 改版面，都算「页面自己管露出」。
//      露出 / 保位只许在公共层 0157（NbqKb.reveal 登记一条规则）和键盘层；存量登记在 G5_BASELINE，只许减（少了就同步改小）。
// 为什么：键盘行为是真机才暴露的问题（PR #940 五轮），每个页面各量各的 = 以后优化要改 N 处，且各自对 iOS 版本差异打补丁。
// 守卫自测（FIX_*）：规则写错（永远绿）比没有规则更糟，所以先用合成样本证明「会红」，再扫真源码。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
// 键盘层：视口装配 / 时间线记录器（只读）。按名字列，不按编号段放行
const LAYER = ['src/pwa/script/0285-视口.js', 'src/pwa/script/0286-键盘时间线.js'];
const BASELINE = { 'src/pwa/script/0285-视口.js': { visualViewport: 1, innerHeight: 6 } };   // K1a-1（#1080）：lift/native 实验层 shown() 多读 1 次 innerHeight 判「键盘已收」；K1a-2（#1081）：aria 实验层 onvv 写 --kbest 多读 1 次；均在 #951 P3 删除跟随代码 / 定型一种 kbmode 时一并回收
const OWNER = [...LAYER, 'src/shared/script/0157-键盘露出.js'];   // G5：露出 / 保位的公共层 + 键盘层
const G5_BASELINE = { 'src/shared/script/0150-约_TA_打球.js': 1, 'src/shared/script/0180-固定球局_双打缺几人_常一起打_女生局_新手友好.js': 2, 'src/shared/script/0507-手帐.js': 1 };   // 12-13 R005 后：0150 / 0180 备注框聚焦即精简（切 .compact）各 1；0180 选球场搜索框 450ms 后 scrollIntoView 1（K5-B 时回收）；0507 手帐露出 1（改手帐文件要「已对照」，ADR 0025 D9，另开 PR 改成一行登记）
const RULES = [['G1 visualViewport', /visualViewport/], ['G2 innerHeight', /\binnerHeight\b/], ['G3 写 --kb-inset', /(?<!var\(\s*)--kb-inset(?![\w-])/]];
// files: { 相对路径: 文本 } → 违规列表（注释行不算；允许名单里的文件整体跳过）
const scan = files => { const out = [];
  for (const [rel, txt] of Object.entries(files)) { if (LAYER.includes(rel)) continue;
    txt.split('\n').forEach((l, i) => { if (/^\s*(\/\/|\/\*|\*)/.test(l)) return;
      const code = l.replace(/\/\*.*?\*\//g, '').replace(/\s\/\/.*$/, '');   // 行尾注释、行内块注释不算
      for (const [name, re] of RULES) if (re.test(code)) out.push(`${rel}:${i + 1} ${name}`) }) }
  return out };
// 整份文件里的出现次数（块注释、行注释不算）
const count = txt => { const t = txt.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[ \t])\/\/[^\n]*/g, '$1');
  return { visualViewport: (t.match(/visualViewport/g) || []).length, innerHeight: (t.match(/\binnerHeight\b/g) || []).length } };
// G5：文件里每个 focusin / focusout 监听（从 addEventListener( 到配平的 ) 为止）是否改滚动 / 几何；返回 { 文件: 个数 }
const G5_RE = /\.scrollTop\s*[-+]?=|scrollIntoView|scrollTo\(|scrollBy\(|ResizeObserver|classList\.(add|toggle|remove)/;
const listeners = txt => { const t = txt.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[ \t])\/\/[^\n]*/g, '$1'), out = [];
  for (const m of t.matchAll(/addEventListener\(\s*['"]focus(in|out)['"]/g)) { let dep = 0, j = m.index + m[0].indexOf('(');
    for (; j < t.length; j++) { const c = t[j]; if (c === "'" || c === '"' || c === '`') { for (j++; j < t.length && t[j] !== c; j++) if (t[j] === '\\') j++; continue }
      if (c === '(') dep++; else if (c === ')' && --dep === 0) break }
    out.push(t.slice(m.index, j + 1)) }
  return out };
const g5 = files => { const out = {}; for (const [rel, txt] of Object.entries(files)) { if (OWNER.includes(rel)) continue;
  const n = listeners(txt).filter(l => G5_RE.test(l)).length; if (n) out[rel] = n } return out };
// ---- 自测：红 ----
T('自测 页面读 visualViewport 会红', scan({ 'src/shared/script/0150-x.js': 'const v=window.visualViewport;' }).length === 1);
T('自测 页面用 innerHeight 会红', scan({ 'src/pwa/script/0180-x.js': 'if(innerHeight-h>100)kb=1' }).length === 1);
T('自测 window.innerHeight 也会红', scan({ 'src/web/script/0100-x.js': 'x=window.innerHeight' }).length === 1);
// ---- 自测：绿（不能误伤）----
T('自测 键盘层具名文件允许', scan({ [LAYER[0]]: 'const v=window.visualViewport;x=innerHeight' }).length === 0);
T('自测 同编号段但没列名的文件会红', scan({ 'src/pwa/script/0283-别的.js': 'const v=window.visualViewport' }).length === 1);
T('自测 页面写 --kb-inset 会红', scan({ 'src/shared/script/0100-x.js': "e.style.setProperty('--kb-inset','9px')" }).length === 1);
T('自测 页面用 var(--kb-inset) 读不算', scan({ 'src/shared/script/0100-x.js': "e.style.bottom='var(--kb-inset,0px)'" }).length === 0);
T('自测 名字更长的变量不算', scan({ 'src/shared/script/0100-x.js': "'--kb-inset-extra'" }).length === 0);
T('自测 计数忽略注释', (() => { const c = count('/* visualViewport\n innerHeight */\n a=innerHeight; // innerHeight\n'); return c.visualViewport === 0 && c.innerHeight === 1 })());
T('自测 注释不算', scan({ 'src/pwa/script/0261-x.js': ' * 不靠 visualViewport 算位置\n// innerHeight\n/* visualViewport */ const a=1;' }).length === 0);
T('自测 行尾注释不算', scan({ 'src/shared/script/0100-x.js': 'const a=1; // 不用 visualViewport' }).length === 0);
T('自测 名字相近不误报', scan({ 'src/shared/script/0100-x.js': 'const innerHeightX=1,myvisualViewportless=2' }).length === 1);   // visualViewport 子串仍算（宁可多拦）；innerHeightX 有 \b 不算
T('自测 G5 页面 focusin 里改 scrollTop 会红', g5({ 'src/shared/script/0100-x.js': "document.addEventListener('focusin',e=>{const s=e.target.closest('.sheet');s.scrollTop+=10})" })['src/shared/script/0100-x.js'] === 1);
T('自测 G5 focusout 里挂 ResizeObserver、多行写法也会红', g5({ 'src/shared/script/0100-x.js': "document.addEventListener('focusout',e=>{\n  const f=()=>1;\n  new ResizeObserver(f)})" })['src/shared/script/0100-x.js'] === 1);
T('自测 G5 只设属性 / 打点的监听不算', Object.keys(g5({ 'src/shared/script/0100-x.js': "document.addEventListener('focusin',e=>{e.target.setAttribute('enterkeyhint','done')});addEventListener('focusin',()=>note('x'))" })).length === 0);
T('自测 G5 监听之外的 scrollTop 不算（括号配平到监听结束）', Object.keys(g5({ 'src/shared/script/0100-x.js': "document.addEventListener('focusin',e=>{f(')')});el.scrollTop=0" })).length === 0);
T('自测 G5 公共层 0157 / 键盘层允许', Object.keys(g5({ [OWNER[2]]: "document.addEventListener('focusin',e=>{sh.scrollTop+=1})", [LAYER[0]]: "addEventListener('focusin',()=>{d.classList.add('kb')})" })).length === 0);
// ---- 真源码 ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = {}; for (const f of walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js') && !f.includes(path.sep + 'admin' + path.sep)))
  files[path.relative(DIR, f).split(path.sep).join('/')] = fs.readFileSync(f, 'utf8');
const bad = scan(files);
T('全站页面代码没有自己读 visualViewport / innerHeight、也不写 --kb-inset（键盘层具名文件除外）', bad.length === 0, bad);
T('键盘层名单里的文件都存在（改名 / 删除要同步改 LAYER）', LAYER.every(f => f in files), LAYER.filter(f => !(f in files)));
for (const [f, max] of Object.entries(BASELINE)) { const c = count(files[f] || '');
  T(`G4 ${f} 的读取次数与登记一致（只许减；减了就改 BASELINE）`, c.visualViewport === max.visualViewport && c.innerHeight === max.innerHeight, { 现在: c, 登记: max }) }
{ const now = g5(files), keys = [...new Set([...Object.keys(now), ...Object.keys(G5_BASELINE)])];
  T('G5 页面层 focusin / focusout 改滚动 / 几何的监听数与登记一致（露出走 NbqKb.reveal，0157；只许减，减了就改 G5_BASELINE）', keys.every(k => (now[k] || 0) === (G5_BASELINE[k] || 0)), { 现在: now, 登记: G5_BASELINE });
  T('G5 公共层文件存在', OWNER.every(f => f in files)) }
console.log(`\nkb_vv_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
