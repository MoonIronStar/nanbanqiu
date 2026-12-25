// tools/ci_wait.sh 传运行号（#909）：只等、只报这一次运行。
// 来历：按提交汇总时，同一提交上草稿的「跳过」运行盖住手动触发的运行，实测显示 tests success 5s。假 gh（读固定数据、用 jq 套 --jq），不碰网络。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'ci_wait_')), SHA = 'a'.repeat(40);
fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env node
const fs = require('fs'), { spawnSync } = require('child_process'); const A = process.argv.slice(2);
if (A[1] === '-X' && /dispatches$/.test(A[3])) { const F = JSON.parse(fs.readFileSync(process.env.FIX, 'utf8')), g = k => (A.find(a => a.startsWith('inputs[' + k + ']=')) || '').split('=')[1] || '';   // 12-23：触发后「GitHub 上」出现一次新运行，免得等 60 秒
  const r = { id: 99999999, status: 'completed', conclusion: 'success', name: 'local-tests', head_sha: g('sha'), head_branch: 'main', created_at: '2099-01-01T00:00:00Z', head_repository: { full_name: 'o/r' }, display_title: '本机测试代跑 PR #' + (g('pr') || '-') + ' @' + g('sha') + (g('smoke') ? '·冒烟' : '') };
  F['repos/o/r/actions/workflows/local-tests.yml/runs?event=workflow_dispatch&per_page=50'].workflow_runs.unshift(r); F['repos/o/r/actions/runs/99999999'] = r; F['repos/o/r/actions/runs/99999999/jobs?per_page=50'] = { jobs: [] }; fs.writeFileSync(process.env.FIX, JSON.stringify(F)) }
if (A[1] === '-X') { fs.appendFileSync(process.env.GHLOG, JSON.stringify(A) + '\\n'); process.exit(0) }   // 触发等写操作：只记下来
const [, p, ...rest] = A;
const d = JSON.parse(fs.readFileSync(process.env.FIX, 'utf8'))[p]; if (d === undefined) process.exit(1);
const i = rest.indexOf('--jq'); if (i < 0) { console.log(JSON.stringify(d)); process.exit(0) }
const r = spawnSync('jq', ['-r', rest[i + 1]], { input: JSON.stringify(d), encoding: 'utf8' }); process.stdout.write(r.stdout); process.exit(r.status);
`, { mode: 0o755 });
const mk = (id, conclusion, at, wf = 'tests', status = 'completed') => ({ id, status, conclusion, name: wf, path: `.github/workflows/${wf}.yml`, head_sha: SHA, created_at: at, head_repository: { full_name: 'o/r' } });
const GHLOG = path.join(bin, 'gh.log');
function run(arg, runs, ...flags) {
  const counts = flags[0] && flags[0].counts !== undefined ? flags.shift().counts : '0 0', extra = typeof counts === 'object' ? counts : { NBQ_SMOKE_COUNTS: counts };   // 自动判冒烟的项数（「全量 冒烟」）：默认 0 0 = 不判，不碰 git / 网络
  fs.writeFileSync(GHLOG, '');
  const fix = { 'repos/o/r/pulls/9': { head: { sha: SHA, ref: 'feat' } }, [`repos/o/r/actions/runs?head_sha=${SHA}&per_page=100`]: { workflow_runs: runs },
    'repos/o/r/actions/workflows/local-tests.yml/runs?event=workflow_dispatch&per_page=50': { workflow_runs: runs.filter(r => r.display_title) } };
  for (const r of runs) {
    fix[`repos/o/r/actions/runs/${r.id}`] = r;
    fix[`repos/o/r/actions/runs/${r.id}/jobs?per_page=50`] = { jobs: [{ id: r.id + 1, name: 'test (1)', conclusion: r.conclusion, started_at: '2026-11-30T00:00:00Z', completed_at: '2026-11-30T00:00:05Z' }] };
    fix[`repos/o/r/check-runs/${r.id + 1}/annotations?per_page=60`] = r.conclusion === 'failure' ? [{ title: '测试结果', message: '10 项，失败 1', annotation_level: 'notice' }, { title: 'unit/x', message: '手动运行里的报错', annotation_level: 'failure' }] : [];
  }
  const f = path.join(bin, 'fix.json'); fs.writeFileSync(f, JSON.stringify(fix));
  const r = spawnSync('bash', [path.join(ROOT, 'tools/ci_wait.sh'), arg, '--timeout=0', ...flags], { encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: bin + ':' + process.env.PATH, FIX: f, GHLOG, NBQ_REPO: 'o/r', ...extra } });
  return { code: r.status, out: r.stdout + r.stderr, calls: fs.readFileSync(GHLOG, 'utf8') };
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
// #1330 选测：--local 带 --grep / --only → 新触发并把入参传给工作流；不沿用同一提交已通过的完整代跑；标题后缀和 local-tests.yml 的 run-name 一致
const lt = (id, title, at) => ({ ...mk(id, 'success', at, 'local-tests'), head_branch: 'main', display_title: title });
const fullRun = lt(66666666, `本机测试代跑 PR #9 @${SHA}`, '2026-12-14T00:00:00Z'), selRun = lt(77777777, `本机测试代跑 PR #9 @${SHA}（只跑 grep=side_notif only=frontend）`, '2099-01-01T00:00:00Z');
r = run('9', [fullRun, selRun], '--local', '--grep=side_notif', '--only=frontend');
T('选测：触发时带上 grep / only 入参', /inputs\[grep\]=side_notif/.test(r.calls) && /inputs\[only\]=frontend/.test(r.calls), r);
T('选测：不沿用已通过的完整代跑，等的是新触发的选测运行', !/沿用/.test(r.out) && /只看运行 #77777777/.test(r.out) && /不算本机测过/.test(r.out), r);
r = run('9', [fullRun, selRun], '--local');
T('完整代跑：沿用以 @提交号 结尾的那次，不认选测运行', /沿用.*66666666/.test(r.out) && !r.calls && /只看运行 #66666666/.test(r.out), r);
r = run('9', [fullRun], '--grep=side_notif'); T('--grep 不配 --local：退出 2', r.code === 2 && /只配 --local/.test(r.out), r);
r = run('9', [fullRun], '--local', '--grep=a;rm'); T('选测入参有怪字符：退出 2，不触发', r.code === 2 && !r.calls, r);
// 12-18（#1572 C）：--smoke 冒烟档：触发带 inputs[smoke]=true、等的是标题以 @提交号·冒烟 结尾的运行；不沿用完整代跑，完整代跑也不认冒烟运行
const smokeRun = lt(88888888, `本机测试代跑 PR #9 @${SHA}·冒烟`, '2099-01-01T00:00:00Z');
r = run('9', [fullRun, smokeRun], '--local', '--smoke'); T('冒烟：沿用同一提交已通过的冒烟运行，不认完整代跑当冒烟', /沿用.*88888888/.test(r.out) && !/66666666/.test(r.out) && !r.calls, r);
T('冒烟：触发时带 inputs[smoke]=true', /\$\{SMOKE:\+-f "inputs\[smoke\]=true"\}/.test(fs.readFileSync(path.join(ROOT, 'tools/ci_wait.sh'), 'utf8')));
r = run('9', [fullRun, smokeRun], '--local'); T('完整代跑：不把冒烟运行当完整代跑', /沿用.*66666666/.test(r.out) && !r.calls, r);
// 12-23（Actions 分钟）：直接 --local 也按 ADR 0032 自动判冒烟：冒烟更少才走、NBQ_SMOKE=0 回全量、已有完整代跑照旧沿用
r = run('9', [smokeRun], { counts: '326 203' }, '--local'); T('自动判冒烟：冒烟集更少 → 走冒烟，沿用已通过的冒烟运行', /公共层兜底命中/.test(r.out) && /沿用.*88888888/.test(r.out) && !r.calls, r);
r = run('9', [], { counts: '326 203' }, '--local'); T('自动判冒烟：触发时带 inputs[smoke]=true', /inputs\[smoke\]=true/.test(r.calls), r);
r = run('9', [], { counts: '120 120' }, '--local'); T('自动判冒烟：冒烟不更少 → 仍全量', !/公共层兜底命中/.test(r.out) && r.calls && !/inputs\[smoke\]/.test(r.calls), r);
r = run('9', [], { counts: { NBQ_SMOKE_COUNTS: '326 203', NBQ_SMOKE: '0' } }, '--local'); T('自动判冒烟：NBQ_SMOKE=0 → 仍全量', r.calls && !/inputs\[smoke\]/.test(r.calls), r);
r = run('9', [fullRun, smokeRun], { counts: '326 203' }, '--local'); T('自动判冒烟：同一提交已有完整代跑 → 沿用它，不另触发冒烟', /沿用.*66666666/.test(r.out) && !/公共层兜底命中/.test(r.out) && !r.calls, r);
// 验收②：pr_state.sh ready 认「本机测过」用的过滤原样拿来跑，选测运行（哪怕成功、从 main 触发）不会被认
const ps = fs.readFileSync(path.join(ROOT, 'tools/pr_state.sh'), 'utf8').match(/local-tests\.yml\/runs[^"]*" --jq "((?:[^"\\]|\\.)*)"/);
const jqr = ps && spawnSync('jq', ['-r', ps[1].replace(/\\"/g, '"').replace(/\$(?:FULL|1)/g, SHA)], { input: JSON.stringify({ workflow_runs: [{ ...selRun, html_url: 'u/sel' }, { ...fullRun, html_url: 'u/full' }] }), encoding: 'utf8' });
T('pr_state.sh ready 的过滤：只认完整代跑，不认选测运行', jqr && jqr.status === 0 && /u\/full/.test(jqr.stdout) && !/u\/sel/.test(jqr.stdout), ps ? jqr.stdout + jqr.stderr : '没在 pr_state.sh 里找到 local-tests 的过滤');
const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/local-tests.yml'), 'utf8');
T('工作流标题后缀和 ci_wait 的写法一致（「（只跑 grep=… only=…）」）', wf.includes("format('（只跑{0}{1}）', inputs.grep && format(' grep={0}', inputs.grep) || '', inputs.only && format(' only={0}', inputs.only) || '')"));
T('工作流标题带冒烟后缀（·冒烟），与 ci_wait / pr_state 的写法一致', wf.includes("inputs.smoke && '·冒烟' || ''") && /\$\{FULL\}·冒烟/.test(fs.readFileSync(path.join(ROOT, 'tools/pr_state.sh'), 'utf8')));
fs.rmSync(bin, { recursive: true, force: true });
console.log(`\nci_wait: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
