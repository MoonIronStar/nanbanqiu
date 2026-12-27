// 分支落后 main 多少、缺了哪些 PR 的一句话（11-25：feature2 的预览里看不到刚合并的 feature1，原因是分支切早了，
// 但没人一眼看得出来）。pr_state.sh status 调用；纯函数，便于单测。
//   node tools/lib/behind_main.mjs <落后个数> <waiting|-> <缺失的提交标题，每行一条>
import { pathToFileURL } from 'node:url';
import { realpathSync } from 'node:fs';
export function behindLine(behindBy, titles, waiting = false) {
  const n = Number(behindBy) || 0;
  if (n <= 0) return '✅ 已含最新 main（预览里能看到 main 上所有已合并的内容）';
  const prs = [...new Set((titles || []).map(t => (String(t).match(/\(#(\d+)\)\s*$/) || [])[1]).filter(Boolean))].map(x => '#' + x);
  // 12-21（R030，#1564 等真机期间头提交换了 6 次）：Ready / 等复核 / 等真机时，同步 main 会换头提交 = 绿色代跑（约 40 分钟）和独立复核作废；落后本身不是问题，除非冲突或同改文件
  if (waiting) return `ℹ️ 落后 main ${n} 个提交（Ready 等待中）：**不要为追 main 去同步**——换头提交会作废这次的代跑 / 复核 / 真机结论；只在冲突或 pr_merge 提示同改文件时才 bash tools/sync_main.sh`;
  return `⚠️ 落后 main ${n} 个提交，预览里看不到${prs.length ? '：' + prs.slice(0, 8).join(' ') + (prs.length > 8 ? ' 等' : '') : ''}（修：bash tools/sync_main.sh --always）`;
}
// macOS 的临时目录等是软链：import.meta.url 是真实路径，argv[1] 不是，先解开再比
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [n, w, ...rest] = process.argv.slice(2);
  console.log(behindLine(n, rest.join('\n').split('\n').filter(Boolean), w === 'waiting'));
}
