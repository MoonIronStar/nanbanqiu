// #1212 B3：改过的浏览器测试，单跑一次绿说明不了两件事——会不会偶发红、旧代码上到底红不红。
// run_all --changed 在本机收尾时：这些测试再跑 2 次（红 = 失败，不盖戳）；src 改过就再对改动前的 src 跑 1 次（只报告：列出新增断言里没变红的、少执行的条数）。
// 不在 CI 跑（浅克隆拿不到旧代码）；NBQ_RERUN=0 可关。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { cleanGitEnv } from './git_env.mjs';

// #1296：本机跟 CI 一个口径（tests.yml「只重跑失败项一次，过了算偶发、不挡」，ADR 0010）。原来本机一条偶发红就盖不了戳，只能 NBQ_UNTESTED 跳过。
//   一次红太多（> max）多半是真坏了，不重跑。results 就地改：重跑过的那条记 note；返回偶发清单。
export async function retryFlaky({ results, list, check, max = 5 }) {
  const bad = results.filter(r => !r.ok);
  if (!bad.length || bad.length > max) return [];
  const flaky = [];
  for (const old of bad) {
    const t = list.find(t => t.id === old.id); if (!t) continue;
    const i = results.indexOf(old), n = results.length;
    await check(t);
    if (results.length === n) continue;   // 重跑没产出结果：保留原来的红
    const [again] = results.splice(n, 1);
    if (again.ok) { flaky.push(old.id); results[i] = { ...again, note: '偶发：第一次失败、重跑通过（' + (old.fails[0] || old.why[0] || '').slice(0, 200) + '）' } }
  }
  return flaky;
}

const BROWSER = /^tests\/(frontend|e2e)\//;
export const pickChanged = (list, files, repo) => list.flatMap(t => {
  const file = files.find(f => BROWSER.test(f) && t.cmd.some(a => String(a) === path.join(repo, f)));
  return file ? [{ t, file }] : [];
});
// diff 里新增行的断言名：T('名') / T(n + '名') / T(`名 ${x}`)；取字面部分。取不出（变量名、套了函数、换行写）记进 unknown
export function addedAsserts(diff) {
  const names = []; let unknown = 0;
  for (const l of String(diff).split('\n')) {
    if (!/^\+(?!\+\+)/.test(l)) continue;
    for (const m of l.matchAll(/(?<![\w$.])T\(\s*/g)) {
      const q = /^(?:[\w$.]+\s*\+\s*)?(['"`])((?:\\.|(?!\1)[^\\])*)\1/.exec(l.slice(m.index + m[0].length));
      const n = q ? (q[1] === '`' ? q[2].split(/\$\{[^}]*\}/).sort((a, b) => b.length - a.length)[0] : q[2]).trim() : '';
      if (n.length >= 2) names.push(q[1] === '`' ? n : q[2]); else unknown++;
    }
  }
  return { names, unknown };
}
const count = out => { const m = [...String(out).matchAll(/(\d+) (?:passed|通过)[,，] *(\d+) (?:failed|失败)/g)].pop(); return m ? +m[1] + +m[2] : null };
export function judgeOld(names, oldOut, newOut) {
  const red = String(oldOut).split('\n').filter(l => l.startsWith('FAIL '));
  const a = count(oldOut), b = count(newOut);
  return { notRed: names.filter(n => !red.some(l => l.includes(n))), skipped: a === null || b === null ? null : Math.max(0, b - a) };
}

// check(t) = run_all 的单项检查（记结果）；run(t) = 只跑不判；base = 比较基准提交
export async function rerunChanged({ list, files, repo, base, check, run, log = console.log }) {
  const git = (...a) => execFileSync('git', ['-c', 'core.quotePath=false', ...a], { cwd: repo, encoding: 'utf8', env: cleanGitEnv(), maxBuffer: 1 << 28, stdio: 'pipe' });
  // 相对基准真有改动的才算（分支落后时 main 改过的测试也在 files 里）；还没提交的新文件整份算新增
  const added = file => git('ls-files', '--', file).trim() ? git('diff', '-U0', base, '--', file) : fs.readFileSync(path.join(repo, file), 'utf8').replace(/^/gm, '+');
  const picks = pickChanged(list, files, repo).map(p => ({ ...p, diff: added(p.file) })).filter(p => p.diff);
  if (!picks.length) return [];
  log(`\n改过的浏览器测试再跑 2 次（#1212 B3）：${picks.map(p => p.t.id).join(' ')}`);
  for (const { t } of picks) for (const n of [2, 3]) await check({ ...t, id: `${t.id}#${n}` });
  const notes = [];
  if (!files.some(f => f.startsWith('src/'))) return ['src 没改：不做「对旧 src 跑」'];
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-oldsrc-'));
  try {
    git('worktree', 'add', '--detach', '--force', old, base);
    for (const s of ['build.mjs', 'migrate_bundle.mjs']) execFileSync(process.execPath, [path.join(old, 'tools', s)], { stdio: 'pipe', env: cleanGitEnv() });
    for (const { t, diff } of picks) {
      const now = await run({ ...t, id: `${t.id}#new` }), was = await run({ ...t, id: `${t.id}#old`, cmd: t.cmd.map(a => a === repo ? old : a), env: { ...t.env, NBQ_DIR: old } });
      const { names, unknown } = addedAsserts(diff), j = judgeOld(names, was.out, now.out), part = [];
      if (j.notRed.length) part.push(`新增断言在旧 src 上没变红（通过或没执行）：${j.notRed.map(n => `「${n}」`).join('')}`);
      else if (names.length && !unknown) part.push('新增断言在旧 src 上都红了');
      if (unknown) part.push(`${unknown} 条新增断言取不出名字，红没红要自己看`);
      if (!names.length && !unknown) part.push('没有认出新增的 T( 断言，无法判断');
      if (j.skipped === null) part.push('读不到汇总条数，少没少执行不知道'); else if (j.skipped) part.push(`旧 src 上少执行 ${j.skipped} 条`);
      notes.push(`${t.id}：${part.join('；')}`);
    }
  } catch (e) { notes.push('对旧 src 跑没做成：' + String(e.message).split('\n')[0]) }
  finally { try { git('worktree', 'remove', '--force', old) } catch { /* 临时目录留着也无害 */ } }
  return notes;
}
