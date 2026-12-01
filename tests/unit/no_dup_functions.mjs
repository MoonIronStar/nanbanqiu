// 同名函数守卫（12-01 逃逸缺陷）：src 下的脚本最后拼进同一个 HTML，同名的顶层 function 后面的会悄悄盖掉前面的。
// 起因：给球局列表新加座位函数 seatsHTML，球局详情页（0230）早有同名函数，被覆盖后详情页座位和个别测试悄悄出错，lint 没报。
// 规则：手机端 / 网页端各自「共用 + 本端」的脚本里，顶层 function 名不得重复；已有的历史重名登记在 KNOWN，只许少不许多。
import fs from 'node:fs'; import path from 'node:path';
const DIR = process.argv[2] || process.cwd();
const KNOWN = new Set(['bdgShare']);   // 0300 / 0310 历史重名，改名后从这里删掉
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const read = d => { const p = path.join(DIR, 'src', d, 'script'); return fs.existsSync(p) ? fs.readdirSync(p).filter(f => f.endsWith('.js')).sort().map(f => [d + '/' + f, fs.readFileSync(path.join(p, f), 'utf8')]) : [] };
for (const side of ['pwa', 'web']) {
  const seen = {};
  for (const [f, s] of [...read('shared'), ...read(side)]) for (const m of s.matchAll(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) (seen[m[1]] = seen[m[1]] || []).push(f);
  const dup = Object.entries(seen).filter(([k, v]) => v.length > 1 && !KNOWN.has(k));
  T(side + '：没有新的同名顶层函数', dup.length === 0, dup);
  T(side + '：KNOWN 里的都还重名（不重名了就从名单删掉）', [...KNOWN].every(k => (seen[k] || []).length > 1), [...KNOWN].filter(k => (seen[k] || []).length <= 1));
}
console.log(`no_dup_functions: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
