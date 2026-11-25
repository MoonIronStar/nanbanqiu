// 球员卡动物头像清单（11-24：26 → 21，去掉乌龟 / 刺猬 / 袋鼠 / 燕子 / 蜜蜂）。
// 清单在三处各有一份：前台 LA（图形）+ LK（选择面板顺序）、后台 ANIMALS（统计名）+ AW（模拟权重）。这里钉死它们必须一致、已下线的不许回来。
// 前台遇到清单外的值（旧数据 / 旧页面缓存）必须退回字母头像，不能抛错。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 200) : '')) };
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const sl = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); return s.slice(i, j) };
const REMOVED = ['turtle', 'hedgehog', 'roo', 'swallow', 'bee'], N = 21;
const tools = rd('src/shared/script/0040-工具.js'), seal = rd('src/shared/script/0050-印章头像.js'), av = rd('src/shared/script/0060-头像.js'), adm = rd('src/admin/script/0020-南伴球_运营后台.js');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(sl(tools, 'const LA=', '\n') + '\n' + sl(tools, 'const LK=', '\n') + '\n' + sl(adm, 'const ANIMALS=', '\n') + '\n' + sl(adm, 'const AW=', '\n') + ';this.LA=LA;this.LK=LK;this.AN=ANIMALS;this.AW=AW', ctx);
const { LA, LK, AN, AW } = ctx, la = Object.keys(LA);
T(`前台图形 LA 共 ${N} 种`, la.length === N, la.length);
T('选择面板 LK 与 LA 同一批、同顺序、无重复', JSON.stringify(la) === JSON.stringify(LK) && new Set(LK).size === LK.length);
T('后台 ANIMALS 与前台同一批、同顺序（统计里不会出现前台没有的动物）', JSON.stringify(AN.map(a => a[0])) === JSON.stringify(LK));
T('后台中文名与前台一致', AN.every(a => LA[a[0]] && LA[a[0]].n === a[1]), AN.filter(a => LA[a[0]]?.n !== a[1]));
T('后台模拟权重 AW 与 ANIMALS 等长、都是正数', AW.length === AN.length && AW.every(w => w > 0), [AW.length, AN.length]);
T('每只动物都有可画的图形（d 或 f 非空）', la.every(k => LA[k].d && typeof LA[k].f === 'string'));
for (const k of REMOVED) {
  T(`已下线：${k} 不在 LA / LK / 后台清单里`, !(k in LA) && !LK.includes(k) && !AN.some(a => a[0] === k));
  T(`已下线：${k} 不在 FREE_BOOST（无框印放大系数）里`, !new RegExp('FREE_BOOST=\\{[^}]*\\b' + k + '\\b').test(seal));
}
const fb = /const FREE_BOOST=\{([^}]*)\}/.exec(seal)?.[1].split(',').map(s => s.split(':')[0]) || [];
T('FREE_BOOST 里的动物都还在清单里（不留死条目）', fb.length > 0 && fb.every(k => LK.includes(k)), fb);
// 清单外的值：avContent 退回字母（不抛错）；aniOf 的结果永远在清单里
const c2 = {}; vm.createContext(c2);
vm.runInContext('const esc=s=>s;const animalContent=()=>"ANIMAL";const letterContent=ch=>"L:"+ch;' + sl(tools, 'const LA=', '\n') + '\n' + sl(tools, 'const LK=', '\n') + '\n' + sl(av, 'const avContent=', '\n') + '\n' + sl(av, 'const aniOf=', '\n') + ';this.f=avContent;this.ani=aniOf', c2);
for (const k of REMOVED) T(`库里还留着 ${k}：画成字母头像，不抛错`, c2.f({ avatar_kind: 'animal', animal: k, name: 'han' }, 1) === 'L:H');
T('有效动物照常画', c2.f({ avatar_kind: 'animal', animal: 'cat', name: 'han' }, 1) === 'ANIMAL');
T('字母头像不受影响', c2.f({ avatar_kind: 'letter', animal: 'cat', name: 'han' }, 1) === 'L:H');
let ok = true; for (let i = 0; i < 2000; i++) { const a = c2.ani('u' + i); if (a !== null && !LK.includes(a)) ok = false }
T('aniOf（演示数据按 id 分配）永远落在现有清单里', ok);
// 迁移：覆盖这 5 种、自己登记、不碰结构
const mig = rd('server/migrations/20261129_avatar_animal_trim.sql');
T('迁移清掉这 5 种（回到字母头像）', REMOVED.every(k => mig.includes(`'${k}'`)) && /avatar_kind = 'letter', avatar_animal = null/.test(mig));
T('迁移登记了自己', mig.includes("values ('20261129_avatar_animal_trim')"));
console.log(`avatar_animals: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
