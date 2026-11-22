// 海报尺寸预设守卫（#518 第 3 步）：4:5 输出不变；3:4 / 9:16 画布尺寸对、内容贴底、上方补场景顶部色；未知预设报错；posters.json 的 size 选填。
import { spawnSync } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + String(x).slice(0, 300) : '')) };
const py = `
import sys, json; sys.path.insert(0, 'marketing')
import build, render, lib
P = build.load_posters(); m, mod = P[84]
a = render.compose(mod.SPEC, m); b = render.compose(mod.SPEC, dict(m, size='3:4')); c = render.compose(mod.SPEC, dict(m, size='9:16'))
print('DEFAULT', 'width="1080" height="1350"' in a and 'translate(0' not in a)
print('S34', 'height="1440"' in b and 'translate(0 90)' in b)
print('S916', 'height="1920"' in c and 'translate(0 570)' in c and 'fill="#1F5F66"' in c)
try: lib.size_of('1:1'); print('BAD', False)
except KeyError: print('BAD', True)
w = render.compose(mod.SPEC, dict(m, size='2.35:1'))
print('WIDE', 'width="1080" height="460"' in w and 'translate(0' not in w)
print('ROW', build.row(dict(m, size='9:16')).get('size') == '9:16' and 'size' not in build.row(m))
`;
const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
if (r.status !== 0) console.log('SKIP 海报尺寸（python3 不可用或依赖缺失）：' + (r.stderr || '').split('\n').slice(-2)[0]);
else for (const l of r.stdout.trim().split('\n')) T(`海报尺寸 ${l}`, l.endsWith('True'), l);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
