// 键盘 / 视口「只在一处」守卫（Issue #951 方案 §3：页面代码不得自己读 visualViewport / 用 innerHeight 算键盘）。
//   G1 `visualViewport` 只许出现在键盘层文件（src/pwa/script/0281～0286）。别处要知道键盘多高，订阅 NbqKb 事件 / 读 --kb-inset，不自己量。
//   G2 `innerHeight` 同上（全站目前一处都没有：写死零，新增就红）。
// 为什么：键盘行为是真机才暴露的问题（PR #940 五轮），每个页面各量各的 = 以后优化要改 N 处，且各自对 iOS 版本差异打补丁。
// 守卫自测（FIX_*）：规则写错（永远绿）比没有规则更糟，所以先用合成样本证明「会红」，再扫真源码。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const ALLOW = /^src\/pwa\/script\/028[1-6]-/;   // 键盘层：露出 / 锚点 / 探测 / 焦点 / 视口装配 / 时间线记录器
const RULES = [['G1 visualViewport', /visualViewport/], ['G2 innerHeight', /\binnerHeight\b/]];
// files: { 相对路径: 文本 } → 违规列表（注释行不算；允许名单里的文件整体跳过）
const scan = files => { const out = [];
  for (const [rel, txt] of Object.entries(files)) { if (ALLOW.test(rel)) continue;
    txt.split('\n').forEach((l, i) => { if (/^\s*(\/\/|\/\*|\*)/.test(l)) return;
      const code = l.replace(/\/\*.*?\*\//g, '').replace(/\s\/\/.*$/, '');   // 行尾注释、行内块注释不算
      for (const [name, re] of RULES) if (re.test(code)) out.push(`${rel}:${i + 1} ${name}`) }) }
  return out };
// ---- 自测：红 ----
T('自测 页面读 visualViewport 会红', scan({ 'src/shared/script/0150-x.js': 'const v=window.visualViewport;' }).length === 1);
T('自测 页面用 innerHeight 会红', scan({ 'src/pwa/script/0180-x.js': 'if(innerHeight-h>100)kb=1' }).length === 1);
T('自测 window.innerHeight 也会红', scan({ 'src/web/script/0100-x.js': 'x=window.innerHeight' }).length === 1);
// ---- 自测：绿（不能误伤）----
T('自测 键盘层文件允许', scan({ 'src/pwa/script/0283-键盘_探测.js': 'const v=window.visualViewport;x=innerHeight' }).length === 0);
T('自测 注释不算', scan({ 'src/pwa/script/0261-x.js': ' * 不靠 visualViewport 算位置\n// innerHeight\n/* visualViewport */ const a=1;' }).length === 0);
T('自测 行尾注释不算', scan({ 'src/shared/script/0100-x.js': 'const a=1; // 不用 visualViewport' }).length === 0);
T('自测 名字相近不误报', scan({ 'src/shared/script/0100-x.js': 'const innerHeightX=1,myvisualViewportless=2' }).length === 1);   // visualViewport 子串仍算（宁可多拦）；innerHeightX 有 \b 不算
// ---- 真源码 ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = {}; for (const f of walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js') && !f.includes(path.sep + 'admin' + path.sep)))
  files[path.relative(DIR, f).split(path.sep).join('/')] = fs.readFileSync(f, 'utf8');
const bad = scan(files);
T('全站页面代码没有自己读 visualViewport / innerHeight（键盘层 0281～0286 除外）', bad.length === 0, bad);
T('键盘层文件确实存在（允许名单没指空）', Object.keys(files).some(f => ALLOW.test(f)));
console.log(`\nkb_vv_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
