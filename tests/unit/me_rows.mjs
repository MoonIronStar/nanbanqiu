// 「我的」页行清单 meRowsModel（ADR 0027 §3/§5/§6，#992 P1）：纯函数表驱动，覆盖行顺序 / 开关 × §5 状态 / 点击落点。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const ctx = vm.createContext({ Math }); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0510-我的页行清单.js'), 'utf8') + '\n;this.M=meRowsModel;', ctx);
const M = (k, i) => JSON.parse(JSON.stringify(ctx.M(k, i)));
const ids = m => m.groups.map(g => g.map(r => r.id).join('/')).join(' | ');
const row = (m, id) => m.groups.flat().find(r => r.id === id);
const ALL = { growth: 1, rackets: 1, utr: 1, buddies: 1 };
const base = { f: ALL, g: { loaded: true, pending: 0, year: 3, any: true }, venues: 2, rackets: 1, buddies: { n: 4, pending: 0 } };
const mk = o => ({ ...base, ...o });

T('行顺序：手帐 / 球场 / 球拍 / 球友 | 场边 / 设置', ids(M('pwa', base)) === 'growth/venues/rackets/buddies | album/settings', ids(M('pwa', base)));
T('手帐开关关：整行不出，其余照常', ids(M('pwa', mk({ f: { ...ALL, growth: 0 } }))) === 'venues/rackets/buddies | album/settings');
T('球拍开关关：不出球拍行', ids(M('pwa', mk({ f: { ...ALL, rackets: 0 } }))) === 'growth/venues/buddies | album/settings');
T('buddy 开关关：球友行换成「常一起打」', row(M('pwa', mk({ f: { ...ALL, buddies: 0 } })), 'buddies').t === '常一起打');
T('UTR 开关只管名片数字可不可点', M('pwa', base).card.utrTap === true && M('pwa', mk({ f: { ...ALL, utr: 0 } })).card.utrTap === false);
T('Web 不含手帐行（避免双入口）', ids(M('web', base)) === 'venues/rackets/buddies | album/settings');
// §5 状态矩阵
const gs = g => row(M('pwa', mk({ g })), 'growth');
T('手帐 数据未读到：行照出、不报数', gs({ loaded: false }).sub === '' && gs({ loaded: false }).fill === false);
T('手帐 有待记：小标 + 直开补记', gs({ loaded: true, pending: 2, any: true }).sub === '有 2 条待记' && gs({ loaded: true, pending: 2 }).fill === true);
T('手帐 无待记有记录：今年 N 场', gs({ loaded: true, pending: 0, year: 5, any: true }).sub === '今年 5 场');
T('手帐 全空：这是你自己的网球手帐', gs({ loaded: true, pending: 0, any: false }).sub === '这是你自己的网球手帐');
const vv = n => row(M('pwa', mk({ venues: n })), 'venues').val;
T('球场 0 / 1 / 多', vv(0) === '未添加' && vv(1) === '1' && vv(3) === '3');
const rr = n => row(M('pwa', mk({ rackets: n })), 'rackets').val;
T('球拍 断线 / 0 / 满 3', rr(null) === '稍后再看' && rr(0) === '未添加' && rr(3) === '3/3');
const bb = b => row(M('pwa', mk({ buddies: b })), 'buddies');
T('球友 待确认出红点；无待确认显示人数', bb({ n: 4, pending: 2 }).dot === true && bb({ n: 4, pending: 0 }).dot === false && bb({ n: 4, pending: 0 }).val === '4');
// 点击落点
const m0 = M('pwa', base);
T('点击落点：手帐 szGo、球场 editClubs、球拍 rkSlot、球友 bdList、场边 sbAlbum、设置 settings',
  row(m0, 'growth').a === 'szGo' && row(m0, 'venues').a === 'editClubs' && row(m0, 'rackets').a === 'rkSlot' && row(m0, 'buddies').act === 'bdList' && row(m0, 'album').a === 'sbAlbum' && row(m0, 'settings').a === 'settings');
T('缺输入不抛错', (() => { try { M('pwa'); M('pwa', {}); return true } catch (e) { return false } })());
T('NBQ_ME2_ON 关 = 旧行清单：由 tests/frontend/pwa_me.js 快照守（本表不管）', true);
console.log(`me_rows: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
