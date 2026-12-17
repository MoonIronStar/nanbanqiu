// 【11-23 改】收尾 = 把 PR 落地，不是「@所有者等审批」：原提示让会话停在「草稿 + 待所有者」，而 ADR 0012 已授权非红线 PR 自己合（逃逸缺陷 11-23「不知情、反复让所有者确认」）。
// 现在统一给一条命令 land_pr.sh：转 Ready → 等 CI → pr_merge 自助合并 → 回帖；只有红线 / 4 类单向门它才停下并自动发「交接」@ 人。
// 收尾闭环（11-19，逃逸缺陷「推完没通知所有者」）——由 tools/role_guard.mjs 的 Stop 钩子调用（脚本数有上限，不另开脚本）。
// 规矩「推完直接 @ 对方，不靠人催」原来只靠会话自己记得；现在机器兜底：分支有已推送的提交、却没有「交接」留言带本提交号 → 退回一次，
// 把该跑的命令写给会话（pr_say.sh 标签「交接」+ 提交号，正文 @ 对方）。没有 PR 时提示先开草稿 PR。
// 安全阀：同一次停止只退回一次（stop_hook_active）；main / 无提交 / gh 读不到 / 任何出错 → 放行；NBQ_CLOSE_GUARD=0 关。
import { execFileSync } from 'node:child_process';
import { REPO } from './repo.mjs';
export const R = REPO;
// pr: {number,draft,merged,covers}|null，covers = 已合并 PR 的头提交是否含本地 HEAD（含已合并 / 已关闭的：合并后分支还在本地，不能当成「没有 PR」）；comments: 该 PR 的评论正文数组；ahead: 比 origin/main 多的提交数；pushed: 头提交已在远端
export function decide({ branch, sha, ahead, pushed, pr, comments = [], lessons = false, stopHookActive = false, off = false }) {
  if (off || stopHookActive || !branch || branch === 'main' || branch === 'HEAD' || !(ahead > 0) || !sha) return null;
  // 12-17：已合并先判——压缩合并后远端分支被删，origin/<分支> 对不上 HEAD，不能据此叫人「先推送」
  if (pr && pr.merged && pr.covers === true) return null;
  if (pr && pr.merged && pr.covers === false) return `【收尾闭环】PR #${pr.number} 已合并，但分支 ${branch} 在合并之后又有新提交（${sha}）：它们不在 main，用 bash tools/new_branch.sh <新分支名> 换分支搬过去、另开 PR。`;
  if (!pushed) return `【收尾闭环】分支 ${branch} 有未推送的提交（${sha}）：先推送，再通知所有者。`;
  if (pr && pr.merged) return null;                                                                  // 已合并：交接已在合并前发过，不再拦
  const LAND = `bash tools/land_pr.sh <PR号>`;
  const WHY = '一条命令走完：转 Ready → 等 CI → pr_merge 自助合并 → 回帖「已合并」；只有红线 / 4 类单向门（ADR 0012）它才停下，自动发「交接」@ 所有者并写明卡在哪、默认方案。非红线不要自己停在「待所有者」。故意没做完的在制品：改发 pr_say 交接写明还差什么，不要 land。';
  if (!pr) return `【收尾闭环】分支 ${branch} 已推送（${sha}）但还没有 PR：先开草稿 PR（描述写「改了什么」、勾风险类别），再 ${LAND}。${WHY}`;
  const say = comments.filter(b => b.includes(`nbq-say:交接:${sha}:`) || b.includes(`nbq-say:已合并:${sha}:`));
  if (say.length && (!lessons || say.some(b => /经验更新[：:]/.test(b)))) return null;
  if (say.length) return `【收尾闭环】本提交改了经验文档（逃逸缺陷 / 技能 / 开发规矩 / ADR），交接留言里还缺一行「经验更新：<一句话：教训 + 做成了什么拦截>」，对方才会自动看到：bash tools/pr_say.sh ${pr.number} 交接 ${sha} "@对方 …经验更新：…"（对方开新会话时，开工提示也会列出这些文件的变化）。`;
  return `【收尾闭环】PR #${pr.number} 还没落地（最新提交 ${sha} 既没合并也没有交接）：bash tools/land_pr.sh ${pr.number}。${WHY} 这条只提醒一次。`;
}
const sh = (c, a) => execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
// 本地 HEAD 是否已含在合并 PR 的头提交里（相等，或本地落后于它）；查不到对象 → false
function covers(head) {
  if (head === sh('git', ['rev-parse', 'HEAD'])) return true;
  try { sh('git', ['merge-base', '--is-ancestor', 'HEAD', head]); return true } catch (_) { return false }
}
function collect() {
  const branch = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']), sha = sh('git', ['rev-parse', '--short=7', 'HEAD']);
  let ahead = 0; try { ahead = +sh('git', ['rev-list', '--count', 'origin/main..HEAD']) } catch (_) { }
  let pushed = false; try { pushed = sh('git', ['rev-parse', '--short=7', `origin/${branch}`]) === sha } catch (_) { }
  const owner = R.split('/')[0]; let pr = null, comments = [];
  const prs = JSON.parse(sh('gh', ['api', `repos/${R}/pulls?state=all&head=${owner}:${branch}`]));
  if (prs.length) { const p0 = prs.find(x => x.state === 'open') || prs[0]; pr = { number: p0.number, draft: p0.draft, merged: !!p0.merged_at };
    if (pr.merged) pr.covers = covers(p0.head.sha);
    comments = JSON.parse(sh('gh', ['api', `repos/${R}/issues/${pr.number}/comments?per_page=100`, '--jq', '[.[].body]'])) }
  let lessons = false; try { lessons = !!sh('git', ['diff', '--name-only', 'origin/main...HEAD', '--', '逃逸缺陷.md', '.claude/skills', '开发规矩.md', 'docs/adr']) } catch (_) { }
  return { branch, sha, ahead, pushed, pr, comments, lessons };
}
export function stopReason(input) {                                                           // 给 role_guard 的 Stop 钩子用：出任何错 → null
  try { return decide({ ...collect(), stopHookActive: !!input.stop_hook_active, off: process.env.NBQ_CLOSE_GUARD === '0' }) } catch (_) { return null }
}
