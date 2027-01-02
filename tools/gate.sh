#!/usr/bin/env bash
# 上线闸门（11-03）：这个提交的三项线上检查都过了，才算「已验证」。
#   bash tools/gate.sh [提交号，默认 HEAD]      退出码 0 = 三项都通过；否则列出哪项没过 / 没跑完 / 被取消
# 三项：tests-fast（静态+单元+数据库）· tests（浏览器）· smoke（线上冒烟）。被取消 / 没跑完都算没过——汇报「通过」前必须过这一关。
R=$(node "$(dirname "$0")/lib/repo.mjs")
# 11-29：认不出提交号 = 没过。原来 rev-parse 报错后照常往下走，三项全「不适用」、退出 0（压缩合并后还没 git fetch 就跑闸门撞到的假绿）
REF="${1:-HEAD}"
SHA=$(git rev-parse --verify -q "$REF^{commit}") || { git fetch -q origin main 2>/dev/null; SHA=$(git rev-parse --verify -q "$REF^{commit}"); } ||
  { echo "❌ 认不出提交 ${REF}（先 git fetch 或核对提交号；认不出 = 没过）"; exit 1; }
# 这个提交改了哪些文件。合并提交不能用 diff-tree（对合并提交默认没有输出，会被当成「没改东西」）。
# 已在 main 上的合并提交（PR 合并）和第一父提交比；还没进 main 的分支尖（sync_main 把 main 合进来的）要和 main 的分叉点比——
# 对 ^1 比会把 main 上已测过的改动算成这个分支的（只改文档的分支误报 ❌），还会漏掉分支自己被合并盖住的改动（12-01）。
changed() {
  if git rev-parse -q --verify "$SHA^2" >/dev/null; then
    local B=; git merge-base --is-ancestor "$SHA" origin/main 2>/dev/null || B=$(git merge-base "$SHA" origin/main 2>/dev/null)
    # 12-22：sync_main 的「合并 origin/main，为快进合并做准备」提交快进进 main 后，^2 是旧 main：和 ^2 比才是 PR 自己的改动（对 ^1 比得到的是 main 带来的，smoke 误报 ❌）
    # 12-29：「Update branch」按钮 / 机器人把 main 合进分支的默认说明（Merge branch 'main' into …）是同一种情况（917e65bd 误报缺 smoke）
    [ -z "$B" ] && git log -1 --format=%s "$SHA" | grep -qE "^(合并 origin/main|Merge (remote-tracking )?branch '(origin/)?main' into )" && B="$SHA^2"
    git -c core.quotepath=off diff --name-only "${B:-$SHA^1}" "$SHA"
  else git -c core.quotepath=off diff-tree --no-commit-id --name-only -r --root "$SHA"; fi 2>/dev/null
}
ok=0
# 11-05：推 main 只在改了这些路径时才触发 smoke（与 .github/workflows/smoke.yml 的 paths 保持一致，tests/unit/ci_paths 盯着）；
# 只改 tools / 文档的提交没有 smoke 运行记录是正常的，显示「不适用」，不是 ❌。
smoke_triggered() {
  # 11-09：core.quotepath=off——git 默认把中文文件名加引号输出（"南伴球_PWA.html"），结尾的引号会让 *.html 匹配不上（同 pr_merge.sh 的 #100）
  changed | grep -qE '^(src/.*|.*\.html|sw\.js|functions/.*|server/.*|tools/site\.mjs|tools/smoke_prod\.mjs)$'
}
# 11-13（#266）：tests-fast / tests 也按 paths 触发（两份 paths 一致，ci_paths 盯着）；只改文档的提交没有运行记录 = 「不适用」。
# 下面两个正则要和 tests-fast.yml 的 push.paths 等价，tests/unit/ci_paths 拿每个已跟踪文件对照。
TESTS_RE='^(src/.*|.*\.(html|js|mjs|cjs|sql|py|json|jsonc|sh)|manifest\.webmanifest|tests/.*|\.github/(workflows|actions)/.*|\.githooks/.*|\.gitattributes|vendor/.*)$'
TESTS_EXCL='^marketing/icons/'
tests_triggered() {
  changed | grep -vE "$TESTS_EXCL" | grep -qE "$TESTS_RE"
}
# 12-05（#522）：main 上的 tests 可能整轮成功但浏览器分片被跳过（复用 PR 结果）——「跳过」不等于通过，要核对到绿色运行。
# 12-28：按工作流查，不查「这个提交的全部运行」——main 头提交上评论事件的运行能过百条，第一页装不下 push 的那轮，闸门假红「没有运行记录」
runs_url() { echo "repos/$R/actions/workflows/$1.yml/runs?head_sha=$2&per_page=100"; }
latest_id() { gh api "$(runs_url "$1" "$2")" --jq "[.workflow_runs[]|select(.path==\".github/workflows/$1.yml\" and ((.display_title // \"\")|test(\"visual-baseline|未测：草稿\")|not))]|sort_by(.created_at)|last|.id // empty" 2>/dev/null; }
shards_ran() { # 运行号：这次运行自己真的测过（浏览器分片，或轻量 PR 的 lite / posters）
  local n; n=$(gh api "repos/$R/actions/runs/$1/jobs?per_page=100" --jq '[.jobs[]|select(((.name|startswith("test (")) or .name=="lite" or .name=="posters") and .conclusion=="success")]|length' 2>/dev/null)
  [ "${n:-0}" -gt 0 ] 2>/dev/null; }
any_ran() { # 同一提交上别的绿色运行自己测过（例：直接推 main 跑过分片，之后的定时运行跳过）
  local i; for i in $(gh api "$(runs_url tests "$SHA")" --jq '[.workflow_runs[]|select(.path==".github/workflows/tests.yml" and .conclusion=="success" and ((.display_title // "")|test("visual-baseline|未测：草稿")|not))]|.[:6][].id' 2>/dev/null); do
    [ "$i" != "$1" ] && shards_ran "$i" && { echo "同一提交的运行 $i 测过"; return 0; }; done; return 1; }
reused() { # 运行号：本次没开分片 → 按 ci_reuse 的同一套规则找到 PR / 手动的绿色运行（同一提交 / 同内容 / PR 头提交），打印说明
  local out sum rc; out=$(mktemp); sum=$(mktemp)
  GITHUB_REPOSITORY="$R" GITHUB_RUN_ID="$1" GITHUB_OUTPUT="$out" GITHUB_STEP_SUMMARY="$sum" NBQ_PR_GREEN=1 bash "$(dirname "$0")/ci_reuse.sh" tests "$SHA" >/dev/null 2>&1
  grep -qx 'hit=1' "$out"; rc=$?; [ $rc = 0 ] && cat "$sum"; rm -f "$out" "$sum"; return $rc; }
# 11-20（#480）：某提交的运行被取消、但更新的 main 提交（包含它）同一工作流已绿 = 被后者覆盖，算过；找不到才仍按没过。
covered_by() {
  git merge-base --is-ancestor "$SHA" origin/main 2>/dev/null || return 1
  for N in $(git rev-list --reverse --max-count=5 "$SHA..origin/main"); do
    C=$(gh api "$(runs_url "$1" "$N")" --jq "[.workflow_runs[]|select(.path==\".github/workflows/$1.yml\")]|sort_by(.created_at)|last|\"\(.status) \(.conclusion // \"\")\"" 2>/dev/null)
    [ "$C" = "completed success" ] && { [ "$1" != tests ] || shards_ran "$(latest_id tests "$N")"; } && { echo "${N:0:7}"; return 0; }
  done; return 1
}
for W in tests-fast tests smoke; do
  L=$(gh api "$(runs_url "$W" "$SHA")" --jq "[.workflow_runs[]|select(.path==\".github/workflows/$W.yml\" and ((.display_title // \"\")|test(\"visual-baseline|未测：草稿\")|not))]|sort_by(.created_at)|last|\"\(.status) \(.conclusion // \"\")\"" 2>/dev/null); [ "$L" = "null " ] && L=""
  if [ "$L" = "completed success" ] && [ "$W" = tests ] && ID=$(latest_id tests "$SHA") && ! shards_ran "$ID"; then
    if WHY=$(any_ran "$ID" || reused "$ID"); then echo "✅ tests（本轮没开浏览器分片：${WHY}）"
    else echo "❌ tests：运行 $ID 没开浏览器分片，也查不到可复用的绿色运行（手动跑：gh workflow run tests.yml --ref main -f mode=quick）"; ok=1; fi
  elif [ "$L" = "completed success" ]; then echo "✅ $W"
  elif [ "$L" = "completed cancelled" ] && CB=$(covered_by "$W"); then echo "✅ ${W}（本轮被取消，由后续 main 提交 $CB 的绿灯覆盖）"
  elif [ -z "$L" ] && [ "$W" = smoke ] && ! smoke_triggered; then echo "⚪ smoke：不适用（这个提交没改会触发 smoke 的文件，见 smoke.yml 的 paths；定时冒烟另跑）"
  elif [ -z "$L" ] && [ "$W" != smoke ] && ! tests_triggered; then echo "⚪ ${W}：不适用（这个提交没改会触发测试的文件，见 $W.yml 的 paths）"
  else echo "❌ ${W}：${L:-没有运行记录}"; ok=1; fi
done
exit $ok
