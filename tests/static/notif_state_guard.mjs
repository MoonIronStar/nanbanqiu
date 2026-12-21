// 通知状态守卫（12-12，「打开通知」横幅分析报告第 3 步）：「装没装、开没开通知」只问一处——pushState()（0496）/ nrView('列')，判断在 0494。
//   背景：判断散在 6～7 处，12-10 新加的「我的」细条只看 PUSH.enabled，Safari 标签里叫人「打开通知」（逃逸缺陷.md 12-12）。
//   棘轮：下面每个文件直接读 PUSH.enabled / 调 a2hsAdded() / 读 Notification.permission 的次数只许减不许增，名单外的文件一次都不许。
//     名单里的多是开关关时的原写法、订阅 / 发系统通知的底层（不是给人看的入口）；开关删掉时一起把数字降下来。
//   另查：入口里的 nrView('列') 都在表里，表里的列都有入口在用。正反例自检在前。
//   12-15 补漏（#1369 第 1 条、#1375 第 1 条）：PUSH['enabled'] 这种写法也算读；入口直接比 ENV==='safari' 等也是自己判断环境，另记一本棘轮账；
//     表里每个动作 a 都要有处理（0270 里 case'x'，或某处 [data-a="x"] 的点击监听），删了处理会红。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 800) : '')) };
const TABLE = 'src/shared/script/0494-通知状态表.js';
const BASE = {   // 文件 → 允许的次数（12-12 收口后的现状；0496 里有 pushState 取快照本身）
  'src/shared/script/0496-推送引导.js': 9, 'src/shared/script/0495-接口调用.js': 3, 'src/shared/script/0380-通知_v2.js': 3, 'src/shared/script/0400-埋点_v2_业务事件.js': 3,
  'src/pwa/script/0220-球员身份.js': 4, 'src/pwa/script/0200-点通知去哪.js': 1, 'src/pwa/script/0260-分享球员卡.js': 4,
  'src/web/script/0220-球员身份.js': 2, 'src/web/script/0120-API.js': 2,
};
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
export const reads = s => (strip(s).match(/\bPUSH(?:\.enabled\b|\[\s*['"]enabled['"]\s*\])(?!\s*=[^=])|\ba2hsAdded\s*\(|\bNotification\.permission\b/g) || []).length;
// 直接比环境：ENV==='safari' / ENV!=="wechat" / 'pwa'===ENV（NBQ_ENV、AENV 这类别的变量不算）
export const envCmp = s => (strip(s).match(/(?<![\w$.])ENV\s*[!=]==?\s*['"]|['"]\w*['"]\s*[!=]==?\s*ENV(?![\w$])/g) || []).length;
const BASE_ENV = {   // 12-15 现状：开关关时的原写法、按环境分流的底层动作（enablePush 等）、埋点；只许减不许增
  'src/shared/script/0496-推送引导.js': 10, 'src/pwa/script/0263-添加到桌面_入口接线.js': 7, 'src/pwa/script/0260-分享球员卡.js': 5,
  'src/pwa/script/0220-球员身份.js': 5, 'src/pwa/script/0200-点通知去哪.js': 5, 'src/shared/script/0400-埋点_v2_业务事件.js': 4,
  'src/shared/script/0380-通知_v2.js': 2, 'src/pwa/script/0280-环境_演示.js': 1,
};

T('反例：读 PUSH.enabled / 调 a2hsAdded() / 读 Notification.permission → 各算一次', reads('if(PUSH.enabled)x;a2hsAdded();y=Notification.permission') === 3);
T('正例：赋值 PUSH.enabled=true、注释里提到、比较 == 照算读', reads('PUSH.enabled=true;// PUSH.enabled\n/* a2hsAdded() */') === 0 && reads('PUSH.enabled==1') === 1);
T('反例：PUSH[\'enabled\'] / PUSH["enabled"] 也算读，赋值不算', reads("if(PUSH['enabled'])x;y=PUSH[\"enabled\"]") === 2 && reads("PUSH['enabled']=true") === 0);
T('反例：ENV===\'safari\'、ENV!=="wechat"、\'pwa\'===ENV 各算一次', envCmp(`ENV==='safari';ENV!=="wechat";'pwa'===ENV`) === 3);
T('正例：NBQ_ENV===、AENV===、x.ENV===、注释里的不算', envCmp(`NBQ_ENV==='staging';AENV==='x';o.ENV==='y';// ENV==='safari'`) === 0);

const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const files = ['shared', 'pwa', 'web', 'admin'].flatMap(p => walk(path.join(DIR, 'src', p, 'script'))).filter(f => f.endsWith('.js')).map(f => path.relative(DIR, f).split(path.sep).join('/'));
const cnt = Object.fromEntries(files.filter(f => f !== TABLE).map(f => [f, reads(fs.readFileSync(path.join(DIR, f), 'utf8'))]).filter(([, n]) => n));
const over = Object.entries(cnt).filter(([f, n]) => n > (BASE[f] || 0)).map(([f, n]) => `${f}: ${n} > ${BASE[f] || 0}`);
T('没有新的入口自己判断通知状态（要问就用 pushState() / nrView(\'列\')，见 0494 顶部）', over.length === 0, over);
const down = Object.entries(BASE).filter(([f, n]) => (cnt[f] || 0) < n).map(([f, n]) => `${f}: ${cnt[f] || 0} < ${n}`);
if (down.length) console.log('提示：这些文件少了直接判断，可以把 BASE 里的数字降下来：' + down.join('；'));
const ecnt = Object.fromEntries(files.filter(f => f !== TABLE).map(f => [f, envCmp(fs.readFileSync(path.join(DIR, f), 'utf8'))]).filter(([, n]) => n));
const eover = Object.entries(ecnt).filter(([f, n]) => n > (BASE_ENV[f] || 0)).map(([f, n]) => `${f}: ${n} > ${BASE_ENV[f] || 0}`);
T('没有新的入口直接比 ENV===\'…\' 自己判断环境（要分环境就照 0494 表画，见 0494 顶部）', eover.length === 0, eover);
const edown = Object.entries(BASE_ENV).filter(([f, n]) => (ecnt[f] || 0) < n).map(([f, n]) => `${f}: ${ecnt[f] || 0} < ${n}`);
if (edown.length) console.log('提示：这些文件少了 ENV 比较，可以把 BASE_ENV 里的数字降下来：' + edown.join('；'));

const all = files.map(f => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n');
const used = new Set([...all.matchAll(/\bnrView\(\s*'(\w+)'\s*\)/g)].map(m => m[1]));
const tsrc = fs.existsSync(path.join(DIR, TABLE)) ? fs.readFileSync(path.join(DIR, TABLE), 'utf8') : '';
const ctx = vm.createContext({ Object }); try { vm.runInContext(tsrc + '\n;this.UI=NBQ_NOTIF_UI;', ctx) } catch (_) {}
const cols = new Set(Object.values(ctx.UI || {}).flatMap(r => Object.keys(r)));
T('表存在且能读出列', cols.size >= 5, [...cols]);
T('入口用的列都在表里', [...used].every(c => cols.has(c)), { used: [...used], cols: [...cols] });
T('表里的列都有入口在用', [...cols].every(c => used.has(c)), { used: [...used], cols: [...cols] });
// 表里的动作都有处理：0270 里 case'x'，或某处 [data-a="x"] 的点击监听（如 nrSet 在 0390）
export const handled = (a, src) => new RegExp(`case\\s*['"]${a}['"]|\\[data-a=["']${a}["']\\]`).test(src);
T('自检：case\'x\' 和 [data-a="x"] 都算有处理，别的名字不算', handled('x', "case'x':") && handled('x', `closest('[data-a="x"]')`) && !handled('x', "case'xy':") && !handled('x', "data-a=\"x\""));
const acts = new Set(Object.values(ctx.UI || {}).flatMap(r => Object.values(r)).filter(c => c && typeof c === 'object').flatMap(c => [c, c.old, c.ios26].filter(Boolean)).map(c => c.a).filter(Boolean));
const noH = [...acts].filter(a => !handled(a, strip(all)));
T('表里每个动作（a）都有处理（删了 case 会红）', acts.size >= 4 && noH.length === 0, { acts: [...acts], noH });
console.log(`notif_state_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
