// #1212 B3：改过的浏览器测试，单跑一次绿说明不了两件事——会不会偶发红、旧代码上到底红不红。
// run_all --changed 在本机收尾时：这些测试再跑 2 次（红 = 失败，不盖戳）；src 改过就再对改动前的 src 跑 1 次（只报告：列出新增断言里没变红的、少执行的条数）。
// 不在 CI 跑（浅克隆拿不到旧代码）；NBQ_RERUN=0 可关。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { cleanGitEnv } from './git_env.mjs';

const BROWSER = /^tests\/(frontend|e2e)\//;
export const pickChanged = (list, files, repo) => list.flatMap(t => {
  const file = files.find(f => BROWSER.test(f) && t.cmd.some(a => String(a) === path.join(repo, f)));
  return file ? [{ t, file }] : [];
});
// diff 里新增行的断言名：T('名') / T(n + '名') / T(`名 ${x}`)；取字面部分
export const addedAsserts = diff => String(diff).split('\n').filter(l => /^\+(?!\+\+)/.test(l)).flatMap(l =>
  [...l.matchAll(/(?<![\w$.])T\(\s*(?:[\w$.]+\s*\+\s*)?(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map(m => m[1] === '`' ? m[2].split(/\$\{[^}]*\}/).sort((a, b) => b.length - a.length)[0] : m[2]));
const count = out => { const m = [...String(out).matchAll(/(\d+) passed, (\d+) failed/g)].pop(); return m ? +m[1] + +m[2] : null };
export function judgeOld(names, oldOut, newOut) {
  const red = String(oldOut).split('\n').filter(l => l.startsWith('FAIL '));
  const a = count(oldOut), b = count(newOut);
  return { notRed: names.filter(n => !red.some(l => l.includes(n))), skipped: a === null || b === null ? null : Math.max(0, b - a) };
}

// check(t) = run_all 的单项检查（记结果）；run(t) = 只跑不判；base = 比较基准提交
export async function rerunChanged({ list, files, repo, base, check, run, log = console.log }) {
  const picks = pickChanged(list, files, repo);
  if (!picks.length) return [];
  log(`\n改过的浏览器测试再跑 2 次（#1212 B3）：${picks.map(p => p.t.id).join(' ')}`);
  for (const { t } of picks) for (const n of [2, 3]) await check({ ...t, id: `${t.id}#${n}` });
  const notes = [], git = (...a) => execFileSync('git', ['-c', 'core.quotePath=false', ...a], { cwd: repo, encoding: 'utf8', env: cleanGitEnv(), maxBuffer: 1 << 28, stdio: 'pipe' });
  if (!files.some(f => f.startsWith('src/'))) return ['src 没改：不做「对旧 src 跑」'];
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-oldsrc-'));
  try {
    git('worktree', 'add', '--detach', '--force', old, base);
    for (const s of ['build.mjs', 'migrate_bundle.mjs']) execFileSync(process.execPath, [path.join(old, 'tools', s)], { stdio: 'pipe', env: cleanGitEnv() });
    for (const { t, file } of picks) {
      if (!/NBQ_DIR|process\.argv/.test(fs.readFileSync(path.join(repo, file), 'utf8'))) { notes.push(`${t.id}：没读 NBQ_DIR，没法对旧 src 跑`); continue }
      const now = await run({ ...t, id: `${t.id}#new` }), was = await run({ ...t, id: `${t.id}#old`, cmd: t.cmd.map(a => a === repo ? old : a), env: { ...t.env, NBQ_DIR: old } });
      const j = judgeOld(addedAsserts(git('diff', '-U0', base, '--', file)), was.out, now.out);
      const part = [j.notRed.length ? `新增断言在旧 src 上没变红（通过或没执行）：${j.notRed.map(n => `「${n}」`).join('')}` : '新增断言在旧 src 上都红了'];
      if (j.skipped === null) part.push('旧 src 上没跑到汇总行（中途报错）'); else if (j.skipped) part.push(`旧 src 上少执行 ${j.skipped} 条`);
      notes.push(`${t.id}：${part.join('；')}`);
    }
  } catch (e) { notes.push('对旧 src 跑没做成：' + String(e.message).split('\n')[0]) }
  finally { try { git('worktree', 'remove', '--force', old) } catch { /* 临时目录留着也无害 */ } }
  return notes;
}
