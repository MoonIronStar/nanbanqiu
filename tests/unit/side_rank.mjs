// 场边排序（取消 24 小时时效，20261208）：对数分的次序与原公式一致；多老的帖都不会归零并列。
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n, x ?? '') };
const src = fs.readFileSync(path.join(DIR, 'src/shared/side/0050-组件.js'), 'utf8'), code = src.slice(src.indexOf('const score='), src.indexOf('const F99='));
const NOW = 1.8e12, H = 36e5, score = vm.runInNewContext(code + ';score', { H, Date: { now: () => NOW } });
const old = x => { const age = (NOW - x.t) / H, heat = Math.log1p(x.b + 2 * x.rn), d = x.km == null ? 2.5 : x.km; return 2.2 * Math.exp(-age / .25) + Math.exp(-age / 5) * (1 + .45 * heat) / (1 + d / 5) };
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const xs = Array.from({ length: 400 }, () => ({ t: NOW - rnd() * 48 * H * (rnd() < .3 ? .02 : 1), b: Math.floor(rnd() * 60), rn: Math.floor(rnd() * 20), my: false, r: [], km: rnd() < .2 ? null : rnd() * 20 }));
T('48 小时内：与原公式逐位同序', xs.slice().sort((a, b) => old(b) - old(a)).every((x, i) => x === xs.slice().sort((a, b) => score(b) - score(a))[i]));
const at = d => ({ t: NOW - d * 24 * H, b: 3, rn: 0, r: [], km: null }), v = [1, 30, 200, 400, 1000].map(d => score(at(d)));
T('1 到 1000 天：分数有限且严格递减', v.every(Number.isFinite) && v.every((x, i) => !i || x < v[i - 1]), v);
console.log(`side_rank: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
