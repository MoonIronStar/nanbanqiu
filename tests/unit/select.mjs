// 测试入口的 --changed / --failed（tests/lib/select.mjs + run_all.mjs）：选择规则、失败名单更新、规则里的名字没有过期、端到端用临时 git 仓库走一遍
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url'; import { smokeStampable, stampable } from '../lib/stamp.mjs'; import { cleanGitEnv } from '../lib/git_env.mjs';
import { BASE, RULES, SMOKE, selectByChanged, matches, updateFailed, missingFrom, touchedNames, regressionHits } from '../lib/select.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), TESTS = path.join(HERE, '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 600))) };
const has = (r, t) => r.tokens.includes(t);

// ---- 选择规则 ----
let r = selectByChanged([]);
T('没有改动：只有基础项（static / unit）', r.tokens.join() === BASE.join() && !r.all && !r.unmatched.length);
r = selectByChanged(['src/shared/side/0065-发布规则.js']);
T('改场边源文件：选 side、e2e/sb、visual，也带基础项', has(r, 'side') && has(r, 'e2e/sb') && has(r, 'visual/') && BASE.every(b => has(r, b)), r);
r = selectByChanged(['src/pwa/script/0100-x.js']);
T('改手机端脚本：选 frontend/ 和 visual/，不选 pg/ 和 admin/', has(r, 'frontend/') && has(r, 'visual/') && !has(r, 'pg/') && !has(r, 'admin/'), r);
r = selectByChanged(['src/shared/script/0490-Supabase登录.js']);
T('改登录模块：选 unit/sb_auth、sb_login（同时也算共用脚本，选 frontend/）', has(r, 'unit/sb_auth') && has(r, 'sb_login') && has(r, 'frontend/'), r);
r = selectByChanged(['src/admin/script/0230-x.js']);
T('改后台源文件：选 admin/', has(r, 'admin/') && !has(r, 'frontend/'), r);
r = selectByChanged(['schema.sql']);
T('改 schema.sql：选 schema/ 和 pg/', has(r, 'schema/') && has(r, 'pg/'), r);
for (const f of ['schema.sql', 'server/migrations/20261211_growth_open_v3.sql', 'tests/e2e/growth.mjs']) {
  r = selectByChanged([f]);
  T('改手帐库函数 / 它的端到端（' + f + '）：选 frontend/e2e_growth', matches('frontend/e2e_growth', r.tokens) && matches('pg/growth_open', r.tokens), r);
}
r = selectByChanged(['server/migrations/20261203_admin_venue_alias.sql']);
T('别的迁移不带手帐端到端', !matches('frontend/e2e_growth', r.tokens), r);
r = selectByChanged(['server/api/handler.mjs']);
T('改接口层：选 unit/api、pg/api、frontend/site', has(r, 'unit/api') && has(r, 'pg/api') && has(r, 'frontend/site'), r);
r = selectByChanged(['tests/frontend/side_bar.js']);
T('改某个测试文件：选同名的测试（suite/名字）', has(r, 'frontend/side_bar'), r);
r = selectByChanged(['tests/场边/t3.cjs']);
T('改场边设计稿测试：选 side_design', has(r, 'side_design') && !r.unmatched.length, r);
r = selectByChanged(['tests/run_all.mjs']);
T('改测试入口：all = true（整个快速档）', r.all === true, r);
r = selectByChanged(['tests/lib/select.mjs']);
T('改公共库：all = true', r.all === true, r);
r = selectByChanged(['业务规则.md', 'marketing/posters/a.py', 'marketing/img/1.webp', '.github/workflows/tests.yml', 'tests/snapshots/r4.txt']);
T('文档 / 物料 / CI 配置 / 回归快照：忽略，不算没规则', r.ignored.length === 5 && !r.unmatched.length && r.tokens.join() === BASE.join(), r);
r = selectByChanged(['some/new/thing.xyz', 'src/pwa/script/1.js']);
T('没有规则的文件：列进 unmatched，不影响别的文件的选择', r.unmatched.join() === 'some/new/thing.xyz' && has(r, 'frontend/'), r);
r = selectByChanged(['src/pwa/script/1.js', 'schema.sql']);
T('多个文件：取并集', has(r, 'frontend/') && has(r, 'pg/'), r);

T('matches：按测试名子串匹配（和 --grep 一样）', matches('frontend/side_bar', ['side']) && matches('unit/sb_auth', ['unit/']) && !matches('pg/rls', ['side', 'frontend/']));

// ---- 失败名单 ----
T('名单：这次失败的加入', updateFailed([], [{ id: 'a', ok: false }, { id: 'b', ok: true }]).join() === 'a');
T('名单：之前失败、这次通过的移出', updateFailed(['a', 'c'], [{ id: 'a', ok: true }]).join() === 'c');
T('名单：这次没跑的原样保留（只跑了几项不会把别的失败项弄丢）', updateFailed(['x', 'y'], [{ id: 'z', ok: true }]).join() === 'x,y');
T('名单：仍然失败的不重复；结果按名字排序', updateFailed(['b'], [{ id: 'b', ok: false }, { id: 'a', ok: false }]).join() === 'a,b');
T('名单：没有上一次（undefined / null）也能用', updateFailed(undefined, [{ id: 'a', ok: false }]).join() === 'a' && updateFailed(null, []).length === 0);
T('missingFrom：列出这一档里没有的名字', missingFrom(['a', 'b', 'c'], ['a', 'c']).join() === 'b');

// ---- 规则里的名字没有过期（测试改名 / 删除后，这里会失败）----
// 11-03 事故：提交前检查（git hook）里跑这个测试时，环境里带着 GIT_DIR / GIT_INDEX_FILE / GIT_WORK_TREE，临时仓库的 git 命令全落到真仓库上，
// 两个测试提交（init 清空文件、x）被推上了 main。所有 git / 子进程一律去掉 GIT_* 变量，并在动手前确认临时目录真的是独立仓库。
const cleanEnv = cleanGitEnv;   // 规则统一在 tests/lib/git_env.mjs
const run = (args, env = {}, cwd) => spawnSync('node', [path.join(TESTS, 'run_all.mjs'), ...args], { encoding: 'utf8', env: cleanEnv({ ...process.env, ...env }), cwd });
const list = run(['--list']);
const ids = list.stdout.split('\n').map(l => l.trim().split(/\s+/)[1]).filter(Boolean);
T('--list 能列出完整档的测试（100 项以上）', ids.length > 100, ids.length);
const tokens = [...new Set([...BASE, ...RULES.flatMap(x => x[1])])];
const stale = tokens.filter(t => !ids.some(id => id.includes(t)));
T('规则和基础项里的每个名字都至少匹配一个真实测试', !stale.length, stale);

// ---- 历史漏检（#2210）：真实 PR 的改动文件 → 当时测红、选测却没选上的端到端 ----
{ const sel = f => { const t = selectByChanged(f).tokens; return ids.filter(id => matches(id, t)) };
  const A = ['src/admin/script/0345-真数据_时间范围.js', 'src/admin/script/0350-真数据_统计页.js', 'src/admin/script/0375-真数据_球友统计.js'];
  for (const [what, files, want] of [
    ['#2159 / #1629 只改后台脚本', A, ['frontend/e2e_admin_ops', 'frontend/e2e_admin_social', 'frontend/e2e_admin_login']],
    ['#1841 社交库结构 + 它的库测试', ['schema.sql', 'server/migrations/20270171_venue_social_gate.sql', 'tests/pg/admin_social.mjs'], ['frontend/e2e_admin_social']],
    ['只改社交迁移', ['server/migrations/20270171_venue_social_gate.sql'], ['frontend/e2e_admin_social']],
    ['只改社交结构片段', ['schema.d/20270230_social_read_strict.sql'], ['frontend/e2e_admin_social']],
    ['俱乐部盘点迁移（名字里没有 social）', ['server/migrations/20270223_club_audit.sql'], ['frontend/e2e_admin_social']],
    ['远程开放键迁移（端到端读 app_switches）', ['server/migrations/20270228_on_switches.sql'], ['frontend/e2e_admin_social', 'pg/admin_switches']],
    ['球场建议迁移（端到端写 venue_suggestions）', ['server/migrations/20261230_venue_suggestions_v2.sql'], ['frontend/e2e_admin_social']],
    ['#1841 只看库测试那个文件', ['tests/pg/admin_social.mjs'], ['frontend/e2e_admin_social', 'pg/admin_social']],
    ['#1780 只改后台社交端到端', ['tests/e2e/admin_social.mjs'], ['frontend/e2e_admin_social']],
    ['只改别的端到端', ['tests/e2e/board.mjs'], ['frontend/e2e_board']],
  ]) { const got = sel(files), miss = want.filter(w => !got.includes(w)); T(`历史漏检：${what} → 选上 ${want.join('、')}`, !miss.length, miss) }
  T('不相关的迁移不带后台社交端到端', !sel(['server/migrations/20270222_board_day_limit.sql']).includes('frontend/e2e_admin_social'));
  T('只改一个后台端到端，不带别的端到端', !sel(['tests/e2e/admin_social.mjs']).some(i => /e2e_/.test(i) && i !== 'frontend/e2e_admin_social'));
  // 前台测试的公用件：谁 require 了它就选谁。从源码扫，新测试用上却没登记、或加了新公用件，这里会红
  const FE = path.join(TESTS, 'frontend'), src = fs.readdirSync(FE).filter(f => f.endsWith('.js')).map(f => [f.slice(0, -3), fs.readFileSync(path.join(FE, f), 'utf8')]);
  for (const h of fs.readdirSync(path.join(FE, 'helpers'))) {
    const stem = h.replace(/\.js$/, ''), users = src.filter(([, s]) => new RegExp(`helpers/${stem}(\\.js)?['"\`]`).test(s)).map(([n]) => 'frontend/' + n), got = sel(['tests/frontend/helpers/' + h]);
    T(`改 helpers/${h} → 选上用到它的测试（${users.join('、')}），不带整个 frontend/`, users.length > 0 && users.every(u => got.includes(u)) && got.filter(i => i.startsWith('frontend/')).length < 10, { users, got: got.filter(i => i.startsWith('frontend/')) });
  }
}

// ---- 冒烟档（#1572 C）：公共层兜底规则 --smoke 时只选冒烟集；有更具体规则的文件、非 --smoke 不受影响 ----
{ const stale = SMOKE.filter(t => !ids.some(id => id.includes(t)));
  T('冒烟集里的每个名字都至少匹配一个真实测试', SMOKE.length >= 5 && !stale.length, stale);
  const pick = (f, smoke) => { const r = selectByChanged(f, { smoke }); return { r, n: ids.filter(id => matches(id, r.tokens)).length, fe: ids.filter(id => /^(frontend|visual)\//.test(id) && matches(id, r.tokens)) } };
  const full = pick(['src/pwa/script/0100-x.js'], false), sm = pick(['src/pwa/script/0100-x.js'], true);
  T('不带 --smoke：公共层兜底仍选整个 frontend/（原行为）', full.r.tokens.includes('frontend/') && !full.r.smoked && full.fe.length > 50, full.fe.length);
  T('带 --smoke：兜底只选冒烟集（浏览器项 ≤ 30，且比全量少得多），标记 smoked', sm.r.smoked && !sm.r.tokens.includes('frontend/') && sm.fe.length > 0 && sm.fe.length <= 30 && sm.fe.length < full.fe.length / 3, { fe: sm.fe.length, full: full.fe.length });
  T('--smoke 不削弱更具体的规则：改 0420 仍选 real_safety、改 side/ 仍选 side', pick(['src/shared/script/0420-x.js'], true).r.tokens.includes('frontend/real_safety') && pick(['src/shared/side/0099-x.js'], true).r.tokens.includes('side'));
  T('--smoke 不影响 static / unit 基础项', ['static/', 'unit/'].every(t => sm.r.tokens.includes(t)));
  T('改了测试入口 / 公共库（HARNESS）→ 照旧整个快速档，冒烟不缩小', selectByChanged(['tests/lib/select.mjs'], { smoke: true }).all === true);
  T('run_all 接上冒烟：--smoke 传给选测、只盖 nbq_smoke_ok', /selectByChanged\(files, \{ smoke: !!args\.smoke \}\)/.test(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'run_all.mjs'), 'utf8')) && /smokeStampable\(args\)\) writeStamp\(DIR, 'nbq_smoke_ok', START_TREE\)/.test(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'run_all.mjs'), 'utf8')));
  const full0 = { changed: 'origin/main' };
  T('冒烟戳：只有 --smoke 的跑法能盖，且不冒充全量戳', smokeStampable({ ...full0, smoke: true }) && !stampable({ ...full0, smoke: true }) && !smokeStampable(full0) && !smokeStampable({ ...full0, smoke: true, grep: 'x' }) && !smokeStampable({ ...full0, smoke: true, shard: '1/4' }));
}

// ---- 端到端：临时 git 仓库里走一遍 --changed / --failed ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-select-'));
const g = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.quotePath=false', ...a], { cwd: tmp, encoding: 'utf8', env: cleanEnv(process.env) });
g('init', '-q');
if (path.resolve(g('rev-parse', '--show-toplevel').stdout.trim()) !== fs.realpathSync(tmp)) { console.log('FAIL 临时仓库不是独立仓库（git 环境变量泄漏？），为防止改到真仓库已停止'); process.exit(1) } fs.mkdirSync(path.join(tmp, 'src/shared/side'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'README.md'), 'x'); g('add', '.'); g('commit', '-q', '-m', 'init');
const idsOf = o => o.stdout.split('\n').map(l => l.trim().split(/\s+/)[1]).filter(l => l && /\//.test(l));
const env = { NBQ_DIR: tmp, NBQ_FAILED_FILE: path.join(tmp, 'failed.json') };
let o = run(['--changed', '--list'], env, tmp);
T('端到端：没有改动 → 没有要跑的测试，退出码 0（--list 下什么都不列）', o.status === 0 && idsOf(o).length === 0, o.stdout);
fs.writeFileSync(path.join(tmp, 'src/shared/side/0099-x.js'), '//');
o = run(['--changed', '--list'], env, tmp); let got = idsOf(o);
T('端到端：新增场边源文件（没提交）→ 选到 frontend/side，选不到 pg/rls，基础项在', got.includes('frontend/side') && got.includes('static/check') && !got.includes('pg/rls'), got.length);
fs.mkdirSync(path.join(tmp, 'tests'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'tests/run_all.mjs'), '//');
o = run(['--changed', '--list'], env, tmp); got = idsOf(o);
T('端到端：改了测试入口 = 整个快速档，不含回归、admin/sweep、一年数据量性能（--changed 隐含快速档）', got.length > 60 && got.includes('pg/rls') && !got.some(i => i.startsWith('regression/') || i === 'admin/sweep' || i === 'pg/perf@一年'), got.length);
fs.rmSync(path.join(tmp, 'tests'), { recursive: true, force: true });
g('add', '.'); g('commit', '-q', '-m', 'x');
o = run(['--changed=HEAD~1', '--list'], env, tmp); got = idsOf(o);
T('端到端：--changed=<ref> 和那次提交比', got.includes('frontend/side'), got.length);
o = run(['--changed=HEAD;touch pwned', '--list'], env, tmp);
T('端到端：ref 里夹着命令 → 退出码 2，命令没有被执行', o.status === 2 && !fs.existsSync(path.join(tmp, 'pwned')), [o.status, fs.existsSync(path.join(tmp, 'pwned'))]);
fs.writeFileSync(env.NBQ_FAILED_FILE, JSON.stringify({ ids: ['pg/rls', 'regression/r4'] }));
o = run(['--failed', '--list', '--quick'], env, tmp); got = idsOf(o);
T('端到端：--failed 只列名单里的（在这一档里的）', got.join() === 'pg/rls', got);
T('端到端：名单里有这一档没有的项时说明', /这一档里没有.*regression\/r4/.test(o.stdout), o.stdout);
o = run(['--failed', '--changed=HEAD~1', '--list'], env, tmp); got = idsOf(o);
T('端到端：--failed 和 --changed 一起用 = 并集', got.includes('pg/rls') && got.includes('frontend/side'), got.length);
// 12-11：CI 假绿——环境检查失败时 run_all 在写名单前就退出，tests.yml 接着跑 --failed 读到空名单、退出 0
fs.mkdirSync(path.join(tmp, 'tools'), { recursive: true }); for (const f of ['build.mjs', 'migrate_bundle.mjs']) fs.writeFileSync(path.join(tmp, 'tools', f), '');   // 不带 --list 时 run_all 先跑生成脚本
fs.rmSync(env.NBQ_FAILED_FILE);
o = run(['--failed'], env, tmp);
T('端到端：--failed 但名单文件不存在（上次没跑到写名单那一步）→ 退出码 2，不能当通过', o.status === 2, [o.status, o.stdout, o.stderr]);
for (const bad of ['', '{"ids":', '{}']) {
  fs.writeFileSync(env.NBQ_FAILED_FILE, bad); o = run(['--failed'], env, tmp);
  T(`端到端：名单文件内容坏了（${JSON.stringify(bad)}）→ 退出码 2`, o.status === 2, [o.status, o.stdout]);
}
fs.writeFileSync(env.NBQ_FAILED_FILE, JSON.stringify({ ids: [] })); o = run(['--failed'], env, tmp);
T('端到端：名单在、是空的（上次全过）→ 退出码 0', o.status === 0, [o.status, o.stdout, o.stderr]);
fs.rmSync(tmp, { recursive: true, force: true });

// 回归测试按改动挑（11-04）：11-03 改了邮件规则，r40 / r57 按旧规则断言，只在完整档跑才发现
{
  const diff = `@@ -7,3 +7,3 @@ const EM_KIND={request:'request'}
 function emAskHTML(host){return '<input id="emkIn">'}
-const emNeedAsk=()=>!!ME&&!ME.email;
+const emNeedAsk=()=>false;
 function emQueue(uid,kind){const u=U(uid);
-  if(!u||!u.email)return null;
+  if(!u||!u.email||(u.emPrefs||{})[k]!==true)return null;`;
  const n = touchedNames(diff);
  T('改动和上下文里定义的函数、id 都取到（emNeedAsk、emQueue、emAskHTML、emkIn）', ['emNeedAsk', 'emQueue', 'emAskHTML', 'emkIn'].every(x => n.includes(x)), n);
  T('普通调用、关键字不算（U、return、email）', !n.includes('return') && !n.includes('email'), n);
  const g = 'setWho(1);GAMES;api.list()', src = { 'regression/r40': g + ";$('#emkIn')", 'regression/r57': g + ';emQueue(1)', 'regression/a': g, 'regression/b': g, 'regression/c': g };
  T('用到被改函数 / id 的回归测试被选上，别的不选', JSON.stringify(regressionHits(n, src)) === '["regression/r40","regression/r57"]', regressionHits(n, src));
  T('一半以上回归测试都用的通用名字（setWho）不算，不然一改就全选', JSON.stringify(regressionHits(['setWho'], src)) === '[]');
  T('没有改动 → 一个都不选', regressionHits([], src).length === 0 && touchedNames('').length === 0);
  const ra = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'run_all.mjs'), 'utf8');
  T('run_all 接上：--changed 时也登记回归测试，按 regressionHits 选', /!QUICK \|\| args\.changed/.test(ra) && /regressionHits\(touchedNames\(/.test(ra) && /CHG\.reg\.includes\(t\.id\)/.test(ra));
}

console.log(`\nselect: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
