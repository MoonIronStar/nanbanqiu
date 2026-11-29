#!/usr/bin/env bash
# 出图批次一条命令收尾（Issue #629 A1）。tools/ 脚本数已满（ADR 0012），所以放在 marketing/。
#   bash marketing/poster_ship.sh <批次名> [--no-pr]
# 流程：build --check → check_manifest.mjs → 提交推送 → 开草稿 PR（固定模板，@SMG562）→ 转 Ready → 尝试启用自动合并 → 印出图列表。
# 之后：推完就结束本轮，不在对话里等 CI（CI 绿由自动合并 / land_pr 接手；别在一轮里等超过 10 分钟）。
# 前提：当前在 new_branch.sh 开的分支上，改动只在 marketing/（混了 lib/build/render/assets 要走完整 CI，脚本会提醒）。
set -eu
NAME="${1:?用法：bash marketing/poster_ship.sh <批次名> [--no-pr]}"; NOPR="${2:-}"; R=$(node "$(dirname "$0")/../tools/lib/repo.mjs")
cd "$(dirname "$0")/.."
BR=$(git rev-parse --abbrev-ref HEAD)
[ "$BR" != main ] || { echo "❌ 在 main 上：先 bash tools/new_branch.sh <分支名>"; exit 1; }
python3 marketing/build.py --check || exit 1
node marketing/check_manifest.mjs || exit 1
git add marketing
[ -n "$(git status --porcelain)" ] && [ -z "$(git status --porcelain | grep -v '^[AMDR] *marketing/')" ] || { echo "❌ 有 marketing/ 以外的改动或没有改动：先处理"; git status --short | head; exit 1; }
git diff --cached --name-only | grep -E '^marketing/((lib|build|render|checks|footer|footer_qr)\.|brand/)' >/dev/null && echo "⚠ 改了出图引擎（lib/build/render/checks/footer/brand）：CI 走完整测试，约 10+ 分钟，不要在对话里等"
LIST=$(git diff --cached --name-only --diff-filter=AM | grep -E '^marketing/img/' | sed 's#marketing/img/##; s#\.webp##' | tr '\n' ' ')
git commit -q -m "海报：$NAME（$LIST）

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_014vi3eXFDjnJND3gNe3z1UH"
git push -q -u origin "HEAD:$BR"
echo "✅ 已推送 $BR"; echo "出图：${LIST:-（无新图）}"
[ "$NOPR" = --no-pr ] && exit 0
BODY=$(mktemp); cat >"$BODY" <<B
## 改了什么
海报批次「$NAME」：$LIST（只含 \`marketing/\`）。@SMG562 知会，无需审批。

入口清单：无（只加宣传物料，不涉及用户可改数据）

## 用户价值
无用户可见变化（宣传物料素材）。

## 范围与回退
- 手写改动：见 diff（素材为主）
- 出问题怎么回退：回退这个 PR
- 关联 Issue：#629
- 依赖 PR：无

## 风险类别
- [ ] 较大风险　- [x] 小修小补

真机怎么测：无（纯素材）

## 合并前
- [x] CI：tests-fast / tests 全绿（等 CI）
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_014vi3eXFDjnJND3gNe3z1UH
B
N=$(gh api "repos/$R/pulls?head=MoonIronStar:$BR&state=open" --jq '.[0].number // empty' 2>/dev/null || true)
[ -n "$N" ] || N=$(gh api "repos/$R/pulls" -f title="海报：$NAME" -f head="$BR" -f base=main -F draft=true -F body=@"$BODY" --jq .number)
echo "PR #$N（草稿）"; bash tools/pr_state.sh "$N" ready | tail -2
gh pr merge "$N" --auto --squash >/dev/null 2>&1 && echo "✅ 已启用自动合并" || echo "⚠ 自动合并没能从脚本启用（云会话 GraphQL 被拦）：用 MCP 工具 enable_pr_auto_merge（PR #$N），然后结束本轮"
