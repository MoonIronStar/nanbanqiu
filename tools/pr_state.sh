#!/usr/bin/env bash
# PR 状态（草稿 / Ready）只由「PR 所属分支上的会话」改（11-12，#185 事故：同账号两个会话 22 秒内 Ready→草稿）。
#   bash tools/pr_state.sh <PR号> status|mine|ready|draft
#   mine = 被 PR 事件叫醒后的第一步（唤醒闸门）：是我的 PR → 退出码 0；不是 → 退出码 3，并告诉你该做什么。
#   take "原因" = 接手别的会话的 PR（同账号；原工作区干净且已推完）
# 规矩：一个会话 = 一个 Issue = 一个分支 = 这个分支上的 PR；当前检出的分支 ≠ PR 的分支 → 拒绝（别的会话只许留言）。
# 例外只有 NBQ_PR_OVERRIDE="原因"（所有者当场点头的），原因会写进 PR 留言留痕。
set -eu
PR="${1:?用法：bash tools/pr_state.sh <PR号> status|mine|take|ready|draft}"; ACT="${2:-status}"
# 01-02：参数认不出就退出 2，绝不当默认动作往下走（同 pr_merge.sh 误合 #2231；守卫 unit/tool_args）
case "$PR" in *[!0-9]*) echo "❌ 不认识的 PR 号：${PR}。没有改状态。"; exit 2;; esac
case "$ACT:$#" in status:[12]|mine:2|ready:2|draft:2|take:2|take:3) ;; *) echo "❌ 不认识的参数：${*:2}（动作只有 status|mine|take \"原因\"|ready|draft，没有只演练的旗标）。没有改状态。"; exit 2;; esac
case "$ACT:${3:-}" in take:-*) echo "❌ 接手的原因不能以 - 开头：$3。没有接手。"; exit 2;; esac
R=$(node "$(dirname "$0")/lib/repo.mjs")
. "$(dirname "$0")/lib/gh_read.sh"
P=$(gh api "repos/$R/pulls/$PR" --jq '[.head.ref,.draft,.state,.merged,.head.sha]|@tsv') || { gh_stop; echo "读不到 PR #$PR"; exit 1; }
read -r HEAD DRAFT STATE MERGED SHA <<<"$P"
FULL="$SHA"; SHA="${SHA:0:7}"
if gh api "repos/$R/git/ref/heads/$HEAD" --silent 2>/dev/null; then BR=在; else gh_stop; BR=已不在; fi   # 只有明确的 404 才走到「已不在」
echo "PR #$PR 分支 ${HEAD}（远端${BR}）｜ 头提交 $SHA ｜ 草稿=$DRAFT ｜ $STATE 已合并=$MERGED ｜ 当前检出分支 $(git rev-parse --abbrev-ref HEAD)"
# 11-25：开着的 PR 顺带报「落后 main 几个提交、缺哪些 PR」——预览里看不到刚合并的东西，多半是分支切早了
if [ "$STATE" = open ]; then
  BEHIND=$(gh api "repos/$R/compare/main...$HEAD" --jq .behind_by 2>/dev/null || echo 0)
  MISS=""; [ "${BEHIND:-0}" -gt 0 ] && MISS=$(gh api "repos/$R/compare/$HEAD...main" --jq '.commits[].commit.message|split("\n")[0]' 2>/dev/null || true)
  node "$(dirname "$0")/lib/behind_main.mjs" "${BEHIND:-0}" "$([ "$DRAFT" = false ] && echo waiting || echo -)" "$MISS"
fi
# 向人汇报 PR / 分支现状（在不在、合没合、最新提交号）之前跑 status，数字从这里抄，不凭记忆、不转述别的脚本的提示（11-12：误报「分支没删掉」「最新提交 616ae0b」两次都是没核对）
[ "$ACT" = status ] && exit 0
# 12-25：接手别的会话的 PR（原会话已结束 / 批量收尾）。只接同一账号开的；原工作区要干净、没有没推的提交；留言【接手 PR】后本工作区检出该分支
if [ "$ACT" = take ]; then
  why="${3:?用法：pr_state.sh <PR号> take \"原因\"}"
  who="$(gh api "repos/$R/pulls/$PR" --jq .user.login)"; me="$(gh api user --jq .login)"; gh_stop
  [ "$who" = "$me" ] || { echo "⛔ 别人账号开的 PR 不接手：用 pr_say.sh 留言请对方处理"; exit 2; }
  [ -z "$(git status --porcelain)" ] || { echo "⛔ 本工作区有没提交的改动"; exit 2; }
  git fetch -q origin "$HEAD"
  old=$(git -c core.quotepath=off worktree list --porcelain | awk -v b="branch refs/heads/$HEAD" '/^worktree /{w=substr($0,10)} $0==b{print w}')
  [ -z "$old" ] || [ -z "$(git -C "$old" status --porcelain)" ] || { echo "⛔ 原工作区 $old 有没提交的改动：让那边先提交推送"; exit 2; }
  ! git rev-parse -q --verify "refs/heads/$HEAD" >/dev/null || git merge-base --is-ancestor "refs/heads/$HEAD" FETCH_HEAD || { echo "⛔ 本地分支 $HEAD 有没推的提交：让原会话先推"; exit 2; }
  bash tools/pr_say.sh "$PR" "接手 PR" "$SHA" "${why}（原会话不要再改状态或推送）"
  if git rev-parse -q --verify "refs/heads/$HEAD" >/dev/null; then git checkout -q --ignore-other-worktrees "$HEAD"; git merge -q --ff-only FETCH_HEAD
  else git checkout -q -b "$HEAD" "origin/$HEAD"; fi
  echo "✅ 已接手 #${PR}（分支 ${HEAD}）${old:+；原工作区 $old 别再动}"; exit 0
fi
if [ "$ACT" = mine ]; then
  [ "$(git rev-parse --abbrev-ref HEAD)" = "$HEAD" ] && { echo "✅ 是我的 PR（分支 ${HEAD}）"; exit 0; }
  echo "⛔ 不是我的 PR（它属于分支 ${HEAD}）：要接手（原会话已结束 / 批量收尾）bash tools/pr_state.sh $PR take \"原因\"；否则不改状态、不推提交、不回机器人评论；有话用 bash tools/pr_say.sh 留一条带标签的评论；然后取消订阅这个 PR 的活动。"; exit 3
fi
[ "$STATE" = open ] || { echo "PR 不是 open，不改状态"; exit 1; }
if [ "$(git rev-parse --abbrev-ref HEAD)" != "$HEAD" ]; then
  if [ -z "${NBQ_PR_OVERRIDE:-}" ]; then
    echo "⛔ 这个 PR 属于分支 $HEAD 的会话。你不在这个分支上：不要改它的草稿 / Ready 状态。"
    echo "   要它改：在 PR 上留言【请转草稿】/【请转 Ready】+ 理由，由所属会话自己改（见 docs/协作分工.md §1b）。"
    echo "   要接手（原会话已结束 / 批量收尾）：bash tools/pr_state.sh $PR take \"原因\""
    echo "   如果这个 PR 就是你这个会话开的：先 git checkout -B $HEAD origin/${HEAD}（浅克隆先 git fetch --depth=50 origin +refs/heads/$HEAD:refs/remotes/origin/${HEAD}），再重跑本命令。[nbq:block:pr_state_branch]"
    exit 2
  fi
  gh pr comment "$PR" -R "$R" --body "【越权改状态】${ACT}：${NBQ_PR_OVERRIDE}（所有者点头）" >/dev/null
fi
# 转 Ready 前先核对 PR 描述（风险类别 / 入口清单等）：别等到 pr_merge --check 才发现（逃逸：描述没勾风险类别）
if [ "$ACT" = ready ] && [ "$DRAFT" = true ] && [ -z "${NBQ_PR_OVERRIDE:-}" ]; then
  node tools/pr_body_check.mjs "$PR" || { [ $? != 3 ] || exit 7; echo "⛔ PR 描述没过核对（见上），先改描述再转 Ready；PR 模板：.github/pull_request_template.md"; exit 4; }
fi
# 12-05（#522）：本地测过再转 Ready——改了代码（口径同 pre-push：不含 marketing / 文档 / 图片）→ PR 头提交要有「相关测试全绿」戳。
# 跑不了本地测试（云会话装不了浏览器等）：先 bash tools/ci_wait.sh --local <PR号> 在 GitHub 上代跑同一条命令（.github/workflows/local-tests.yml），
#   这里认「成功、标题含 PR 头完整提交号、从 main 或 PR 自己的分支触发」的那次运行 = 本机测过，并把链接留在 PR 上（12-12，#1300 卡在云端没浏览器）。
#   代跑也不行才用 NBQ_UNTESTED="原因"，原因会留在 PR 上。
if [ "$ACT" = ready ] && [ "$DRAFT" = true ]; then
  why=""
  if FILES=$(gh api "repos/$R/pulls/$PR/files" --paginate --jq '.[].filename'); then
    if printf '%s\n' "$FILES" | grep -vE '^marketing/|\.(md|png|jpg)$' | grep -q .; then
      git cat-file -e "$FULL^{commit}" 2>/dev/null || git fetch -q origin "$HEAD" 2>/dev/null || true
      want=$(git rev-parse -q --verify "$FULL^{tree}" 2>/dev/null) || want=""
      [ -n "$want" ] && [ "$(cat "$(git rev-parse --git-dir)/nbq_changed_ok" 2>/dev/null)" = "$want" ] || why="PR 改了代码，头提交 $SHA 没有「相关测试全绿」记录"
      # 12-18（#1572 C，ADR 0032）：公共层兜底命中时转 Ready 只要冒烟集绿（run_all --smoke 盖的 nbq_smoke_ok；云端代跑标题以 @提交号·冒烟 结尾，见下），全量交 tests.yml；合并闸门（pr_merge：CI 全绿）不变
      [ -z "$why" ] || [ -z "$want" ] || [ "$(cat "$(git rev-parse --git-dir)/nbq_smoke_ok" 2>/dev/null)" != "$want" ] || { echo "ℹ️ 本机冒烟集已绿（公共层兜底只要冒烟，全量交 CI：ADR 0032）"; why=""; }
    fi
  else why="读不到 PR 改了哪些文件，没法核对"; fi
  if [ -n "$why" ]; then   # 本机测试云端代跑（同一提交、绿）也算
    cloud_of() { gh api "repos/$R/actions/workflows/local-tests.yml/runs?event=workflow_dispatch&status=success&per_page=100" --jq ".workflow_runs[]|select(.display_title|endswith(\"@$1\"))|[.head_branch,.html_url]|@tsv" 2>/dev/null | while IFS=$'\t' read -r b u; do if [ "$b" = main ] || [ "$b" = "$HEAD" ]; then echo "$u"; break; fi; done; }
    CLOUD=$(cloud_of "$FULL")
    [ -n "$CLOUD" ] || { CLOUD=$(cloud_of "${FULL}·冒烟"); [ -z "$CLOUD" ] || echo "ℹ️ 云端冒烟代跑已绿（公共层兜底只要冒烟，全量交 CI：ADR 0032）"; }
    # 12-15（#1407 反复落后 main）：绿色代跑绑死提交号，sync_main 合一次 main 就换号、重跑约 40 分钟，而 main 约 20 分钟进一次 → 永远追不上。
    #   头提交是「合并 main」且 ① 第一父提交有绿色代跑 ② 第二父提交已在 origin/main ③ main 这侧改的文件和本分支改的文件无交集（同 sync_main 的「同改：无」）→ 认第一父的代跑。
    if [ -z "$CLOUD" ] && [ "$(git rev-list --parents -n1 "$FULL" 2>/dev/null | wc -w)" -eq 3 ]; then
      P1=$(git rev-parse "$FULL^1") P2=$(git rev-parse "$FULL^2")
      if git merge-base --is-ancestor "$P2" origin/main 2>/dev/null && MB=$(git merge-base "$P1" "$P2" 2>/dev/null) \
         && [ -z "$(comm -12 <(git diff --name-only "$MB" "$P1" | sort) <(git diff --name-only "$MB" "$P2" | sort))" ]; then
        CLOUD=$(cloud_of "$P1"); [ -z "$CLOUD" ] || echo "ℹ️ 头提交是干净合并 main（同改文件：无）：沿用第一父提交 ${P1:0:7} 的代跑"
      fi
    fi
    if [ -n "$CLOUD" ]; then
      echo "✅ 本机测试：云端代跑 ${CLOUD}（@${SHA}）"; why=""
      gh api -X POST "repos/$R/issues/$PR/comments" -f body="【本机测试代跑】${SHA}：${CLOUD}" >/dev/null || echo "⚠️ 运行链接没能留到 PR 上，请在 PR 描述写：本机测试：云端代跑 ${CLOUD}（@${SHA}）"
    fi
  fi
  if [ -n "$why" ]; then
    [ -n "${NBQ_UNTESTED:-}" ] || gh_stop   # 明说了原因要跳过的照旧放行
    if [ -z "${NBQ_UNTESTED:-}" ]; then
      echo "❌ [nbq:block:ready_untested] 不转 Ready：${why}。"
      echo "   在本分支提交并推完，跑 node tests/run_all.mjs --changed=origin/main（全绿且工作区干净时自动盖戳），再转 Ready；本机起不了浏览器（云会话）：bash tools/ci_wait.sh --local ${PR} 云端代跑，绿了再转；都不行：NBQ_UNTESTED=\"原因\"。"
      exit 5
    fi
    echo "未跑相关测试就转 Ready，原因：${NBQ_UNTESTED}（${why}）"
    gh api -X POST "repos/$R/issues/$PR/comments" -f body="【未测转 Ready】${SHA}：$NBQ_UNTESTED" >/dev/null || echo "⚠️ 原因没能留到 PR 上，请手动补一条评论"
  fi
fi
# 11-19（#426/#427 同改 doc_budget.mjs，冲突 + tests 重跑一轮）：转 Ready 前看有没有别的开着的 PR 也在改同一批文件（只提醒，不拦）
if [ "$ACT" = ready ] && [ "$DRAFT" = true ]; then ov=$(node tools/overlap_check.mjs 2>/dev/null | grep '^⚠️ #' || true); [ -z "$ov" ] || echo "$ov"$'\n'"⚠️ [nbq:warn:overlap] 上面的 PR 和本 PR 改了同一批文件：先合一个，另一个再 bash tools/sync_main.sh；别各自转 Ready 后才撞冲突（冲突重推 = tests 重跑约 35 分钟）。"; fi
case "$ACT" in
  ready) [ "$DRAFT" = true ] || { echo "已经是 Ready"; exit 0; }; P=ready_for_review ;;
  draft) [ "$DRAFT" = false ] || { echo "已经是草稿"; exit 0; }; P=convert_to_draft ;;
  *) echo "动作只能是 status|ready|draft"; exit 1 ;;
esac
# 12-25：gh 偶发 Abort trap: 6 让整个落地中止 → 最多 3 次；崩了但其实已经改成功的（草稿位已对）直接认
flip() { gh api -X POST "repos/$R/pulls/$PR/ccr/$P" >/dev/null 2>&1 || { [ "$ACT" = ready ] && gh pr ready "$PR" -R "$R"; }; }
WANT=$([ "$ACT" = ready ] && echo false || echo true)
for i in 1 2 3; do
  flip && break
  [ "$(gh api "repos/$R/pulls/$PR" --jq .draft 2>/dev/null)" != "$WANT" ] || break
  [ "$i" -lt 3 ] || { echo "改状态失败（CCR 路由和 gh 都不通，试了 3 次）"; exit 1; }
  echo "ℹ️ 改状态没成功，重试 $i/2"; sleep "${NBQ_RETRY_SLEEP:-5}"
done
echo "✅ PR #$PR → $ACT"
# #1912 第 2 项：合并机器人只看带「自动合并」标签的 PR。只在状态真的变了时贴 / 摘——手动摘掉 = 暂缓，重跑 ready 不会贴回
L=自动合并; LU="repos/$R/issues/$PR/labels"
if [ "$ACT" = ready ]; then
  if gh api -X POST "$LU" -f "labels[]=$L" >/dev/null 2>&1; then echo "🏷️ 已贴「${L}」标签（要暂缓合并就摘掉）"
  else echo "⚠️ 「${L}」标签没贴上（合并机器人看不到这个 PR）：到 PR 网页上手动贴"; fi
elif ! err=$(gh api -X DELETE "$LU/%E8%87%AA%E5%8A%A8%E5%90%88%E5%B9%B6" 2>&1) && ! printf '%s' "$err" | grep -q 'HTTP 404'; then
  echo "⚠️ 「${L}」标签没摘掉（草稿期间机器人不会合）：到 PR 网页上手动摘"
fi
