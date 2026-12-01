// 定位 / 球场列表函数只许在 shared 定义一份（#934 P6，12-01）：
//   背景：setLoc / fallbackLoc / nbqLocQuiet / clubRows 原先 PWA、Web 各抄一份逐字相同，改一边漏一边（球场与定位通读发现）。
//   拦：① 这四个函数不许在 src/pwa、src/web 再各定义  ② shared 里每个恰好定义一次  ③ 已删的死代码不许回来
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SHARED_ONCE = ['setLoc', 'fallbackLoc', 'nbqLocQuiet', 'clubRows'], DEAD = ['ngVenueListOld', 'customVenue', 'customVen'];
const walk = d => fs.existsSync(d) ? fs.readdirSync(d).flatMap(n => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [] }) : [];
const defs = (src, n) => (src.match(new RegExp('^\\s*function\\s+' + n + '\\s*\\(', 'gm')) || []).length;
export const dupDefs = (files, names) => names.flatMap(n => files.filter(f => defs(f.src, n)).map(f => n + ' @ ' + f.p));

// —— 规则自检 ——
T('反例：端内再定义 setLoc → 报出', dupDefs([{ p: 'pwa/x.js', src: 'function setLoc(a){}\n' }], ['setLoc']).length === 1);
T('正例：没定义 → 不报', dupDefs([{ p: 'pwa/x.js', src: 'setLoc(1)\n' }], ['setLoc']).length === 0);

const rd = d => walk(path.join(DIR, d)).map(p => ({ p: path.relative(DIR, p), src: fs.readFileSync(p, 'utf8') }));
const shared = rd('src/shared/script'), ends = [...rd('src/pwa/script'), ...rd('src/web/script')];
T('两端（src/pwa、src/web）不再各定义 setLoc / fallbackLoc / nbqLocQuiet / clubRows', dupDefs(ends, SHARED_ONCE).length === 0, dupDefs(ends, SHARED_ONCE));
for (const n of SHARED_ONCE) T('shared 里 ' + n + ' 恰好定义一次', shared.reduce((a, f) => a + defs(f.src, n), 0) === 1);
const all = [...shared, ...ends, ...rd('src/admin/script')];
for (const n of DEAD) T('死代码 ' + n + ' 不得回来', !all.some(f => new RegExp('\\b' + n + '\\b').test(f.src)), all.filter(f => new RegExp('\\b' + n + '\\b').test(f.src)).map(f => f.p));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
