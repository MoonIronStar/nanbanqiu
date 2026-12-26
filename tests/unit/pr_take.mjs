// pr_state.sh take（12-25）：接手别的会话的 PR。原来 land_pr 只会说「归另一个会话」，分支又被那边的工作区检出着，切不过去。临时仓库（两个工作区）+ 假 gh。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-take-'));
const env = { ...cleanGitEnv(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
try {
  const o = path.join(tmp, 'o.git'), w = path.join(tmp, 'w'), old = path.join(tmp, 'old'), me = path.join(tmp, 'me'), bin = path.join(tmp, 'bin'), log = path.join(tmp, 'log');
  const git = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
  fs.mkdirSync(w); fs.mkdirSync(bin); git(tmp, 'init', '-q', '--bare', '-b', 'main', o); git(w, 'init', '-q', '-b', 'main'); git(w, 'remote', 'add', 'origin', o);
  for (const f of ['tools/pr_state.sh', 'tools/lib/repo.mjs', 'tools/lib/gh_read.sh']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8'));
  put('tools/pr_say.sh', 'echo "say $*" >> "$LOG"\n'); put('tools/lib/behind_main.mjs', ''); put('a', '1');
  git(w, 'add', '-A'); git(w, 'commit', '-qm', 'base'); git(w, 'push', '-q', 'origin', 'main');
  git(w, 'worktree', 'add', '-q', '-b', 'feat', old); git(old, 'commit', '-qm', 'feat', '--allow-empty'); git(old, 'push', '-q', 'origin', 'feat');
  git(w, 'worktree', 'add', '-q', '--detach', me, 'main');
  const sha = git(old, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh
case "$*" in
  "api user"*) echo "$ME";;
  *".user.login"*) echo alice;;
  *"/git/ref/"*|*"/compare/"*) echo 0;;
  *) printf 'feat\\ttrue\\topen\\tfalse\\t%s\\n' "${sha}";;
esac
`, { mode: 0o755 });
  const run = (args, extra = {}) => { fs.writeFileSync(log, ''); const r = spawnSync('bash', ['tools/pr_state.sh', '9', ...args], { cwd: me, encoding: 'utf8', env: { ...env, PATH: bin + path.delimiter + env.PATH, NBQ_REPO: 'o/r', LOG: log, ME: 'alice', ...extra } }); return { st: r.status, out: r.stdout + r.stderr, log: fs.readFileSync(log, 'utf8') } };
  const branch = () => git(me, 'rev-parse', '--abbrev-ref', 'HEAD');
  let r = run(['mine']); T('别的工作区的分支：不是我的，提示里说怎么接手', r.st === 3 && /pr_state\.sh 9 take/.test(r.out), r);
  r = run(['take']); T('不写原因 → 不接手', r.st !== 0 && !/say/.test(r.log) && branch() === 'HEAD', r);
  r = run(['take', '批量收尾'], { ME: 'bob' }); T('别人账号的 PR → 不接手', r.st === 2 && !/say/.test(r.log) && branch() === 'HEAD', r);
  fs.writeFileSync(path.join(old, 'wip'), 'x'); r = run(['take', '批量收尾']); T('原工作区有没提交的改动 → 不接手', r.st === 2 && /没提交/.test(r.out) && !/say/.test(r.log), r); fs.rmSync(path.join(old, 'wip'));
  git(old, 'commit', '-qm', 'unpushed', '--allow-empty'); r = run(['take', '批量收尾']); T('原分支有没推的提交 → 不接手', r.st === 2 && /没推/.test(r.out) && !/say/.test(r.log), r); git(old, 'reset', '-q', '--hard', sha);
  r = run(['take', '批量收尾']); T('干净 → 留言、切到分支头', r.st === 0 && /say 9 接手 PR .*批量收尾/.test(r.log) && branch() === 'feat' && git(me, 'rev-parse', 'HEAD') === sha, r);
  T('接手后 mine 通过', run(['mine']).st === 0);
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`pr_take: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
