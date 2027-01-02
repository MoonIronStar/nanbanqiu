#!/usr/bin/env bash
# 开新分支（11-04）：从最新 origin/main 出发，本地名 = 远端名，立刻推上去并设好跟踪。
#   bash tools/new_branch.sh <分支名> [关键词…]   关键词用来查「有没有人在做」（中文标题词最准，如：留个时间 赛后卡）
# 为什么：本地名和远端名不同 / 没设跟踪，会让「有未推送提交」的检查反复误报；从旧分支叠出来的分支，预览站里会缺别的修复。
set -eu
B="${1:?用法：bash tools/new_branch.sh <分支名>}"
# 01-02：参数认不出就退出 2，绝不当默认动作往下走（同 pr_merge.sh 误合 #2231；守卫 unit/tool_args）
for a in "$@"; do case "$a" in -*) echo "❌ 不认识的旗标：${a}（只有分支名和查重关键词）。没有建分支。"; exit 2;; esac; done
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "工作区有没提交的改动，先提交或处理"; exit 1; }
git fetch -q origin main
# 11-10（#158）：开新分支 = 开新在制品。非草稿 PR 已到上限、或有可删 / 待决定的分支时提醒（不拦：先收尾再开新的）
me=$(gh api user --jq .login 2>/dev/null || echo "")
nd=$(gh api "repos/$(node tools/lib/repo.mjs)/pulls?state=open&per_page=100" --jq "[.[]|select(.draft==false and .user.login==\"$me\")]|length" 2>/dev/null || echo "?")
[ -n "$me" ] || nd="?"
[ "$nd" = "?" ] || [ "$nd" -lt 2 ] || echo "⚠️ 你已有 $nd 个非草稿 PR（每人上限 2）：先合并 / 转草稿 / 关掉旧的，再开新的"
# 12-24（复盘 L1，台账 R034）：草稿也算在制品，叠层看深度。开着的 PR 超过 100 个时一页取不全，按页取（不用 --paginate：会静默只取第一页）
if [ -n "$me" ]; then
  pp=$(for pg in 1 2 3 4 5; do gh api "repos/$(node tools/lib/repo.mjs)/pulls?state=open&per_page=100&page=$pg" 2>/dev/null || printf '[]'; echo; done | node -e 'let t="";process.stdin.on("data",d=>t+=d).on("end",()=>{const a=[];for(const m of t.split(/\n(?=\[)/))try{a.push(...JSON.parse(m))}catch{};console.log(JSON.stringify(a))})')
  printf '%s' "$pp" | node tools/lib/wip_stale.mjs --gate "$me" || { echo "❌ 在制品超限（NBQ_WIP_MODE=block）：先收尾；确需开新的写 NBQ_WIP_OVER=\"原因\" 再跑"; exit 3; }
fi
# 11-19（#410 试点 ⑥）：脚本 / 工作流件数余量（满了就要并入现有文件，别等 doc_budget 在提交时才报错）
node tools/doc_budget.mjs --counts 2>/dev/null | grep "^余量" || true
# 11-17：开工前自动查「这件事有人做过 / 在做吗」（省 token：重复劳动是最大的浪费；不拦，只摆出来）
node tools/overlap_check.mjs --dup "$B" "${@:2}" 2>/dev/null || true   # 12-24（L7）：分支名后面可以再写几个关键词，按标题查重（分支名常是随机名）
git checkout -q --no-track -b "$B" origin/main   # --no-track：不让它先跟踪 origin/main（push.default=upstream 时一推就进 main，#1166）
git push -q -u origin "$B:refs/heads/$B"   # 写全目标：push.default=upstream 时只写分支名也会推到上游
# 12-09（#1166 第 1 条）：核对上游 = 同名远端分支（读配置不读远端引用：这里 push 不更新本地远端引用；worktree 共用 .git/config，同样适用）。不对就修正，修不好就报错
upok() { [ "$(git config "branch.$B.remote")" = origin ] && [ "$(git config "branch.$B.merge")" = "refs/heads/$B" ]; }
upok || { git config "branch.$B.remote" origin; git config "branch.$B.merge" "refs/heads/$B"; }
upok || { echo "❌ 分支 ${B} 的上游不是 origin/${B}：先 git branch --set-upstream-to=origin/$B 再推（否则可能推进 main）"; exit 1; }
# 浅克隆 / 单分支克隆只抓 main：给新分支补上 fetch 规则，后面 git fetch 才会更新它的远端引用（11-05，根治「未推送提交」停止钩子误报）
# 11-13：已有通配规则（完整克隆）就不加——多一条点名规则，分支合并删掉后每次 git fetch 都报 couldn't find remote ref
git config --get-all remote.origin.fetch | grep -qxF "+refs/heads/*:refs/remotes/origin/*" || git config --get-all remote.origin.fetch | grep -qxF "+refs/heads/$B:refs/remotes/origin/$B" || git config --add remote.origin.fetch "+refs/heads/$B:refs/remotes/origin/$B"
echo "✅ 分支 $B 从 origin/main（$(git rev-parse --short origin/main)）出发，已推到远端并设好跟踪"
echo "   预览站：$(node tools/preview_url.mjs "$B" | head -1)（约 1 分钟后部署好；以 PR 上 Cloudflare Pages 检查为准）"
# 这个环境里 git push 不会更新本地的远端引用，会让「有未推送提交」的检查误报：手动补上
git update-ref "refs/remotes/origin/$B" "$(git rev-parse HEAD)"
