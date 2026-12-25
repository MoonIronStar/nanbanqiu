// 「相关测试全绿」戳：.githooks/pre-push（推 main）和 tools/pr_state.sh ready（转 Ready）都认它。内容 = 当时 HEAD 的树；工作区不干净不盖。
// 位置用 git rev-parse --git-dir：worktree 里 <目录>/.git 是个文件，直接拼路径会写失败。
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { cleanGitEnv } from './git_env.mjs';
// 只有「完整的相关测试」能盖戳：--changed=origin/main，不挑项（grep / only / shard / fast / 单独 failed 名单外的缩小），跳过最多 visual、pg（本机跑不了，CI 跑）。
export function stampable(args) {
  if (args.changed !== 'origin/main' || args.grep || args.only || args.shard || args.fast || args.smoke) return false;   // 冒烟档（#1572 C）不盖「全量」戳，只盖 nbq_smoke_ok
  return !args.skip || String(args.skip).split(',').every(s => ['visual', 'pg', 'none'].includes(s));
}
// 冒烟戳（#1572 C）：--smoke --changed=origin/main 全绿才盖，口径同 stampable 但只许 --smoke；只在「全量交 CI」的条件下被 pr_state 认（见 ADR）
export const smokeStampable = args => !!args.smoke && stampable({ ...args, smoke: false });
// expectTree = 开跑时的树：跑的过程中（含排队）又提交过 → 测的不是这个内容，不盖
export function writeStamp(dir, name = 'nbq_changed_ok', expectTree = '') {
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: cleanGitEnv() }).trim();
  if (git('status', '--porcelain') || (expectTree && git('rev-parse', 'HEAD^{tree}') !== expectTree)) return false;
  fs.writeFileSync(path.resolve(dir, git('rev-parse', '--git-dir'), name), git('rev-parse', 'HEAD^{tree}') + '\n');
  return true;
}
// 12-18（#1572 D）：合并 main 后沿用盖戳。树变了旧戳就作废，每合一次 main 白重跑 17–23 分钟，而 main 约 20 分钟进一次。
// 只在同时满足时把戳从「第一父提交的树」改记为合并后的树：①HEAD 是合并提交、工作区干净 ②旧戳 = 第一父（PR 侧）的树 ③第二父已在 main 里
//   ④tools/merge_drift.sh 判可放宽（main 只多文档，或和 PR 文件完全不重叠且合并预演干净；schema / 迁移 / 闸门 / 测试类 CI 永远严格）。
// 同改文件、预演有冲突、main 动了闸门 = 不沿用（语义冲突仍须重测）；CI 对新头仍全量跑，这里只管本机戳。返回 { ok, why }。
export function restampMerge(dir, mainRef = 'origin/main') {
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: cleanGitEnv() }).trim();
  try {
    if (git('status', '--porcelain')) return { ok: false, why: '工作区不干净' };
    const ps = git('rev-list', '--parents', '-n1', 'HEAD').split(' ');
    if (ps.length !== 3) return { ok: false, why: 'HEAD 不是合并提交' };
    const [, p1, p2] = ps, file = path.resolve(dir, git('rev-parse', '--git-dir'), 'nbq_changed_ok');
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '';
    if (!old || old !== git('rev-parse', p1 + '^{tree}')) return { ok: false, why: '旧戳不是第一父提交的树（没测过 PR 侧）' };
    // 独立复核（#1574）：合并提交里不能夹带别的改动——HEAD 的树必须恰好等于两个父提交的干净合并结果，否则「沿用」会让没测过的内容带着戳
    let mt = ''; try { mt = git('merge-tree', '--write-tree', p1, p2).split('\n')[0] } catch { return { ok: false, why: '两个父提交的合并预演不干净（或 git 低于 2.38）' } }
    if (mt !== git('rev-parse', 'HEAD^{tree}')) return { ok: false, why: '合并提交的内容不等于两个父提交的干净合并（夹带了别的改动）' }
    try { git('merge-base', '--is-ancestor', p2, mainRef) } catch { return { ok: false, why: '第二父不在 ' + mainRef + ' 里' } }
    const d = spawnSync('bash', [path.join(dir, 'tools/merge_drift.sh'), p1, mainRef], { cwd: dir, encoding: 'utf8', env: cleanGitEnv() });
    if (d.status !== 0) return { ok: false, why: String(d.stdout).trim() || 'merge_drift 判严格' };
    return writeStamp(dir) ? { ok: true, why: String(d.stdout).trim() } : { ok: false, why: '写戳失败' };
  } catch (e) { return { ok: false, why: String(e.message).split('\n')[0] } }
}
// 命令行：node tests/lib/stamp.mjs restamp-merge [<目录>]（sync_main.sh / land_pr.sh 合并 main 后调；不沿用只提示，不报错）
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv[2] === 'restamp-merge') {
  const r = restampMerge(path.resolve(process.argv[3] || '.'));
  console.log(r.ok ? `ℹ️ 合并 main 后沿用本机测试戳（${r.why}）：不用重跑本机测试；CI 照常对新头全量跑` : `ℹ️ 合并 main 后本机测试戳作废（${r.why}）`);
}
