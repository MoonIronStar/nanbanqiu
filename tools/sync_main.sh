#!/usr/bin/env bash
# 「main 又前进了」的一条命令解法（11-11）：把最新 origin/main 并进当前分支并推上去，冲突时不留半成品。
#   bash tools/sync_main.sh           合并 → 推分支 → 提示等 CI（bash tools/ci_wait.sh）
#   bash tools/sync_main.sh --check   只看（--dry 同义）：main 多了什么、和本分支改的文件重不重叠、会不会冲突（不改任何东西）
#   bash tools/sync_main.sh --always  一定要合（要 main 的新脚本 / 别人的改动）。不带它时：闸门本来就会放行、或 PR 还是草稿且能干净合并 → 不合
#     （12-27 基线：7 天已合 PR 共 533 次并 main，约 1/5 本可不并、约 1/5 在草稿期，白换提交号、白跑 CI）
# 为什么：11-11 数据——近 14 天约 55 次「合并 origin/main，为快进合并做准备」，每次手工 fetch / merge / push / 轮询。
# 冲突：只有 .gitattributes 里登记的（*.list、tests/run_all.mjs 两边各加一行）和「旧分支带着已不入库的生成文件」自动处理；其余列出文件后 merge --abort，由作者判断。
set -eu
# 01-02：参数认不出就退出 2，绝不当默认动作往下走（同 pr_merge.sh 误合 #2231；守卫 unit/tool_args）
case "$*" in ""|--check|--always) ;; --dry) set -- --check;; *) echo "❌ 不认识的参数：$*（只有 --check / --dry：只看；--always：一定合）。没有合并、没有推送。"; exit 2;; esac
# 用 git 找仓库根目录，不用 $0：旧分支没有本脚本时按文档用管道运行（git show origin/main:tools/sync_main.sh | bash），
#   那时 $0 是 bash，dirname/.. 会跑到仓库外的上一层（11-11 协作者实测；上一层若也是仓库，就会在错的仓库里合并推送）
R=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "❌ 当前目录不在 git 仓库里：先 cd 到 nanbanqiu 仓库再运行"; exit 1; }
cd "$R"
B=$(git rev-parse --abbrev-ref HEAD)
case "$B" in main|staging|HEAD) echo "❌ 不在功能分支上（现在是 ${B}）"; exit 1;; esac
[ -z "$(git status --porcelain)" ] || { echo "❌ 工作区有没提交的改动，先提交或处理"; exit 1; }
# 12-09（#1155）：远端分支名优先取上游（@{upstream} 在 origin 上时），没有上游才用本地名——本地名和上游不同时，按本地名推会新建一个远端分支（误建 sw-cache-icon180-wt）
UP=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || true)
case "$UP" in origin/?*) RB="${UP#origin/}";; *) RB="$B";; esac
[ "$RB" = "$B" ] || echo "ℹ️ 本地分支 $B 跟踪远端 ${RB}：推送到 ${RB}"
git fetch -q origin main
# 11-19（#410 试点 ③）：浅克隆里 HEAD..origin/main 会把没连上的历史也数进去（谎报「多 N 个提交」）→ 先加深再数
[ "$(git rev-parse --is-shallow-repository 2>/dev/null)" = true ] && { git fetch -q --depth=300 origin main "$RB" 2>/dev/null || true; }
n=$(git rev-list --count HEAD..origin/main)
# 本地和远端一致 = 这次只推合并提交，本就要重跑 tests → 替它带原因；带着没推的新提交就照常过 pre-push 的拦截
[ "$(git ls-remote origin "refs/heads/$RB" 2>/dev/null | cut -f1)" != "$(git rev-parse HEAD)" ] || export NBQ_REPUSH="${NBQ_REPUSH:-sync_main 合并 main 以便快进}"
[ "$n" -gt 0 ] || { echo "✅ $B 已包含最新 main，不用合"; exit 0; }
base=$(git merge-base HEAD origin/main 2>/dev/null) || { git fetch -q --deepen=200 origin main "$RB" 2>/dev/null || true; base=$(git merge-base HEAD origin/main); }
theirs=$(git -c core.quotepath=off diff --name-only "$base" origin/main | sort); mine=$(git -c core.quotepath=off diff --name-only "$base" HEAD | sort)
both=$(comm -12 <(echo "$theirs") <(echo "$mine") | grep . || true)
echo "main 比 $B 多 $n 个提交，改了 $(echo "$theirs" | grep -c .) 个文件；其中和本分支同改的：${both:-无}"
if ! echo "$theirs" | grep -qvE '\.md$'; then echo "ℹ️ main 多出来的只有 *.md（文档）"; fi
GEN='^(南伴球_(PWA|Web|后台)\.html|server/migrations/_bundle\.sql)$'   # 生成文件（ADR 0011 起不入库）：旧分支带着它们 → modify/delete 冲突，合并时自动跟着 main 删
CLEAN=0
if git merge-tree --write-tree HEAD origin/main >/dev/null 2>&1; then CLEAN=1; echo "✅ 能干净合并"; else
  CF=$(git -c core.quotepath=off merge-tree --write-tree --name-only HEAD origin/main 2>/dev/null | sed -n '2,/^$/p' | grep -v '^$' || true)
  if [ -n "$CF" ] && ! echo "$CF" | grep -qvE "$GEN"; then echo "✅ 只有生成文件冲突（会自动跟着 main 删除）：$(echo "$CF" | tr '\n' ' ')"; else
  echo "⚠️ 会有冲突："; echo "$CF" | head -10 | sed 's/^/    /'
  [ "${1:-}" = "--check" ] || { echo "没有改动；要手工解决：git merge origin/main"; exit 3; }; fi
fi
[ "${1:-}" = "--check" ] && exit 0
if [ "${1:-}" != "--always" ] && [ "$CLEAN" = 1 ]; then
  # 放宽判断只信和 main 一致的 merge_drift.sh（分支改过它就照常合，不会比闸门松）
  if git diff --quiet origin/main HEAD -- tools/merge_drift.sh 2>/dev/null && why=$(bash tools/merge_drift.sh HEAD origin/main 2>/dev/null); then
    echo "ℹ️ 不用合：${why}（闸门会放行）。确实要 main 的新内容：bash tools/sync_main.sh --always"; exit 0; fi
  # 草稿不追 main：转 Ready / land_pr 时再合。读不到就照常合
  if slug=$(node tools/lib/repo.mjs 2>/dev/null) && [ "$(gh api "repos/$slug/pulls?state=open&head=${slug%%/*}:$RB" --jq '.[0].draft' 2>/dev/null)" = true ]; then
    echo "ℹ️ 不用合：PR 还是草稿且能干净合并（草稿期追 main 只会反复换提交号）。确实要：bash tools/sync_main.sh --always"; exit 0; fi
fi
git merge -q --no-edit -m "合并 origin/main，为快进合并做准备" origin/main || {
  U=$(git -c core.quotepath=off diff --name-only --diff-filter=U)
  # 11-11：生成文件（三个页面 HTML、_bundle.sql）ADR 0011 起不入库，main 已删；旧分支还带着修改 → modify/delete 冲突，答案永远一样：跟着 main 删掉
  if [ -n "$U" ] && ! echo "$U" | grep -qvE '^(南伴球_(PWA|Web|后台)\.html|server/migrations/_bundle\.sql)$'; then
    echo "ℹ️ 冲突只有生成文件（ADR 0011 起不入库）：跟着 main 删除 → $(echo "$U" | tr '\n' ' ')"
    echo "$U" | while IFS= read -r f; do git rm -q --cached -- "$f" 2>/dev/null || true; rm -f -- "$f"; done
    git -c core.quotepath=off diff --name-only --diff-filter=U | grep -q . && { echo "❌ [nbq:block:sync_main] 还有没解决的冲突"; git merge --abort; exit 3; }
    git commit -q --no-edit || { git merge --abort; exit 3; }
  else
    echo "❌ [nbq:block:sync_main] 合并冲突：$(echo "$U" | tr '\n' ' ')"; git merge --abort; echo "已 --abort，分支没变。"; exit 3
  fi; }
# 12-25（#1695 并 main）：run_all.mjs 是 merge=union，两边各改 import 时 git 报「能干净合并」，却留下 main 已删的导入（warnIfBusy）→ 推上去 CI 才红。推之前先加载一次（--list 只列不跑，约 0.1 秒），加载不了就撤回合并
if [ -f tests/run_all.mjs ] && git -c core.quotepath=off diff --name-only ORIG_HEAD HEAD 2>/dev/null | grep -qE '^tests/(run_all\.mjs|lib/)'; then
  e=$(node tests/run_all.mjs --list 2>&1 >/dev/null) || { echo "❌ [nbq:block:sync_main] 合并后 tests/run_all.mjs 加载不了（多半是 union 合并留下了过期的 import）："; printf '%s\n' "$e" | grep -m3 -E 'Error|does not provide' | sed 's/^/    /'
    git reset -q --keep ORIG_HEAD && echo "已撤回合并，分支没变；手工 git merge origin/main 后修好 import 再提交推送。"; exit 3; }
fi
node tests/lib/stamp.mjs restamp-merge 2>/dev/null || true   # 12-18（#1572 D）：文件不重叠、预演干净 → 沿用本机测试戳
git push -q origin "HEAD:refs/heads/$RB" && echo "→ 已合并并推送 ${RB}。下一步：bash tools/ci_wait.sh"
