#!/usr/bin/env bash
# 新对话接手时的「记录过时检查」（11-04）：进度记录.md 可能没赶上最新进展（用户随时会开新对话）。
# 列出进度记录最后一次修改之后发生的事；任何一节非空 = 记录可能过时，先按这些事实补全认知、跟用户说清楚，再动手。
# 用法：bash tools/handoff_check.sh --draft <Issue号> [主题]  交接五块草稿（只打印，#563）
#       bash tools/handoff_check.sh --topic <前台|数据库|推送|合并|文档>  主题自检卡（≤12 行，不连 gh，#560）
#       bash tools/handoff_check.sh（需要 origin/main 有足够历史：git fetch --depth=200 origin main）
#       bash tools/handoff_check.sh --brief   精简版（约 15 行以内，只留：身份、落后提示、没合并的 PR、在制品（含草稿；草稿超 7 天列最老三个）、失败 CI、Issue「本周」块（标题「MM-DD 起」超 7 天提示））；开场接手默认用它，要全貌再不带参数跑
cd "$(dirname "$0")/.."
NBQ=$(node tools/lib/repo.mjs)   # 仓库名唯一来源（tools/lib/repo.mjs）
# #560 E3：--topic <主题> 自检卡（≤12 行，只指路不抄规则；不连 gh，几毫秒）。引用的文件由 tests/unit/quiet_tools.mjs 校验存在
if [ "${1:-}" = "--topic" ]; then
  case "${2:-}" in
    前台) echo "前台自检卡：改 src/ → node tools/build.mjs && node tools/lint.mjs；先读 .claude/skills/frontend-state-ui-consistency/SKILL.md（入口清单、nbqApply、弹层 / 键盘按需读 .claude/skills/frontend-state-ui-consistency/弹层键盘分享.md）；PR 描述要「入口清单」+ 风险类别；较大风险（登录 / 推送 / 数据读写 / 启动 / SW）走 分支→预览站→真机→PR；改规则=同时改旧测试";;
    数据库) echo "数据库自检卡：先读 docs/adr/0013-接口只加不改.md；迁移可重复运行、先加后删、先正式库跑再合前端；Actions db-parity 要 ✅；回滚见 出事处理手册.md §6；两个库：正式 nanbanqiu-au / 测试 nanbanqiu-staging；改 schema.sql 同时看 docs/测试库维护.md";;
    推送) echo "推送自检卡：推 main 由 .githooks/pre-push 管（本地 run_all --changed=origin/main 全绿 + 工作区干净）；跳过要 NBQ_UNTESTED=\"原因\"；每轮一次提交并推送、不 push --force；协作者只走 分支→PR（CONTRIBUTING.md）；新分支用 bash tools/new_branch.sh <名>";;
    合并) echo "合并自检卡：只用 bash tools/pr_merge.sh <PR号>（先 --check）；PR 先草稿、本地测过再 bash tools/pr_state.sh <号> ready；等 CI 用 bash tools/ci_wait.sh；合并后 bash tools/gate.sh <提交号> 三项绿才说「已上线」；规则看 docs/adr/0012-运营模式v2-减法.md；PR 归分支所属会话管（docs/协作分工.md §1b）";;
    文档) echo "文档自检卡：先 node tools/doc_budget.mjs（分档，只拦比 main 变大且越线）；超软线 --spill-plan 后一条 --spill 搬整节（搬不删，原处留指针）；进度记录旧段移到 docs/历史/（并在 进度记录_历史.md 索引补一行）；进度记录.md 只改长期事实；文档地图 docs/README.md；改文档 PR 描述要 @ 对方（pr-checklist）";;
    *) echo "用法：bash tools/handoff_check.sh --topic <前台|数据库|推送|合并|文档>（只印自检卡，不连 gh）"; [ -n "${2:-}" ] && exit 2;;
  esac
  exit 0
fi
# #563 E4：--draft <Issue号> [主题] 交接五块草稿（只打印；来源=Issue 标题 / 分支改动 / 开着的 PR / topic 卡；验收留「待填」不编造）
if [ "${1:-}" = "--draft" ]; then
  n="${2:-}"; case "$n" in ''|*[!0-9]*) echo "用法：bash tools/handoff_check.sh --draft <Issue号> [前台|数据库|推送|合并|文档]"; exit 2;; esac
  t=$(gh api "repos/$NBQ/issues/$n" --jq .title 2>/dev/null) || t=""; [ -z "$t" ] && t="（gh 读不到 #$n 标题，手填）"
  fs=$(git diff --name-only origin/main...HEAD 2>/dev/null | head -n 8 | sed 's/^/  - /'); [ -z "$fs" ] && fs="  - （分支相对 origin/main 无改动，手填）"
  prs=$(gh api "repos/$NBQ/pulls?state=open" --jq '.[]|"  - #\(.number)\(if .draft then " [草稿]" else "" end) \(.head.ref)"' 2>/dev/null | head -n 5); [ -z "$prs" ] && prs="  - 无 / 读不到（先 bash tools/pr_state.sh <号> status 实查）"
  {  # 12-14（#1398 ⑤）：整段过 say_evidence——PR 编号补标题和状态，提到上线 / 部署附发布标记
    echo "## 交接草稿（Issue #${n}：${t}）"
    echo "**背景**：（一句，待填）"; echo "**范围与疑似位置**（章节名不用行号）："; echo "$fs"
    echo "**动手前先查**：bash tools/handoff_check.sh --brief；开着的 PR："; echo "$prs"
    echo "**验收标准**：（待填）"
    echo "**成本**：本段会话数 （待填） / 留下的编号意见数 （待填）（#1116：周报 lessons_digest ④ 汇总，填数字）"
    echo "**做法提醒**：$( [ -n "${3:-}" ] && bash "$0" --topic "$3" | head -n 1 || echo "bash tools/handoff_check.sh --topic <主题> 取自检卡")"
    echo "**起手提示**：做 Issue #${n}。先读 \`gh api repos/$NBQ/issues/$n --jq .body\`；不用读进度记录全文，不跑 handoff_check。完成标准见 Issue 验收。"
  } | node tools/lib/say_evidence.mjs
  exit 0
fi
BRIEF=0; [ "${1:-}" = "--brief" ] && BRIEF=1
R=gh; REPO=$NBQ; F=进度记录.md
# 11-10（逃逸缺陷 #160）：对话里的人默认就是 gh 账号本人（用户 11-10 明确：别再问）。给用户的步骤按这个角色写
me=$($R api user --jq .login 2>/dev/null || echo "?"); case "$me" in SMG562) role="所有者";; "?") role="未知（gh 读不到，先问）";; *) role="协作者";; esac
if [ "$BRIEF" = 1 ]; then echo "身份：$me = 对话里的人本人（${role}），不再问；步骤只写 $role 能做的"; else echo "身份：本会话 gh 账号 $me → 对话里的人就是 $me 本人（${role}）。不要再问身份；给的步骤只写 $role 能做的，所有者的事直接留言到 #108（@SMG562），不让用户转达；等所有者的后续订阅那个 PR 自动接上，不让用户盯"; fi
git fetch -q --depth=200 origin main 2>/dev/null
node tools/lib/release_hold.mjs --line 2>/dev/null   # 发布暂停标记（ADR 0016 修订 2）：只在暂停中亮灯，其余静默
last=$(git log -1 --format=%H origin/main -- "$F"); when=$(git log -1 --format=%cI "$last")
# 11-12：协作者的会话常落后 main（新脚本 / 护栏没拉到）。规矩文件、脚本、钩子落后了就先拉
bh=$(git rev-list --count HEAD..origin/main -- tools .githooks CLAUDE.md docs 2>/dev/null); [ "${bh:-0}" -gt 0 ] && echo "⚠ 本地落后 origin/main：tools/ .githooks/ CLAUDE.md docs/ 有 $bh 个新提交（新脚本、护栏、规矩你还没拿到）——先 bash tools/sync_main.sh --always（在 main 上用 git pull --ff-only），再开工"
if [ "$BRIEF" = 1 ]; then
  [ "$me" = "?" ] && echo "⚠ gh 读不到（没登录 / 被拦）：下面的「无」都不可信，先修好 gh 再看（不带 --brief 的全量版同样依赖 gh）"
  echo "── 没合并的 PR："; $R api "repos/$REPO/pulls?state=open" --jq '.[]|"  #\(.number)\(if .draft then " [草稿]" else "" end) \(.head.ref)：\(.title)"' 2>/dev/null | head -n 5 | grep . || echo "  无"
  nd=$($R api "repos/$REPO/pulls?state=open&per_page=100" 2>/dev/null | node tools/lib/wip_stale.mjs --wip 2>/dev/null); echo "── 在制品（非草稿每人上限 2；括号里是草稿，也占在制品，W2）：${nd:-无}"
# 11-19：交接文档可能只在没合并的 PR / 分支里（本地常只克隆了 main），只看 main 会漏；走 REST 列开着的 PR 里新增的 docs/交接_*
echo "── 没合并的 PR 里的交接文档（只看 main 会漏）："
for n in $($R api "repos/$REPO/pulls?state=open&per_page=30" --jq '.[].number' 2>/dev/null); do
  $R api "repos/$REPO/pulls/$n/files?per_page=100" --jq ".[]|select(.filename|test(\"^docs/交接_\"))|\"  PR #${n}：\\(.filename)\"" 2>/dev/null
done | grep . || echo "  无"
  echo "── 失败 / 被取消的 CI（最近 10 次）："; $R api "repos/$REPO/actions/runs?per_page=10" --jq '.workflow_runs[]|select(.status=="completed" and .conclusion!="success" and .conclusion!="skipped")|"  \(.path|split("/")|last) \(.head_sha[0:7]) \(.conclusion)"' 2>/dev/null | head -n 3 | grep . || echo "  无"
  b65=$($R api "repos/$REPO/issues/65" --jq .body 2>/dev/null)
  d65=$(printf '%s\n' "$b65" | grep -oE '目标上线日 *[:：]? *20[0-9]{2}-[0-9]{2}-[0-9]{2}' | grep -oE '20[0-9]{2}-[0-9]{2}-[0-9]{2}' | head -1); [ -n "$d65" ] && echo "── 上线倒计时：目标 ${d65}，还有 $(node -e 'const [a, b] = process.argv.slice(1).map(Date.parse); console.log((a - b) / 864e5)' "$d65" "$(TZ=Australia/Melbourne date +%F)") 天（#65 倒计时行；排期两侧同一份）"
  echo "── 本周（Issue #65 顶部块；走 REST，会话里 GraphQL 被拦）：$(printf '%s\n' "$b65" | node tools/lib/wip_stale.mjs --week 2>/dev/null)"; printf '%s\n' "$b65" | sed -n '/^## 本周/,/^---/p' | grep -E '^\|' | grep -vE '^\| *(事项|---)' | head -n 5 | perl -Mutf8 -CSD -F'\|' -lane 'for(@F){s/^\s+|\s+$//g} $t=$F[1]; $t=~s/[：（(].*//; $t=substr($t,0,60)."…" if length($t)>60; print "  - $t · $F[2] · $F[-1]"' | grep . || echo "  读不到（gh api repos/$REPO/issues/65）"
  # 发布工程 T7：#65「本周」块里固定一行「**本周发布负责人**：负责人 X · 值守 Y · 复核 Z」；缺了 / 还是「待定」就提示
  ro=$(printf '%s\n' "$b65" | sed -n '/^## 本周/,/^---/p' | grep -m1 '本周发布负责人' | cut -c1-120); { [ -z "$ro" ] || printf '%s' "$ro" | grep -q '待定'; } && echo "── ⚠ 本周发布负责人没定：在 #65「本周」块写一行「**本周发布负责人**：负责人 X · 值守 Y · 复核 Z」" || echo "── $ro"
  node tools/weekly_metrics.mjs --drill 2>/dev/null   # 发布工程 T2：演练超期才打一行
  node tools/doc_budget.mjs --brief 2>/dev/null   # ADR 0020：文档超硬线才打一行（软线只进每周汇总）
  node tools/lib/owner_todo.mjs --brief 2>/dev/null || echo "── 待所有者事项：读不到（gh 未登录 / 被拦）；别从旧交接抄待办，先修好 gh"   # ADR 0019：机器核对，别抄清单
  echo "（要全貌：不带 --brief 再跑一次）"; exit 0
fi
echo "进度记录最后更新：$(git log -1 --format='%h %ci' "$last")"
after=$(git log --format='%h %s' "$last"..origin/main -- . ':!marketing' ':!*.md' 2>/dev/null)
echo "── 之后 main 上的代码提交（不含宣传图和文档）："; [ -n "$after" ] && echo "$after" || echo "  无"
node tools/lib/owner_todo.mjs --brief 2>/dev/null || echo "── 待所有者事项：读不到（gh 未登录 / 被拦）；别从旧交接抄待办，先修好 gh"   # ADR 0019：机器核对，别抄清单
echo "── 没合并的 PR："; $R api "repos/$REPO/pulls?state=open" --jq '.[]|"  #\(.number)\(if .draft then " [草稿]" else "" end) \(.head.ref)：\(.title)"' 2>/dev/null | grep . || echo "  无"
nd=$($R api "repos/$REPO/pulls?state=open&per_page=100" 2>/dev/null | node tools/lib/wip_stale.mjs --wip 2>/dev/null); echo "── 在制品：非草稿 PR（每人上限 2；超了先清评审，不开新的；括号里是草稿，也占在制品）：${nd:-无}"
w65=$($R api "repos/$REPO/issues/65" --jq .body 2>/dev/null | node tools/lib/wip_stale.mjs --week 2>/dev/null); [ -n "$w65" ] && echo "── $w65"   # W2：本周块过期才出声
node tools/branch_prune.mjs --summary 2>/dev/null || echo "── 分支：读不到（gh 未登录或 git < 2.38）"
echo "── 之后合并的 PR："; $R api "repos/$REPO/pulls?state=closed&sort=updated&direction=desc&per_page=10" --jq ".[]|select(.merged_at!=null and .merged_at>\"$when\")|\"  #\(.number) \(.title)（\(.merged_at)）\"" 2>/dev/null | grep . || echo "  无"
echo "── 还在跑 / 失败 / 被取消的 CI（最近 10 次）："; $R api "repos/$REPO/actions/runs?per_page=10" --jq '.workflow_runs[]|select(.status!="completed" or (.conclusion!="success" and .conclusion!="skipped"))|"  \(.path|split("/")|last) \(.head_sha[0:7]) \(.status) \(.conclusion // "")"' 2>/dev/null | grep . || echo "  无"
# 11-19：交接文档可能只在没合并的 PR / 分支里（本地常只克隆了 main），只看 main 会漏；走 REST 列开着的 PR 里新增的 docs/交接_*
echo "── 没合并的 PR 里的交接文档（只看 main 会漏）："
for n in $($R api "repos/$REPO/pulls?state=open&per_page=30" --jq '.[].number' 2>/dev/null); do
  $R api "repos/$REPO/pulls/$n/files?per_page=100" --jq ".[]|select(.filename|test(\"^docs/交接_\"))|\"  PR #${n}：\\(.filename)\"" 2>/dev/null
done | grep . || echo "  无"
echo "── 开着的 PR 之间同改的文件（要串行：先合一个，另一个再 sync_main；开工前 node tools/overlap_check.mjs 查自己的）："; node tools/overlap_check.mjs --prs 2>/dev/null || echo "  读不到"
echo "── 近 7 天协作规则 / 合并闸门的变化（仅供知悉，不代表记录过时；规则以仓库文件为准）："; git log origin/main --since='7 days ago' --format='  %h %cs %s' -- CLAUDE.md CONTRIBUTING.md 协作实践.md docs/协作分工.md docs/roadmap.md 开发规矩.md tools/pr_merge.sh tools/merge_drift.sh tools/sync_main.sh tools/collab_board.mjs tools/pr_say.sh 2>/dev/null | head -5 | grep . || echo "  无"
# 11-19（#397 E）文档同步体检：计划 / 台账 / 进度记录有没有漂移（只提示，不拦）
echo "── 文档同步体检（#397）："; drift=0
sz=$(wc -c < "$F" | tr -d ' '); [ "$sz" -gt 15360 ] && { echo "  ⚠ $F 有 ${sz} 字节，超过 15KB 目标：把长段原文移到 docs/历史/（并在 进度记录_历史.md 索引补一行）"; drift=1; }
for n in $($R api "repos/$REPO/issues/372" --jq .body 2>/dev/null | grep -E '^- \[ \]' | grep -oE '#[0-9]+' | sort -un | tr -d '#'); do st=$($R api "repos/$REPO/issues/$n" --jq .state 2>/dev/null); [ "$st" = "closed" ] && { echo "  ⚠ #372 里 #$n 已关闭但框没打勾"; drift=1; }; done
if [ -f docs/决定台账.md ]; then old=$(grep -E '^\| [0-9]{2}-[0-9]{2} \|.*\| (生效|待所有者) \|$' docs/决定台账.md | wc -l | tr -d ' '); stale=$(git log -1 --format=%ct -- docs/决定台账.md 2>/dev/null); [ -n "$stale" ] && [ "$(( ($(date +%s) - stale) / 86400 ))" -gt 90 ] && { echo "  ⚠ docs/决定台账.md 已超 90 天没更新（$old 行生效 / 待所有者），复核一遍"; drift=1; }; fi
# 12-31（逃逸缺陷「照旧决定建议删数据」）：决定被取代后，还在引用旧编号的待办 / 文档 / 注释
ref=$(node tools/lib/decision_refs.mjs 2>/dev/null) || { echo "$ref"; drift=1; }
[ "$drift" = 0 ] && echo "  无漂移"
echo "（任何一节不是「无」：记录可能过时——先把这些写进进度记录，再告诉用户「记录比实际落后，以下是我根据 git / PR / CI 补上的」。）"
