#!/usr/bin/env bash
# 合并 PR（11-04）：只允许「快进」——把 PR 最新提交原样推成 main，main 上的提交号 = 测过的提交号，
# 所以合并后 tests / tests-fast 直接复用 PR 上的结果（tools/ci_reuse.sh），不重跑；GitHub 会自动把 PR 标成已合并。
#   bash tools/pr_merge.sh <PR 号>            核对全部通过才推；任何一项不满足就停，并说明怎么补
#   bash tools/pr_merge.sh <PR 号> --check    只核对，不推；--dry 是同义词（和 land_pr.sh 一致）
#   别的旗标、多余参数、缺 PR 号 → 退出 2，一次 GitHub 请求都不发（01-02 逃逸：--dry 被静默忽略，误合红线 #2231）
# 核对：① PR 打开着、目标是 main；② main 是 PR 提交的祖先（能快进；不能就先 rebase 到最新 main 再推，等测试重跑）；
#   ③ 这个提交的 tests-fast、tests 都通过（没跑完 / 失败 / 取消都不行）；
#   ④ 动到了 schema.sql 或 server/migrations：db-parity 在库结构最后一次改动之后跑过且通过（迁移先在正式库跑；只多合并 main 不作废）；
#   ⑤ PR 描述有「入口清单」，较大风险的 PR 真机两项（刷新后还在 / 换设备登录还在）已勾（tools/pr_body_check.mjs --merge）；
#   ⑥ 本地工作区干净（不会把没提交的东西当成测过的）。
#   ⑦ 级别（ADR 0010，tools/decision_card.mjs 按 CODEOWNERS 判定）：改了红线 → 只有所有者能合；需独立复核的路径 → PR 上要有「独立复核：通过 <提交号前 7 位>」留言；其余自助合并。
#   ⑧ 发布暂停标记：后台开着 off_release_hold 时不合并（回滚后防被下一次合并盖掉；读不到 = 不暂停；热修 NBQ_HOLD_OVERRIDE="原因" 放行并在 PR 留言，ADR 0016 修订 2）。
#   所有者：快进推 main（绕过规则，提交号不变）；main 前进但 tools/merge_drift.sh 判可放宽时，所有者也走下面的压缩合并（11-11）。协作者：不能直推 main，改用 REST 压缩合并（带 sha 守卫，只合测过的那个提交）；主分支会重跑一次测试。
# 全部满足才推；推送时自动带 NBQ_UNTESTED="PR #N CI 已绿 tests-fast#运行号 tests#运行号 @提交号"（pre-push 闸门认作 PR 上已测过，不再要求本地戳）。
# 合并后再跑：bash tools/gate.sh <提交号>（tests-fast · tests · smoke 三项）才算上线。
set -u
N=""; CHECK=""   # 参数先认完再做别的：认不出就停，绝不当成「真合并」往下走
for a in "$@"; do case "$a" in --dry|--check) CHECK="--check";; -*) echo "❌ 不认识的旗标：${a}（只有 --check / --dry：只核对不合并）。没有合并。"; exit 2;; *) [ -z "$N" ] && [ -n "$a" ] && N="$a" || { echo "❌ 多余参数：${a:-（空）}。没有合并。"; exit 2; };; esac; done
[ -n "$N" ] || { echo "用法：bash tools/pr_merge.sh <PR 号> [--check|--dry]"; exit 2; }
R=$(node "$(dirname "$0")/lib/repo.mjs")
cd "$(dirname "$0")/.."
. tools/lib/gh_read.sh
CI_IDS=""; bad=0; no() { gh_stop; echo "❌ $*"; bad=1; }; yes() { gh_stop; echo "✅ $*"; }   # 下结论前先看读接口有没有失败
P=$(gh api "repos/$R/pulls/$N" --jq '[.state, .base.ref, .head.ref, .head.sha, (.merged|tostring), (.head.repo.full_name // "-"), .title]|join(" ")') || { gh_stop; echo "读不到 PR #$N"; exit 2; }
read -r STATE BASE HEAD SHA MERGED HREPO TITLE <<<"$P"
# 12-27（#1912）：调用方（合并机器人）先 --check 再真合并，两次各读一次 PR 头；中间有人推了新提交就停
[ -z "${NBQ_EXPECT_SHA:-}" ] || [ "$SHA" = "$NBQ_EXPECT_SHA" ] || { echo "❌ PR 头提交变了（要合的是 ${NBQ_EXPECT_SHA:0:7}，现在是 ${SHA:0:7}）：重新核对"; exit 1; }
# 11-10（#158）：合并后删 head 分支——不留已合并分支。跳过：fork 的分支、main/staging、叠加 PR 的目标（删了会关掉上面的 PR）、合并后又有人推过的
drop_branch() {
  case "$HEAD" in main|staging) return 0;; esac; [ "$HREPO" = "$R" ] || return 0
  [ "$(gh api "repos/$R/pulls?state=open&base=$HEAD" --jq length 2>/dev/null)" = 0 ] || { echo "ℹ️ 分支 $HEAD 是开着的叠加 PR 的目标，先不删"; return 0; }
  [ "$(gh api "repos/$R/git/ref/heads/$HEAD" --jq .object.sha 2>/dev/null)" = "$SHA" ] || { echo "ℹ️ 分支 $HEAD 合并后又有新提交，没删（node tools/branch_prune.mjs 会列出）"; return 0; }
  # 11-12：仓库开着「合并后自动删分支」（delete_branch_on_merge），GitHub 常常比这里先删（事件记在合并的人名下）：删失败先看分支还在不在，别误报「没删掉」
  # 11-13（#267 #270）：云端会话的代理 REST 删引用和 git push --delete 都 403，只能等 GitHub「合并后自动删分支」（异步，刚合完还查得到）→ 隔 3 秒再看，最多 5 次；
  #   本地电脑上的会话没有这层代理，git push --delete 能删
  # 11-13：new_branch.sh 在单分支克隆里给分支加过点名 fetch 规则；分支删了不清掉，之后每次 git fetch 都报错
  git config --unset-all remote.origin.fetch "^\+refs/heads/$HEAD:" 2>/dev/null || true
  local gone="🗑️ 分支 ${HEAD} 已删（恢复：git push origin $SHA:refs/heads/${HEAD}）"
  gh api -X DELETE "repos/$R/git/refs/heads/$HEAD" --silent 2>/dev/null && { echo "$gone"; return 0; }
  # pre-push 钩子默认拦「删远端分支」：这里是已核对过的已合并分支，带上放行原因
  NBQ_REWRITE="pr_merge #$N 删已合并分支" git push -q origin --delete "$HEAD" >/dev/null 2>&1 && { echo "$gone"; return 0; }
  for i in 1 2 3 4 5; do gh api "repos/$R/git/ref/heads/$HEAD" --silent 2>/dev/null || { echo "${gone}（GitHub 合并后自动删除）"; return 0; }; sleep 3; done
  echo "⚠️ 分支 $HEAD 15 秒后还在（云端会话删不了，GitHub 也还没自动删）：过几分钟 node tools/branch_prune.mjs 看；还在就由所有者 --apply"
}
[ "$STATE" = open ] && [ "$BASE" = main ] && yes "PR #$N 打开着，目标 main（分支 ${HEAD}，提交 ${SHA:0:7}）" || no "PR #$N 状态 $STATE / 目标 $BASE / 已合并 $MERGED"
git fetch -q origin main "$HEAD" 2>/dev/null; git fetch -q --unshallow 2>/dev/null || true
git cat-file -e "$SHA^{commit}" 2>/dev/null || git fetch -q origin "$SHA" 2>/dev/null
# 11-12：闸门只认 main 上的版本。本脚本和它执行的检查在工作区里跑，分支上改过（哪怕没提交）就可能被放宽；
#   .claude/settings.json 免确认放行本脚本的前提就是这一条（tests/unit/merge_gate_integrity 守着：执行到的脚本都要在名单里）
GATE="tools/pr_merge.sh tools/lib/repo.mjs tools/lib/gh_read.sh tools/lib/release_hold.mjs tools/pr_say.sh tools/merge_drift.sh tools/pr_body_check.mjs tools/lib/admin_lite.mjs tools/decision_card.mjs tools/review_state.mjs tools/review_carry.mjs .github/CODEOWNERS .github/CO_OWNERS"
GD=$(git diff --name-only origin/main -- $GATE 2>&1) && [ -z "$GD" ] || { echo "❌ 合并检查脚本和 origin/main 不一致（${GD:-读不到 origin/main}）：在最新 main 上跑  git checkout --detach origin/main && bash tools/pr_merge.sh $N"; exit 2; }
# 11-11（#125，所有者定）：main 前进了不一定要重合 main——只多文档、或文件完全不重叠且合并预演干净，就认 PR 上已测结果（tools/merge_drift.sh；库结构 / 闸门 / CI 永远严格）
RELAXED=0
if git merge-base --is-ancestor origin/main "$SHA" 2>/dev/null; then yes "可以快进（main 是这个提交的祖先）"
elif DR=$(bash tools/merge_drift.sh "$SHA" 2>&1); then RELAXED=1; yes "main 前进了，但${DR}；改用带 sha 守卫的压缩合并（合并后 main 自己再跑一次测试兜底，红了立刻 revert）"
else no "不能快进：main 有 PR 之外的新提交（放宽没过：${DR}）。在分支上  bash tools/sync_main.sh  合 main 并推分支（不用强推；分支太老没有这个脚本就  git show origin/main:tools/sync_main.sh | bash），等 PR 上的测试对新提交跑完再合并。已有的独立复核留言在「只多合并 main」时自动沿用（tools/review_carry.mjs）"; fi
# 11-07：只改 *.md 的 PR（没有任何文件会触发 tests / tests-fast 的 paths）不需要测试运行，别为文档白烧 25 分钟 Actions
CHG=$(git -c core.quotepath=off diff --name-only "$(git merge-base origin/main "$SHA" 2>/dev/null || echo origin/main)" "$SHA" 2>/dev/null)
# 11-26：不只 *.md——文档 + 图片 / 海报定稿等「没有任何文件命中 tests 的 paths」的 PR 同样没有运行记录，也不该为它跑测试（正则与 gate.sh 的 TESTS_RE 等价，tests/unit/ci_paths 盯着）
TESTS_RE='^(src/.*|.*\.(html|js|mjs|cjs|sql|py|json|jsonc|sh)|manifest\.webmanifest|tests/.*|\.github/(workflows|actions)/.*|\.githooks/.*|\.gitattributes|vendor/.*)$'
DOCS_ONLY=0; [ -n "$CHG" ] && ! echo "$CHG" | grep -vE '^marketing/icons/' | grep -qE "$TESTS_RE" && DOCS_ONLY=1
for W in tests-fast tests; do
  if [ "$DOCS_ONLY" = 1 ]; then yes "${W}：只改文档 / 图片等不触发测试的文件，不需要运行记录"; continue; fi
  L=$(gh api "repos/$R/actions/runs?head_sha=$SHA&per_page=100" --jq "[.workflow_runs[]|select(.path==\".github/workflows/$W.yml\" and ((.display_title // \"\")|test(\"visual-baseline|未测：草稿\")|not))]|sort_by(.created_at)|last|\"\(.status) \(.conclusion // \"\") \(.id)\"" 2>/dev/null)
  # 11-05：最新提交只改文档时 tests-fast 的 paths 不触发，没有任何运行记录——自动手动触发一次并等它跑完（--check 只提示，不触发）
  # 没有运行记录时 jq 输出的是「null  null」（三个字段都是 null），不是「null」——11-05 因此从没自动触发过
  if [ "$W" = tests-fast ] && case "$L" in null*|"") true;; *) false;; esac; then
    if [ "$CHECK" = "--check" ]; then echo "ℹ️ tests-fast 没有运行记录：正式合并时会自动手动触发并等待"
    else
      echo "ℹ️ tests-fast 没有运行记录（最新提交没碰它的 paths），手动触发 $HEAD 并等待…"
      gh api -X POST "repos/$R/actions/workflows/tests-fast.yml/dispatches" -f ref="$HEAD" >/dev/null 2>&1 || echo "  触发失败"
      for _ in $(seq 1 58); do sleep 10
        L=$(gh api "repos/$R/actions/runs?head_sha=$SHA&per_page=100" --jq "[.workflow_runs[]|select(.path==\".github/workflows/$W.yml\" and ((.display_title // \"\")|test(\"visual-baseline|未测：草稿\")|not))]|sort_by(.created_at)|last|\"\(.status) \(.conclusion // \"\") \(.id)\"" 2>/dev/null)
        case "$L" in "completed "*) break;; esac
      done
    fi
  fi
  case "$L" in "completed success "*) yes "$W 通过（运行 ${L##* }）"; CI_IDS="$CI_IDS $W#${L##* }";; "null"*|"") no "${W}：这个提交还没有运行记录";; *) no "${W}：$L";; esac
done
# 11-13（#252 事故）：workflow-lint 红了仍被放行合并——除 tests / tests-fast 外，这个提交上别的 PR 检查（每个工作流取最新一次）有「失败」也不能合
OF=$(gh api "repos/$R/actions/runs?head_sha=$SHA&event=pull_request&per_page=100" --jq '[.workflow_runs[]|select(.path|test("/tests(-fast)?\\.yml$")|not)]|group_by(.path)|map(sort_by(.created_at)|last)|map(select(.conclusion=="failure")|.name)|join("、")' 2>/dev/null)
[ -z "$OF" ] && yes "其他 PR 检查没有红的" || no "其他检查红了：${OF}（看注解修，推新提交）"
# 12-14（#1398 ②，#1395 复盘第 2 层）：Cloudflare 部署检查也是必过项——打包后启动即崩只在这里红，测试全绿照样合，线上卡旧版 5 小时。
#   停线：main 自己最新提交的部署是红的 → 只放行标题带「fix(部署)」的修复 PR，先把 main 修好再合别的
cf() { gh api "repos/$R/commits/$1/check-runs?check_name=Cloudflare%20Pages&per_page=20" --jq '[.check_runs[]|select(.app.slug=="cloudflare-workers-and-pages")]|sort_by(.started_at)|last|"\(.status) \(.conclusion // "") \(.started_at // "")"' 2>/dev/null; }
CF=$(cf "$SHA")
# 12-18（复盘）：Cloudflare 偶尔不回报结束，检查永远停在 in_progress（抽样 45 个 PR 头 1 个，#1546）——超过 30 分钟算卡住，不永久挡合并；main 部署红的停线仍兜底
#   时间换算兼容 GNU（云端）和 BSD（所有者的 Mac）；换算不了当作刚开始，照旧等
CFT=$(printf '%s' "$CF" | awk '{print $NF}'); CFS=$(date -u -d "$CFT" +%s 2>/dev/null || date -j -u -f '%Y-%m-%dT%H:%M:%SZ' "$CFT" +%s 2>/dev/null || date +%s)
case "$CF" in in_progress*|queued*) CFAGE=$(( $(date +%s) - CFS )); [ "$CFAGE" -gt 1800 ] && CF="stale $((CFAGE/60))";; esac
case "$CF" in "stale "*) yes "Cloudflare Pages：检查卡在进行中 ${CF#stale } 分钟没结束（Cloudflare 没回报结果，不当作失败）——合并后看 main 的部署，红了会停线";;
  "completed success"*) yes "Cloudflare Pages 部署通过";; "null"*|"") no "Cloudflare Pages：这个提交还没有运行记录（推送后约 1 分钟出现）";; *) no "Cloudflare Pages：$(printf '%s' "$CF" | sed -E 's/ *[0-9]{4}-[0-9]{2}-[0-9]{2}T[^ ]*$//')（打包或启动失败 = 合进 main 线上就停在旧版，#1395；点 PR 上这项看构建日志）";; esac
MAIN_SHA=$(git rev-parse origin/main 2>/dev/null); MCF=$([ -n "$MAIN_SHA" ] && cf "$MAIN_SHA")
case "$MCF" in "completed failure"*|"completed timed_out"*|"completed cancelled"*)
  case "$TITLE" in *"fix(部署)"*) yes "main 部署是红的（${MAIN_SHA:0:7}），本 PR 标了 fix(部署)：作为修复放行";;
    *) no "停线：main 最新提交 ${MAIN_SHA:0:7} 的 Cloudflare 部署是红的（线上没跟上 main）。先合修复 PR（标题带 fix(部署)），main 部署绿了再合本 PR";; esac;; esac
if [ -n "$(git diff --name-only origin/main "$SHA" -- schema.sql schema.d server/migrations ':!server/migrations/_bundle.sql')" ]; then   # 11-11：_bundle.sql 是生成文件（ADR 0011），不算库结构改动
  # db-parity 算不算数只有一份实现（11-13，#241）：以库结构最后一次改动为准，只多合并 main 不作废；tools/merge_gate.mjs 也调它
  read -r DS DID DT <<<"$(bash tools/merge_drift.sh --db-parity "$SHA")"
  # 11-19（#410 试点 ④）：提示给完整可复制命令（含确认词），不让人去翻文档找参数；staging-migrate 的 production 路径会在结束时自动触发 db-parity
  # 12-16 的「⓪ 先跑测试库」提示 12-18 起不要了：target=production 同一次运行先跑本分支的测试库（ADR 0012 补充 10）
  MIGCMD="gh workflow run staging-migrate.yml --repo $R --ref main -f target=production -f ref=$HEAD -f sha=${SHA:0:7}"; MVS=$(git -c core.quotepath=off diff --name-only --diff-filter=A origin/main "$SHA" -- server/migrations ':!server/migrations/_bundle.sql' | sed 's|.*/||; s|\.sql$||' | paste -sd, -)   # 12-21（#1603）：只核对本 PR 的迁移，别的未合并 PR 的不算红
  DBPCMD="gh workflow run db-parity.yml --repo $R --ref main -f confirm=production${MVS:+ -f ref=$HEAD -f mine=$MVS}"
  if [ "${DS:-}" = changed ]; then no "迁移在正式库执行过以后又改了内容：${DID:-}。记过的版本不会再执行——改回执行时的内容，把新改动放进新的迁移文件"
  elif [ "${DS:-}" = ok ]; then yes "改了数据库：db-parity 在库结构最后一次改动（${DT:-}）之后通过（运行 ${DID:-}）"; else no "改了数据库：需要在库结构最后一次改动（${DT:-?}）之后跑 db-parity 并通过（先在正式库跑迁移）。现在：${DID:-没有}"
    echo "    ① 正式库迁移（自动执行：先测试库、再正式库，结束自动跑 db-parity；撤不回的语句执行前自动备份，不用人批）：$MIGCMD"; echo "    ② 迁移已执行过、只补跑核对：$DBPCMD"
  # 12-18（ADR 0012 补充 10）：正式库迁移已授权自动执行——这里不再 @ 所有者；land_pr.sh 在其余检查全绿后自己触发并等结果，只有自动执行失败才 @
    echo "    → 用  bash tools/land_pr.sh $N  收尾：其余检查全绿后会自动跑测试库 → 正式库 → db-parity，不用等所有者"; fi
else yes "没改数据库结构，不需要 db-parity"; fi
PB=$(node tools/pr_body_check.mjs "$N" --merge 2>&1); PRC=$?; [ "$PRC" != 3 ] || { echo "$PB"; exit 7; }
[ "$PRC" = 0 ] && yes "PR 描述：入口清单 + 真机两项核对通过" || { no "PR 描述核对没过："; echo "$PB" | sed 's/^/    /'; }
ME=$(gh api user --jq .login 2>/dev/null || echo "")
case "$(echo "$CHG" | node tools/decision_card.mjs --level 2>/dev/null)" in
  owner) if [ "$ME" = SMG562 ]; then yes "改了红线文件：所有者本人合并"
    elif git show origin/main:.github/CO_OWNERS 2>/dev/null | grep -v '^#' | grep -qxF "$ME"; then   # 名单只认 main 上的版本
      if BAD=$(echo "$CHG" | node tools/decision_card.mjs --co-ok "$ME"); then yes "改了红线文件：共同所有者 $ME 合并（这些路径的 CODEOWNERS 行都写了他）"
      else no "改了红线文件：${BAD:-读不到 CODEOWNERS} 的 CODEOWNERS 行没写 ${ME}，要所有者（SMG562）合，在 PR 上说明后等点头"; fi
    else no "改了红线文件（CODEOWNERS）：只有所有者（SMG562）或共同所有者（.github/CO_OWNERS）能合，在 PR 上说明后等点头"; fi ;;
  review) PASS=$(gh api "repos/$R/issues/$N/comments" --paginate --jq '[.[]|{body, user: {login: .user.login, type: .user.type}, author_association}]' 2>/dev/null | node tools/review_state.mjs pass 2>/dev/null)   # 解析统一在 review_state.mjs（只认留言第一行，#201）
    if printf '%s\n' "$PASS" | grep -qx "${SHA:0:7}"; then yes "独立复核：已有「通过 ${SHA:0:7}」留言"
    elif CW=$(for o in $PASS; do r=$(node tools/review_carry.mjs "$o" "$SHA" origin/main 2>/dev/null) && { echo "沿用 $o 的复核——$r"; break; } || false; done) && [ -n "$CW" ]; then yes "独立复核：$CW"
    else no "需要独立复核：另开一个没看过本次过程的会话只读复核，在 PR 留言「独立复核：通过 ${SHA:0:7}」（写明看了什么、风险、怎么回退）"; fi ;;
  self) yes "自助合并：无红线、无需复核" ;;
  *) no "判不出改动级别（node tools/decision_card.mjs --level 没给出 self / review / owner）：单独跑它看报错" ;;   # #1283：脚本崩了不能当自助合并放行
esac
DIRTY=$(git -c core.quotepath=off status --porcelain)   # 11-29：拦下时点名文件——有一次拦完重跑又干净了，事后查不出是什么
[ -z "$DIRTY" ] && yes "本地工作区干净" || no "本地有没提交的改动：$(printf '%s' "$DIRTY" | head -5 | tr '\n' ' ')"
# 发布暂停标记（ADR 0016 修订 2 第 5–8 条）：回滚 / 事故期间后台开着 off_release_hold → 不合并（流程闸门）；读不到 = 不暂停，只提示；退出码 3 才算拦
HM=$(node tools/lib/release_hold.mjs --gate 2>&1); HR=$?
if [ "$HR" = 3 ]; then no "$HM"
elif [ -z "$HM" ] && [ "$HR" = 0 ]; then yes "发布没有暂停（后台开关 off_release_hold 关）"
else echo "ℹ️ ${HM:-未能核对暂停标记}"
  # 带原因放行的要留痕：只给真合并记账，--check 不发
  [ "$CHECK" = "--check" ] || ! printf '%s' "$HM" | grep -q 'NBQ_HOLD_OVERRIDE' || bash tools/pr_say.sh "$N" 暂停放行 "${SHA:0:7}" "$HM" >/dev/null 2>&1 || true; fi
# 11-19：有运行在等审批 / 排队就顺带列出（只提示不拦；留言 @ 审批人由定时的 queue-watch 工作流发）
bash tools/ci_wait.sh --stuck --min=5 2>/dev/null | grep -E '^(⏸|⏳)' | head -3 | sed 's/^/ℹ️ /' || true
gh_stop
[ $bad = 0 ] || { echo "→ 有没满足的项，没有合并。$([ "$CHECK" = "--check" ] || echo " [nbq:block:pr_merge]")"; exit 1; }   # 只给真合并记账，--check 等 CI 是常态不算
[ "$CHECK" = "--check" ] && { echo "→ 全部满足（--check 只核对，没有推）。"; exit 0; }
# 11-05：pre-push 闸门要本地「相关测试全绿」戳；经 PR 合并的提交已在 GitHub 对同一提交号跑过 tests-fast + tests 且 completed success（上面 ③ 已核对，走到这里即满足），
# 不再本地重跑——把运行号写进 NBQ_UNTESTED，推送时打印，事后可追溯。没有 PR 的直接推 main 仍要本地戳。
if [ "$ME" != SMG562 ] || [ "$RELAXED" = 1 ]; then
  gh api -X PUT "repos/$R/pulls/$N/merge" -f merge_method=squash -f sha="$SHA" --jq '"→ 已合并（压缩合并）：main = "+.sha[0:7]' || { echo "合并失败（可能被分支规则拦：把原因贴在 PR 上）。"; exit 1; }
  drop_branch; exit 0
fi
NBQ_HOLD_OVERRIDE="${NBQ_HOLD_OVERRIDE:-pr_merge #$N 已核对暂停标记}" NBQ_UNTESTED="PR #$N CI 已绿$CI_IDS @${SHA:0:7}" git push origin "$SHA:refs/heads/main" || { echo "推送失败（不会强推）。"; exit 1; }
drop_branch
echo "→ 已快进合并：main = ${SHA:0:7}。接着：bash tools/gate.sh ${SHA}（等 smoke 跑完）"
