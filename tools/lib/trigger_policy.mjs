// 定时任务护栏的纯函数（12-28）：建任务钩子（token_guard.mjs）和每周盘点共用。判据见 docs/历史/复盘/定时任务_方案.md。
// 只判断、只提示：不调用任何接口、不改任何任务。
const S = v => (typeof v === 'string' ? v : '');
// 否定从句里的动词不算（「不改代码、不开 PR」「不做：删除、force push」）
const WRITE = /合并|推送|推 ?main|删除|清理分支|发布|部署|开 ?PR|改文件|迁移|归档|force ?push|\bmerge\b|\bpush\b|\bdelete\b|\bdeploy\b|land_pr|pr_merge|update_trigger/gi;
export function writeVerbs(prompt) {
  const out = new Set();
  for (const c of S(prompt).split(/[。；;\n，,！!？?（）()]/)) for (const m of c.matchAll(WRITE)) if (!/只提案|只登记/.test(c) && !/不|别|禁|勿|\bnot?\b|\bnever\b|don't/i.test(c.slice(0, m.index))) out.add(m[0].toLowerCase());
  return [...out];
}
// 12-28 实跑：定时任务开的新会话没有 add_repo 工具，提示词里写接仓库步骤没用 → 只要提到仓库就提醒
export const needsRepo = p => /nanbanqiu|仓库|\bPR\b|\bIssue\b/i.test(S(p));
export const hasSecret = p => /gh[pousr]_[A-Za-z0-9]{20,}|\bsk-[\w-]{20,}|postgres(ql)?:\/\/[^\s:/]+:[^\s@]+@|\bAKIA[0-9A-Z]{16}\b|\beyJ[\w-]{15,}\.[\w-]{15,}\./.test(S(p)) || /[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(S(p).replace(/noreply@[\w.-]+/g, ''));
export function promptNotes(prompt) {
  const n = [], w = writeVerbs(prompt);
  if (needsRepo(prompt)) n.push('提示词提到仓库：定时任务开的新会话没有 add_repo 工具，提示词里写接仓库步骤没用。建好后到任务设置页挂上仓库，手动跑一次确认做成了，再停旧任务');
  if (w.length) n.push(`提示词可能会写（${w.join('、')}）：无人值守默认只读，写明「只读、只汇报」；确要写就逐项列出允许的动作`);
  if (hasSecret(prompt)) n.push('提示词里像是有密钥或个人信息：定时任务提示词长期保存，删掉');
  return n;
}
// create_trigger 的入参 → null（放行）| { deny } | { hint }。ctx = 本会话上下文 token；limit = 阈值（0 关掉按上下文的规则）
export function createDecision(inp, ctx, limit) {
  const i = inp || {};
  if (i.create_new_session_on_fire === true) { const n = promptNotes(i.prompt); return n.length ? { hint: n.join('；') } : null }
  const recurring = !!S(i.cron_expression), other = !!S(i.persistent_session_id), heavy = limit > 0 && ctx >= limit;
  if (!recurring && !other && !heavy) return null;
  const why = recurring ? '周期任务绑固定会话：每次触发都整段重读历史，而且越来越长（间隔超过 1 小时缓存也失效）' : other ? '要唤醒另一个会话（它多大不知道），触发时整段重读它的历史' : `本会话上下文已约 ${Math.round(ctx / 1000)}K，到点要整段重读`;
  return { deny: `${why}。改用 create_new_session_on_fire=true，并把接仓库步骤、只读边界写进提示词。只有「间隔不到 1 小时的短期跟进」或「必须靠本对话记忆」才绑会话。` };
}
export const key = i => [i?.name, i?.cron_expression, i?.run_once_at, i?.persistent_session_id].map(S).join('|');
