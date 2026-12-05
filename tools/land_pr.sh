#!/usr/bin/env bash
# 落地一个 PR：收尾一条命令（11-09 起只管纯文档；11-23 扩成所有 PR，因为收尾提示原来停在「@所有者等审批」，见 逃逸缺陷.md 11-23）。
#   bash tools/land_pr.sh <PR 号>           真落地：全绿就合并（输出首行「将合并」，11-24 起）
#   bash tools/land_pr.sh <PR 号> --dry     只看检查、不动任何东西（不转 Ready、不合 main、不合并）；--check 是同义词
#   （11-24 逃逸：以为 --check 只检查，实际被忽略、真合并了 → 现在认这两个旗标，别的旗标一律拒绝）
# 流程：已合并→直接说 · 草稿→转 Ready（pr_state 核对描述）· 分支落后 main→先问 merge_drift.sh，可放宽就不动分支，否则合并 main 并推（纯文档 PR 或你正在这个分支上才做）·
#   等 CI（ci_wait）→ 复查 pr_merge --check，只在「还没跑完」时再等 → 全 ✅ 就用最新 main 上的 pr_merge.sh 合并 → 回帖「已合并」。
# 只有红线 / 要独立复核 / 4 类单向门（ADR 0012）才停下：自动发「交接」@ 所有者（写明卡在哪），不用另发；CI 红 / 描述没过 → 打印原因，退出 1，自己修了再跑。
# 为什么在最新 main 上跑 pr_merge.sh：旧分支上的旧脚本会把文档 PR 判成要跑测试，白烧 Actions（逃逸缺陷 11-09）。
set -u; N=""; DRY=0
export NBQ_REPUSH="${NBQ_REPUSH:-land_pr 合并 main 以便快进}"   # 这里的推送是为了合并，本就要重跑 tests（pre-push 否则会拦）
for a in "$@"; do case "$a" in --dry|--check) DRY=1;; -*) echo "❌ 不认识的旗标：${a}（只有 --dry / --check：只检查不合并）"; exit 2;; *) [ -z "$N" ] && N="$a" || { echo "❌ 多余参数：$a"; exit 2; };; esac; done
[ -n "$N" ] || { echo "用法：bash tools/land_pr.sh <PR 号> [--dry]"; exit 2; }
R=$(node "$(dirname "$0")/lib/repo.mjs"); cd "$(dirname "$0")/.."
# 整个脚本包进函数：中途 checkout 到别的分支会换掉本文件，bash 是边读边执行的，不包起来会读到新文件的内容
main() {
read -r ST MG DR REF SHA < <(gh api "repos/$R/pulls/$N" --jq '[.state,(.merged|tostring),(.draft|tostring),.head.ref,.head.sha]|join(" ")') || { echo "❌ 读不到 PR #$N"; exit 1; }
[ "$MG" = true ] && { echo "✅ #$N 已合并，无事可做"; exit 0; }
[ "$ST" = open ] || { echo "❌ #$N 已关闭，没合并"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "❌ 工作区有没提交的改动，先处理"; exit 1; }
START=$(git rev-parse --abbrev-ref HEAD); back() { git checkout -q "$START" 2>/dev/null || true; }
if [ "$DRY" = 1 ]; then   # 只检查：全程只读（fetch + 在 landing 上跑 pr_merge --check），不转 Ready、不推、不合并
  echo "🔎 --dry：只检查，不会合并 #$N"
  git fetch -q origin main; git checkout -q -B landing origin/main
  OUT=$(bash tools/pr_merge.sh "$N" --check 2>&1); back; printf '%s\n' "$OUT" | tail -15
  if printf '%s\n' "$OUT" | grep -q '^❌'; then echo "→ 现在不会合并（见上面的 ❌）"; exit 1; fi
  echo "→ 检查全绿：去掉 --dry 再跑就会真合并"; exit 0
fi
echo "▶ 将合并 #$N （真落地，全绿就合；只想看检查用 --dry）"
if [ "$DR" = true ]; then bash tools/pr_state.sh "$N" ready || { echo "❌ 转 Ready 没过（见上），修好再跑"; exit 1; }; fi
NON=$(gh api "repos/$R/pulls/$N/files" --paginate --jq '.[].filename' | grep -v '\.md$' || true)
git fetch -q origin main "$SHA"
git checkout -q -B landing origin/main   # 最新 main 上的 merge_drift.sh / pr_merge.sh
if ! git merge-base --is-ancestor origin/main "$SHA" && { [ -z "$NON" ] || [ "$START" = "$REF" ]; }; then
  # 11-29：落后不一定要合 main——merge_drift 判可放宽（只多文档 / 文件不重叠且预演干净）就认已测结果，别推新提交让 CI 重跑
  if DRIFT=$(bash tools/merge_drift.sh "$SHA" 2>&1); then echo "ℹ️ main 前进了，但${DRIFT}：不合 main、不重跑"
  else
    git checkout -q -B "$REF" "$SHA"
    git merge -q --no-edit -m "合并 origin/main，为快进合并做准备" origin/main || { git merge --abort; back; echo "❌ 合并冲突：#$N 要作者处理"; exit 3; }
    git push -q origin "HEAD:refs/heads/$REF" 2>&1 | grep -v '^remote:' || true
    SHA=$(git rev-parse HEAD); sleep 4   # 等 GitHub 更新 PR 的头提交
    git checkout -q -B landing origin/main
  fi
fi
[ -z "$NON" ] || bash tools/ci_wait.sh "$N" --timeout=420 | tail -6
# --check 里的红分三类：①还没跑完 → 等（最多 8 次，约 3 分钟）②不能快进（等 CI 期间 main 又前进了）→ 自己合 main 并推，重等 CI（最多 2 次）③其余立刻停
BAD=""; WAITS=0; SYNCS=0
while :; do
  git fetch -q origin main; git checkout -q -B landing origin/main   # 等 CI 期间 main 会前进，每轮都换到最新，否则 pr_merge 会报「检查脚本和 origin/main 不一致」
  OUT=$(bash tools/pr_merge.sh "$N" --check 2>&1); BAD=$(printf '%s\n' "$OUT" | grep '^❌' || true)
  [ -z "$BAD" ] && break
  if printf '%s' "$BAD" | grep -q '不能快进' && [ "$SYNCS" -lt 2 ] && { [ -z "$NON" ] || [ "$START" = "$REF" ]; }; then
    SYNCS=$((SYNCS + 1)); git checkout -q -B "$REF" "$SHA"; git fetch -q origin main
    git merge -q --no-edit -m "合并 origin/main，为快进合并做准备" origin/main || { git merge --abort; git checkout -q -B landing origin/main; back; echo "❌ 合并冲突：#$N 要作者处理"; exit 3; }
    git push -q origin "HEAD:refs/heads/$REF" 2>&1 | grep -v '^remote:' || true
    SHA=$(git rev-parse HEAD); sleep 4; git checkout -q -B landing origin/main; bash tools/ci_wait.sh "$N" --timeout=420 | tail -4; continue
  fi
  printf '%s' "$BAD" | grep -qE '还没有运行记录|in_progress|queued|pending|waiting' && [ "$WAITS" -lt 8 ] || break
  WAITS=$((WAITS + 1)); bash tools/ci_wait.sh "$N" --timeout=120 >/dev/null 2>&1
done
if [ -z "$BAD" ]; then
  bash tools/pr_merge.sh "$N"; rc=$?; back
  [ $rc -eq 0 ] && bash tools/pr_say.sh "$N" 已合并 "${SHA:0:7}" "按 ADR 0012 自助合并（非红线、检查全绿），无需所有者审批。" | tail -1
  exit $rc
fi
back; printf '%s\n' "$BAD"
if printf '%s' "$BAD" | grep -qE '改了红线文件|需要独立复核'; then
  OWN="@SMG562$(git show origin/main:.github/CO_OWNERS 2>/dev/null | grep -vE '^#|^$' | sed 's/^/ @/' | tr -d '\n')"
  bash tools/pr_say.sh "$N" 交接 "${SHA:0:7}" "$OWN 待你们：$(printf '%s' "$BAD" | head -2 | tr '\n' ' ')。其余检查已绿；你们点头后会话用 land_pr.sh 合并。" | tail -1
  echo "→ 红线 / 需复核：已自动发交接，等所有者；其余不用再通知"; exit 2
fi
echo "→ 不是所有者的事（CI 红 / 描述没过 / 不能快进等）：按上面原因修，推新提交后再跑 land_pr.sh（PR #$N 分支：${REF}）"; exit 1
}
main "$@"
