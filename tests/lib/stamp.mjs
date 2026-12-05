// 「相关测试全绿」戳：.githooks/pre-push（推 main）和 tools/pr_state.sh ready（转 Ready）都认它。内容 = 当时 HEAD 的树；工作区不干净不盖。
// 位置用 git rev-parse --git-dir：worktree 里 <目录>/.git 是个文件，直接拼路径会写失败。
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { cleanGitEnv } from './git_env.mjs';
// 只有「完整的相关测试」能盖戳：--changed=origin/main，不挑项（grep / only / shard / fast / 单独 failed 名单外的缩小），跳过最多 visual、pg（本机跑不了，CI 跑）。
export function stampable(args) {
  if (args.changed !== 'origin/main' || args.grep || args.only || args.shard || args.fast) return false;
  return !args.skip || String(args.skip).split(',').every(s => ['visual', 'pg', 'none'].includes(s));
}
export function writeStamp(dir) {
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: cleanGitEnv() }).trim();
  if (git('status', '--porcelain')) return false;
  fs.writeFileSync(path.resolve(dir, git('rev-parse', '--git-dir'), 'nbq_changed_ok'), git('rev-parse', 'HEAD^{tree}') + '\n');
  return true;
}
