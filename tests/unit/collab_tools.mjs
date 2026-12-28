// 多会话并行的协作工具（11-11，docs/协作分工.md）：撞车检查纯函数、复核结论沿用（review_carry）、run_all 注册行 union 合并、sync_main 自动处理生成文件冲突。
// 在临时仓库里真的建分支、真的合并、真的跑脚本。用法：node tests/unit/collab_tools.mjs [仓库根目录]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync, spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const git = (cwd, ...a) => execFileSync('git', ['-c', 'core.quotePath=false', '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'protocol.file.allow=always', ...a], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tmpd = p => fs.mkdtempSync(path.join(os.tmpdir(), p));
const W = (d, f, s) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s) };
const { hotFiles, pairwise, touches, AUTO } = await import(pathToFileURL(path.join(ROOT, 'tools/overlap_check.mjs')).href);
const { carries } = await import(pathToFileURL(path.join(ROOT, 'tools/review_carry.mjs')).href);

// 1. 撞车检查：纯函数
const log = ['a.js', 'a.js', 'a.js', 'b.js', 'tests/reports/x/y', 'tests/reports/x/y', 'tests/reports/x/y', '南伴球_PWA.html', '南伴球_PWA.html', '南伴球_PWA.html', ''].join('\n');
T('热点：达到次数的文件按次数排，报告 / 生成文件不算', JSON.stringify(hotFiles(log, 3)) === JSON.stringify([['a.js', 3]]), hotFiles(log, 3));
T('两两同改：只列有重叠的', JSON.stringify(pairwise({ 1: ['a', 'b'], 2: ['b', 'c'], 3: ['z'] })) === JSON.stringify([{ a: '1', b: '2', files: ['b'] }]));
T('touches：文件相等或目录前缀', JSON.stringify(touches(['src/a.js', 'x.js', 'srcx/b'], ['src/', 'x.js'])) === JSON.stringify(['src/a.js', 'x.js']));
T('AUTO：run_all.mjs 和 src/*.list 不算撞车（union 自动合并）', AUTO.test('tests/run_all.mjs') && AUTO.test('src/pwa.list') && !AUTO.test('tests/spec/actions.json'));

// 2. 复核结论沿用
const mk = () => { const d = tmpd('nbq-carry-'); git(d, 'init', '-q', '-b', 'main'); W(d, 'f.js', '1\n2\n3\n4\n5\n6\n7\n8\n9\n'); W(d, 'other.js', 'o\n'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'base'); git(d, 'checkout', '-qb', 'pr');
  W(d, 'f.js', '1\n2\nPR\n4\n5\n6\n7\n8\n9\n'); git(d, 'commit', '-qam', 'pr'); return { d, R: git(d, 'rev-parse', 'HEAD') } };
let { d, R } = mk();   // 只多合并 main（main 改了别的文件）
git(d, 'checkout', '-q', 'main'); W(d, 'other.js', 'o2\n'); git(d, 'commit', '-qam', 'main'); git(d, 'checkout', '-q', 'pr'); git(d, 'merge', '-q', '--no-edit', 'main');
let H = git(d, 'rev-parse', 'HEAD'), r = carries(R, H, 'main', d); T('只多合并 main（文件不重叠）→ 沿用', r.carry, r);
r = carries(R, R, 'main', d); T('同一个提交 → 沿用', r.carry, r);
W(d, 'f.js', '1\n2\nPR\n4\n5\n6\n7\n8\nPR2\n'); git(d, 'commit', '-qam', 'more'); r = carries(R, git(d, 'rev-parse', 'HEAD'), 'main', d); T('复核之后 PR 又有新改动 → 不沿用', !r.carry && /不一样/.test(r.why), r);
({ d, R } = mk()); W(d, 'f.js', '1\n2\n  PR\n4\n5\n6\n7\n8\n9\n'); git(d, 'commit', '-qam', '只改缩进（空白）'); r = carries(R, git(d, 'rev-parse', 'HEAD'), 'main', d); T('复核之后只改了缩进 → 不沿用（独立复核 11-11 实测 patch-id 会被骗）', !r.carry, r);
({ d, R } = mk()); W(d, 'f.js', 'PR\n1\n2\n4\n5\n6\n7\n8\n9\n'); git(d, 'commit', '-qam', '把那行挪到文件开头'); r = carries(R, git(d, 'rev-parse', 'HEAD'), 'main', d); T('复核之后只挪了行的位置 → 不沿用', !r.carry, r);
({ d, R } = mk()); git(d, 'checkout', '-q', 'main'); W(d, 'other.js', 'o2\n'); git(d, 'commit', '-qam', 'main'); git(d, 'checkout', '-q', 'pr'); git(d, 'merge', '-q', '--no-edit', 'main'); W(d, 'other.js', 'o2\nSNEAK\n'); git(d, 'commit', '-qam', '合并后夹带改动'); r = carries(R, git(d, 'rev-parse', 'HEAD'), 'main', d); T('合并之后夹带改动（改的是 main 带来的文件）→ 不沿用', !r.carry, r);
({ d, R } = mk()); git(d, 'update-index', '--chmod=+x', 'f.js'); git(d, 'commit', '-qm', '只改可执行位'); r = carries(R, git(d, 'rev-parse', 'HEAD'), 'main', d); T('复核之后只改了文件模式（可执行位）→ 不沿用', !r.carry, r);
({ d, R } = mk()); git(d, 'checkout', '-q', 'main'); W(d, 'f.js', '1\n2\n3\n4\n5\n6\n7\nMAIN\n9\n'); git(d, 'commit', '-qam', 'main edits f.js (far from PR hunk)'); git(d, 'checkout', '-q', 'pr'); git(d, 'merge', '-q', '--no-edit', 'main');
r = carries(R, git(d, 'rev-parse', 'HEAD'), 'main', d); T('main 也改了 PR 改的文件（即使干净合并）→ 不沿用，要重审', !r.carry, r);
({ d, R } = mk()); git(d, 'checkout', '-q', 'main'); W(d, 'other.js', 'o2\n'); git(d, 'commit', '-qam', 'main'); git(d, 'checkout', '-q', '-B', 'pr2', 'main'); W(d, 'g.js', 'x\n'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'other history');
r = carries(R, git(d, 'rev-parse', 'HEAD'), 'main', d); T('旧提交不是头提交的祖先（历史被改写）→ 不沿用', !r.carry && /祖先/.test(r.why), r);

// 3. run_all 注册行：两边在同处各加一行 → 都留
{ const d = tmpd('nbq-union-'); git(d, 'init', '-q', '-b', 'main'); fs.copyFileSync(path.join(ROOT, '.gitattributes'), path.join(d, '.gitattributes')); fs.mkdirSync(path.join(d, 'tests'));
  const base = "add('a');\nadd('b');\n"; W(d, 'tests/run_all.mjs', base); W(d, 'src/pwa.list', 'a\n'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'base'); git(d, 'checkout', '-qb', 'feat');
  W(d, 'tests/run_all.mjs', base + "add('feat');\n"); git(d, 'commit', '-qam', 'feat'); git(d, 'checkout', '-q', 'main'); W(d, 'tests/run_all.mjs', base + "add('main');\n"); git(d, 'commit', '-qam', 'main');
  let ok = true, out = ''; try { git(d, 'merge', '-q', '--no-edit', 'feat') } catch (e) { ok = false; out = String(e.stderr || e) }
  const t = fs.readFileSync(path.join(d, 'tests/run_all.mjs'), 'utf8'); T('run_all.mjs 两边各加一行：合并不冲突、两行都在', ok && /add\('feat'\)/.test(t) && /add\('main'\)/.test(t), { ok, out, t });
  T('run_all.mjs 已登记 merge=union', git(ROOT, 'check-attr', 'merge', '--', 'tests/run_all.mjs').endsWith('union')); }
{ const src = fs.readFileSync(path.join(ROOT, 'tests/run_all.mjs'), 'utf8'); T('add() 遇到重复的测试名直接报错（union 合出两份时不会悄悄跑两遍）', /const add = .*测试名重复/.test(src)); }

// 4. sync_main：旧分支带着已不入库的生成文件 → 自动跟着 main 删；真冲突照旧中止
const sm = (scenario, o = {}) => { const bare = tmpd('nbq-bare-') + '/o.git'; fs.mkdirSync(bare); git(bare, 'init', '-q', '--bare', '-b', 'main'); const d = tmpd('nbq-sm-'); if (o.nested) { git(d, 'init', '-q', '-b', 'outer'); W(d, 'o.txt', 'o\n'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'outer') } git(d, 'clone', '-q', bare, d + '/w'); const w = d + '/w';
  git(w, 'checkout', '-q', '-b', 'main'); fs.mkdirSync(path.join(w, 'tools')); fs.copyFileSync(path.join(ROOT, 'tools/sync_main.sh'), path.join(w, 'tools/sync_main.sh'));
  W(w, '南伴球_PWA.html', 'gen\n'); W(w, 'x.js', 'base\n'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'base'); git(w, 'push', '-q', 'origin', 'main'); git(w, 'checkout', '-qb', 'feat');
  W(w, '南伴球_PWA.html', 'gen+feat\n'); W(w, 'y.js', 'feat\n'); if (scenario === 'real') W(w, 'x.js', 'feat\n'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'feat'); git(w, 'push', '-q', 'origin', 'feat');
  git(w, 'checkout', '-q', 'main'); git(w, 'rm', '-q', '南伴球_PWA.html'); if (scenario === 'real') W(w, 'x.js', 'main\n'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'main drops generated'); git(w, 'push', '-q', 'origin', 'main'); git(w, 'checkout', '-q', 'feat'); if (o.rename) { git(w, 'branch', '-m', 'feat', 'feat-wt'); git(w, 'branch', '-q', '-u', 'origin/feat') }
  const before = git(w, 'rev-parse', 'HEAD'), p = spawnSync('bash', o.pipe ? [] : ['tools/sync_main.sh'], { cwd: w, input: o.pipe ? fs.readFileSync(path.join(w, 'tools/sync_main.sh')) : undefined, env: { ...env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }, encoding: "utf8" }); return { w, p, before, after: git(w, 'rev-parse', 'HEAD'), has: fs.existsSync(path.join(w, '南伴球_PWA.html')), pushed: git(w, 'ls-remote', 'origin', 'refs/heads/feat').split('\t')[0], stray: git(w, 'ls-remote', 'origin', 'refs/heads/feat-wt') } };
let s = sm('gen'); T('只有生成文件冲突：自动删除、提交并推送', s.p.status === 0 && !s.has && s.after !== s.before && s.pushed === s.after && /跟着 main 删除/.test(s.p.stdout), { code: s.p.status, out: s.p.stdout + s.p.stderr, has: s.has });
T('合并后分支仍带着自己的改动（y.js）', fs.existsSync(path.join(s.w, 'y.js')));
s = sm('real'); T('真冲突（x.js）：照旧中止、分支不变', s.p.status === 3 && s.after === s.before && /x\.js/.test(s.p.stdout), { code: s.p.status, out: s.p.stdout });
// 12-25（#1695）：两边都没冲突，但合出来的 run_all.mjs 引用了 main 已改名的导出 → 推之前拦下、撤回合并、不推
{ const bare = tmpd('nbq-bare-') + '/o.git'; fs.mkdirSync(bare); git(bare, 'init', '-q', '--bare', '-b', 'main'); const w = tmpd('nbq-smu-') + '/w'; git(path.dirname(w), 'clone', '-q', bare, w);
  git(w, 'checkout', '-q', '-b', 'main'); fs.mkdirSync(path.join(w, 'tools')); fs.copyFileSync(path.join(ROOT, 'tools/sync_main.sh'), path.join(w, 'tools/sync_main.sh'));
  W(w, 'tests/lib/a.mjs', 'export const old = 1;\n'); W(w, 'tests/run_all.mjs', "import { old } from './lib/a.mjs';\n\n\n\nconsole.log(old);\n"); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'base'); git(w, 'push', '-q', 'origin', 'main');
  git(w, 'checkout', '-qb', 'feat'); fs.appendFileSync(path.join(w, 'tests/run_all.mjs'), "import { old as again } from './lib/a.mjs';\n"); git(w, 'commit', '-qam', 'feat'); git(w, 'push', '-q', 'origin', 'feat');
  git(w, 'checkout', '-q', 'main'); W(w, 'tests/lib/a.mjs', 'export const neu = 1;\n'); W(w, 'tests/run_all.mjs', "import { neu as old } from './lib/a.mjs';\n\n\n\nconsole.log(old);\n"); git(w, 'commit', '-qam', 'main renames'); git(w, 'push', '-q', 'origin', 'main'); git(w, 'checkout', '-q', 'feat');
  const before = git(w, 'rev-parse', 'HEAD'), p = spawnSync('bash', ['tools/sync_main.sh'], { cwd: w, env: { ...env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }, encoding: 'utf8' });
  T('合并后 run_all.mjs 加载不了：退出 3、撤回合并、不推', p.status === 3 && git(w, 'rev-parse', 'HEAD') === before && git(w, 'ls-remote', 'origin', 'refs/heads/feat').split('\t')[0] === before && /加载不了/.test(p.stdout) && git(w, 'status', '--porcelain') === '', { code: p.status, out: p.stdout + p.stderr }); }
// 11-11：旧分支没有脚本时按文档用管道运行（$0 = bash）。仓库在另一个仓库里面时，旧写法 cd $(dirname $0)/.. 会跑到外层仓库去操作
s = sm('gen', { pipe: true, nested: true }); T('管道运行 + 仓库嵌在另一个仓库里：仍在本仓库合并并推送，不碰外层', s.p.status === 0 && s.pushed === s.after && s.after !== s.before && fs.existsSync(path.join(s.w, 'y.js')), { code: s.p.status, out: s.p.stdout + s.p.stderr });
// 12-09（#1155）：本地名（feat-wt）和上游（origin/feat）不同 → 推到上游分支，不新建远端分支 feat-wt
s = sm('gen', { rename: true }); T('本地名≠上游名：合并后推到上游 feat，不新建远端 feat-wt', s.p.status === 0 && s.pushed === s.after && s.after !== s.before && s.stray === '' && /推送到 feat/.test(s.p.stdout), { code: s.p.status, out: s.p.stdout + s.p.stderr, stray: s.stray });
// 12-27（基线：7 天 516 次并 main，约 1/5 本可不并、约 1/5 发生在草稿期）：merge_drift 判可放宽、或草稿期且能干净合并 → 不合不推；--always 照合
{ const G = { ...env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const mk = (mainFile, o = {}) => { const bare = tmpd('nbq-bare-') + '/o.git'; fs.mkdirSync(bare); git(bare, 'init', '-q', '--bare', '-b', 'main'); const w = tmpd('nbq-smn-') + '/w'; git(path.dirname(w), 'clone', '-q', bare, w);
    git(w, 'checkout', '-q', '-b', 'main'); fs.mkdirSync(path.join(w, 'tools/lib'), { recursive: true }); for (const f of ['sync_main.sh', 'merge_drift.sh']) fs.copyFileSync(path.join(ROOT, 'tools', f), path.join(w, 'tools', f));
    W(w, 'tools/lib/repo.mjs', "process.stdout.write('o/r');\n"); W(w, 'x.js', 'base\n'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'base'); git(w, 'push', '-q', 'origin', 'main');
    git(w, 'checkout', '-qb', 'feat'); W(w, 'y.js', 'feat\n'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'feat'); git(w, 'push', '-q', 'origin', 'feat');
    git(w, 'checkout', '-q', 'main'); W(w, mainFile, 'main\n'); git(w, 'add', '-A'); git(w, 'commit', '-qm', 'main'); git(w, 'push', '-q', 'origin', 'main'); git(w, 'checkout', '-q', 'feat');
    const bin = tmpd('nbq-gh-'); W(bin, 'gh', `#!/bin/sh\necho ${o.draft ? 'true' : 'false'}\n`); fs.chmodSync(path.join(bin, 'gh'), 0o755);
    const before = git(w, 'rev-parse', 'HEAD'), p = spawnSync('bash', ['tools/sync_main.sh', ...(o.args || [])], { cwd: w, env: { ...G, PATH: bin + ':' + G.PATH }, encoding: 'utf8' });
    return { p, merged: git(w, 'rev-parse', 'HEAD') !== before, out: p.stdout + p.stderr }; };
  let r = mk('z.js'); T('sync_main：main 改的文件不重叠（闸门会放行）→ 不合不推', r.p.status === 0 && !r.merged && /不用合/.test(r.out) && /--always/.test(r.out), r.out);
  r = mk('z.js', { args: ['--always'] }); T('sync_main --always：照常合并并推送', r.p.status === 0 && r.merged, r.out);
  r = mk('schema.sql'); T('sync_main：main 动了库结构且 PR 不是草稿 → 照常合并', r.p.status === 0 && r.merged, r.out);
  r = mk('schema.sql', { draft: true }); T('sync_main：草稿 PR 能干净合并 → 不追 main', r.p.status === 0 && !r.merged && /草稿/.test(r.out), r.out); }
{ const d = tmpd('nbq-norepo-'), p = spawnSync('bash', [], { cwd: d, input: fs.readFileSync(path.join(ROOT, 'tools/sync_main.sh')), env, encoding: 'utf8' }); T('不在仓库里运行：直接报错退出，不往上找别的目录', p.status === 1 && /不在 git 仓库里/.test(p.stdout), { code: p.status, out: p.stdout + p.stderr }); }
// 11-19（#410 试点 ③）：浅克隆（--depth 1）里不谎报「多 N 个提交」：先加深再数，数对、找得到共同祖先
{ const o = tmpd('nbq-sh-o-'); git(o, 'init', '-q', '-b', 'main'); fs.mkdirSync(path.join(o, 'tools')); fs.copyFileSync(path.join(ROOT, 'tools/sync_main.sh'), path.join(o, 'tools/sync_main.sh'));
  W(o, 'a.txt', '0\n'); git(o, 'add', '-A'); git(o, 'commit', '-qm', 'c0'); git(o, 'checkout', '-qb', 'feat'); W(o, 'f.txt', 'f\n'); git(o, 'add', '-A'); git(o, 'commit', '-qm', 'feat'); git(o, 'checkout', '-q', 'main');
  for (let i = 1; i <= 10; i++) { W(o, `m${i}.txt`, i + '\n'); git(o, 'add', '-A'); git(o, 'commit', '-qm', 'm' + i) }
  const w = tmpd('nbq-sh-w-') + '/w'; execFileSync('git', ['clone', '-q', '--depth', '1', 'file://' + o, w], { env }); execFileSync('git', ['fetch', '-q', '--depth', '1', 'origin', 'feat'], { cwd: w, env }); execFileSync('git', ['checkout', '-q', '-B', 'feat', 'FETCH_HEAD'], { cwd: w, env });   // 和云端会话同样的浅克隆方式
  const p = spawnSync('bash', ['-c', `git show origin/main:tools/sync_main.sh >/dev/null 2>&1; cp ${JSON.stringify(path.join(ROOT, 'tools/sync_main.sh'))} /tmp/nbq_sm_$$.sh; bash /tmp/nbq_sm_$$.sh --check; rm -f /tmp/nbq_sm_$$.sh`], { cwd: w, env, encoding: 'utf8' });
  T('浅克隆：main 比分支多 10 个提交，如实报 10（不是 1 / 11 / 几百）', /多 10 个提交/.test(p.stdout), p.stdout + p.stderr); }
{ const c = spawnSync('node', ['tools/doc_budget.mjs', '--counts'], { cwd: ROOT, encoding: 'utf8' });   // 11-19 #410 试点 ⑥：new_branch.sh 靠它打印件数余量
  T('doc_budget --counts：打印「余量：tools 脚本数 N/M、工作流数 N/M」并正常退出', c.status === 0 && /^余量：tools 脚本数 \d+\/\d+、工作流数 \d+\/\d+/m.test(c.stdout), c.stdout); }
console.log(`collab_tools: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
