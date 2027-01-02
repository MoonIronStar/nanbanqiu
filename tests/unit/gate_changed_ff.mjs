// gate.sh 的 changed()：快进合并提交（PR 分支先把 main 合进来再快进）要和旧 main（^2）比，才是 PR 自己的改动；普通 PR 合并仍和 ^1 比（12-22）。
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const src = fs.readFileSync(path.join(ROOT, 'tools/gate.sh'), 'utf8');
const fn = src.slice(src.indexOf('changed() {'), src.indexOf('\nok=0'));
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gatechg-'));
const sh = (c) => spawnSync('bash', ['-c', c], { cwd: d, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).stdout.trim();
const changed = (sha) => sh(`SHA=${sha}; ${fn}; changed`).split('\n').filter(Boolean).sort().join(',');
sh('git init -q -b main . && echo 0 >a && git add a && git commit -qm base');
// 快进合并：PR 分支改 tools/x，main 另改 server/y；分支 merge main（main 在前=^1 是分支）后 main 快进到它
sh('git checkout -qb pr && mkdir tools && echo 1 >tools/x && git add . && git commit -qm pr');
sh('git checkout -q main && mkdir server && echo 1 >server/y && git add . && git commit -qm mainchg');
sh('git checkout -q pr && git merge -q -m "合并 origin/main，为快进合并做准备" main && git checkout -q main && git merge -q --ff-only pr && git update-ref refs/remotes/origin/main main');
T('快进合并：只算 PR 自己的改动（tools/x），不含 main 带来的 server/y', changed('main') === 'tools/x', changed('main'));
// 普通 PR 合并：main 在前=^1，--no-ff
sh('git checkout -qb pr2 && echo 2 >tools/z && git add . && git commit -qm pr2 && git checkout -q main && echo 3 >server/w && git add . && git commit -qm m2 && git merge -q --no-ff --no-edit pr2 && git update-ref refs/remotes/origin/main main');
T('普通合并：仍和 ^1 比（tools/z）', changed('main') === 'tools/z', changed('main'));
// 12-29：update-branch 的默认说明也按快进合并算；反例——分支自己改了页面源码，仍要算进来（不能放过真的缺测）
for (const [b, f, msg] of [['pr3', 'tools/u', "Merge branch 'main' into pr3"], ['pr4', 'src/a.css', "Merge remote-tracking branch 'origin/main' into pr4"]]) {
  sh(`git checkout -q main && git checkout -qb ${b} && mkdir -p ${path.dirname(f)} && echo 1 >${f} && git add . && git commit -qm ${b} && git checkout -q main && mkdir -p server && echo 1 >server/${b} && git add . && git commit -qm m-${b}`);
  sh(`git checkout -q ${b} && git merge -q -m "${msg}" main && git checkout -q main && git merge -q --ff-only ${b} && git update-ref refs/remotes/origin/main main`);
  T(`${msg}：只算分支自己的改动（${f}）`, changed('main') === f, changed('main'));
}
// 12-28：提交上的运行过百条（评论事件）时，「全部运行」的第一页里没有 push 那轮。假 gh：只有按工作流查才给得出结果
fs.mkdirSync(path.join(d, 'bin'));
fs.writeFileSync(path.join(d, 'bin/gh'), `#!/usr/bin/env bash
case "$2" in
  */actions/workflows/*/runs\\?*) case "$4" in *'.id // empty'*) echo 1;; *) echo "completed success";; esac;;
  */jobs\\?*) echo 1;;
esac
`, { mode: 0o755 });
const g = spawnSync('bash', [path.join(ROOT, 'tools/gate.sh'), 'HEAD'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PATH: path.join(d, 'bin') + path.delimiter + process.env.PATH } });
T('运行过百条时仍按工作流查到结果（三项 ✅）', g.status === 0 && (g.stdout.match(/✅/g) || []).length === 3, g.stdout);
fs.rmSync(d, { recursive: true, force: true });
console.log(`gate_changed_ff: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
