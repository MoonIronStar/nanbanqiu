// 分支落后 main 多少、缺了哪些 PR 的一句话（11-25：feature2 的预览里看不到刚合并的 feature1，原因是分支切早了，
// 但没人一眼看得出来）。pr_state.sh status 调用；纯函数，便于单测。
//   node tools/lib/behind_main.mjs <落后个数> <缺失的提交标题，每行一条>
export function behindLine(behindBy, titles) {
  const n = Number(behindBy) || 0;
  if (n <= 0) return '✅ 已含最新 main（预览里能看到 main 上所有已合并的内容）';
  const prs = [...new Set((titles || []).map(t => (String(t).match(/\(#(\d+)\)\s*$/) || [])[1]).filter(Boolean))].map(x => '#' + x);
  return `⚠️ 落后 main ${n} 个提交，预览里看不到${prs.length ? '：' + prs.slice(0, 8).join(' ') + (prs.length > 8 ? ' 等' : '') : ''}（修：bash tools/sync_main.sh）`;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [n, ...rest] = process.argv.slice(2);
  console.log(behindLine(n, rest.join('\n').split('\n').filter(Boolean)));
}
