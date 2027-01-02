// 读 GitHub 接口失败 ≠ 检查结果（12-25 实测：限流 403 → pr_merge 打出「❌ tests：{」、land_pr 当红线自动 @ 所有者、pr_state 报「远端已不在」）。
// 临时仓库 + 假 gh：FAIL 里的正则命中的读取回 403（报错 JSON 进 stdout，和真 gh 一样），MISS 命中的回 404。所有写操作记进 LOG。
// 01-02 起借同一套桩测 pr_merge.sh 的参数（--dry / --check / 未知旗标 / 多余参数）：只有这里的假 PR 能走到「全绿」，才分得清是参数拦的还是检查拦的。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 900) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-ghfail-'));
const w = path.join(tmp, 'w'), bare = path.join(tmp, 'o.git'), bin = path.join(tmp, 'bin'), log = path.join(tmp, 'log');
const env = { ...cleanGitEnv(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (...a) => spawnSync('git', a, { cwd: w, env, encoding: 'utf8' }).stdout.trim();
const gitBare = (...a) => spawnSync('git', a, { cwd: bare, env, encoding: 'utf8' }).stdout.trim();
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
const GH = `#!/usr/bin/env node
const fs = require('fs'), a = process.argv.slice(2), s = a.join(' '), E = process.env;
fs.appendFileSync(E.LOG + '.all', s.split('\\n')[0] + '\\n');   // 读写都记（参数测试核对「一次请求都没发」）
if (/ (-X|-f) /.test(s)) { fs.appendFileSync(E.LOG, 'WRITE ' + s.split('\\n')[0] + '\\n'); process.exit(0) }
const die = (c, m) => { process.stdout.write('{\\n  "message": "' + m + '"\\n}\\n'); process.stderr.write('gh: ' + m + ' (HTTP ' + c + ')\\n'); process.exit(1) };
if (E.MISS && new RegExp(E.MISS).test(s)) die(404, 'Not Found');
if (E.FAIL && new RegExp(E.FAIL).test(s)) die(403, E.MSG || 'API rate limit exceeded');
const out = x => { console.log(x); process.exit(0) };
if (/pulls\\/9\\/files/.test(s)) out(/--jq/.test(s) ? 'a.js' : '[]');
if (/pulls\\/9 --jq \\[\\.head\\.ref/.test(s)) out('feat\\tfalse\\topen\\tfalse\\t' + E.SHA);
if (/pulls\\/9 --jq \\[\\.state, \\.base/.test(s)) out('open main feat ' + E.SHA + ' false o/r t');
if (/pulls\\/9 --jq/.test(s)) out('open false false feat ' + E.SHA);
if (/check-runs/.test(s)) out('completed success ');
if (/event=pull_request/.test(s)) out('');
if (/actions\\/runs/.test(s)) out('completed success 1');
if (/comments/.test(s)) out('');
if (/api user/.test(s)) out('someone');
out('');
`;
try {
  fs.mkdirSync(w); fs.mkdirSync(bin); git('init', '-q', '-b', 'main');
  for (const f of ['lib/behind_main.mjs', 'land_pr.sh', 'pr_merge.sh', 'pr_state.sh', 'pr_say.sh', 'merge_drift.sh', 'lib/repo.mjs', 'lib/gh_read.sh', 'lib/say_evidence.mjs'])
    if (fs.existsSync(path.join(ROOT, 'tools', f))) put('tools/' + f, fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8').replace(/^BOT_LIVE=1\b/m, 'BOT_LIVE=0'));
  put('tools/pr_body_check.mjs', ''); put('tools/ci_wait.sh', 'exit 0\n'); put('tools/decision_card.mjs', "console.log('self')\n"); put('tools/lib/release_hold.mjs', ''); put('tools/review_state.mjs', ''); put('.github/CODEOWNERS', '');
  git('add', '-A'); git('commit', '-qm', 'base'); spawnSync('git', ['init', '-q', '--bare', bare], { env }); git('remote', 'add', 'origin', bare); git('push', '-q', 'origin', 'main');
  git('checkout', '-qb', 'feat'); put('a.js', '1\n'); git('add', '-A'); git('commit', '-qm', 'x'); git('push', '-q', 'origin', 'feat'); const SHA = git('rev-parse', 'HEAD'); git('checkout', '-q', 'main');
  fs.writeFileSync(path.join(bin, 'gh'), GH, { mode: 0o755 });
  const sh = (args, x = {}) => { fs.writeFileSync(log, ''); const r = spawnSync('bash', args, { cwd: w, encoding: 'utf8', timeout: 40e3, env: { ...env, PATH: bin + path.delimiter + env.PATH, NBQ_REPO: 'o/r', LOG: log, SHA, FAIL: '', MISS: '', MSG: '', NBQ_PR_OVERRIDE: '', ...x } }); git('checkout', '-q', 'main'); return { st: r.status, out: r.stdout + r.stderr, log: fs.readFileSync(log, 'utf8') } };
  const unknown = r => r.st === 7 && /环境问题（限流 \/ 网络），结果未知/.test(r.out);

  let r = sh(['tools/pr_merge.sh', '9', '--check']); T('基线：接口正常 → 全部满足', r.st === 0 && /全部满足/.test(r.out), r);
  for (const [name, re] of [['tests 运行记录', 'actions/runs'], ['部署检查', 'check-runs'], ['当前账号', 'api user'], ['PR 本身', 'pulls/9 ']]) {
    r = sh(['tools/pr_merge.sh', '9', '--check'], { FAIL: re });
    T(`pr_merge --check：读${name} 403 → 结果未知，不判红、不打出报错 JSON`, unknown(r) && !/^❌/m.test(r.out) && !/"message"|：\{/.test(r.out), r);
  }
  r = sh(['tools/pr_merge.sh', '9', '--check'], { FAIL: 'api user', MSG: 'Resource not accessible by integration' });
  T('pr_merge --check：Actions 令牌读 /user 403 → 照常核对，不算结果未知', r.st === 0 && /全部满足/.test(r.out), r);
  // 01-02 逃逸（#2231）：pr_merge.sh <号> --dry 的旗标被忽略，全绿就真合并了。这里每项检查都是绿的，只有参数能拦住合并
  const mg = (...a) => { fs.rmSync(log + '.all', { force: true }); const m0 = gitBare('rev-parse', 'main'), x = sh(['tools/pr_merge.sh', ...a]); return { ...x, calls: fs.existsSync(log + '.all') ? fs.readFileSync(log + '.all', 'utf8') : '', moved: gitBare('rev-parse', 'main') !== m0 } };
  const merged = x => /pulls\/9\/merge/.test(x.log) || x.moved;
  r = mg('9'); T('对照：不带旗标 + 全绿 → 桩收到合并请求（证明下面几条「没合并」不是空跑）', r.st === 0 && merged(r), r);
  for (const a of [['9', '--dry'], ['9', '--check'], ['--dry', '9'], ['--check', '9'], ['9', '--dry', '--check']]) {
    r = mg(...a); T(`pr_merge ${a.join(' ')}：只核对，不合并、不写任何东西`, r.st === 0 && /全部满足/.test(r.out) && !merged(r) && r.log === '', r);
  }
  for (const [a, why] of [[['9', '--bogus'], /不认识的旗标：--bogus/], [['9', '--dry-run'], /不认识的旗标/], [['9', '-n'], /不认识的旗标/], [['9', '--check', '--bogus'], /不认识的旗标/], [['--bogus'], /不认识的旗标/],
    [['9', '10'], /多余参数：10/], [['9', 'dry'], /多余参数：dry/], [['9', '--check', '10'], /多余参数/], [['9', ''], /多余参数/], [[], /用法/], [['--check'], /用法/]]) {
    r = mg(...a); T(`pr_merge ${JSON.stringify(a)}：退出 2、说明原因、一次 GitHub 请求都没发`, r.st === 2 && why.test(r.out) && r.calls === '' && !merged(r), r);
  }
  r = sh(['tools/land_pr.sh', '9'], { FAIL: 'actions/runs' }); T('land_pr：读接口 403 → 停下，一条评论都不发', unknown(r) && r.log === '' && !/交接/.test(r.out), r);
  r = sh(['tools/land_pr.sh', '9', '--dry'], { FAIL: 'actions/runs' }); T('land_pr --dry：403 → 不能说「检查全绿」', unknown(r) && !/检查全绿/.test(r.out), r);
  r = sh(['tools/land_pr.sh', '9'], { FAIL: 'pulls/9/files' }); T('land_pr：读 PR 文件 403 → 停下不合并', unknown(r) && r.log === '', r);
  r = sh(['tools/pr_state.sh', '9', 'status'], { FAIL: 'git/ref/heads' }); T('pr_state：读远端分支 403 → 结果未知，不说「已不在」', unknown(r) && !/已不在/.test(r.out), r);
  r = sh(['tools/pr_state.sh', '9', 'status'], { MISS: 'git/ref/heads' }); T('pr_state：明确 404 → 才说「已不在」', r.st === 0 && /远端已不在/.test(r.out), r);
  r = sh(['tools/pr_state.sh', '9', 'status']); T('pr_state：读得到 → 远端在', r.st === 0 && /远端在/.test(r.out), r);
  r = sh(['tools/pr_state.sh', '9', 'status'], { FAIL: 'pulls/9 ' }); T('pr_state：读 PR 403 → 结果未知', unknown(r), r);
  r = sh(['tools/pr_say.sh', '9', '交接', '-', '正文'], { FAIL: 'comments' }); T('pr_say：读已有评论 403 → 不发（否则可能重复 @ 人）', unknown(r) && r.log === '', r);
  put('tools/pr_body_check.mjs', fs.readFileSync(path.join(ROOT, 'tools/pr_body_check.mjs'), 'utf8'));
  if (fs.existsSync(path.join(ROOT, 'tools/lib/admin_lite.mjs'))) put('tools/lib/admin_lite.mjs', fs.readFileSync(path.join(ROOT, 'tools/lib/admin_lite.mjs'), 'utf8'));   // 12-31：pr_body_check 引用 L 档判定
  const b = spawnSync('node', ['tools/pr_body_check.mjs', '9'], { cwd: w, encoding: 'utf8', env: { ...env, PATH: bin + path.delimiter + env.PATH, NBQ_REPO: 'o/r', FAIL: 'pulls/9' } });
  T('pr_body_check：403 → 退出码 3 + 结果未知，不是「描述没过」', b.status === 3 && /结果未知/.test(b.stdout) && !/❌/.test(b.stdout), [b.status, b.stdout, b.stderr]);
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`gh_read_fail: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
