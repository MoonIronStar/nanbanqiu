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
    // ④ 每个开机器的作业必须有作业级 timeout-minutes（11-29：deploy-notify 漏写；卡住默认可挂 6 小时白烧分钟，等审批的 job 也靠它兜底）
    if (/^\s{4}runs-on:/m.test(b)) T(`${f}:${name} 必须有作业级 timeout-minutes`, /^\s{4}timeout-minutes:/m.test(b));
    const m =b.match(/sparse-checkout:\s*(\|[-+]?\n((?:\s{10,}[^\n]*\n?)+)|'([^']*)'|"([^"]*)")/); if (!m) continue;
    const list = m[2] != null ? m[2] : (m[3] ?? m[4]);
    T(`${f}:${name} sparse-checkout 里没有字面 \\n（要用 | 块标量逐行写）`, !/\\n/.test(list));
    const paths = list.split(/\n|\\n/).map(s => s.trim().replace(/^\//, '')).filter(Boolean);
    const used = [...b.matchAll(/(?:node|bash)\s+(tools\/[\w./-]+)/g)].map(x => x[1]);
    const has = u => paths.some(p => u === p || u.startsWith(p.replace(/\/?$/, '/')));
    for (const u of used) T(`${f}:${name} 用到 ${u}，必须在 sparse-checkout 里`, has(u));
    // ③ 脚本 import 的本地模块（含再往下的）也必须在清单里（11-29 加：脚本改成 import tools/lib/repo.mjs 后，pr-checklist 稀疏检出里没有它，作业直接挂）
    const seen = new Set(used), todo = [...used];
    while (todo.length) { const u = todo.pop(); if (!u.endsWith('.mjs') || !fs.existsSync(path.join(ROOT, u))) continue;
      for (const im of fs.readFileSync(path.join(ROOT, u), 'utf8').matchAll(/from '(\.\.?\/[\w./-]+\.mjs)'/g)) { const d = path.posix.join(path.posix.dirname(u), im[1]); if (seen.has(d)) continue; seen.add(d); todo.push(d); T(`${f}:${name} 的 ${u} 引入了 ${d}，必须在 sparse-checkout 里`, has(d)) } }
  }
}
// ⑤ 作业按 cron 字面量分流（12-05，#522 降频）：改了 cron 忘改 if，作业会静默不跑
for (const f of fs.readdirSync(WF).filter(f => /\.ya?ml$/.test(f))) {
  const txt = fs.readFileSync(path.join(WF, f), 'utf8'), crons = new Set([...txt.matchAll(/^\s*- cron: '([^']+)'/gm)].map(m => m[1]));
  for (const m of txt.matchAll(/github\.event\.schedule [=!]= '([^']+)'/g)) T(`${f}: if 里的 '${m[1]}' 必须是声明过的 cron`, crons.has(m[1]));
}
// ⑥ 手动输入最多 10 个（超了整个工作流失效、定时任务也不跑）：12-21 修过一次、12-22 又超（同类第二次 → 机器拦）
for (const f of fs.readdirSync(WF).filter(f => /\.ya?ml$/.test(f))) {
  const m = /^  workflow_dispatch:\n    inputs:\n((?:      .*\n|\s*\n)+)/m.exec(fs.readFileSync(path.join(WF, f), 'utf8')); if (!m) continue;
  const n = (m[1].match(/^      [A-Za-z0-9_-]+:/gm) || []).length;
  T(`${f}: workflow_dispatch 输入 ${n} 个，上限 10`, n <= 10);
}
console.log(`workflow_sparse: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
