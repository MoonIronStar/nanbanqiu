// 通知状态守卫（12-12，「打开通知」横幅分析报告第 3 步）：「装没装、开没开通知」只问一处——pushState()（0496）/ nrView('列')，判断在 0494。
//   背景：判断散在 6～7 处，12-10 新加的「我的」细条只看 PUSH.enabled，Safari 标签里叫人「打开通知」（逃逸缺陷.md 12-12）。
//   棘轮：下面每个文件直接读 PUSH.enabled / 调 a2hsAdded() / 读 Notification.permission 的次数只许减不许增，名单外的文件一次都不许。
//     名单里的多是开关关时的原写法、订阅 / 发系统通知的底层（不是给人看的入口）；开关删掉时一起把数字降下来。
//   另查：入口里的 nrView('列') 都在表里，表里的列都有入口在用。正反例自检在前。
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
export const reads = s => (strip(s).match(/\bPUSH\.enabled\b(?!\s*=[^=])|\ba2hsAdded\s*\(|\bNotification\.permission\b/g) || []).length;

T('反例：读 PUSH.enabled / 调 a2hsAdded() / 读 Notification.permission → 各算一次', reads('if(PUSH.enabled)x;a2hsAdded();y=Notification.permission') === 3);
T('正例：赋值 PUSH.enabled=true、注释里提到、比较 == 照算读', reads('PUSH.enabled=true;// PUSH.enabled\n/* a2hsAdded() */') === 0 && reads('PUSH.enabled==1') === 1);

const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const files = ['shared', 'pwa', 'web', 'admin'].flatMap(p => walk(path.join(DIR, 'src', p, 'script'))).filter(f => f.endsWith('.js')).map(f => path.relative(DIR, f).split(path.sep).join('/'));
const cnt = Object.fromEntries(files.filter(f => f !== TABLE).map(f => [f, reads(fs.readFileSync(path.join(DIR, f), 'utf8'))]).filter(([, n]) => n));
const over = Object.entries(cnt).filter(([f, n]) => n > (BASE[f] || 0)).map(([f, n]) => `${f}: ${n} > ${BASE[f] || 0}`);
T('没有新的入口自己判断通知状态（要问就用 pushState() / nrView(\'列\')，见 0494 顶部）', over.length === 0, over);
const down = Object.entries(BASE).filter(([f, n]) => (cnt[f] || 0) < n).map(([f, n]) => `${f}: ${cnt[f] || 0} < ${n}`);
if (down.length) console.log('提示：这些文件少了直接判断，可以把 BASE 里的数字降下来：' + down.join('；'));

const all = files.map(f => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n');
const used = new Set([...all.matchAll(/\bnrView\(\s*'(\w+)'\s*\)/g)].map(m => m[1]));
const tsrc = fs.existsSync(path.join(DIR, TABLE)) ? fs.readFileSync(path.join(DIR, TABLE), 'utf8') : '';
const ctx = vm.createContext({ Object }); try { vm.runInContext(tsrc + '\n;this.UI=NBQ_NOTIF_UI;', ctx) } catch (_) {}
const cols = new Set(Object.values(ctx.UI || {}).flatMap(r => Object.keys(r)));
T('表存在且能读出列', cols.size >= 5, [...cols]);
T('入口用的列都在表里', [...used].every(c => cols.has(c)), { used: [...used], cols: [...cols] });
T('表里的列都有入口在用', [...cols].every(c => used.has(c)), { used: [...used], cols: [...cols] });
console.log(`notif_state_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
