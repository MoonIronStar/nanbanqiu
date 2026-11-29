// tools/ci_wait.sh 传运行号（#909）：只等、只报这一次运行。
// 来历：按提交汇总时，同一提交上草稿的「跳过」运行盖住手动触发的运行，实测显示 tests success 5s。假 gh（读固定数据、用 jq 套 --jq），不碰网络。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'ci_wait_')), SHA = 'a'.repeat(40);
fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env node
const fs = require('fs'), { spawnSync } = require('child_process'); const [, p, ...rest] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(process.env.FIX, 'utf8'))[p]; if (d === undefined) process.exit(1);
const i = rest.indexOf('--jq'); if (i < 0) { console.log(JSON.stringify(d)); process.exit(0) }
const r = spawnSync('jq', ['-r', rest[i + 1]], { input: JSON.stringify(d), encoding: 'utf8' }); process.stdout.write(r.stdout); process.exit(r.status);
`, { mode: 0o755 });
const mk = (id, conclusion, at, wf = 'tests', status = 'completed') => ({ id, status, conclusion, name: wf, path: `.github/workflows/${wf}.yml`, head_sha: SHA, created_at: at, head_repository: { full_name: 'o/r' } });
function run(arg, runs, ...flags) {
  const fix = { 'repos/o/r/pulls/9': { head: { sha: SHA } }, [`repos/o/r/actions/runs?head_sha=${SHA}&per_page=30`]: { workflow_runs: runs } };
  for (const r of runs) {
    fix[`repos/o/r/actions/runs/${r.id}`] = r;
    fix[`repos/o/r/actions/runs/${r.id}/jobs?per_page=50`] = { jobs: [{ id: r.id + 1, name: 'test (1)', conclusion: r.conclusion, started_at: '2026-11-30T00:00:00Z', completed_at: '2026-11-30T00:00:05Z' }] };
    fix[`repos/o/r/check-runs/${r.id + 1}/annotations?per_page=60`] = r.conclusion === 'failure' ? [{ title: '测试结果', message: '10 项，失败 1', annotation_level: 'notice' }, { title: 'unit/x', message: '手动运行里的报错', annotation_level: 'failure' }] : [];
  }
  const f = path.join(bin, 'fix.json'); fs.writeFileSync(f, JSON.stringify(fix));
  const r = spawnSync('bash', [path.join(ROOT, 'tools/ci_wait.sh'), arg, '--timeout=0', ...flags], { encoding: 'utf8', timeout: 30000, env: { ...process.env, PATH: bin + ':' + process.env.PATH, FIX: f, NBQ_REPO: 'o/r' } });
  return { code: r.status, out: r.stdout + r.stderr };
}
const manual = mk(11111111, 'failure', '2026-11-30T10:00:00Z'), draft = mk(22222222, 'skipped', '2026-11-30T10:05:00Z'), busy = mk(33333333, null, '2026-11-30T10:06:00Z', 'smoke', 'in_progress');
let r = run('11111111', [manual, draft]);
T('运行号：失败的手动运行不被后来的草稿「跳过」盖住', r.code === 1 && /❌ tests +failure/.test(r.out) && /10 项，失败 1/.test(r.out) && /手动运行里的报错/.test(r.out) && !/skipped/.test(r.out), r);
T('运行号：首行写明只看这一次运行', /只看运行 #11111111/.test(r.out), r);
r = run('22222222', [manual, draft]); T('运行号指向「跳过」那次 → 只报它，另一次的失败不混进来', r.code === 0 && /skipped/.test(r.out) && !/failure/.test(r.out), r);
r = run('11111111', [mk(11111111, 'success', '2026-11-30T10:00:00Z'), busy]); T('运行号：同提交别的运行还在跑 → 不等它、不列它', r.code === 0 && /✅ tests +success/.test(r.out) && !/smoke/.test(r.out), r);
r = run('33333333', [draft, busy]); T('运行号：这次运行还没跑完 → 退出 3', r.code === 3 && /还没跑完/.test(r.out) && !/skipped/.test(r.out), r);
r = run('44444444', [manual]); T('运行号不存在 → 退出 2', r.code === 2 && /找不到运行/.test(r.out), r);
r = run('9', [manual, mk(55555555, 'success', '2026-11-30T10:01:00Z', 'smoke')]); T('PR 号照旧按提交汇总全部工作流', r.code === 1 && /2 个工作流/.test(r.out) && /smoke/.test(r.out), r);
fs.rmSync(bin, { recursive: true, force: true });
console.log(`\nci_wait: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
