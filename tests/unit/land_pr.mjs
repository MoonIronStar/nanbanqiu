// land_pr.sh 旗标与「只检查不合并」（11-24 逃逸：land_pr.sh <N> --check 旗标被忽略、全绿就真合并了）
// 11-30（#909）：不再用各 worktree 共用的 landing 分支——两个 worktree 交错跑 --dry 互不影响。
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
const dry = at(/if \[ "\$DRY" = 1 \]/), hdr = at(/将合并 #\$N/), ready = at(/pr_state\.sh "\$N" ready/), push = at(/else sync_pr; fi/), merge = at(/bash tools\/pr_merge\.sh "\$N"; rc/);
T('--dry 分支在转 Ready / 推 / 合并之前', dry > 0 && dry < ready && dry < push && dry < merge, { dry, ready, push, merge });
T('--dry 分支里只跑 pr_merge --check，不合并', /DRY" = 1 \]; then[\s\S]*?pr_merge\.sh "\$N" --check[\s\S]*?\nfi\n/.test(src) && !/DRY" = 1 \]; then[\s\S]*?\nfi\n/.exec(src)[0].match(/pr_state\.sh|git push|sync_pr|pr_merge\.sh "\$N";/));
T('「将合并」首行在转 Ready 之前、在 --dry 分支之后', hdr > dry && hdr < at(/pr_state\.sh "\$N" ready/), { dry, hdr, ready });
// 11-29：落后 main 时先问 merge_drift.sh，能放宽就不合 main（8 天数据里约 36 轮浏览器测试是这样白跑的）。临时仓库里真跑，其余脚本用假的
const env0 = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && k !== 'CLAUDE_CODE_REMOTE' && k !== 'NBQ_LOCAL_VIA_CI'));   // 提交钩子里带的 GIT_* 会让临时仓库的 git 写进本仓库
function behind(mainFile, other) {   // main 比分支 feat 多一个改 mainFile 的提交；会话停在 feat 上。返回是否推了合并提交、是否走到真合并
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'land_repo_')), w = path.join(d, 'w'), log = path.join(d, 'log'), fake = path.join(d, 'bin');
  const env = { ...env0, PATH: fake + ':' + env0.PATH, LOG: log, NBQ_REPO: 'o/r', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const git = (...a) => { const r = spawnSync('git', a, { cwd: w, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t, mode) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t, mode ? { mode } : undefined) };
  const lines = (first, last) => [first, 2, 3, 4, 5, 6, 7, 8, 9, last].join('\n') + '\n';
  fs.mkdirSync(fake); fs.mkdirSync(w); spawnSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(d, 'o.git')], { env });
  fs.writeFileSync(path.join(fake, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', path.join(d, 'o.git'));
  for (const f of ['tools/land_pr.sh', 'tools/merge_drift.sh', 'tools/lib/repo.mjs']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8'));
  put('tools/pr_merge.sh', `echo "pr_merge $* @$(git symbolic-ref -q --short HEAD || echo 游离)" >> "$LOG"
[ -z "$OTHER" ] || { (cd "$OTHER" && OTHER= bash tools/land_pr.sh 9 --dry >/dev/null 2>&1); echo "inner rc=$?" >> "$LOG"; }
echo "✅ ok"\n`);
  for (const f of ['ci_wait', 'pr_say', 'pr_state']) put(`tools/${f}.sh`, 'true\n');
  put('src/a.txt', lines(1, 10)); put('src/b.txt', 'b\n'); put('.github/workflows/tests.yml', 'x\n');
  git('add', '-A'); git('commit', '-qm', 'base'); git('push', '-q', 'origin', 'main');
  git('checkout', '-q', '-b', 'feat'); put('src/a.txt', lines('feat', 10)); git('commit', '-qam', 'feat'); git('push', '-q', 'origin', 'feat');
  const sha = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main'); put(mainFile, mainFile === 'src/a.txt' ? lines(1, 'main') : 'main\n'); git('add', '-A'); git('commit', '-qm', 'main moved'); git('push', '-q', 'origin', 'main'); git('checkout', '-q', 'feat');
  fs.writeFileSync(path.join(fake, 'gh'), `#!/bin/sh\ncase "$*" in *files*) echo src/a.txt;; *) echo "open false false feat ${sha}";; esac\n`, { mode: 0o755 });
  if (other) {   // 第二个 worktree（别的分支）：外层 --dry 停在 pr_merge --check 里时，让它也跑一遍 --dry
    const w2 = path.join(d, 'w2'); git('worktree', 'add', '-q', '-b', 'other', w2, 'feat');
    const r = spawnSync('bash', ['tools/land_pr.sh', '9', '--dry'], { cwd: w, env: { ...env, OTHER: w2 }, encoding: 'utf8' });
    const g2 = (...a) => spawnSync('git', a, { cwd: w2, env, encoding: 'utf8' }).stdout.trim();
    const o = { status: r.status, calls: fs.readFileSync(log, 'utf8'), out: r.stdout + r.stderr, here: [git('rev-parse', '--abbrev-ref', 'HEAD'), git('status', '--porcelain')], there: [g2('rev-parse', '--abbrev-ref', 'HEAD'), g2('status', '--porcelain')], branches: git('for-each-ref', '--format=%(refname:short)', 'refs/heads') };
    fs.rmSync(d, { recursive: true, force: true }); return o;
  }
  const r = spawnSync('bash', ['tools/land_pr.sh', '9'], { cwd: w, env, encoding: 'utf8' });
  const head = git('ls-remote', 'origin', 'refs/heads/feat').split('\t')[0], local = git('rev-parse', 'feat'), dirty = git('status', '--porcelain'), calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const o = { status: r.status, synced: head !== sha, merged: /^pr_merge 9 @/m.test(calls), out: r.stdout + r.stderr, branch: git('rev-parse', '--abbrev-ref', 'HEAD'), local, head, dirty };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
for (const [name, file] of [['main 改了别的文件', 'src/b.txt'], ['main 只多文档', 'notes.md']]) { const r = behind(file); T(`${name} → 不合 main、不推分支，直接合并`, r.status === 0 && !r.synced && r.merged && /不合 main/.test(r.out) && r.branch === 'feat', r) }
for (const [name, file] of [['main 和 PR 同改一个文件', 'src/a.txt'], ['main 改了 CI 工作流', '.github/workflows/tests.yml']]) { const r = behind(file); T(`${name} → 照旧合 main 并推，再合并`, r.status === 0 && r.synced && r.merged && r.branch === 'feat', r); T(`${name} → 停在 PR 分支上时本地分支快进到推上去的提交、工作区干净`, r.local === r.head && r.dirty === '', r) }
const x = behind('src/b.txt', true);
T('两个 worktree 交错跑 --dry：两边都在游离 HEAD 上检查并通过', x.status === 0 && /inner rc=0/.test(x.calls) && (x.calls.match(/^pr_merge 9 --check @游离$/gm) || []).length === 2, x);
T('交错跑完：两边回到各自分支、工作区干净、没有多出本地分支', x.here.join() === 'feat,' && x.there.join() === 'other,' && x.branches === 'feat\nmain\nother', x);
// 12-06：草稿 PR 缺测试戳（pr_state ready 退出 5）→ 自动补跑一次；任何一步不成立都停在草稿
function draft({ stamped = false, testExit = 0, writes = true, on = 'feat', extra = false, readyExit = 5, ci = '', pending = 0, cloud = '', via = '', listN = 0, smokeN = 0, smoke = '' } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'land_draft_')), w = path.join(d, 'w'), log = path.join(d, 'log'), fake = path.join(d, 'bin');
  const env = { ...env0, PATH: fake + ':' + env0.PATH, LOG: log, NBQ_REPO: 'o/r', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  delete env.NBQ_UNTESTED; delete env.NBQ_LAND_JOBS; env.LISTN = String(listN); env.SMOKEN = String(smokeN); delete env.NBQ_SMOKE; if (smoke) env.NBQ_SMOKE = smoke; if (cloud) env.CLAUDE_CODE_REMOTE = cloud; if (via) env.NBQ_LOCAL_VIA_CI = via; if (ci) env.CI = ci; else delete env.CI;
  const git = (...a) => { const r = spawnSync('git', a, { cwd: w, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
  fs.mkdirSync(fake); fs.mkdirSync(w); spawnSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(d, 'o.git')], { env });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', path.join(d, 'o.git'));
  for (const f of ['tools/land_pr.sh', 'tools/merge_drift.sh', 'tools/lib/repo.mjs']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8'));
  put('tools/pr_merge.sh', `echo "pr_merge $*" >> "$LOG"\n[ "$(grep -c -- '--check$' "$LOG")" -gt ${pending} ] || { echo "❌ tests：in_progress"; exit 1; }\necho "✅ ok"\n`);
  put('tools/pr_say.sh', 'true\n'); put('tools/ci_wait.sh', 'echo "ci_wait $*" >> "$LOG"\ncase "$*" in *--local*) git rev-parse HEAD^{tree} > .git/nbq_changed_ok;; esac\n');   // 假云端代跑：--local 绿了 = 盖上戳
  put('tools/pr_state.sh', `echo "ready untested=\${NBQ_UNTESTED:-}" >> "$LOG"\n[ "$(cat .git/nbq_changed_ok 2>/dev/null)" = "$(git rev-parse HEAD^{tree})" ] || exit ${readyExit}\n`);
  put('tests/run_all.mjs', `import fs from 'fs'; import { execSync } from 'child_process';\nfs.appendFileSync(process.env.LOG, 'run_all ' + process.argv.slice(2).join(' ') + '\\n');\nif (process.argv.includes('--list') && +process.env.LISTN) console.log('frontend/x\\n'.repeat(process.argv.includes('--smoke') ? +process.env.SMOKEN : +process.env.LISTN).trim());\n${writes ? "fs.writeFileSync('.git/nbq_changed_ok', execSync('git rev-parse HEAD^{tree}'));" : ''}\nprocess.exit(${testExit});\n`);
  git('add', '-A'); git('commit', '-qm', 'base'); git('push', '-q', 'origin', 'main');
  git('checkout', '-q', '-b', 'feat'); put('src/a.txt', 'a\n'); git('add', '-A'); git('commit', '-qm', 'feat'); git('push', '-q', 'origin', 'feat');
  const sha = git('rev-parse', 'HEAD');
  if (stamped) fs.writeFileSync(path.join(w, '.git/nbq_changed_ok'), git('rev-parse', 'HEAD^{tree}'));
  if (extra) { put('src/b.txt', 'b\n'); git('add', '-A'); git('commit', '-qm', 'unpushed') }
  if (on !== 'feat') git('checkout', '-q', on);
  fs.writeFileSync(path.join(fake, 'gh'), `#!/bin/sh\ncase "$*" in *files*) echo src/a.txt;; *) echo "open false true feat ${sha}";; esac\n`, { mode: 0o755 });
  const r = spawnSync('bash', ['tools/land_pr.sh', '9'], { cwd: w, env, encoding: 'utf8' });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const o = { status: r.status, cloudRuns: (calls.match(/^ci_wait --local 9( --smoke)?$/mg) || []).length, smokeCloud: (calls.match(/^ci_wait --local 9 --smoke$/mg) || []).length, runs: (calls.match(/^run_all --changed=origin\/main( --jobs=\d+)?$/mg) || []).length, args: (calls.match(/^run_all (?!.*--list)(.*)$/m) || [])[1], readies: (calls.match(/^ready /mg) || []).length, untested: /untested=./.test(calls), merged: /^pr_merge 9$/m.test(calls), out: r.stdout + r.stderr };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
{ const r = draft(); T('缺戳 → 补跑一次、重试转 Ready、合并', r.status === 0 && r.runs === 1 && r.readies === 2 && r.merged && !r.untested, r) }
// 12-09（#1155）：本机补测限 2 路并发（Mac 上默认 4 路超时）；CI 上不带 --jobs，行为不变
{ const r = draft(); T('本机（无 CI 变量）补测带 --jobs=2', r.args === '--changed=origin/main --jobs=2', r) }
{ const r = draft({ ci: 'true' }); T('CI 上补测不带 --jobs（行为不变）', r.status === 0 && r.args === '--changed=origin/main', r) }
{ const r = draft({ stamped: true }); T('已有戳 → 不重跑', r.status === 0 && r.runs === 0 && r.merged, r) }
for (const code of [1, 2]) { const r = draft({ testExit: code }); T(`补测退出 ${code}（即使留了戳）→ 不转 Ready、不合并、不设 NBQ_UNTESTED`, r.status === 1 && r.readies === 1 && !r.merged && !r.untested && /补测没过/.test(r.out), r) }
{ const r = draft({ writes: false }); T('跑绿但没盖上戳（工作区脏等）→ 停', r.status === 1 && r.runs === 1 && !r.merged, r) }
{ const r = draft({ on: 'main' }); T('不在 PR 分支 → 不跑测试', r.status === 1 && r.runs === 0 && !r.merged && /不是 PR 分支/.test(r.out), r) }
{ const r = draft({ extra: true }); T('本地 HEAD ≠ PR 头 → 不跑测试', r.status === 1 && r.runs === 0 && !r.merged && /不是 PR 头/.test(r.out), r) }
{ const r = draft({ readyExit: 4 }); T('别的原因没过（描述核对退出 4）→ 不补测', r.status === 1 && r.runs === 0 && !r.merged, r) }
// 12-18（#1572 A+B）：云会话默认云端代跑、不在沙箱串行补跑；NBQ_LOCAL_VIA_CI=0 回退；开跑前预告项数和时长
{ const r = draft({ cloud: 'true' }); T('云会话缺戳 → 默认云端代跑（ci_wait --local）、不本地补跑、再转 Ready 并合并', r.status === 0 && r.cloudRuns === 1 && r.runs === 0 && r.readies === 2 && r.merged && !r.untested, r) }
{ const r = draft({ cloud: 'true', via: '0' }); T('云会话 NBQ_LOCAL_VIA_CI=0 → 回到本地补跑', r.status === 0 && r.cloudRuns === 0 && r.runs === 1 && r.merged, r) }
{ const r = draft({ via: '1' }); T('非云会话 NBQ_LOCAL_VIA_CI=1 → 云端代跑（原行为）', r.status === 0 && r.cloudRuns === 1 && r.runs === 0, r) }
{ const r = draft(); T('非云会话缺戳 → 仍本地补跑（原行为）', r.status === 0 && r.cloudRuns === 0 && r.runs === 1, r) }
{ const r = draft({ cloud: 'true' }); T('补跑前先预告项数和估时（先打预告、后云端代跑）', /预告：补跑选了 \d+ 项，本机约 \d+ 分钟/.test(r.out) && r.out.indexOf('预告') < r.out.indexOf('云端代跑'), r) }
{ const r = draft({ extra: true }); T('本地不在 PR 头 → 预告说数不了项数，不崩', /预告：本地不在 PR 头/.test(r.out) || /不是 PR 头/.test(r.out), r) }
// 12-18（#1572 C，ADR 0032）：公共层兜底命中（冒烟集明显更少）→ 转 Ready 只补冒烟；NBQ_SMOKE=0 / 冒烟不比全量少 → 仍补全量
{ const r = draft({ cloud: 'true', listN: 100, smokeN: 10 }); T('云会话 + 冒烟更少：云端代跑带 --smoke，并说明全量交 CI', r.status === 0 && r.smokeCloud === 1 && r.merged && /只补冒烟集 10 项/.test(r.out), r) }
{ const r = draft({ listN: 100, smokeN: 10 }); T('本机补跑 + 冒烟更少：run_all 带 --smoke（不带 --smoke 的全量不跑）', r.status === 0 && r.args === '--changed=origin/main --smoke --jobs=2' && r.merged, r) }
{ const r = draft({ cloud: 'true', listN: 100, smokeN: 10, smoke: '0' }); T('NBQ_SMOKE=0 → 仍补全量（云端代跑不带 --smoke）', r.status === 0 && r.cloudRuns === 1 && r.smokeCloud === 0 && !/只补冒烟/.test(r.out), r) }
{ const r = draft({ listN: 100, smokeN: 100 }); T('冒烟集不比全量少（没命中公共层兜底）→ 补全量', r.status === 0 && r.args === '--changed=origin/main --jobs=2' && !/只补冒烟/.test(r.out), r) }
{ const r = draft({ listN: 100, smokeN: 0 }); T('冒烟选出 0 项 → 不当冒烟用，补全量', r.status === 0 && r.args === '--changed=origin/main --jobs=2', r) }
// 12-17：tests.yml 一轮 23–25 分钟，原来总共只等约 23 分钟（420 + 8×120），CI 没跑完就退出
{ const first = +(src.match(/ci_wait\.sh "\$N" --timeout=(\d+)/) || [])[1], each = +(src.match(/ci_wait\.sh "\$N" --timeout=(\d+) >\/dev\/null/) || [])[1], max = +(src.match(/^MAX_WAITS=(\d+)/m) || [])[1];
  T('等 CI 的总时长 ≥ 40 分钟', first + max * each >= 2400, { first, each, max }) }
{ const r = draft({ stamped: true, pending: 15 }); T('CI 到第 16 次检查才跑完 → 仍然等到并合并', r.status === 0 && r.merged, r) }
// 12-18（ADR 0012 补充 10，所有者授权正式库迁移自动执行）：只差「正式库还没跑」→ land_pr 自己触发 target=production、等运行和 db-parity，再合并；
//   别的检查还红 → 不碰正式库；自动执行失败 → @ 所有者、退出 2、不合并
function mig({ other = '', runc = 'completed success', existing = '' } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'land_mig_')), w = path.join(d, 'w'), log = path.join(d, 'log'), fake = path.join(d, 'bin');
  const env = { ...env0, PATH: fake + ':' + env0.PATH, LOG: log, NBQ_REPO: 'o/r', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const git = (...a) => { const r = spawnSync('git', a, { cwd: w, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
  fs.mkdirSync(fake); fs.mkdirSync(w); spawnSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(d, 'o.git')], { env });
  fs.writeFileSync(path.join(fake, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', path.join(d, 'o.git'));
  for (const f of ['tools/land_pr.sh', 'tools/merge_drift.sh', 'tools/lib/repo.mjs']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8'));
  put('tools/pr_merge.sh', `echo "pr_merge $*" >> "$LOG"\nif [ "$1 $2" = "9 --check" ] && ! grep -qE '^(dispatch|ran)' "$LOG"; then echo "❌ 改了数据库：需要在库结构最后一次改动（2026-12-18）之后跑 db-parity 并通过（先在正式库跑迁移）。现在：没有"; ${other ? `echo "❌ ${other}";` : ''} exit 1; fi\necho "✅ ok"\n`);
  put('tools/pr_say.sh', 'echo "say $*" >> "$LOG"\n'); put('tools/ci_wait.sh', 'true\n');
  git('add', '-A'); git('commit', '-qm', 'base'); git('push', '-q', 'origin', 'main');
  git('checkout', '-q', '-b', 'feat'); put('server/migrations/20261218_x.sql', 'select 1;\n'); git('add', '-A'); git('commit', '-qm', 'feat'); git('push', '-q', 'origin', 'feat');
  const sha = git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(fake, 'gh'), `#!/bin/sh\ncase "$*" in *dispatches*) echo "dispatch $*" >> "$LOG";; *'status!='*) echo "${existing}";; *files*) echo server/migrations/20261218_x.sql;; *staging-migrate.yml/runs*) echo 777;; *runs/777*) echo ran >> "$LOG"; echo "${runc}";; *db-parity.yml/runs*) echo "completed success";; *) echo "open false false feat ${sha}";; esac\n`, { mode: 0o755 });
  const r = spawnSync('bash', ['tools/land_pr.sh', '9'], { cwd: w, env, encoding: 'utf8', timeout: 60e3 });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const o = { status: r.status, dispatch: (calls.match(/^dispatch .*$/m) || [''])[0], merged: /^pr_merge 9$/m.test(calls), say: (calls.match(/^say .*$/m) || [''])[0], says: calls.match(/^say .*$/mg) || [], out: r.stdout + r.stderr };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
{ const r = mig(); T('只差正式库迁移 → 自动触发 target=production（带分支名和提交号）、等完再合并，不 @ 所有者', r.status === 0 && r.merged && /inputs\[target\]=production/.test(r.dispatch) && /inputs\[ref\]=feat/.test(r.dispatch) && /inputs\[sha\]=[0-9a-f]{7}\b/.test(r.dispatch) && !/需要你操作|@SMG562/.test(r.say), r) }
{ const r = mig({ other: 'tests：completed failure' }); T('别的检查还红 → 不碰正式库、不合并', r.status !== 0 && !r.dispatch && !r.merged, r) }
{ const r = mig({ runc: 'completed failure' }); T('正式库自动迁移失败 → @ 所有者、退出 2、不合并', r.status === 2 && !r.merged && /需要你操作/.test(r.say) && /@SMG562/.test(r.say) && /runs\/777/.test(r.say), r) }
// 12-22 起撤不回的迁移自动备份、不等人批；万一环境还设着审批人，运行会停在 waiting → 只 @ 一次、退出 2、不合并；再跑 land_pr 接着等同一个运行，不再触发第二个
{ const r = mig({ runc: 'waiting ' }); T('运行停在环境审批（12-22 起不该出现）→ @ 所有者一次（带运行链接和去掉审批人的步骤）、退出 2、不合并', r.status === 2 && !r.merged && r.says.filter(x => /需要你操作/.test(x)).length === 1 && /取消 Required reviewers/.test(r.say) && /@SMG562/.test(r.say) && /runs\/777/.test(r.say) && /停在环境审批/.test(r.out), r) }
{ const r = mig({ existing: '777' }); T('同一提交已有没跑完的运行 → 接着等它、不再触发，完成后合并', r.status === 0 && r.merged && !r.dispatch, r) }
fs.rmSync(bin, { recursive: true, force: true });
console.log(`\nland_pr: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
