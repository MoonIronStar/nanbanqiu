// 标志规范 v1.0 守卫（#799）：marketing/brand/logo.py 的符号几何、竖式 / 横式 / 签名式比例与规范一致。
import { spawnSync } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + String(x).slice(0, 300) : '')) };
const py = `
import sys; sys.path.insert(0, 'marketing/brand')
import logo
m = logo.mark()
print('GEOM', all(s in m for s in ['cx="40.0" cy="40.0" r="26.0"', 'cx="67.0" cy="66.0" r="16.5"', 'r="19.7"', 'rotate(-22)', 'rotate(28)', 'stroke-width="3.64"', 'stroke-width="2.31"']))
print('FLAT', 'gradient' not in m.lower())
print('STACK', 'viewBox="0 0 340.8 324.3"' in logo.stacked() and 'translate(43.29 -36.50) scale(2.6073)' in logo.stacked())
print('HORIZ', 'viewBox="0 0 486.5 117.5"' in logo.horizontal() and 'translate(-24.01 -24.01) scale(1.7153)' in logo.horizontal())
print('SIGN', 'viewBox="0 0 356.8 157.0"' in logo.signature() and 'translate(205.26 -10.57) scale(0.7547)' in logo.signature())
a = logo.avatar(); print('AVATAR', a.startswith('<svg') and 'width="2048"' in a and '#0B3B2A' in a)
`;
const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
if (r.status !== 0) console.log('SKIP 标志规范（python3 不可用）：' + (r.stderr || '').split('\n').slice(-2)[0]);
else for (const l of r.stdout.trim().split('\n')) T(`标志规范 ${l}`, l.endsWith('True'), l);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
