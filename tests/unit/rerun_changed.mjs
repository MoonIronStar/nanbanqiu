// #1212 B3：改过的浏览器测试多跑两次 + 对旧 src 跑一次（tests/lib/rerun.mjs）。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { pickChanged, addedAsserts, judgeOld, rerunChanged, retryFlaky } from '../lib/rerun.mjs';
import { cleanGitEnv } from '../lib/git_env.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };

const list = [{ id: 'frontend/a', suite: 'frontend', cmd: ['node', '-r', '/x/preload.js', '/repo/tests/frontend/a.js'] },
  { id: 'frontend/b', suite: 'frontend', cmd: ['node', '/repo/tests/frontend/b.js'] }, { id: 'unit/a', suite: 'unit', cmd: ['node', '/repo/tests/unit/a.mjs'] }];
const p = pickChanged(list, ['tests/frontend/a.js', 'tests/unit/a.mjs', 'src/x.js'], '/repo');
T('只挑改过的浏览器测试', p.length === 1 && p[0].t.id === 'frontend/a' && p[0].file === 'tests/frontend/a.js', p.map(x => x.t.id));

const diff = ["+++ b/tests/frontend/a.js", "+  T('新断言一', ok);", "+    T(n + '：第二条发出去了', x === 1, x);", "+  T(`场边 ${k} 与主站一致`, ok)", "-  T('删掉的', ok)", "   T('没改的', ok)", "+  const AT = f('不是断言')"].join('\n');
const a = addedAsserts(diff);
T('只取新增行里的断言名（拼接名取字面部分，模板名取最长一段）', JSON.stringify(a.names) === JSON.stringify(['新断言一', '：第二条发出去了', '与主站一致']) && a.unknown === 0, a);
const u = addedAsserts(["+  T(name, ok)", "+  T(tag('套了函数'), ok)", "+  T(`${p} ${q}`, ok)", "+  T(", "+  const T = (n, ok) => {}"].join('\n'));
T('取不出名字的断言要记数，不能当没有；定义 T 的行不算', u.names.length === 0 && u.unknown === 4, u);

const j = judgeOld(a.names, '面板：xx\nFAIL 面板时序：第二条发出去了 [1]\nFAIL 场边 --bg 与主站一致\nside: 5 passed, 2 failed', 'side: 8 passed, 0 failed');
T('没出现在 FAIL 行里的算没变红', JSON.stringify(j.notRed) === JSON.stringify(['新断言一']), j);
T('旧 src 上执行条数变少要报出来', j.skipped === 1, j);
T('中文汇总行也认', judgeOld([], 'utr: 3 通过, 1 失败', 'utr: 6 通过, 0 失败').skipped === 2);
const c = judgeOld(['甲'], 'FAIL page.click: Timeout 4000ms exceeded', 'x: 3 passed, 0 failed');
T('读不到汇总条数：记为不知道', c.skipped === null && c.notRed.length === 1, c);

// ---- 接线：临时仓库里真的建旧 src worktree，check / run 用假的 ----
const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-rr-')));
const git = (...x) => execFileSync('git', x, { cwd: repo, encoding: 'utf8', env: cleanGitEnv(), stdio: 'pipe' });
const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), s) };
git('init', '-q'); git('config', 'user.email', 'a@b'); git('config', 'user.name', 'a'); git('config', 'core.hooksPath', '/dev/null');
put('tools/build.mjs', ''); put('tools/migrate_bundle.mjs', ''); put('src/x.js', 'old'); put('tests/frontend/a.js', "T('原有', 1)\n"); put('tests/frontend/same.js', "T('别人的', 1)\n");
git('add', '-A'); git('commit', '-qm', 'base');
put('src/x.js', 'new'); put('tests/frontend/a.js', "T('原有', 1)\nT('会红', 1)\nT('恒真', 1)\n"); put('tests/frontend/new.js', "T('没提交的恒真', 1)\n");
const mk = n => ({ id: 'frontend/' + n, cmd: ['node', path.join(repo, `tests/frontend/${n}.js`)], env: {} });
const checked = [], ran = [];
const notes = await rerunChanged({ list: ['a', 'new', 'same'].map(mk), files: ['src/x.js', 'tests/frontend/a.js', 'tests/frontend/new.js', 'tests/frontend/same.js'], repo, base: 'HEAD',
  check: async t => { checked.push(t.id) }, log: () => { },
  run: async t => { const old = t.env.NBQ_DIR; ran.push({ id: t.id, src: old ? fs.readFileSync(path.join(old, 'src/x.js'), 'utf8') : 'new', dir: old }); return { out: old ? 'FAIL 会红\ns: 2 passed, 1 failed' : 's: 3 passed, 0 failed' } } });
T('每个自己改过的测试再跑 2 次；基准上没差别的不跑', JSON.stringify(checked) === JSON.stringify(['frontend/a#2', 'frontend/a#3', 'frontend/new#2', 'frontend/new#3']), checked);
T('对旧 src 那次读的确实是改动前的 src', ran.filter(r => r.dir).length === 2 && ran.filter(r => r.dir).every(r => r.src === 'old'), ran);
T('恒真断言点名，会红的不点名', /「恒真」/.test(notes[0]) && !/「会红」/.test(notes[0]), notes);
T('没提交的新测试文件整份算新增（不能报「都红了」）', /「没提交的恒真」/.test(notes[1]) && !/都红了/.test(notes[1]), notes);
T('临时 worktree 清掉了', git('worktree', 'list').trim().split('\n').length === 1 && ran.every(r => !r.dir || !fs.existsSync(r.dir)));
fs.rmSync(repo, { recursive: true, force: true });
T('run_all 末尾确实调用了它', /await rerunChanged\(\{[^}]*check, run \}\)/.test(fs.readFileSync(new URL('../run_all.mjs', import.meta.url), 'utf8')));
// #1296：失败项重跑一次
{
  const mk = seq => { const results = [], list = Object.keys(seq).map(id => ({ id })), calls = [];
    const check = async t => { calls.push(t.id); const ok = seq[t.id].shift(); results.push({ id: t.id, ok, why: ok ? [] : ['红'], fails: [], note: '' }) };
    return { results, list, check, calls, first: async () => { for (const t of list) await check(t); calls.length = 0 } } };
  let h = mk({ a: [true], b: [false, true], c: [false, false] }); await h.first();
  let f = await retryFlaky(h);
  T('只重跑失败的；重跑过 = 偶发并记录，两次都红仍是红', h.calls.join() === 'b,c' && f.join() === 'b' && h.results.map(r => r.id + r.ok).join() === 'atrue,btrue,cfalse' && /偶发/.test(h.results[1].note), { calls: h.calls, f, r: h.results });
  h = mk(Object.fromEntries('abcdef'.split('').map(k => [k, [false, true]]))); await h.first();
  f = await retryFlaky(h); T('一次红太多（>5）不重跑', !f.length && !h.calls.length && h.results.every(r => !r.ok), h.calls);
  const ra = fs.readFileSync(new URL('../run_all.mjs', import.meta.url), 'utf8');
  T('run_all 只在本机、能盖戳的跑法里重跑', /!process\.env\.CI && stampable\(args\)\) \{\s*FLAKY = await retryFlaky\(/.test(ra));
}
console.log(`\nrerun_changed: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
