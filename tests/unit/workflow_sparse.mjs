// 工作流稀疏检出守卫（11-24，#598）：metrics.yml 把 sparse-checkout 写成单引号里的字面 \n，新 checkout 版本不换行，
//   report 作业从 11-23 起一直报「找不到 tools/weekly_metrics.mjs」，周报没出，workflow-lint 却是绿的（11-16 同类：稀疏检出找不到脚本被静默放过）。
// 守卫：① sparse-checkout 的值里不能有字面 \n；② 开了稀疏检出的作业，run 里引用的 tools/ 脚本必须在清单里。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), WF = path.join(ROOT, '.github/workflows');
let pass = 0, fail = 0; const T = (n, ok) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n) };
for (const f of fs.readdirSync(WF).filter(f => /\.ya?ml$/.test(f))) {
  const txt = fs.readFileSync(path.join(WF, f), 'utf8').replace(/^\s*#.*$/gm, '').replace(/\s#[^'"\n]*$/gm, '');
  const jobs = txt.split(/^jobs:\n/m)[1]; if (!jobs) continue;
  for (const b of jobs.split(/^  (?=[A-Za-z0-9_-]+:\s*$)/m)) {
    const name = (b.match(/^([A-Za-z0-9_-]+):/) || [])[1]; if (!name) continue;
    const m = b.match(/sparse-checkout:\s*(\|[-+]?\n((?:\s{10,}[^\n]*\n?)+)|'([^']*)'|"([^"]*)")/); if (!m) continue;
    const list = m[2] != null ? m[2] : (m[3] ?? m[4]);
    T(`${f}:${name} sparse-checkout 里没有字面 \\n（要用 | 块标量逐行写）`, !/\\n/.test(list));
    const paths = list.split(/\n|\\n/).map(s => s.trim().replace(/^\//, '')).filter(Boolean);
    const used = [...b.matchAll(/(?:node|bash)\s+(tools\/[\w./-]+)/g)].map(x => x[1]);
    for (const u of used) T(`${f}:${name} 用到 ${u}，必须在 sparse-checkout 里`, paths.some(p => u === p || u.startsWith(p.replace(/\/?$/, '/'))));
  }
}
console.log(`workflow_sparse: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
