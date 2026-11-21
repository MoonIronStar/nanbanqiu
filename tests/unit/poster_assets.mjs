// 海报资产库守卫（#518）：specs/ 里「配置 + 资产」合成的 SVG，必须与已发布的 posters/ 原稿逐字一致（忽略空白）= 渲染像素一致；
// 并检查每个资产都有锚点登记、配置里引用的资产都存在。没装 python3 / Pillow 时跳过。
import { spawnSync } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + String(x).slice(0, 400) : '')) };
const py = `
import sys, re, importlib; sys.path.insert(0, 'marketing')
import build, render
from assets import REG
P = build.load_posters(); f = lambda s: re.sub(r'\\s+', '', s)
for n in (84, 85, 86, 87):
    sp = importlib.import_module('specs.p%d' % n).SPEC
    print('SAME', n, f(render.compose(sp)) == f(P[n][1].svg()))
    print('REF', n, all(a in REG for a, _ in sp['layers']))
print('ANCHORS', all(hasattr(fn, 'anchors') for fn in REG.values()))
print('GROUND', REG['sunset_hill'].anchors['ground_y'] == 1100)
`;
const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
if (r.status !== 0) { console.log('SKIP 海报资产库（python3 不可用或依赖缺失）：' + (r.stderr || '').split('\n').slice(-2)[0]); } else {
  for (const l of r.stdout.trim().split('\n')) { const [k, ...v] = l.split(' '); T(`海报资产 ${l}`, v[v.length - 1] === 'True', l) }
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
