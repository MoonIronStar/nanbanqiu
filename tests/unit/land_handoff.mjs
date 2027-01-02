// land_pr.sh 交给合并机器人（BOT_LIVE=1）：会话只到「转 Ready + 贴标签 + 回帖」，不自己合；红线仍走完检查后交人合。临时仓库 + 假 gh。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-handoff-')), w = path.join(tmp, 'w'), bin = path.join(tmp, 'bin'), log = path.join(tmp, 'log');
const env = { ...cleanGitEnv(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (...a) => spawnSync('git', a, { cwd: w, env, encoding: 'utf8' }).stdout.trim();
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
const SRC = fs.readFileSync(path.join(ROOT, 'tools/land_pr.sh'), 'utf8');
T('开关已开（机器人已真合；停用机器人时改回 0）', /^BOT_LIVE=1\b/m.test(SRC));
const GH = `#!/usr/bin/env bash
a="$*"; case "$a" in
  *dispatches*) echo "DISPATCH $a" >>"$LOG" ;;
  *"-X POST"*labels*) echo "LABEL $a" >>"$LOG" ;;
  *events*) printf '%b' "$EVENTS" ;;
  *".labels[]"*) printf '%b' "$LABELS" ;;
  *"api user"*) echo me ;;
  *pulls/9*.user.login*) echo "\${AUTHOR:-me}" ;;
  */files*) echo a.js ;;
  *pulls/9*) echo "open false \${DR:-false} feat $SHA" ;;
esac`;
try {
  fs.mkdirSync(w); fs.mkdirSync(bin); git('init', '-q', '-b', 'main');
  for (const f of ['tools/lib/repo.mjs', 'tools/lib/gh_read.sh']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8'));
  put('tools/pr_body_check.mjs', ''); put('tools/review_state.mjs', ''); put('tools/lib/owner_todo.mjs', ''); put('tools/ci_wait.sh', 'exit 0\n');
  put('tools/decision_card.mjs', "if (process.argv[2] === '--co-ok') process.exit(process.env.COOK ? 0 : 1); console.log(process.env.LEVEL || 'self')\n"); put('.github/CO_OWNERS', '# 名单\nme\n');
  put('tools/pr_state.sh', 'echo "pr_state $*" >>"$LOG"\n'); put('tools/pr_say.sh', 'echo "say $*" >>"$LOG"\n');
  put('tools/pr_merge.sh', 'echo "pr_merge $*" >>"$LOG"; echo "✅ ok"\n'); put('tools/merge_drift.sh', 'exit 0\n');
  put('tools/land_pr.sh', SRC.replace(/^BOT_LIVE=1\b/m, 'BOT_LIVE=0'));
  git('add', '-A'); git('commit', '-qm', 'base'); spawnSync('git', ['init', '-q', '--bare', path.join(tmp, 'o')], { env });
  git('remote', 'add', 'origin', path.join(tmp, 'o')); git('push', '-q', 'origin', 'main');
  put('tools/land_pr.sh', SRC); git('checkout', '-qb', 'feat'); git('commit', '-qam', 'live'); git('push', '-q', 'origin', 'feat');
  const SHA = git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(bin, 'gh'), GH, { mode: 0o755 });
  const land = (x = {}, args = ['9'], branch = 'feat') => { git('checkout', '-q', branch); fs.writeFileSync(log, '');
    const r = spawnSync('bash', ['-c', 'git show feat:tools/land_pr.sh > tools/.land && bash tools/.land "$@"; rc=$?; rm -f tools/.land; exit $rc', 'x', ...args], { cwd: w, encoding: 'utf8', timeout: 30e3, env: { ...env, PATH: bin + path.delimiter + env.PATH, NBQ_REPO: 'o/r', LOG: log, SHA, EVENTS: '', LABELS: '', NBQ_PR_OVERRIDE: '', ...x } });
    return { st: r.status, out: r.stdout + r.stderr, log: fs.readFileSync(log, 'utf8') } };
  put('.git/info/exclude', 'tools/.land\n');
  const merged = r => /^pr_merge 9$/m.test(r.log);

  let r = land();
  T('交机器人：贴标签、叫醒机器人、回帖（交接 + 提交号），退出 0', r.st === 0 && /^LABEL .*issues\/9\/labels .*自动合并/m.test(r.log) && /^DISPATCH .*collab-board\.yml/m.test(r.log) && new RegExp(`^say 9 交接 ${SHA.slice(0, 7)} .*机器人`, 'm').test(r.log), r);
  T('交机器人：不跑 pr_merge.sh、不说「将合并」', !/pr_merge/.test(r.log) && !/将合并/.test(r.out), r);
  r = land({ DR: 'true' }); T('草稿 → 先转 Ready 再交', r.st === 0 && /pr_state 9 ready[\s\S]*LABEL/.test(r.log), r);
  r = land({ LABELS: '自动合并\n' }); T('已有标签 → 不重贴，照样回帖', r.st === 0 && !/^LABEL/m.test(r.log) && /^say/m.test(r.log), r);
  r = land({ EVENTS: 'labeled me\nunlabeled me\n' }); T('标签被摘过（暂缓）→ 不贴回、不叫醒，退出 2', r.st === 2 && /暂缓/.test(r.out) && !/^(LABEL|DISPATCH)/m.test(r.log), r);
  r = land({ EVENTS: 'labeled me\nunlabeled github-actions[bot]\n' }); T('标签是看板机器人冲掉的（不是人摘）→ 贴回、照样交出去（#2207）', r.st === 0 && /^LABEL .*自动合并/m.test(r.log) && /^DISPATCH/m.test(r.log), r);
  r = land({ EVENTS: 'labeled me\nunlabeled github-actions[bot]\nlabeled me\nunlabeled other\n' }); T('机器人摘过、后来人又摘 → 仍是暂缓', r.st === 2 && /暂缓/.test(r.out) && /other/.test(r.out) && !/^(LABEL|DISPATCH)/m.test(r.log), r);
  r = land({ EVENTS: 'labeled me\nunlabeled \n' }); T('看不出谁摘的 → 按人摘的算，暂缓', r.st === 2 && !/^LABEL/m.test(r.log), r);
  r = land({ AUTHOR: 'other', DR: 'true' }); T('别人开的 PR → 什么都不动', r.st === 2 && r.log === '' && /other/.test(r.out), r);
  r = land({}, ['9'], 'main'); T('不在 PR 分支上 → 什么都不动', r.st === 2 && r.log === '', r);
  r = land({}, ['9', '--stack']); T('叠层链：机器人不按层序合，不开列车', r.st === 2 && r.log === '' && /最底层/.test(r.out), r);
  r = land({ LEVEL: 'owner' });
  T('红线：检查照走，不贴标签、不真合并', r.st === 0 && /^pr_merge 9 --check$/m.test(r.log) && !merged(r) && !/^LABEL/m.test(r.log), r);
  T('红线：回帖 @ 所有者请人合', /^say 9 交接 \w{7} @SMG562 .*机器人合不了/m.test(r.log), r);
  r = land({ LEVEL: 'owner', COOK: '1' });
  T('红线、作者是能合这些路径的共同所有者：@ 作者本人，不 @SMG562，仍不合（01-02：9 个全 @ 错人）', r.st === 0 && /^say 9 交接 \w{7} @me .*机器人合不了/m.test(r.log) && !/@SMG562/.test(r.log) && !merged(r), r);
  put('.git/info/exclude', 'tools/.land\n'); git('checkout', '-q', 'feat'); put('tools/land_pr.sh', SRC.replace(/^BOT_LIVE=1\b/m, 'BOT_LIVE=0')); git('commit', '-qam', 'off');
  r = land(); T('开关关（过渡期）→ 照旧由脚本合并', merged(r), r);
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`land_handoff: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
