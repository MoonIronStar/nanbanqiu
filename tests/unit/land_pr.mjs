// land_pr.sh 旗标与「只检查不合并」（11-24 逃逸：land_pr.sh <N> --check 旗标被忽略、全绿就真合并了）
// 11-30（#909）：不再用各 worktree 共用的 landing 分支——两个 worktree 交错跑 --dry 互不影响。
// 覆盖（11-29 起含「落后 main 先判放宽」）：未知旗标 / 缺 PR 号 / 多个 PR 号 → 退出 2 · --dry 与 --check 同义被认 · 已合并的 PR 照旧「无事可做」· 脚本结构：--dry 分支在任何会改东西的命令之前，「将合并」首行在转 Ready / 推 / 合并之前
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn } from 'child_process';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'), SH = path.join(ROOT, 'tools/land_pr.sh');
// 12-22：场景互相独立 → 并行跑（原来串行约 2 分钟，超过提交前检查的 60 秒）；仓库底稿每种只建一次，各场景拷贝
const sh = (cmd, args, o = {}) => new Promise(res => { const p = spawn(cmd, args, o); let stdout = '', stderr = ''; p.stdout.setEncoding('utf8').on('data', d => stdout += d); p.stderr.setEncoding('utf8').on('data', d => stderr += d); p.on('close', status => res({ status, stdout, stderr })) });
const Q = [], later = (run, check) => Q.push({ run, check });
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'land_pr_'));
fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho "closed true false some-branch abc1234"\n', { mode: 0o755 });   // 假 gh：永远是「已合并」的 PR，不碰网络
const run = (...a) => sh('bash', [SH, ...a], { env: { ...process.env, PATH: bin + ':' + process.env.PATH } });
const [r1, r2, r3, r4] = await Promise.all([run('9', '--bogus'), run(), run('9', '10'), run('--bogus')]);
T('未知旗标 → 退出 2 并说明', r1.status === 2 && /不认识的旗标/.test(r1.stdout), r1.stdout);
T('只有旗标没有 PR 号 → 退出 2', r4.status === 2);
T('没给 PR 号 → 退出 2 并给用法', r2.status === 2 && /用法/.test(r2.stdout), r2.stdout);
T('两个 PR 号 → 退出 2', r3.status === 2 && /多余参数/.test(r3.stdout), r3.stdout);
for (const f of ['--dry', '--check']) { const r = await run('9', f); T(`${f} 被认（已合并的 PR → 退出 0，无事可做）`, r.status === 0 && /已合并/.test(r.stdout), r.stdout + r.stderr) }
T('旗标可放在 PR 号前', (await run('--dry', '9')).status === 0);
{ const r = await run('9', '--stack', '--dry'); T('12-25 --stack 被认：--dry 只列链、只检查底层（已合并 → 退出 0）', r.status === 0 && /合并列车/.test(r.stdout) && /已合并/.test(r.stdout), r.stdout + r.stderr); }
const src = fs.readFileSync(SH, 'utf8'), at = re => src.search(re);
const dry = at(/if \[ "\$DRY" = 1 \]/), hdr = at(/将合并 #\$N/), ready = at(/pr_state\.sh "\$N" ready/), push = at(/else sync_pr; fi/), merge = at(/bash tools\/pr_merge\.sh "\$N"; rc/);
T('--dry 分支在转 Ready / 推 / 合并之前', dry > 0 && dry < ready && dry < push && dry < merge, { dry, ready, push, merge });
T('--dry 分支里只跑 pr_merge --check，不合并', /DRY" = 1 \]; then[\s\S]*?pr_merge\.sh "\$N" --check[\s\S]*?\nfi\n/.test(src) && !/DRY" = 1 \]; then[\s\S]*?\nfi\n/.exec(src)[0].match(/pr_state\.sh|git push|sync_pr|pr_merge\.sh "\$N";/));
T('「将合并」首行在转 Ready 之前、在 --dry 分支之后', hdr > dry && hdr < at(/pr_state\.sh "\$N" ready/), { dry, hdr, ready });
// 11-29：落后 main 时先问 merge_drift.sh，能放宽就不合 main（8 天数据里约 36 轮浏览器测试是这样白跑的）。临时仓库里真跑，其余脚本用假的
const env0 = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && k !== 'CLAUDE_CODE_REMOTE' && k !== 'NBQ_LOCAL_VIA_CI'));   // 提交钩子里带的 GIT_* 会让临时仓库的 git 写进本仓库
const GITENV = { NBQ_REPO: 'o/r', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
function sandbox(d) {   // d/o.git = 远端，d/w = 工作副本，d/bin = 假命令
  const w = path.join(d, 'w'), log = path.join(d, 'log'), fake = path.join(d, 'bin');
  const env = { ...env0, ...GITENV, PATH: fake + ':' + env0.PATH, LOG: log };
  const git = async (...a) => { const r = await sh('git', a, { cwd: w, env }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t, mode) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t, mode ? { mode } : undefined) };
  return { d, w, log, fake, env, git, put };
}
const SEEDS = {}, lines = (first, last) => [first, 2, 3, 4, 5, 6, 7, 8, 9, last].join('\n') + '\n';
async function build(prefix, stubs, feat) {   // main 一个提交 + feat 一个提交，都已推
  const s = sandbox(fs.mkdtempSync(path.join(os.tmpdir(), prefix + 'seed_')));
  fs.mkdirSync(s.fake); fs.mkdirSync(s.w); await sh('git', ['init', '-q', '--bare', '--template=', '-b', 'main', path.join(s.d, 'o.git')], { env: s.env });
  fs.writeFileSync(path.join(s.fake, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  await s.git('init', '-q', '--template=', '-b', 'main'); await s.git('remote', 'add', 'origin', path.join(s.d, 'o.git'));
  for (const f of ['tools/land_pr.sh', 'tools/merge_drift.sh', 'tools/lib/repo.mjs', 'tools/lib/gh_read.sh']) s.put(f, fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^BOT_LIVE=1\b/m, 'BOT_LIVE=0'));
  for (const [f, t] of Object.entries(stubs)) s.put(f, t);
  await s.git('add', '-A'); await s.git('commit', '-qm', 'base'); await s.git('push', '-q', 'origin', 'main');
  await s.git('checkout', '-q', '-b', 'feat'); s.put(...feat); await s.git('add', '-A'); await s.git('commit', '-qm', 'feat'); await s.git('push', '-q', 'origin', 'feat');
  return { d: s.d, sha: await s.git('rev-parse', 'HEAD') };
}
async function copy(prefix, stubs, feat) {
  const seed = await (SEEDS[prefix] ||= build(prefix, stubs, feat));
  const s = sandbox(fs.mkdtempSync(path.join(os.tmpdir(), prefix))), cfg = path.join(s.w, '.git/config');
  fs.cpSync(seed.d, s.d, { recursive: true }); fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replaceAll(seed.d, s.d));
  return { ...s, sha: seed.sha };
}
async function behind(mainFile, other) {
  const { d, w, log, fake, env, git, put, sha } = await copy('land_repo_', {
    'tools/pr_merge.sh': `echo "pr_merge $* @$(git symbolic-ref -q --short HEAD || echo 游离)" >> "$LOG"
[ -z "$OTHER" ] || { (cd "$OTHER" && OTHER= bash tools/land_pr.sh 9 --dry >/dev/null 2>&1); echo "inner rc=$?" >> "$LOG"; }
echo "✅ ok"\n`, 'tools/ci_wait.sh': 'true\n', 'tools/pr_say.sh': 'true\n', 'tools/pr_state.sh': 'true\n',
    'src/a.txt': lines(1, 10), 'src/b.txt': 'b\n', '.github/workflows/tests.yml': 'x\n' }, ['src/a.txt', lines('feat', 10)]);
  await git('checkout', '-q', 'main'); put(mainFile, mainFile === 'src/a.txt' ? lines(1, 'main') : 'main\n'); await git('add', '-A'); await git('commit', '-qm', 'main moved'); await git('push', '-q', 'origin', 'main'); await git('checkout', '-q', 'feat');
  fs.writeFileSync(path.join(fake, 'gh'), `#!/bin/sh\ncase "$*" in *files*) echo src/a.txt;; *) echo "open false false feat ${sha}";; esac\n`, { mode: 0o755 });
  if (other) {   // 第二个 worktree（别的分支）：外层 --dry 停在 pr_merge --check 里时，让它也跑一遍 --dry
    const w2 = path.join(d, 'w2'); await git('worktree', 'add', '-q', '-b', 'other', w2, 'feat');
    const r = await sh('bash', ['tools/land_pr.sh', '9', '--dry'], { cwd: w, env: { ...env, OTHER: w2 } });
    const g2 = async (...a) => (await sh('git', a, { cwd: w2, env })).stdout.trim();
    const o = { status: r.status, calls: fs.readFileSync(log, 'utf8'), out: r.stdout + r.stderr, here: [await git('rev-parse', '--abbrev-ref', 'HEAD'), await git('status', '--porcelain')], there: [await g2('rev-parse', '--abbrev-ref', 'HEAD'), await g2('status', '--porcelain')], branches: await git('for-each-ref', '--format=%(refname:short)', 'refs/heads') };
    fs.rmSync(d, { recursive: true, force: true }); return o;
  }
  const r = await sh('bash', ['tools/land_pr.sh', '9'], { cwd: w, env });
  const head = (await git('ls-remote', 'origin', 'refs/heads/feat')).split('\t')[0], local = await git('rev-parse', 'feat'), dirty = await git('status', '--porcelain'), calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const o = { status: r.status, synced: head !== sha, merged: /^pr_merge 9 @/m.test(calls), out: r.stdout + r.stderr, branch: await git('rev-parse', '--abbrev-ref', 'HEAD'), local, head, dirty };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
for (const [name, file] of [['main 改了别的文件', 'src/b.txt'], ['main 只多文档', 'notes.md']]) later(() => behind(file), r => T(`${name} → 不合 main、不推分支，直接合并`, r.status === 0 && !r.synced && r.merged && /不合 main/.test(r.out) && r.branch === 'feat', r));
for (const [name, file] of [['main 和 PR 同改一个文件', 'src/a.txt'], ['main 改了 CI 工作流', '.github/workflows/tests.yml']]) later(() => behind(file), r => { T(`${name} → 照旧合 main 并推，再合并`, r.status === 0 && r.synced && r.merged && r.branch === 'feat', r); T(`${name} → 停在 PR 分支上时本地分支快进到推上去的提交、工作区干净`, r.local === r.head && r.dirty === '', r) });
later(() => behind('src/b.txt', true), x => {
  T('两个 worktree 交错跑 --dry：两边都在游离 HEAD 上检查并通过', x.status === 0 && /inner rc=0/.test(x.calls) && (x.calls.match(/^pr_merge 9 --check @游离$/gm) || []).length === 2, x);
  T('交错跑完：两边回到各自分支、工作区干净、没有多出本地分支', x.here.join() === 'feat,' && x.there.join() === 'other,' && x.branches === 'feat\nmain\nother', x);
});
// 复盘 A4：停下时打印相关待办
async function stopped(red) {
  const c = await copy('land_hint_', { 'tools/pr_merge.sh': 'printf "%s\\n" "$RED"\n', 'tools/ci_wait.sh': 'true\n', 'tools/pr_say.sh': 'true\n', 'tools/pr_state.sh': 'true\n',
    'tools/lib/owner_todo.mjs': "console.log('  ⏳ stub-todo：卡在环境审批 ' + process.argv.slice(2).join(' '))\n" }, ['src/a.txt', 'x\n']);
  fs.writeFileSync(path.join(c.fake, 'gh'), `#!/bin/sh\ncase "$*" in *files*) echo src/a.txt;; *) echo "open false false feat ${c.sha}";; esac\n`, { mode: 0o755 });
  const r = await sh('bash', ['tools/land_pr.sh', '9'], { cwd: c.w, env: { ...c.env, RED: red } });
  const fl = path.join(c.w, '.git/nbq_land_fail.log'), failLog = fs.existsSync(fl) ? fs.readFileSync(fl, 'utf8') : '';
  fs.rmSync(c.d, { recursive: true, force: true }); return { status: r.status, out: r.stdout + r.stderr, failLog };
}
for (const [name, red, code] of [['CI 红', '❌ tests：completed failure', 1], ['红线 / 要复核', '❌ 需要独立复核', 2]])
  later(() => stopped(red), r => T(`停下（${name}）→ 打印相关待办，退出码 ${code}`, r.status === code && /相关的未完成待办[\s\S]*stub-todo/.test(r.out) && /--brief --grep/.test(r.out), r));
// 台账 R047：失败留一行记录，成功不记
later(() => stopped('❌ tests：completed failure'), r => T('停下 → 本机记一行 PR 号、退出码、阶段', /^\S+ pr=9 rc=1 阶段=合并检查\n$/.test(r.failLog), r));
T('land_pr 不用 EXIT trap（bash 3.2 会吞掉 set -u 报错的退出码）', !/^\s*trap .*EXIT/m.test(fs.readFileSync(path.join(ROOT, 'tools/land_pr.sh'), 'utf8')));
later(() => stopped('✅ ok'), r => T('正常合并 → 不记失败', r.failLog === '', r));
later(() => stopped('✅ ok'), r => T('正常合并 → 不打印待办', r.status === 0 && !/stub-todo/.test(r.out), r));
// 12-06：草稿 PR 缺测试戳（pr_state ready 退出 5）→ 自动补跑一次；任何一步不成立都停在草稿
async function draft({ stamped = false, testExit = 0, writes = true, on = 'feat', extra = false, readyExit = 5, ci = '', pending = 0, cloud = '', via = '', listN = 0, smokeN = 0, smoke = '', listU = false, moved = false } = {}) {
  const { d, w, log, fake, env, git, put, sha } = await copy('land_draft_', {
    'tools/pr_merge.sh': `echo "pr_merge $*" >> "$LOG"\n[ "$(grep -c -- '--check$' "$LOG")" -gt "$PENDING" ] || { echo "❌ tests：in_progress"; exit 1; }\necho "✅ ok"\n`,
    'tools/pr_say.sh': 'true\n', 'tools/ci_wait.sh': 'echo "ci_wait $*" >> "$LOG"\ncase "$*" in *--local*) git rev-parse HEAD^{tree} > .git/nbq_changed_ok;; esac\n',   // 假云端代跑：--local 绿了 = 盖上戳
    'tools/pr_state.sh': `echo "ready untested=\${NBQ_UNTESTED:-}" >> "$LOG"\n[ "$(cat .git/nbq_changed_ok 2>/dev/null)" = "$(git rev-parse HEAD^{tree})" ] || exit "$READY_EXIT"\n`,
    'tests/run_all.mjs': `import fs from 'fs'; import { execSync } from 'child_process';\nfs.appendFileSync(process.env.LOG, 'run_all ' + process.argv.slice(2).join(' ') + '\\n');\nif (process.argv.includes('--list') && +process.env.LISTN) console.log((process.env.LISTU ? 'unit/x\\n' : 'frontend/x\\n').repeat(process.argv.includes('--smoke') ? +process.env.SMOKEN : +process.env.LISTN).trim());\nif (!process.argv.includes('--list') && (process.env.NBQ_GH_FAIL || process.env['BASH_FUNC_gh%%'])) fs.appendFileSync(process.env.LOG, 'leak\\n');\nif (process.env.WRITES) fs.writeFileSync('.git/nbq_changed_ok', execSync('git rev-parse HEAD^{tree}'));\nprocess.exit(+process.env.TEXIT);\n` }, ['src/a.txt', 'a\n']);
  delete env.NBQ_UNTESTED; delete env.NBQ_LAND_JOBS; delete env.NBQ_SMOKE; delete env.CI;
  if (listU) env.LISTU = '1'; Object.assign(env, { LISTN: String(listN), SMOKEN: String(smokeN), PENDING: String(pending), READY_EXIT: String(readyExit), TEXIT: String(testExit), WRITES: writes ? '1' : '' });
  if (smoke) env.NBQ_SMOKE = smoke; if (cloud) env.CLAUDE_CODE_REMOTE = cloud; if (via) env.NBQ_LOCAL_VIA_CI = via; if (ci) env.CI = ci;
  if (stamped) fs.writeFileSync(path.join(w, '.git/nbq_changed_ok'), await git('rev-parse', 'HEAD^{tree}'));
  if (extra) { put('src/b.txt', 'b\n'); await git('add', '-A'); await git('commit', '-qm', 'unpushed') }
  if (on !== 'feat') await git('checkout', '-q', on);
  if (moved) { await git('checkout', '-q', 'main'); put('src/m.txt', 'm\n'); await git('add', '-A'); await git('commit', '-qm', 'main moved'); await git('push', '-q', 'origin', 'main'); await git('checkout', '-q', 'feat') }
  fs.writeFileSync(path.join(fake, 'gh'), `#!/bin/sh\ncase "$*" in *files*) echo src/a.txt;; *) echo "open false true feat ${sha}";; esac\n`, { mode: 0o755 });
  const r = await sh('bash', ['tools/land_pr.sh', '9'], { cwd: w, env });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const o = { status: r.status, cloudRuns: (calls.match(/^ci_wait --local 9( --smoke)?$/mg) || []).length, smokeCloud: (calls.match(/^ci_wait --local 9 --smoke$/mg) || []).length, runs: (calls.match(/^run_all --changed=origin\/main( --jobs=\d+)?$/mg) || []).length, args: (calls.match(/^run_all (?!.*--list)(.*)$/m) || [])[1], leak: /^leak$/m.test(calls), readies: (calls.match(/^ready /mg) || []).length, untested: /untested=./.test(calls), merged: /^pr_merge 9$/m.test(calls), synced: (await git('ls-remote', 'origin', 'refs/heads/feat')).split('\t')[0] !== sha, out: r.stdout + r.stderr };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
later(() => draft(), r => T('缺戳 → 补跑一次、重试转 Ready、合并', r.status === 0 && r.runs === 1 && r.readies === 2 && r.merged && !r.untested, r));
later(() => draft(), r => T('补跑的测试不继承读接口失败记录（单测假仓库会污染它 → 误报退出 7）', r.runs === 1 && !r.leak, r));
later(() => draft({ moved: true }), r => T('缺戳且落后 main → 先合 main 推上去，再补测、合并', r.status === 0 && r.synced && r.runs === 1 && r.merged && r.out.indexOf('先合最新 main') >= 0 && r.out.indexOf('先合最新 main') < r.out.indexOf('补跑相关测试'), r));
later(() => draft({ moved: true, stamped: true }), r => T('已有戳 → 不提前合 main', !/先合最新 main/.test(r.out) && r.runs === 0, r));
// 12-09（#1155）：本机补测限 2 路并发（Mac 上默认 4 路超时）；CI 上不带 --jobs，行为不变
later(() => draft(), r => T('本机（无 CI 变量）补测带 --jobs=2', r.args === '--changed=origin/main --jobs=2', r));
later(() => draft({ ci: 'true' }), r => T('CI 上补测不带 --jobs（行为不变）', r.status === 0 && r.args === '--changed=origin/main', r));
later(() => draft({ stamped: true }), r => T('已有戳 → 不重跑', r.status === 0 && r.runs === 0 && r.merged, r));
for (const code of [1, 2]) later(() => draft({ testExit: code }), r => T(`补测退出 ${code}（即使留了戳）→ 不转 Ready、不合并、不设 NBQ_UNTESTED`, r.status === 1 && r.readies === 1 && !r.merged && !r.untested && /补测没过/.test(r.out), r));
later(() => draft({ writes: false }), r => T('跑绿但没盖上戳（工作区脏等）→ 停', r.status === 1 && r.runs === 1 && !r.merged, r));
later(() => draft({ on: 'main' }), r => T('不在 PR 分支 → 不跑测试', r.status === 1 && r.runs === 0 && !r.merged && /不是 PR 分支/.test(r.out), r));
later(() => draft({ extra: true }), r => T('本地 HEAD ≠ PR 头 → 不跑测试', r.status === 1 && r.runs === 0 && !r.merged && /不是 PR 头/.test(r.out), r));
later(() => draft({ readyExit: 4 }), r => T('别的原因没过（描述核对退出 4）→ 不补测', r.status === 1 && r.runs === 0 && !r.merged, r));
// 12-18（#1572 A+B）：云会话默认云端代跑、不在沙箱串行补跑；NBQ_LOCAL_VIA_CI=0 回退；开跑前预告项数和时长
later(() => draft({ cloud: 'true' }), r => T('云会话缺戳 → 默认云端代跑（ci_wait --local）、不本地补跑、再转 Ready 并合并', r.status === 0 && r.cloudRuns === 1 && r.runs === 0 && r.readies === 2 && r.merged && !r.untested, r));
later(() => draft({ cloud: 'true', via: '0' }), r => T('云会话 NBQ_LOCAL_VIA_CI=0 → 回到本地补跑', r.status === 0 && r.cloudRuns === 0 && r.runs === 1 && r.merged, r));
later(() => draft({ via: '1' }), r => T('非云会话 NBQ_LOCAL_VIA_CI=1 → 云端代跑（原行为）', r.status === 0 && r.cloudRuns === 1 && r.runs === 0, r));
later(() => draft(), r => T('非云会话缺戳 → 仍本地补跑（原行为）', r.status === 0 && r.cloudRuns === 0 && r.runs === 1, r));
later(() => draft({ cloud: 'true' }), r => T('补跑前先预告项数和估时（先打预告、后云端代跑）', /预告：补跑选了 \d+ 项，本机约 \d+ 分钟/.test(r.out) && r.out.indexOf('预告') < r.out.indexOf('云端代跑'), r));
later(() => draft({ extra: true }), r => T('本地不在 PR 头 → 预告说数不了项数，不崩', /预告：本地不在 PR 头/.test(r.out) || /不是 PR 头/.test(r.out), r));
// 12-18（#1572 C，ADR 0032）：公共层兜底命中（冒烟集明显更少）→ 转 Ready 只补冒烟；NBQ_SMOKE=0 / 冒烟不比全量少 → 仍补全量
later(() => draft({ cloud: 'true', listN: 50, listU: true }), r => T('12-25 云会话 + 选到的都不要浏览器 → 本机补跑，不去云端代跑', r.status === 0 && r.cloudRuns === 0 && r.runs === 1 && /都不要浏览器/.test(r.out) && r.merged, r));
later(() => draft({ cloud: 'true', listN: 50, listU: true, via: '1' }), r => T('12-25 选到的都不要浏览器但 NBQ_LOCAL_VIA_CI=1 → 仍云端代跑', r.status === 0 && r.cloudRuns === 1 && r.runs === 0, r));
later(() => draft({ cloud: 'true', listN: 500, listU: true }), r => T('12-25 不要浏览器但超过 400 项 → 照旧云端代跑', r.status === 0 && r.cloudRuns === 1 && r.runs === 0, r));
later(() => draft({ cloud: 'true', listN: 100, smokeN: 10 }), r => T('云会话 + 冒烟更少：云端代跑带 --smoke，并说明全量交 CI', r.status === 0 && r.smokeCloud === 1 && r.merged && /只补冒烟集 10 项/.test(r.out), r));
later(() => draft({ listN: 100, smokeN: 10 }), r => T('本机补跑 + 冒烟更少：run_all 带 --smoke（不带 --smoke 的全量不跑）', r.status === 0 && r.args === '--changed=origin/main --smoke --jobs=2' && r.merged, r));
later(() => draft({ cloud: 'true', listN: 100, smokeN: 10, smoke: '0' }), r => T('NBQ_SMOKE=0 → 仍补全量（云端代跑不带 --smoke）', r.status === 0 && r.cloudRuns === 1 && r.smokeCloud === 0 && !/只补冒烟/.test(r.out), r));
later(() => draft({ listN: 100, smokeN: 100 }), r => T('冒烟集不比全量少（没命中公共层兜底）→ 补全量', r.status === 0 && r.args === '--changed=origin/main --jobs=2' && !/只补冒烟/.test(r.out), r));
later(() => draft({ listN: 100, smokeN: 0 }), r => T('冒烟选出 0 项 → 不当冒烟用，补全量', r.status === 0 && r.args === '--changed=origin/main --jobs=2', r));
// 12-17：tests.yml 一轮 23–25 分钟，原来总共只等约 23 分钟（420 + 8×120），CI 没跑完就退出
{ const first = +(src.match(/ci_wait\.sh "\$N" --timeout=(\d+)/) || [])[1], each = +(src.match(/ci_wait\.sh "\$N" --timeout=(\d+) >\/dev\/null/) || [])[1], max = +(src.match(/^MAX_WAITS=(\d+)/m) || [])[1];
  T('等 CI 的总时长 ≥ 40 分钟', first + max * each >= 2400, { first, each, max }) }
later(() => draft({ stamped: true, pending: 15 }), r => T('CI 到第 16 次检查才跑完 → 仍然等到并合并', r.status === 0 && r.merged, r));
// 12-18（ADR 0012 补充 10，所有者授权正式库迁移自动执行）：只差「正式库还没跑」→ land_pr 自己触发 target=production、等运行和 db-parity，再合并；
//   别的检查还红 → 不碰正式库；自动执行失败 → @ 所有者、退出 2、不合并
async function mig({ other = '', runc = 'completed success', existing = '', first = '', pending = [] } = {}) {
  const { d, w, log, fake, env, sha } = await copy('land_mig_', {
    'tools/pr_merge.sh': `echo "pr_merge $*" >> "$LOG"\nif [ "$1 $2" = "9 --check" ] && ! grep -qE '^(dispatch|ran)' "$LOG"; then echo "❌ 改了数据库：需要在库结构最后一次改动（2026-12-18）之后跑 db-parity 并通过（先在正式库跑迁移）。现在：没有"; [ -z "$OTHER_BAD" ] || echo "❌ $OTHER_BAD"; exit 1; fi\necho "✅ ok"\n`,
    'tools/pr_say.sh': 'echo "say $*" >> "$LOG"\n', 'tools/ci_wait.sh': 'true\n' }, ['server/migrations/20261218_x.sql', 'select 1;\n']);
  env.OTHER_BAD = other; env.PEND = JSON.stringify(pending.map(([name, n]) => ({ environment: { name }, reviewers: Array(n).fill({ type: 'User' }) })));
  env.FIRST = first;   // 第一次查运行状态回这个，之后回 runc
  fs.writeFileSync(path.join(fake, 'gh'), `#!/bin/sh\ncase "$*" in *pending_deployments*) for f in "$@"; do :; done; printf '%s' "$PEND" | jq -r "$f";; *dispatches*) echo "dispatch $*" >> "$LOG";; *'status!='*) echo "${existing}";; *files*) echo server/migrations/20261218_x.sql;; *staging-migrate.yml/runs*) echo 777;; *runs/777*) if [ -n "$FIRST" ] && ! grep -q '^ran' "$LOG"; then echo "$FIRST"; else echo "${runc}"; fi; echo ran >> "$LOG";; *db-parity.yml/runs*) echo "completed success";; *) echo "open false false feat ${sha}";; esac\n`, { mode: 0o755 });
  const r = await sh('bash', ['tools/land_pr.sh', '9'], { cwd: w, env, timeout: 90e3 });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const o = { status: r.status, dispatch: (calls.match(/^dispatch .*$/m) || [''])[0], merged: /^pr_merge 9$/m.test(calls), say: (calls.match(/^say .*$/m) || [''])[0], says: calls.match(/^say .*$/mg) || [], out: r.stdout + r.stderr };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
later(() => mig(), r => T('只差正式库迁移 → 自动触发 target=production（带分支名和提交号）、等完再合并，不 @ 所有者', r.status === 0 && r.merged && /inputs\[target\]=production/.test(r.dispatch) && /inputs\[ref\]=feat/.test(r.dispatch) && /inputs\[sha\]=[0-9a-f]{7}\b/.test(r.dispatch) && !/需要你操作|@SMG562/.test(r.say), r));
later(() => mig({ other: 'tests：completed failure' }), r => T('别的检查还红 → 不碰正式库、不合并', r.status !== 0 && !r.dispatch && !r.merged, r));
later(() => mig({ runc: 'completed failure' }), r => T('正式库自动迁移失败 → @ 所有者、退出 2、不合并', r.status === 2 && !r.merged && /需要你操作/.test(r.say) && /@SMG562/.test(r.say) && /runs\/777/.test(r.say), r));
// 12-22 起撤不回的迁移自动备份、不等人批；万一环境还设着审批人，运行会停在 waiting → 只 @ 一次、退出 2、不合并；再跑 land_pr 接着等同一个运行，不再触发第二个
later(() => mig({ runc: 'waiting ', pending: [['production-migrate', 1]] }), r => T('运行停在环境审批（12-22 起不该出现）→ @ 所有者一次（带运行链接和去掉审批人的步骤）、退出 2、不合并', r.status === 2 && !r.merged && r.says.filter(x => /需要你操作/.test(x)).length === 1 && /production-migrate → 取消 Required reviewers/.test(r.say) && /@SMG562/.test(r.say) && /runs\/777/.test(r.say) && /停在环境审批/.test(r.out), r));
// 12-22（PR 1660 误报）：瞬时 waiting（没有待审批 / 列出的环境没设审批人）→ 不 @，等运行完照常合并
for (const [name, pending] of [['pending_deployments 为空', []], ['列出的环境没有审批人', [['production-migrate', 0]]]]) later(() => mig({ first: 'waiting ', pending }), r => T(`瞬时 waiting、${name} → 不 @、完成后合并`, r.status === 0 && r.merged && !/需要你操作|@SMG562/.test(r.says.join()) && !/停在环境审批/.test(r.out), r));
later(() => mig({ existing: '777' }), r => T('同一提交已有没跑完的运行 → 接着等它、不再触发，完成后合并', r.status === 0 && r.merged && !r.dispatch, r));
// 最多 4 路同时跑；断言按登记顺序做
let next = 0; const out = [];
await Promise.all([0, 1, 2, 3].map(async () => { while (next < Q.length) { const i = next++; out[i] = await Q[i].run() } }));
Q.forEach((c, i) => c.check(out[i]));
for (const p of Object.values(SEEDS)) fs.rmSync((await p).d, { recursive: true, force: true });
fs.rmSync(bin, { recursive: true, force: true });
{ const st = src.slice(src.indexOf('if [ "$STACK" = 1 ]'), src.indexOf('echo "✅ 列车全部合并'));
  T('12-25 列车：迁移检查在任何落地之前', /server\/migrations/.test(st) && st.indexOf('server/migrations') < st.indexOf('bash tools/land_pr.sh "$n" ||'), st.slice(0, 300));
  T('12-25 列车：走到第一个迁移层前停下，只合下面的（chain 换成 keep）', /mig="\$n"; break/.test(st) && /chain="\$keep"/.test(st));
  T('12-25 列车：底层就改迁移 → 退出 1，告诉先单独落地迁移层', /\[ -n "\$mig" \] && \[ -z "\$keep" \]; then echo "❌ 底层/.test(st) && /exit 1; fi/.test(st));
  T('12-25 列车：某层没过就停（exit 1），不往上走', /bash tools\/land_pr\.sh "\$n" \|\| \{[^\n]*exit 1; \}/.test(st));
  T('12-25 列车：在 --dry 分支和真落地之前判断（列车分支在主流程之前）', src.indexOf('if [ "$STACK" = 1 ]') > 0 && src.indexOf('if [ "$STACK" = 1 ]') < src.indexOf('main() {')); }
{ // 12-25（复盘 §11.7）：选到的都不要浏览器 → 云会话也本机补跑，不去云端代跑等 20 分钟
  const pv = src.slice(src.indexOf('preview() {'), src.indexOf('supplement() {')), sp = src.slice(src.indexOf('supplement() {'), src.indexOf('supplement() {') + 900);
  T('12-25 本机补跑：按套件数要浏览器的（frontend / visual / regression）', /frontend\|visual\|regression/.test(pv));
  T('12-25 本机补跑：只在 0 个浏览器项、不超过上限、且停在 PR 分支时才开', /\[ "\$\{br:-0\}" = 0 \]/.test(pv) && /NBQ_LOCAL_MAX:-400/.test(pv) && /\[ "\$START" = "\$REF" \]; then LOCALOK=1/.test(pv));
  T('12-25 本机补跑：云会话只在 LOCALOK 不是 1 时才去云端代跑；NBQ_LOCAL_VIA_CI=1 仍强制云端', (l => l && l.indexOf('NBQ_LOCAL_VIA_CI:-}" = 1 ]') >= 0 && l.indexOf('NBQ_LOCAL_VIA_CI:-}" = 1 ]') < l.indexOf('CLAUDE_CODE_REMOTE') && /"\$LOCALOK" != 1 \]; \}; then cloud; return 0; fi/.test(l))(sp.split('\n').find(l => /then cloud; return 0/.test(l))));
  T('12-25 本机补跑：LOCALOK 默认 0（预告没算出来就照旧云端）', /^LOCALOK=0/m.test(src));
  const awk = src.match(/awk '(\$1 ~ [^']+)'/)?.[1];
  const rows = 'frontend/y\nstatic      static/a\nunit        unit/b\nfrontend    frontend/c\nvisual      visual/d\nregression  regression/r1\npg          pg/api\n';
  const { execFileSync: ex } = await import('child_process');
  const got = awk ? ex('awk', [awk], { input: rows, encoding: 'utf8' }).trim().split('\n').length : -1;
  T('12-25 本机补跑：筛浏览器项的 awk 真跑一遍只数出 4 项（两种列表格式都认）', got === 4, { awk, got }); }
{ // 12-25（§11.7）：要独立复核 → 开头就说、在 PR 留一句，复核和测试同时跑
  const re = src.slice(src.indexOf('review_early() {'), src.indexOf('supplement() {'));
  T('12-25 复核前置：按 decision_card --level 判，只有 review 级才说', /decision_card\.mjs --level/.test(re) && /\[ "\$lv" = review \] \|\| return 0/.test(re));
  T('12-25 复核前置：当前提交已有「通过」就不说', /review_state\.mjs pass/.test(re) && /grep -qx "\$\{SHA:0:7\}" && return 0/.test(re));
  T('12-25 复核前置：用 pr_say 去重留言，失败不挡落地', /pr_say\.sh "\$N" 请复核/.test(re) && /\|\| true\n\}/.test(re));
  T('12-25 复核前置：在转 Ready / 补跑测试之前调用', src.indexOf('\nreview_early') > 0 && src.indexOf('\nreview_early') < src.indexOf('bash tools/pr_state.sh "$N" ready; rc=$?'));
  T('12-25 复核前置：留言里不出现带真提交号的「独立复核：通过」（免得被当成复核结论）', !/独立复核：通过 \$\{SHA/.test(re)); }
{ // 12-25：列车在第一个迁移层前停——用假 gh 真跑一遍（链 1→2→3，#2 改迁移 → 只合 #1，提示单独落地 #2、再从 #3 接着走）
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'land_train_')), b2 = path.join(d, 'bin'); fs.mkdirSync(b2);
  fs.writeFileSync(path.join(b2, 'gh'), `#!/bin/sh
case "$*" in
  *"pulls?state=open"*"&page=1") echo '[{"number":1,"head":{"ref":"a"},"base":{"ref":"main"}},{"number":2,"head":{"ref":"b"},"base":{"ref":"a"}},{"number":3,"head":{"ref":"c"},"base":{"ref":"b"}}]';;
  *"pulls?state=open"*) echo '[]';;
  *pulls/2/files*) echo 'server/migrations/20270101_x.sql';;
  *pulls/*/files*) echo 'src/a.js';;
  *) echo "closed true false some-branch abc1234";;
esac
`, { mode: 0o755 });
  const r = await sh('bash', [SH, '1', '--stack', '--dry'], { env: { ...process.env, PATH: b2 + ':' + process.env.PATH, NBQ_REPO: 'o/r' } });
  T('12-25 列车真跑：#2 改迁移 → 只走 #1，提示单独 land_pr 2、再从 3 接着 --stack', r.status === 0 && /#2 改了库结构/.test(r.stdout) && /只合它下面的 #1 /.test(r.stdout) && /land_pr\.sh 3 --stack/.test(r.stdout), r.stdout + r.stderr);
  fs.writeFileSync(path.join(b2, 'gh'), fs.readFileSync(path.join(b2, 'gh'), 'utf8').replace('*pulls/2/files*', '*pulls/1/files*'), { mode: 0o755 });
  const r2 = await sh('bash', [SH, '1', '--stack', '--dry'], { env: { ...process.env, PATH: b2 + ':' + process.env.PATH, NBQ_REPO: 'o/r' } });
  T('12-25 列车真跑：底层 #1 就改迁移 → 退出 1，提示先单独落地 #1、再从 #2 接着走', r2.status === 1 && /底层 #1 改了库结构/.test(r2.stdout) && /land_pr\.sh 2 --stack/.test(r2.stdout), r2.stdout + r2.stderr); }
console.log(`\nland_pr: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
