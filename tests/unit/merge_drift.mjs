// tools/merge_drift.sh（11-11，#125）：main 前进后什么时候可以不重合 main 就合并。
// 在临时仓库里真的建分支、真的跑脚本；放宽只在「只多文档」或「文件完全不重叠且能干净合并」时，库结构 / 闸门 / 测试类 CI 永远严格。
// 用法：node tests/unit/merge_drift.mjs [仓库根目录]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync, execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));   // 临时仓库跑 git 去掉 GIT_*
const git = (cwd, ...a) => execFileSync('git', ['-c', 'core.quotePath=false', '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...a], { cwd, env, encoding: 'utf8' });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-drift-'));
const W = (f, s) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), s) };
fs.mkdirSync(path.join(tmp, 'tools')); fs.copyFileSync(path.join(ROOT, 'tools/merge_drift.sh'), path.join(tmp, 'tools/merge_drift.sh'));
git(tmp, 'init', '-q', '-b', 'main'); for (const f of ['a.js', 'b.js', 'schema.sql']) W(f, 'x\n'); W('进度记录.md', '1\n');
git(tmp, 'add', '-A'); git(tmp, 'commit', '-qm', 'init');
// 每个场景：从 init 出发的 PR 分支改 prFiles，main 之后改 mainFiles；返回脚本的退出码和说明
const run = (prFiles, mainFiles) => {
  git(tmp, 'checkout', '-q', 'main'); git(tmp, 'reset', '-q', '--hard', 'HEAD'); const init = git(tmp, 'rev-list', '--max-parents=0', 'HEAD').trim();
  git(tmp, 'checkout', '-q', '-B', 'main', init); git(tmp, 'checkout', '-q', '-B', 'pr', init);
  for (const f of prFiles) W(f, 'pr ' + Math.random() + '\n'); git(tmp, 'add', '-A'); git(tmp, 'commit', '-qm', 'pr'); const sha = git(tmp, 'rev-parse', 'HEAD').trim();
  git(tmp, 'checkout', '-q', 'main'); for (const f of mainFiles) W(f, f === 'tools/merge_drift.sh' ? fs.readFileSync(path.join(tmp, f), 'utf8') + '# main\n' : 'main ' + Math.random() + '\n'); git(tmp, 'add', '-A'); git(tmp, 'commit', '-qm', 'main');
  const r = spawnSync('bash', ['tools/merge_drift.sh', sha, 'main'], { cwd: tmp, env, encoding: 'utf8' }); return { code: r.status, out: r.stdout.trim() };
};
let r;
r = run(['a.js'], ['进度记录.md']); T('main 只多了 *.md（含中文文件名）→ 放宽', r.code === 0 && /\.md/.test(r.out), r);
r = run(['a.js'], ['b.js']); T('代码文件不重叠且能合并 → 放宽', r.code === 0 && /不重叠/.test(r.out), r);
r = run(['a.js'], ['a.js']); T('同改一个文件 → 严格', r.code === 1 && /同改/.test(r.out), r);
r = run(['a.js'], ['schema.sql']); T('main 动了 schema.sql → 永远严格', r.code === 1 && /永远严格/.test(r.out), r);
r = run(['a.js'], ['schema.d/20270301_a.sql']); T('main 动了 schema.d/ → 永远严格', r.code === 1 && /永远严格/.test(r.out), r);
// 11-12（#229）：只有 PR 动库结构 → 照常放宽（db-parity 改绑库结构内容，见 pr_merge.sh ④）；main 动了库结构仍永远严格
r = run(['server/migrations/1.sql'], ['进度记录.md']); T('只有 PR 动了迁移、main 只多文档 → 放宽', r.code === 0 && /\.md/.test(r.out), r);
r = run(['schema.sql', 'server/migrations/1.sql'], ['b.js']); T('只有 PR 动了库结构、main 改了不重叠的代码 → 放宽', r.code === 0 && /不重叠/.test(r.out), r);
r = run(['server/migrations/1.sql'], ['server/migrations/2.sql']); T('两边都加了迁移 → 永远严格（迁移顺序会变）', r.code === 1 && /main 动了库结构/.test(r.out), r);
r = run(['a.js'], ['.github/workflows/tests.yml']); T('main 动了 CI 工作流 → 永远严格', r.code === 1, r);
r = run(['.github/workflows/collab-board.yml'], ['b.js']); T('PR 自己改 CI 工作流、main 只动无关文件 → 放宽（11-13 #253）', r.code === 0 && /不重叠/.test(r.out), r);
r = run(['tools/pr_merge.sh'], ['b.js']); T('PR 自己改闸门脚本、main 只动无关文件 → 放宽', r.code === 0, r);
r = run(['.github/workflows/collab-board.yml'], ['.github/workflows/tests.yml']); T('PR 改 CI 且 main 也动了 CI → 仍严格', r.code === 1 && /永远严格/.test(r.out), r);
r = run(['a.js'], ['tools/pr_merge.sh']); T('main 动了闸门脚本 → 永远严格', r.code === 1, r);
// 11-29（#522，docs/效率工程.md §七）：严格名单里的工作流收窄到测试 / 检查类。看板、部署、定时类改动不影响 PR 上已测结果
const wf = n => `.github/workflows/${n}.yml`;
for (const n of ['collab-board', 'deploy-notify', 'icons-lint', 'metrics', 'proposals', 'smoke', 'staging-migrate', 'staging-sync']) {
  r = run(['a.js'], [wf(n)]); T(`main 只动了 ${n}.yml（非测试类）→ 放宽`, r.code === 0 && /不重叠/.test(r.out), r);
}
for (const f of [...['tests', 'tests-fast', 'db-parity', 'pr-checklist', 'workflow-lint'].map(wf), '.github/actions/ci-apt/action.yml', 'tools/gate.sh', 'tools/merge_drift.sh', '.githooks/pre-push']) {
  r = run(['a.js'], [f]); T(`main 动了 ${f} → 永远严格`, r.code === 1 && /永远严格/.test(r.out), r);
}
// 放行名单要整名匹配：没登记的新工作流、名字相近的文件一律按严格算
for (const f of [wf('e2e'), wf('smoke-tests'), wf('tests-metrics'), '.github/workflows/collab-board.yaml']) {
  r = run(['a.js'], [f]); T(`main 动了没登记的 ${f} → 默认严格`, r.code === 1 && /永远严格/.test(r.out), r);
}
r = run(['a.js'], [wf('collab-board'), wf('tests')]); T('非测试类和测试类一起变 → 严格，说明里只点名测试类', r.code === 1 && /tests\.yml/.test(r.out) && !/collab-board/.test(r.out), r);
r = run(['a.js'], [wf('collab-board'), wf('deploy-notify'), '.githooks/pre-push']); T('#858 实例：仍因 .githooks 严格，但不再算上两个工作流', r.code === 1 && /pre-push/.test(r.out) && !/\.yml/.test(r.out), r);
r = run([wf('collab-board')], [wf('collab-board')]); T('PR 和 main 同改一个非测试类工作流 → 按同改严格', r.code === 1 && /同改/.test(r.out), r);
// 拿仓库里真的工作流对照：在 PR 上跑的检查（pr_merge.sh 认它们的结果）和 db-parity 必须严格，以后给放行名单里的工作流加 pull_request 触发会在这里红
for (const n of fs.readdirSync(path.join(ROOT, '.github/workflows'))) {
  if (n !== 'db-parity.yml' && !/^  pull_request:/m.test(fs.readFileSync(path.join(ROOT, '.github/workflows', n), 'utf8'))) continue;
  r = run(['a.js'], ['.github/workflows/' + n]); T(`仓库里的检查类工作流 ${n} → 严格`, r.code === 1, r);
}
// 能快进（main 是祖先）→ 脚本直接说可以
git(tmp, 'checkout', '-q', 'main'); const tip = git(tmp, 'rev-parse', 'HEAD').trim(); r = spawnSync('bash', ['tools/merge_drift.sh', tip, 'main'], { cwd: tmp, env, encoding: 'utf8' }); T('main 已是祖先 → 可直接快进', r.status === 0, r.stdout);
// pr_merge.sh 真的用了它，且放宽后走带 sha 守卫的压缩合并
const pm = fs.readFileSync(path.join(ROOT, 'tools/pr_merge.sh'), 'utf8');
T('pr_merge.sh 调用 merge_drift.sh', /tools\/merge_drift\.sh/.test(pm)); T('放宽时走 REST 压缩合并（带 sha 守卫）', /RELAXED/.test(pm) && /merge_method=squash -f sha=/.test(pm));
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`merge_drift: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
