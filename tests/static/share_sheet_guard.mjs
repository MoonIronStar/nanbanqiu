// 分享浮层守卫（11-24）：朋友圈 / 小红书 标签浮层只有一份实现——统一组件 NbqShare（src/shared/script/0465-分享浮层.js）。
//   背景：球员卡、徽章各写了一套，切标签整块重建 + 埋点层重复生图，手机上切一次几秒到十几秒（逃逸缺陷.md 11-24）。
//   这里静态拦「又自己写一套」和「组件被改回旧做法」：
//   ① 前台脚本（0465 以外）里不许再出现私有标签条 class="sc-seg" 和旧的 data-sc="to" / data-bsh 协议
//   ② SHARE_OPEN( 只许组件调（各端在 0240 里定义它）
//   ③ 组件里不许 outerHTML / insertAdjacentHTML 重建外壳（切标签只许改 class / hidden / 文字），不许直接 track（只往 document 报 nbqshare 事件），
//      不许直接调 html2canvas（生图由各业务的 make() 提供）
//   ④ 组件不许把 `reason = '…'` 这种赋值写在里面（static/check 会把它当成「自动婉拒原因」）——用别的变量名
//   正反例自检在前，防止规则本身失效。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const COMP = 'src/shared/script/0465-分享浮层.js';

export const privateSheet = src => [/class\s*=\s*\\?["'][^"']*\bsc-seg\b/.test(src) && 'sc-seg 标签条', /data-sc\s*=\s*\\?["']to["']|data-bsh\b/.test(src) && '旧协议 data-sc="to" / data-bsh', /\bSHARE_OPEN\s*\(/.test(src.replace(/const\s+SHARE_OPEN\s*=[^;\n]*/g, '')) && '直接调 SHARE_OPEN('].filter(Boolean);
export const badComponent = src => [/\bouterHTML\b|insertAdjacentHTML/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')) && '重建外壳（outerHTML / insertAdjacentHTML）', /\btrack\s*\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')) && '直接 track(', /\bhtml2canvas\s*\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')) && '直接调 html2canvas', /\breason\s*=\s*'/.test(src) && "reason = '…' 赋值"].filter(Boolean);

// —— 规则自检 ——
T('反例：自己写 sc-seg 标签条 → 报出', privateSheet('x=`<div class="sc-seg"><button>a</button></div>`').length === 1);
T('反例：旧 data-bsh 协议 → 报出', privateSheet('<button data-bsh="to">').length === 1);
T('反例：直接调 SHARE_OPEN( → 报出，定义本身（const SHARE_OPEN=…）不算', privateSheet('SHARE_OPEN(html)').length === 1 && privateSheet('const SHARE_OPEN=h=>openSheet(h,false),X=1;').length === 0);
T('正例：iv-seg 之类别的分段条不误报', privateSheet('<div class="iv-seg"><button>').length === 0);
T('反例：组件里 outerHTML 重建 / 直接 track / 直接 html2canvas / reason=\'x\' → 各报出', badComponent('box.outerHTML=h').length === 1 && badComponent('track("a")').length === 1 && badComponent('html2canvas(el)').length === 1 && badComponent("reason='render'").length === 1);
T('正例：注释里提到 outerHTML 不误报', badComponent('/* 不要 outerHTML 重建 */ const a=1').length === 0);

// —— 真实代码 ——
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = ['shared', 'pwa', 'web'].flatMap(p => { const d = path.join(DIR, 'src', p, 'script'); return fs.existsSync(d) ? walk(d) : [] }).filter(f => f.endsWith('.js') && path.relative(DIR, f) !== COMP);
const bad = files.map(f => ({ f: path.relative(DIR, f), r: privateSheet(fs.readFileSync(f, 'utf8')) })).filter(x => x.r.length);
T('前台脚本里没有私有的分享标签浮层（都走 NbqShare）', bad.length === 0, bad);
const comp = fs.existsSync(path.join(DIR, COMP)) ? fs.readFileSync(path.join(DIR, COMP), 'utf8') : null;
T('统一组件存在', !!comp);
T('统一组件没有退回旧做法（重建外壳 / 直接埋点 / 直接生图 / reason 赋值）', comp !== null && badComponent(comp).length === 0, comp && badComponent(comp));
console.log(`share_sheet_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
