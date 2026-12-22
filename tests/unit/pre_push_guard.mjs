// 推送护栏（.githooks/pre-push，11-12）：改写远端历史（强推的各种写法）和删除远端分支一律拦下；普通推送、新分支照常放行。
// 按「结果」拦而不是按参数名拦：-f / --force-with-lease / +分支 三种写法都要红；有 NBQ_REWRITE="原因" 才放行。临时仓库里跑，不碰真仓库。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { cleanGitEnv } from '../lib/git_env.mjs';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-prepush-')), env = cleanGitEnv();
const git = (cwd, extra, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8', env: { ...env, ...extra } });
const push = (cwd, extra, ...a) => git(cwd, extra, '-c', `core.hooksPath=${path.join(DIR, '.githooks')}`, 'push', ...a);
const commit = (cwd, f, msg, extra = []) => { fs.writeFileSync(path.join(cwd, f), msg); git(cwd, {}, 'add', '-A'); return git(cwd, {}, 'commit', '-qm', msg, ...extra) };
try {
  const remote = path.join(tmp, 'r.git'), a = path.join(tmp, 'a'), b = path.join(tmp, 'b');
  git(tmp, {}, 'init', '-q', '--bare', remote); git(tmp, {}, 'clone', '-q', remote, a);
  git(a, {}, 'checkout', '-qb', 'feat'); commit(a, 'x', '1');
  let r = push(a, {}, '-q', 'origin', 'feat');
  T('新分支的第一次推送：放行', r.status === 0, r.stderr);
  commit(a, 'x', '2'); r = push(a, {}, '-q', 'origin', 'feat');
  T('普通推送（快进）：放行', r.status === 0, r.stderr);
  git(a, {}, 'commit', '-q', '--amend', '-m', 'rewritten');      // 改写历史
  for (const [name, args] of [['-f', ['-f']], ['--force-with-lease', ['--force-with-lease']], ['+分支 写法', []]]) {
    r = push(a, {}, '-q', ...args, 'origin', name === '+分支 写法' ? '+feat' : 'feat');
    T(`改写历史（${name}）：拦下，且提示怎么办`, r.status !== 0 && /改写远端历史/.test(r.stdout + r.stderr) && /NBQ_REWRITE/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  }
  r = push(a, { NBQ_REWRITE: '测试：确认要改写' }, '-q', '-f', 'origin', 'feat');
  T('带 NBQ_REWRITE 原因：放行，并打印原因', r.status === 0 && /测试：确认要改写/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  r = push(a, {}, '-q', 'origin', ':feat');
  T('删除远端分支：拦下', r.status !== 0 && /删除远端分支/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  // 别人推了新提交、我本地还没抓：本地没有远端那个提交 → 验证不了，同样拦下（提示先 fetch）
  git(tmp, {}, 'clone', '-q', '-b', 'feat', remote, b); commit(b, 'y', 'other'); push(b, {}, '-q', 'origin', 'feat');
  commit(a, 'z', 'mine'); r = push(a, {}, '-q', 'origin', 'feat');
  T('远端有我没抓的提交：拦下并提示先 git fetch', r.status !== 0 && /git fetch/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  git(a, {}, 'fetch', '-q', 'origin'); git(a, {}, 'merge', '-q', '--no-edit', 'origin/feat'); r = push(a, {}, '-q', 'origin', 'feat');
  T('抓取并合并之后（快进）：放行', r.status === 0, r.stderr);
  // 12-09（#1166 第 1 条）：分支跟踪了 origin/main + push.default=upstream → 一个 git push 就进了 main。本地分支 ≠ main 而目标是 main 一律拦
  const m = path.join(tmp, 'm'); git(tmp, {}, 'clone', '-q', remote, m); git(m, {}, 'checkout', '-q', '-b', 'main'); commit(m, 'a.md', 'base'); push(m, {}, '-q', 'origin', 'main');
  git(m, {}, 'config', 'push.default', 'upstream'); git(m, {}, 'checkout', '-q', '-b', 'oops', '--track', 'origin/main'); commit(m, 'b.md', 'oops');
  r = push(m, {}, '-q'); const mainAt = () => git(m, {}, 'ls-remote', 'origin', 'refs/heads/main').stdout.slice(0, 40);
  T('分支跟踪 origin/main 再 git push：拦下并提示修上游', r.status !== 0 && /本地分支 oops 要推到 main/.test(r.stdout + r.stderr) && /set-upstream-to=origin\/oops/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  T('被拦后远端 main 没动', mainAt() !== git(m, {}, 'rev-parse', 'oops').stdout.trim());
  r = push(m, {}, '-q', 'origin', 'oops:main');
  T('显式 分支:main 同样拦下', r.status !== 0 && /本地分支 oops 要推到 main/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  r = push(m, {}, '-q', '-u', 'origin', 'oops:oops'); git(m, {}, 'commit', '-q', '--allow-empty', '-m', 'x'); const r2 = push(m, {}, '-q');
  T('上游改成同名分支后照常推（推到 oops 而不是 main）', r.status === 0 && r2.status === 0 && git(m, {}, 'ls-remote', 'origin', 'refs/heads/oops').stdout.slice(0, 40) === git(m, {}, 'rev-parse', 'oops').stdout.trim(), r.stdout + r.stderr + r2.stdout + r2.stderr);
  r = push(m, { NBQ_BRANCH_TO_MAIN: '测试：确认' }, '-q', 'origin', 'oops:main');
  T('带 NBQ_BRANCH_TO_MAIN 原因：放行并打印原因', r.status === 0 && /测试：确认/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  git(m, {}, 'checkout', '-q', 'main'); git(m, {}, 'merge', '-q', '--ff-only', 'oops'); commit(m, 'c.md', 'on main'); r = push(m, {}, '-q', 'origin', 'main');
  T('在 main 上推 main：不受影响', r.status === 0, r.stdout + r.stderr);
  r = push(m, {}, '-q', 'origin', git(m, {}, 'rev-parse', 'HEAD').stdout.trim() + ':refs/heads/main');
  T('推提交号到 main（pr_merge.sh 的做法）：不受影响', r.status === 0, r.stdout + r.stderr);
  // tools/new_branch.sh：在 worktree 里开分支，即使默认会自动跟踪（autoSetupMerge=always），上游也必须是同名远端分支
  fs.mkdirSync(path.join(m, 'tools')); fs.copyFileSync(path.join(DIR, 'tools', 'new_branch.sh'), path.join(m, 'tools', 'new_branch.sh'));
  git(m, {}, 'add', '-A'); git(m, {}, 'commit', '-qm', 'tool'); push(m, {}, '-q', 'origin', 'main'); git(m, {}, 'config', 'branch.autoSetupMerge', 'always');
  const wt = path.join(tmp, 'wt'); git(m, {}, 'worktree', 'add', '-q', '--detach', wt, 'main');
  const nb = spawnSync('bash', [path.join(wt, 'tools', 'new_branch.sh'), 'feat-wt'], { cwd: wt, encoding: 'utf8', env: { ...env, PATH: '/usr/bin:/bin:' + path.dirname(process.execPath), GIT_CONFIG_PARAMETERS: "'core.hookspath=" + path.join(DIR, '.githooks') + "'" } });
  const cfg = k => git(wt, {}, 'config', k).stdout.trim();
  T('new_branch.sh（worktree 里）：上游 = origin/同名分支', nb.status === 0 && cfg('branch.feat-wt.remote') === 'origin' && cfg('branch.feat-wt.merge') === 'refs/heads/feat-wt', { st: nb.status, out: nb.stdout + nb.stderr, merge: cfg('branch.feat-wt.merge') });
  // 非草稿 PR 的 tests 正在跑时再推 = 从头重算约 35 分钟 → 拦下（11-19 起只提醒，12-05 起拦；#522）。NBQ_REPUSH="原因" 放行。origin 路径含仓库名才启用；gh 用桩（第一个参数必须是 api）
  const rr = path.join(tmp, 'acme', 'widgets.git'), c = path.join(tmp, 'c'), bin = path.join(tmp, 'bin'); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\n[ "$1" = api ] || exit 1\ncase "$2" in *"pulls?"*) echo abc1234;; *"actions/runs"*) [ "$GHRUNS" = fail ] && exit 1; echo ${GHRUNS:-1};; esac\n', { mode: 0o755 });
  git(tmp, {}, 'init', '-q', '--bare', rr); git(tmp, {}, 'clone', '-q', rr, c); git(c, {}, 'checkout', '-qb', 'feat2'); commit(c, 'x', '1');
  const PATHX = { PATH: bin + path.delimiter + process.env.PATH, NBQ_REPO: 'acme/widgets', NBQ_REPUSH: '' };
  const up = (n, extra) => { commit(c, 'x', n); const p = push(c, { ...PATHX, ...extra }, 'origin', 'feat2'); return [p.status, p.stdout + p.stderr] };
  let [st, o] = up('2', { GHRUNS: '1' });
  T('tests 正在跑时推送：拦下，说明怎么办', st !== 0 && /nbq:block:repush/.test(o) && /NBQ_REPUSH/.test(o), o);
  [st, o] = up('3', { GHRUNS: '1', NBQ_REPUSH_CHECK: '0' });
  T('不带原因的旧开关 NBQ_REPUSH_CHECK=0 不再放行', st !== 0, o);
  [st, o] = up('4', { GHRUNS: '1', NBQ_REPUSH: '线上急修' });
  T('带 NBQ_REPUSH 原因：放行并打印原因', st === 0 && /线上急修/.test(o), o);
  [st, o] = up('5', { GHRUNS: '0' });
  T('没有在跑的 tests：放行、不提示', st === 0 && !/nbq:(block|warn)/.test(o), o);
  [st, o] = up('6', { GHRUNS: 'fail' });
  T('读不到运行状态：不拦', st === 0 && !/nbq:block/.test(o), o);
  // 一个提交的运行记录会超过 30 条（多工作流 + 重跑）：默认页取不全，正在跑的 tests 会漏看（和 gate / ci_wait 同口径，#1283）
  T('查运行记录按 100 条分页', /actions\/runs\?head_sha=\$hs&per_page=100"/.test(fs.readFileSync(new URL('../../.githooks/pre-push', import.meta.url), 'utf8')));
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`pre_push_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
