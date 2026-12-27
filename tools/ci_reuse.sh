#!/usr/bin/env bash
# CI 按提交复用测试结果（11-04）：推到 main 的提交如果已经在 PR / 分支上用同一个工作流测过并通过，就不再重跑。
# 只看「完全相同的提交号」——快进合并时 main 上的提交就是测过的那个提交；提交号不同（合并提交、rebase）一律重跑，所以不会漏测。
#   bash tools/ci_reuse.sh <工作流名>     在 Actions 里用（要 GH_TOKEN、GITHUB_REPOSITORY、GITHUB_SHA、GITHUB_RUN_ID）
#   输出：hit=1 / hit=0 写进 ${GITHUB_OUTPUT}；命中时把复用的是哪次运行写进摘要
# 11-10：提交号不同但 tree 相同（压缩 / rebase 合并）也复用，见 find_id 下面。
# 不复用：手动重拍截图基准的运行（visual-baseline，没有跑测试）、失败 / 取消 / 没跑完的运行、本次运行自己。
set -u
W="$1"; SHA="${2:-$GITHUB_SHA}"; OUT="${GITHUB_OUTPUT:-/dev/stdout}"
# NBQ_PR_GREEN=1（gate.sh 核对「跳过」时用）：不认 push 运行——它自己可能就是跳过的，不能拿跳过证明跳过
# merge_group（ADR 0038 阶段 2）：队列 squash 合入后 main 的提交号就是队列里测过的那个 → 同样按提交号复用
EV='"pull_request","push","workflow_dispatch","merge_group"'; [ "${NBQ_PR_GREEN:-}" = 1 ] && EV='"pull_request","workflow_dispatch","merge_group"'
find_id() { gh api "repos/$GITHUB_REPOSITORY/actions/runs?head_sha=$1&per_page=100" --jq "[.workflow_runs[]
  | select(.path==\".github/workflows/$W.yml\" and .status==\"completed\" and .conclusion==\"success\" and (.id|tostring)!=\"$GITHUB_RUN_ID\"
           and (.event as \$e | [$EV] | index(\$e))
           and ((.display_title // \"\")|test(\"visual-baseline|未测：草稿\")|not))] | sort_by(.created_at) | last | .id // empty" 2>/dev/null; }
ID=$(find_id "$SHA"); VIA=""
# 11-10（ADR 0010）：协作者用压缩 / rebase 合并时 main 上的提交号和测过的不同，但内容（tree）相同 → 按「内容完全相同」复用。
#   只认「GitHub 记录的、关联到这个提交的 PR」的最新提交，且 tree 必须逐字相同；内容有任何不同（main 先前进了）一律重跑。
if [ -z "$ID" ]; then
  TREE=$(gh api "repos/$GITHUB_REPOSITORY/commits/$SHA" --jq .commit.tree.sha 2>/dev/null)
  for PS in $(gh api "repos/$GITHUB_REPOSITORY/commits/$SHA/pulls" --jq '.[].head.sha' 2>/dev/null); do
    [ -n "$TREE" ] && [ "$(gh api "repos/$GITHUB_REPOSITORY/commits/$PS" --jq .commit.tree.sha 2>/dev/null)" = "$TREE" ] || continue
    ID=$(find_id "$PS"); [ -n "$ID" ] && { VIA="（内容相同：PR 提交 ${PS:0:7}）"; break; }
  done
fi
# 12-05（#522）：只对 main 上的 tests（浏览器）：本提交就是某个 PR 的合并结果、且该 PR 头提交最新一次 PR 运行是绿的 → 浏览器分片不再重跑
#   （内容可能因 main 先前进而和测过的不同：由每天定时对最新 main 的浏览器测试兜底）。查不到 / 最新一次不是绿的 → 照常测。tests-fast 不走这条。
if [ -z "$ID" ] && [ "$W" = tests ] && { [ "${GITHUB_REF:-}" = refs/heads/main ] || [ "${NBQ_PR_GREEN:-}" = 1 ]; }; then
  PS=$(gh api "repos/$GITHUB_REPOSITORY/commits/$SHA/pulls" --jq "[.[]|select(.merged_at!=null and .base.ref==\"main\" and .merge_commit_sha==\"$SHA\")][0].head.sha // empty" 2>/dev/null)
  if [ -n "$PS" ]; then
    ID=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs?head_sha=$PS&event=pull_request&per_page=100" --jq "[.workflow_runs[]
      | select(.path==\".github/workflows/tests.yml\" and ((.display_title // \"\")|test(\"未测：草稿\")|not))]
      | sort_by(.created_at) | last | select(.status==\"completed\" and .conclusion==\"success\") | .id // empty" 2>/dev/null)
    [ -n "$ID" ] && VIA="（PR 头提交 ${PS:0:7} 已绿，已压缩合并；main 由定时浏览器测试兜底）"
  fi
fi
if [ -n "$ID" ]; then
  echo "hit=1" >> "$OUT"
  echo "这个提交（${SHA:0:7}）已在运行 [$ID](https://github.com/$GITHUB_REPOSITORY/actions/runs/$ID) 用同一套测试通过${VIA}，本次不重跑。" >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
  echo "::notice title=测试结果::复用运行 $ID 的结果（同一提交 ${SHA:0:7} 已通过）${VIA}"
else
  echo "hit=0" >> "$OUT"
fi
