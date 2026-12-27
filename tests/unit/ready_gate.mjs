// 转 Ready 闸门（#522，12-05）：改了代码的 PR，头提交没有「相关测试全绿」戳就不给转 Ready；NBQ_UNTESTED="原因" 放行并在 PR 留言。
// 另测盖戳（tests/lib/stamp.mjs）在 git worktree 里也写得进去（原来写 <目录>/.git/…，worktree 里 .git 是文件，静默失败）。临时仓库 + 假 gh。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { cleanGitEnv } from '../lib/git_env.mjs'; import { writeStamp, stampable } from '../lib/stamp.mjs'; import { splitNoDb } from '../lib/nodb.mjs';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-ready-'));
const env = { ...cleanGitEnv(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
try {
  const w = path.join(tmp, 'w'), wt = path.join(tmp, 'wt'), bin = path.join(tmp, 'bin'), log = path.join(tmp, 'log');
  const git = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
  fs.mkdirSync(w); fs.mkdirSync(bin); git(w, 'init', '-q', '-b', 'main');
  for (const f of ['tools/pr_state.sh', 'tools/lib/repo.mjs', 'tools/lib/gh_read.sh']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8'));
  for (const f of ['tools/pr_body_check.mjs', 'tools/overlap_check.mjs', 'tools/lib/behind_main.mjs']) put(f, '');
  put('src/a.js', '1'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'base');
  git(w, 'worktree', 'add', '-q', '-b', 'feat', wt); fs.writeFileSync(path.join(wt, 'src/a.js'), '2'); git(wt, 'commit', '-qam', 'feat');
  const sha = git(wt, 'rev-parse', 'HEAD'), stamp = path.join(git(wt, 'rev-parse', '--absolute-git-dir'), 'nbq_changed_ok');
  // 假 gh：PR 头 = $SHA，改的文件 = $FILES；状态改动和留言记到日志
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh
case "$*" in
  *"/local-tests.yml/runs"*) echo "lookup $*" >> "$LOG"; if [ -n "$RUNS_FOR" ]; then case "$*" in *"@$RUNS_FOR\\""*) ;; *) exit 0;; esac; fi; printf '%b' "$RUNS";;
  *"/files"*) [ "$FILES" = fail ] && exit 1; printf '%s\\n' $FILES;;
  *"/comments"*) echo "comment $*" >> "$LOG";;
  *"/labels"*) echo "label $*" >> "$LOG"; [ -z "$LABEL_ERR" ] || { echo "$LABEL_ERR" >&2; exit 1; };;
  *"/ccr/"*) [ -z "$FLAKY" ] || exit 1; echo ready >> "$LOG";;
  "pr ready"*) echo try >> "$LOG"; [ "$(grep -c '^try$' "$LOG")" -gt "$FLAKY" ] || kill -ABRT $$; echo ready >> "$LOG";;
  *"/git/ref/"*|*"/compare/"*) echo 0;;
  *) printf 'feat\\t%s\\topen\\tfalse\\t%s\\n' "\${DRAFT:-true}" "$SHA";;
esac
`, { mode: 0o755 });
  const ready = (extra = {}, act = 'ready') => { fs.writeFileSync(log, ''); const r = spawnSync('bash', ['tools/pr_state.sh', '9', act], { cwd: wt, encoding: 'utf8', env: { ...env, PATH: bin + path.delimiter + env.PATH, NBQ_REPO: 'o/r', LOG: log, SHA: sha, FILES: 'src/a.js', NBQ_UNTESTED: '', NBQ_PR_OVERRIDE: '', LC_ALL: 'en_US.UTF-8', ...extra } }); return { st: r.status, out: r.stdout + r.stderr, log: fs.readFileSync(log, 'utf8') } };
  const blocked = r => r.st !== 0 && /nbq:block:ready_untested/.test(r.out) && !/ready/.test(r.log);
  const passed = r => r.st === 0 && /^ready$/m.test(r.log);
  let r = ready(); T('改了代码、没有戳：拦下，给出要跑的命令和跳过办法', blocked(r) && /run_all\.mjs --changed=origin\/main/.test(r.out) && /NBQ_UNTESTED/.test(r.out), r);
  // 12-12（#1300）：云会话没有浏览器 → PR 头提交上一次绿色的「本机测试云端代跑」也算（假 gh 只回 --jq 过滤后的「触发分支 \t 链接」）；只认 main / PR 自己的分支触发的
  r = ready({ RUNS: 'other\\thttps://x/runs/2\\n' }); T('代跑从别的分支触发：不认，拦下', blocked(r), r);
  r = ready({ RUNS: 'feat\\thttps://x/runs/3\\n' }); T('代跑从 PR 自己的分支触发：认，放行并留运行链接', passed(r) && /comment .*【本机测试代跑】.*runs\/3/s.test(r.log), r);
  r = ready({ RUNS: 'main\\thttps://x/runs/4\\n' }); T('代跑从 main 触发：认', passed(r) && /runs\/4/.test(r.log), r);
  T('没有代跑记录时的提示里有 ci_wait.sh --local', /ci_wait\.sh --local 9/.test(ready().out));
  fs.writeFileSync(stamp, git(w, 'rev-parse', 'HEAD^{tree}') + '\n');
  r = ready(); T('戳对的是别的内容（改完没重跑）：拦下', blocked(r), r);
  r = ready({ NBQ_UNTESTED: '云会话跑不了浏览器测试' }); T('带原因：放行，并在 PR 上留言记原因', passed(r) && /comment .*云会话跑不了浏览器测试/s.test(r.log), r);
  r = ready({ FILES: 'docs/a.md marketing/x.js shot.png' }); T('只改文档 / 宣传图：不要戳', passed(r), r);
  r = ready({ FILES: 'fail' }); T('读不到改动文件：报环境问题、结果未知并停下（退出 7），不当成没测', r.st === 7 && /结果未知/.test(r.out) && !/ready_untested/.test(r.out), r);
  r = ready({ FILES: 'fail', NBQ_UNTESTED: '限流时所有者让先转' }); T('读不到改动文件 + 明说原因：照旧放行', passed(r), r);
  r = ready({ SHA: '0'.repeat(40) }); T('本地没有 PR 头提交：拦下', blocked(r), r);
  // 12-18（#1572 C，ADR 0032）：公共层兜底只要冒烟——本机冒烟戳（当前树）/ 云端冒烟代跑（标题 @提交号·冒烟）也能转 Ready；对不上当前树的、别的提交的不认
  const sm = path.join(path.dirname(stamp), 'nbq_smoke_ok');
  fs.writeFileSync(sm, git(wt, 'rev-parse', 'HEAD^{tree}') + '\n'); r = ready(); T('只有冒烟戳（当前树）：放行，说明全量交 CI', passed(r) && /冒烟集已绿/.test(r.out), r);
  fs.writeFileSync(sm, 'deadbeef\n'); r = ready(); T('冒烟戳对的不是当前树：拦下', blocked(r), r); fs.rmSync(sm);
  r = ready({ RUNS: 'feat\\thttps://x/runs/8\\n', RUNS_FOR: sha + '·冒烟' }); T('云端冒烟代跑（标题以 @提交号·冒烟 结尾）：放行并留链接', passed(r) && /runs\/8/.test(r.log) && /冒烟代跑已绿/.test(r.out), r);
  r = ready({ RUNS: 'feat\\thttps://x/runs/8\\n', RUNS_FOR: 'f'.repeat(40) + '·冒烟' }); T('别的提交的冒烟代跑：不认，拦下', blocked(r), r);
  fs.writeFileSync(path.join(wt, 'dirty'), 'x'); fs.rmSync(stamp);
  T('工作区不干净：不盖戳', writeStamp(wt) === false && !fs.existsSync(stamp));
  fs.rmSync(path.join(wt, 'dirty'));
  T('worktree 里能盖戳', writeStamp(wt) === true && fs.existsSync(stamp));
  r = ready(); T('有当前提交的戳：放行', passed(r) && !/comment/.test(r.log), r);
  // #1912 第 2 项：转 Ready 贴「自动合并」、转草稿摘掉（合并机器人只看带标签的 PR）；手动摘掉 = 暂缓
  const added = r => /^label api -X POST repos\/o\/r\/issues\/9\/labels -f labels\[\]=自动合并$/m.test(r.log), removed = r => /^label api -X DELETE repos\/o\/r\/issues\/9\/labels\/%E8%87%AA%E5%8A%A8%E5%90%88%E5%B9%B6$/m.test(r.log);
  r = ready(); T('转 Ready 成功：贴「自动合并」标签', passed(r) && added(r), r);
  r = ready({ DRAFT: 'false' }); T('已经是 Ready：不重贴（手动摘掉的暂缓不被覆盖）', r.st === 0 && !/label/.test(r.log), r);
  r = ready({ DRAFT: 'false' }, 'draft'); T('转草稿：摘掉标签', r.st === 0 && removed(r) && !added(r), r);
  r = ready({ DRAFT: 'false', LABEL_ERR: 'gh: Label does not exist (HTTP 404)' }, 'draft'); T('转草稿、本来没有标签（404）：不报警', r.st === 0 && !/标签/.test(r.out), r);
  r = ready({ DRAFT: 'false', LABEL_ERR: 'gh: HTTP 403' }, 'draft'); T('摘标签失败：状态照改，明说没摘掉', r.st === 0 && /没摘掉/.test(r.out), r);
  r = ready({ LABEL_ERR: 'gh: HTTP 403' }); T('贴标签失败：状态照改，明说没贴上', passed(r) && /没贴上/.test(r.out), r);
  r = ready({ FLAKY: '9', NBQ_RETRY_SLEEP: '0' }); T('改状态失败：不贴标签', r.st !== 0 && !/label/.test(r.log), r);
  // 12-25：gh pr ready 偶发 Abort trap: 6，整个落地中止 → 有界重试
  const tries = r => (r.log.match(/^try$/mg) || []).length;
  r = ready({ FLAKY: '1', NBQ_RETRY_SLEEP: '0' }); T('改状态崩一次 → 重试后放行', passed(r) && tries(r) === 2, r);
  r = ready({ FLAKY: '9', NBQ_RETRY_SLEEP: '0' }); T('一直崩 → 试 3 次后停，说改状态失败', r.st !== 0 && tries(r) === 3 && /改状态失败/.test(r.out), r);
  // 12-15（#1407 反复落后 main）：头提交是「干净合并 main」→ 沿用第一父提交的绿色代跑；main 这侧同改了本分支的文件 / 不是合并 main 就不认
  const C = Array.from({ length: 10 }, (_, i) => 'l' + i).join('\n') + '\n';
  put('src/c.js', C); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'c'); git(wt, 'merge', '-q', '--no-edit', 'main');
  fs.writeFileSync(path.join(wt, 'src/c.js'), C.replace('l0', 'feat')); git(wt, 'commit', '-qam', 'feat c'); const p1 = git(wt, 'rev-parse', 'HEAD');
  put('src/b.js', 'b'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'main b'); git(w, 'update-ref', 'refs/remotes/origin/main', 'main');
  git(wt, 'merge', '-q', '--no-edit', 'main'); const m1 = git(wt, 'rev-parse', 'HEAD');
  r = ready({ SHA: m1, RUNS: 'feat\\thttps://x/runs/5\\n', RUNS_FOR: p1 }); T('合并 main 无同改文件：查询并沿用第一父的代跑，放行并留链接', passed(r) && r.log.includes('@' + m1) && r.log.includes('@' + p1) && /runs\/5/.test(r.log) && /沿用第一父提交/.test(r.out), r);
  r = ready({ SHA: m1, RUNS: 'feat\\thttps://x/runs/5\\n', RUNS_FOR: 'f'.repeat(40) }); T('第一父没有代跑：仍拦下', blocked(r), r);
  r = ready({ SHA: p1, RUNS: 'feat\\thttps://x/runs/5\\n', RUNS_FOR: git(wt, 'rev-parse', p1 + '^1') }); T('普通提交（非合并）不沿用上一提交的代跑', blocked(r), r);
  git(w, 'update-ref', 'refs/remotes/origin/main', p1);
  r = ready({ SHA: m1, RUNS: 'feat\\thttps://x/runs/5\\n', RUNS_FOR: p1 }); T('第二父不在 origin/main：不沿用第一父代跑', blocked(r) && !r.log.includes('@' + p1), r);
  git(w, 'update-ref', 'refs/remotes/origin/main', 'main');
  const octopus = git(wt, 'commit-tree', m1 + '^{tree}', '-p', p1, '-p', git(wt, 'rev-parse', m1 + '^2'), '-p', sha, '-m', 'octopus');
  r = ready({ SHA: octopus, RUNS: 'feat\\thttps://x/runs/5\\n', RUNS_FOR: p1 }); T('超过两个父提交：不沿用第一父代跑', blocked(r) && !r.log.includes('@' + p1), r);
  fs.writeFileSync(path.join(w, 'src/c.js'), C.replace('l9', 'main')); git(w, 'commit', '-qam', 'main c'); git(w, 'update-ref', 'refs/remotes/origin/main', 'main');
  git(wt, 'merge', '-q', '--no-edit', 'main'); const m2 = git(wt, 'rev-parse', 'HEAD');
  r = ready({ SHA: m2, RUNS: 'feat\\thttps://x/runs/6\\n', RUNS_FOR: m1 }); T('合并 main 时双方改了同一个文件（即使无冲突）：不沿用，拦下', blocked(r), r);
  const full = { changed: 'origin/main' };
  T('完整相关测试（可跳 visual / pg）能盖戳', stampable(full) && stampable({ ...full, skip: 'pg,visual' }));
  T('缩小过的跑法不盖戳', [{ changed: 'HEAD~1' }, { changed: true }, { ...full, grep: 'x' }, { ...full, only: 'unit' }, { ...full, shard: '1/4' }, { ...full, fast: true }, { ...full, skip: 'frontend' }, {}].every(a => !stampable(a)));
  T('run_all 真的接了盖戳', /if \(!nFail && stampable\(args\)\) writeStamp\(DIR, 'nbq_changed_ok', START_TREE\)/.test(fs.readFileSync(path.join(ROOT, 'tests/run_all.mjs'), 'utf8')));
  const L = [{ id: 'pg/a', suite: 'pg' }, { id: 'frontend/e2e', suite: 'frontend', db: true }, { id: 'unit/a', suite: 'unit' }];
  const split = (o = {}) => splitNoDb(L, { args: full, ci: false, ready: false, ...o });
  T('本机无数据库：--changed 只跳要数据库的项', split().run.map(t => t.id).join() === 'unit/a' && split().skipped.join() === 'pg/a,frontend/e2e', split());
  T('有数据库 / CI / 点名跑：一项不跳', [{ ready: true }, { ci: true }, { args: {} }, { args: { ...full, only: 'pg' } }, { args: { ...full, grep: 'e2e' } }].every(o => !split(o).skipped.length));
  const all = fs.readFileSync(path.join(ROOT, 'tests/run_all.mjs'), 'utf8').split('\n');
  const unmarked = fs.readdirSync(path.join(ROOT, 'tests/e2e')).filter(f => f.endsWith('.mjs') && /cluster\.mjs/.test(fs.readFileSync(path.join(ROOT, 'tests/e2e', f), 'utf8')) && all.some(l => l.includes(`'e2e/${f}'`) && !l.includes("add('pg'") && !l.includes('db: true')));
  T('用数据库的端到端测试都标了 db: true', !unmarked.length, unmarked);
  const bare = ['tools/pr_state.sh', '.githooks/pre-push', 'tools/sync_main.sh', 'tools/land_pr.sh'].filter(f => /\$[A-Za-z_]\w*[^\x00-\x7f]/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  T('$变量 紧挨中文要写 ${变量}（macOS bash 3.2 会报 unbound variable）', !bare.length, bare);
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`ready_gate: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
