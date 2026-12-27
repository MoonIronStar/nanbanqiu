// 合后冒烟红 → 开草稿回退 PR（#1912 第 7 项）：把工作流里的脚本原样取出来，配临时仓库 + 假 gh 跑。不自动合并。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync, execFileSync } from 'node:child_process'; import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/smoke.yml'), 'utf8');
const a0 = wf.indexOf('\n  revert-draft:'), job = wf.slice(a0, wf.indexOf('\n  stale-alert:'));
const script = job.slice(job.lastIndexOf('        run: |\n') + 15).replace(/^ {10}/gm, '');
const env = { ...cleanGitEnv(), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_CONFIG_GLOBAL: '/dev/null' };
function scene(change, x = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-rv-')), repo = path.join(d, 'r'), bare = path.join(d, 'o.git'), bin = path.join(d, 'bin');
  fs.mkdirSync(repo); fs.mkdirSync(bin);
  const git = (...a) => execFileSync('git', a, { cwd: repo, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const W = (f, s) => { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), s) };
  execFileSync('git', ['init', '-q', '--bare', bare], { env }); git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', bare);
  W('src/a.js', 'old\n'); W('schema.sql', 's\n'); git('add', '-A'); git('commit', '-qm', 'base'); const before = git('rev-parse', 'HEAD');
  for (const [f, s] of change) { W(f, s); git('add', '-A'); git('commit', '-qm', 'feat ' + f) }
  const sha = git('rev-parse', 'HEAD'); git('push', '-q', 'origin', 'main');
  if (x.ahead) { W('src/b.js', 'b\n'); git('add', '-A'); git('commit', '-qm', 'newer'); git('push', '-q', 'origin', 'main'); git('reset', '-q', '--hard', sha) }
  fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env bash
a="$*"; case "$a" in
  *"/pulls -f "*) echo "PR $a" >>"${d}/log"; [ -z "$PRFAIL" ] || { echo "GitHub Actions is not permitted to create or approve pull requests"; exit 1; }; echo 77 ;;
  *"issues?state=open"*) echo "$ISSUE" ;;
  *comments*|*"/issues -f "*) echo "ALERT $a" >>"${d}/log" ;;
esac\n`, { mode: 0o755 });
  const r = spawnSync('bash', ['-c', script], { cwd: repo, encoding: 'utf8', env: { ...env, PATH: bin + ':' + process.env.PATH, REPO: 'o/r', SHA: sha, BEFORE: x.before ?? before, SMOKE_CMD: x.smoke ?? 'false', RUN_ID: '1', PRFAIL: x.prfail || '', ISSUE: x.issue || '' } });
  let log = ''; try { log = fs.readFileSync(path.join(d, 'log'), 'utf8') } catch { /* 没发任何请求 */ }
  const br = 'revert/smoke-' + sha.slice(0, 7);
  const ref = spawnSync('git', ['--git-dir', bare, 'rev-parse', '--verify', '-q', br], { env, encoding: 'utf8' }).stdout.trim();
  const same = ref && spawnSync('git', ['--git-dir', bare, 'diff', '--quiet', before, ref], { env }).status === 0;
  const parent = ref && spawnSync('git', ['--git-dir', bare, 'rev-parse', ref + '^'], { env, encoding: 'utf8' }).stdout.trim() === sha;
  return { r, log, ref, same, parent, out: r.stdout + r.stderr };
}
const two = [['src/a.js', 'new\n'], ['src/c.js', 'c\n']];
let s = scene(two, { smoke: 'true' }); T('重跑一次就绿 → 什么都不做', s.r.status === 0 && !s.log && !s.ref, s.out);
s = scene(two); T('仍红 → 回退分支：内容回到推送前（整次推送的多个提交一起），父提交是红的那个', s.same && s.parent, s.out);
T('仍红 → 开草稿 PR，不合并', /PR .*draft=true/.test(s.log) && !/merge/.test(s.log), s.log);
s = scene([['server/migrations/20990101_x.sql', 'x\n']]); T('含迁移 → 不回退，只报警', !s.ref && !/^PR/m.test(s.log) && /ALERT/.test(s.log) && /迁移/.test(s.log), s.log + s.out);
s = scene([['schema.sql', 's2\n']]); T('改 schema.sql → 不回退，只报警', !s.ref && !/^PR/m.test(s.log) && /ALERT/.test(s.log), s.log);
s = scene(two, { prfail: '1' }); T('仓库不让 Actions 建 PR → 分支留着 + 报警带对比链接', !!s.ref && /ALERT[\s\S]*compare\/main\.\.\.revert\/smoke-/.test(s.log) && /@SMG562/.test(s.log), s.log);
s = scene(two, { ahead: true }); T('main 已经往前走了 → 不回退（新提交有自己的冒烟）', s.r.status === 0 && !s.ref && !s.log, s.log + s.out);
s = scene(two, { before: '0000000000000000000000000000000000000000' }); T('读不到推送前提交 → 不回退，只报警', !s.ref && /ALERT/.test(s.log), s.log);
s = scene(two, { issue: '9' }); T('已有同名开着的 Issue → 续留言不新开', /ALERT .*issues\/9\/comments/.test(scene([['schema.sql', 'z\n']], { issue: '9' }).log), s.log);
T('工作流：只在推送触发的冒烟失败时跑', /needs: smoke/.test(job) && /needs\.smoke\.result == 'failure' && github\.event_name == 'push'/.test(job));
T('工作流：传推送前提交，外部值只经 env 进脚本', /BEFORE: \$\{\{ github\.event\.before \}\}/.test(job) && !/\$\{\{/.test(script));
console.log(`smoke_revert: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
