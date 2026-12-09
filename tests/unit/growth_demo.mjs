// 手帐演示数据预览（#992，src/shared/script/0504-手帐_演示.js）：正式域名 / 没带参数零副作用；内嵌数据与 tests/fixtures/growth_demo_v68.json 一致
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0504-手帐_演示.js'), 'utf8'), fx = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/fixtures/growth_demo_v68.json'), 'utf8'));
const run = (host, search) => { const st = {}, timers = []; const ctx = vm.createContext({ location: { hostname: host, search }, localStorage: { setItem: (k, v) => { st[k] = v } }, setTimeout: f => timers.push(f), JSON, RegExp });
  vm.runInContext(src + '\n;this.D=GR_DEMO_DATA;this.on=grDemoOn;', ctx); return { ctx, st, timers } };
const bad = [['nanbanqiu.app', '?demo=v68'], ['www.nanbanqiu.app', '?demo=v68'], ['evil.pages.dev', '?demo=v68'], ['x.nanbanqiu-preview.pages.dev', ''], ['x.nanbanqiu-preview.pages.dev', '?demo=v6'], ['localhost', '?demo=1']];
for (const [h, q] of bad) { const r = run(h, q); T(`零副作用：${h}${q}`, !Object.keys(r.st).length && !r.timers.length); }
for (const [h, q] of [['x.nanbanqiu-preview.pages.dev', '?a=1&demo=v68'], ['localhost', '?demo=v68'], ['127.0.0.1', '?demo=v68']]) { const r = run(h, q); T(`生效：${h}${q}`, r.st.nbq_ff_growth === '1' && r.timers.length === 1); }
const d = run('nanbanqiu.app', '').ctx.D; T('内嵌数据 = 夹具', JSON.stringify(d) === JSON.stringify(fx));
T('夹具规模：77 条记录 / 4 次自评', fx.logs.length === 77 && fx.assess.length === 4);
console.log(`\ngrowth_demo: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
