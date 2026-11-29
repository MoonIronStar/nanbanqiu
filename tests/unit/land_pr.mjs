// land_pr.sh 旗标与「只检查不合并」（11-24 逃逸：land_pr.sh <N> --check 旗标被忽略、全绿就真合并了）
// 覆盖（11-29 起含「落后 main 先判放宽」）：未知旗标 / 缺 PR 号 / 多个 PR 号 → 退出 2 · --dry 与 --check 同义被认 · 已合并的 PR 照旧「无事可做」· 脚本结构：--dry 分支在任何会改东西的命令之前，「将合并」首行在转 Ready / 推 / 合并之前
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'), SH = path.join(ROOT, 'tools/land_pr.sh');
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'land_pr_'));
fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho "closed true false some-branch abc1234"\n', { mode: 0o755 });   // 假 gh：永远是「已合并」的 PR，不碰网络
const run = (...a) => spawnSync('bash', [SH, ...a], { encoding: 'utf8', env: { ...process.env, PATH: bin + ':' + process.env.PATH } });
const r1 = run('9', '--bogus'), r2 = run(), r3 = run('9', '10'), r4 = run('--bogus');
T('未知旗标 → 退出 2 并说明', r1.status === 2 && /不认识的旗标/.test(r1.stdout), r1.stdout);
T('只有旗标没有 PR 号 → 退出 2', r4.status === 2);
T('没给 PR 号 → 退出 2 并给用法', r2.status === 2 && /用法/.test(r2.stdout), r2.stdout);
T('两个 PR 号 → 退出 2', r3.status === 2 && /多余参数/.test(r3.stdout), r3.stdout);
for (const f of ['--dry', '--check']) { const r = run('9', f); T(`${f} 被认（已合并的 PR → 退出 0，无事可做）`, r.status === 0 && /已合并/.test(r.stdout), r.stdout + r.stderr) }
T('旗标可放在 PR 号前', run('--dry', '9').status === 0);
const src = fs.readFileSync(SH, 'utf8'), at = re => src.search(re);
const dry = at(/if \[ "\$DRY" = 1 \]/), hdr = at(/将合并 #\$N/), ready = at(/pr_state\.sh "\$N" ready/), push = at(/git push -q/), merge = at(/bash tools\/pr_merge\.sh "\$N"; rc/);
T('--dry 分支在转 Ready / 推 / 合并之前', dry > 0 && dry < ready && dry < push && dry < merge, { dry, ready, push, merge });
T('--dry 分支里只跑 pr_merge --check，不合并', /DRY" = 1 \]; then[\s\S]*?pr_merge\.sh "\$N" --check[\s\S]*?\nfi\n/.test(src) && !/DRY" = 1 \]; then[\s\S]*?\nfi\n/.exec(src)[0].match(/pr_state\.sh|git push|pr_merge\.sh "\$N";/));
T('「将合并」首行在转 Ready 之前、在 --dry 分支之后', hdr > dry && hdr < at(/pr_state\.sh "\$N" ready/), { dry, hdr, ready });
// 11-29：落后 main 时先问 merge_drift.sh，能放宽就不合 main（8 天数据里约 36 轮浏览器测试是这样白跑的）。临时仓库里真跑，其余脚本用假的
const env0 = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));   // 提交钩子里带的 GIT_* 会让临时仓库的 git 写进本仓库
function behind(mainFile) {   // main 比分支 feat 多一个改 mainFile 的提交；会话停在 feat 上。返回是否推了合并提交、是否走到真合并
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'land_repo_')), w = path.join(d, 'w'), log = path.join(d, 'log'), fake = path.join(d, 'bin');
  const env = { ...env0, PATH: fake + ':' + env0.PATH, LOG: log, NBQ_REPO: 'o/r', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const git = (...a) => { const r = spawnSync('git', a, { cwd: w, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t, mode) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t, mode ? { mode } : undefined) };
  const lines = (first, last) => [first, 2, 3, 4, 5, 6, 7, 8, 9, last].join('\n') + '\n';
  fs.mkdirSync(fake); fs.mkdirSync(w); spawnSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(d, 'o.git')], { env });
  fs.writeFileSync(path.join(fake, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', path.join(d, 'o.git'));
  for (const f of ['tools/land_pr.sh', 'tools/merge_drift.sh', 'tools/lib/repo.mjs']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8'));
  put('tools/pr_merge.sh', 'echo "pr_merge $*" >> "$LOG"; echo "✅ ok"\n');
  for (const f of ['ci_wait', 'pr_say', 'pr_state']) put(`tools/${f}.sh`, 'true\n');
  put('src/a.txt', lines(1, 10)); put('src/b.txt', 'b\n'); put('.github/workflows/tests.yml', 'x\n');
  git('add', '-A'); git('commit', '-qm', 'base'); git('push', '-q', 'origin', 'main');
  git('checkout', '-q', '-b', 'feat'); put('src/a.txt', lines('feat', 10)); git('commit', '-qam', 'feat'); git('push', '-q', 'origin', 'feat');
  const sha = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main'); put(mainFile, mainFile === 'src/a.txt' ? lines(1, 'main') : 'main\n'); git('add', '-A'); git('commit', '-qm', 'main moved'); git('push', '-q', 'origin', 'main'); git('checkout', '-q', 'feat');
  fs.writeFileSync(path.join(fake, 'gh'), `#!/bin/sh\ncase "$*" in *files*) echo src/a.txt;; *) echo "open false false feat ${sha}";; esac\n`, { mode: 0o755 });
  const r = spawnSync('bash', ['tools/land_pr.sh', '9'], { cwd: w, env, encoding: 'utf8' });
  const head = git('ls-remote', 'origin', 'refs/heads/feat').split('\t')[0], calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const o = { status: r.status, synced: head !== sha, merged: /^pr_merge 9$/m.test(calls), out: r.stdout + r.stderr, branch: git('rev-parse', '--abbrev-ref', 'HEAD') };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
for (const [name, file] of [['main 改了别的文件', 'src/b.txt'], ['main 只多文档', 'notes.md']]) { const r = behind(file); T(`${name} → 不合 main、不推分支，直接合并`, r.status === 0 && !r.synced && r.merged && /不合 main/.test(r.out) && r.branch === 'feat', r) }
for (const [name, file] of [['main 和 PR 同改一个文件', 'src/a.txt'], ['main 改了 CI 工作流', '.github/workflows/tests.yml']]) { const r = behind(file); T(`${name} → 照旧合 main 并推，再合并`, r.status === 0 && r.synced && r.merged && r.branch === 'feat', r) }
fs.rmSync(bin, { recursive: true, force: true });
console.log(`\nland_pr: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
