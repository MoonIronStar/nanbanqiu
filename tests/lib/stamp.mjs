// 「相关测试全绿」戳：.githooks/pre-push（推 main）和 tools/pr_state.sh ready（转 Ready）都认它。内容 = 当时 HEAD 的树；工作区不干净不盖。
// 位置用 git rev-parse --git-dir：worktree 里 <目录>/.git 是个文件，直接拼路径会写失败。
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { cleanGitEnv } from './git_env.mjs';
export function writeStamp(dir) {
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: cleanGitEnv() }).trim();
  if (git('status', '--porcelain')) return false;
  fs.writeFileSync(path.resolve(dir, git('rev-parse', '--git-dir'), 'nbq_changed_ok'), git('rev-parse', 'HEAD^{tree}') + '\n');
  return true;
}
