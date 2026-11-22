#!/usr/bin/env bash
# 新对话接手时的「记录过时检查」（11-04）：进度记录.md 可能没赶上最新进展（用户随时会开新对话）。
# 列出进度记录最后一次修改之后发生的事；任何一节非空 = 记录可能过时，先按这些事实补全认知、跟用户说清楚，再动手。
# 用法：bash tools/handoff_check.sh（需要 origin/main 有足够历史：git fetch --depth=200 origin main）
#       bash tools/handoff_check.sh --brief   精简版（约 15 行以内，只留：身份、落后提示、没合并的 PR、在制品、失败 CI、Issue「本周」块）；开场接手默认用它，要全貌再不带参数跑
cd "$(dirname "$0")/.."
BRIEF=0; [ "${1:-}" = "--brief" ] && BRIEF=1
R=gh; REPO=SMG562/nanbanqiu; F=进度记录.md
# 11-10（逃逸缺陷 #160）：对话里的人默认就是 gh 账号本人（用户 11-10 明确：别再问）。给用户的步骤按这个角色写
me=$($R api user --jq .login 2>/dev/null || echo "?"); case "$me" in SMG562) role="所有者";; "?") role="未知（gh 读不到，先问）";; *) role="协作者";; esac
if [ "$BRIEF" = 1 ]; then echo "身份：$me = 对话里的人本人（$role），不再问；步骤只写 $role 能做的"; else echo "身份：本会话 gh 账号 $me → 对话里的人就是 $me 本人（$role）。不要再问身份；给的步骤只写 $role 能做的，所有者的事直接留言到 #108（@SMG562），不让用户转达；等所有者的后续订阅那个 PR 自动接上，不让用户盯"; fi
git fetch -q --depth=200 origin main 2>/dev/null
last=$(git log -1 --format=%H origin/main -- "$F"); when=$(git log -1 --format=%cI "$last")
# 11-12：协作者的会话常落后 main（新脚本 / 护栏没拉到）。规矩文件、脚本、钩子落后了就先拉
bh=$(git rev-list --count HEAD..origin/main -- tools .githooks CLAUDE.md docs 2>/dev/null); [ "${bh:-0}" -gt 0 ] && echo "⚠ 本地落后 origin/main：tools/ .githooks/ CLAUDE.md docs/ 有 $bh 个新提交（新脚本、护栏、规矩你还没拿到）——先 bash tools/sync_main.sh（在 main 上用 git pull --ff-only），再开工"
if [ "$BRIEF" = 1 ]; then
  [ "$me" = "?" ] && echo "⚠ gh 读不到（没登录 / 被拦）：下面的「无」都不可信，先修好 gh 再看（不带 --brief 的全量版同样依赖 gh）"
  echo "── 没合并的 PR："; $R api "repos/$REPO/pulls?state=open" --jq '.[]|"  #\(.number)\(if .draft then " [草稿]" else "" end) \(.head.ref)：\(.title)"' 2>/dev/null | head -n 5 | grep . || echo "  无"
  nd=$($R api "repos/$REPO/pulls?state=open&per_page=100" --jq '[.[]|select(.draft==false and (.user.login|test("dependabot")|not))]|group_by(.user.login)|map("\(.[0].user.login) \(length)")|join("、")' 2>/dev/null); echo "── 在制品（非草稿，每人上限 2）：${nd:-无}"
# 11-19：交接文档可能只在没合并的 PR / 分支里（本地常只克隆了 main），只看 main 会漏；走 REST 列开着的 PR 里新增的 docs/交接_*
echo "── 没合并的 PR 里的交接文档（只看 main 会漏）："
for n in $($R api "repos/$REPO/pulls?state=open&per_page=30" --jq '.[].number' 2>/dev/null); do
  $R api "repos/$REPO/pulls/$n/files?per_page=100" --jq ".[]|select(.filename|test(\"^docs/交接_\"))|\"  PR #$n：\\(.filename)\"" 2>/dev/null
done | grep . || echo "  无"
  echo "── 失败 / 被取消的 CI（最近 10 次）："; $R api "repos/$REPO/actions/runs?per_page=10" --jq '.workflow_runs[]|select(.status=="completed" and .conclusion!="success" and .conclusion!="skipped")|"  \(.path|split("/")|last) \(.head_sha[0:7]) \(.conclusion)"' 2>/dev/null | head -n 3 | grep . || echo "  无"
  b65=$($R api "repos/$REPO/issues/65" --jq .body 2>/dev/null)
  d65=$(printf '%s\n' "$b65" | grep -oE '目标上线日 *[:：]? *20[0-9]{2}-[0-9]{2}-[0-9]{2}' | grep -oE '20[0-9]{2}-[0-9]{2}-[0-9]{2}' | head -1); [ -n "$d65" ] && echo "── 上线倒计时：目标 $d65，还有 $(( ($(TZ=Australia/Melbourne date -d "$d65" +%s) - $(TZ=Australia/Melbourne date -d "$(TZ=Australia/Melbourne date +%F)" +%s)) / 86400 )) 天（#65 倒计时行；排期两侧同一份）"
  echo "── 本周（Issue #65 顶部块；走 REST，会话里 GraphQL 被拦）："; printf '%s\n' "$b65" | sed -n '/^## 本周/,/^---/p' | grep -E '^\|' | grep -vE '^\| *(事项|---)' | head -n 4 | cut -c1-160 | grep . || echo "  读不到（gh api repos/$REPO/issues/65）"
  # 发布工程 T7：#65「本周」块里固定一行「**本周发布负责人**：负责人 X · 值守 Y · 复核 Z」；缺了 / 还是「待定」就提示
  ro=$(printf '%s\n' "$b65" | sed -n '/^## 本周/,/^---/p' | grep -m1 '本周发布负责人' | cut -c1-120); { [ -z "$ro" ] || printf '%s' "$ro" | grep -q '待定'; } && echo "── ⚠ 本周发布负责人没定：在 #65「本周」块写一行「**本周发布负责人**：负责人 X · 值守 Y · 复核 Z」" || echo "── $ro"
  node tools/weekly_metrics.mjs --drill 2>/dev/null   # 发布工程 T2：演练超期才打一行
  echo "（要全貌：不带 --brief 再跑一次）"; exit 0
fi
echo "进度记录最后更新：$(git log -1 --format='%h %ci' "$last")"
after=$(git log --format='%h %s' "$last"..origin/main -- . ':!marketing' ':!*.md' 2>/dev/null)
echo "── 之后 main 上的代码提交（不含宣传图和文档）："; [ -n "$after" ] && echo "$after" || echo "  无"
echo "── 没合并的 PR："; $R api "repos/$REPO/pulls?state=open" --jq '.[]|"  #\(.number)\(if .draft then " [草稿]" else "" end) \(.head.ref)：\(.title)"' 2>/dev/null | grep . || echo "  无"
nd=$($R api "repos/$REPO/pulls?state=open&per_page=100" --jq '[.[]|select(.draft==false and (.user.login|test("dependabot")|not))]|group_by(.user.login)|map("\(.[0].user.login) \(length)")|join("、")' 2>/dev/null); echo "── 在制品：非草稿 PR（每人上限 2；超了先清评审，不开新的）：${nd:-无}"
node tools/branch_prune.mjs --summary 2>/dev/null || echo "── 分支：读不到（gh 未登录或 git < 2.38）"
echo "── 之后合并的 PR："; $R api "repos/$REPO/pulls?state=closed&sort=updated&direction=desc&per_page=10" --jq ".[]|select(.merged_at!=null and .merged_at>\"$when\")|\"  #\(.number) \(.title)（\(.merged_at)）\"" 2>/dev/null | grep . || echo "  无"
echo "── 还在跑 / 失败 / 被取消的 CI（最近 10 次）："; $R api "repos/$REPO/actions/runs?per_page=10" --jq '.workflow_runs[]|select(.status!="completed" or (.conclusion!="success" and .conclusion!="skipped"))|"  \(.path|split("/")|last) \(.head_sha[0:7]) \(.status) \(.conclusion // "")"' 2>/dev/null | grep . || echo "  无"
# 11-19：交接文档可能只在没合并的 PR / 分支里（本地常只克隆了 main），只看 main 会漏；走 REST 列开着的 PR 里新增的 docs/交接_*
echo "── 没合并的 PR 里的交接文档（只看 main 会漏）："
for n in $($R api "repos/$REPO/pulls?state=open&per_page=30" --jq '.[].number' 2>/dev/null); do
  $R api "repos/$REPO/pulls/$n/files?per_page=100" --jq ".[]|select(.filename|test(\"^docs/交接_\"))|\"  PR #$n：\\(.filename)\"" 2>/dev/null
done | grep . || echo "  无"
echo "── 开着的 PR 之间同改的文件（要串行：先合一个，另一个再 sync_main；开工前 node tools/overlap_check.mjs 查自己的）："; node tools/overlap_check.mjs --prs 2>/dev/null || echo "  读不到"
echo "── 近 7 天协作规则 / 合并闸门的变化（仅供知悉，不代表记录过时；规则以仓库文件为准）："; git log origin/main --since='7 days ago' --format='  %h %cs %s' -- CLAUDE.md CONTRIBUTING.md 协作实践.md docs/协作分工.md docs/roadmap.md 开发规矩.md tools/pr_merge.sh tools/merge_drift.sh tools/sync_main.sh tools/collab_board.mjs tools/pr_say.sh 2>/dev/null | head -5 | grep . || echo "  无"
# 11-19（#397 E）文档同步体检：计划 / 台账 / 进度记录有没有漂移（只提示，不拦）
echo "── 文档同步体检（#397）："; drift=0
sz=$(wc -c < "$F" | tr -d ' '); [ "$sz" -gt 15360 ] && { echo "  ⚠ $F 有 ${sz} 字节，超过 15KB 目标：把长段原文移到 docs/历史/（并在 进度记录_历史.md 索引补一行）"; drift=1; }
for n in $($R api "repos/$REPO/issues/372" --jq .body 2>/dev/null | grep -E '^- \[ \]' | grep -oE '#[0-9]+' | sort -un | tr -d '#'); do st=$($R api "repos/$REPO/issues/$n" --jq .state 2>/dev/null); [ "$st" = "closed" ] && { echo "  ⚠ #372 里 #$n 已关闭但框没打勾"; drift=1; }; done
if [ -f docs/决定台账.md ]; then old=$(grep -E '^\| [0-9]{2}-[0-9]{2} \|.*\| (生效|待所有者) \|$' docs/决定台账.md | wc -l | tr -d ' '); stale=$(git log -1 --format=%cs -- docs/决定台账.md 2>/dev/null); [ -n "$stale" ] && [ "$(( ($(date +%s) - $(date -d "$stale" +%s)) / 86400 ))" -gt 90 ] && { echo "  ⚠ docs/决定台账.md 已超 90 天没更新（$old 行生效 / 待所有者），复核一遍"; drift=1; }; fi
[ "$drift" = 0 ] && echo "  无漂移"
echo "（任何一节不是「无」：记录可能过时——先把这些写进进度记录，再告诉用户「记录比实际落后，以下是我根据 git / PR / CI 补上的」。）"
