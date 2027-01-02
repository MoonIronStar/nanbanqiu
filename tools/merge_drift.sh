#!/usr/bin/env bash
# main 比 PR 前进了：能不能不重合 main、不重跑 CI 就合并（11-11，所有者定「按文件重叠放宽」；#125）
#   bash tools/merge_drift.sh <PR 提交号> [main 引用，默认 origin/main]
#   退出 0 = 可放宽（stdout 一句话说明）；退出 1 = 严格（stdout 说明原因：先 bash tools/sync_main.sh 再等 CI）
# 放宽条件：① main 多出来的文件都是 *.md；或 ② 与 PR 改的文件完全不重叠，且 git merge-tree 预演能干净合并。
# 永远严格：**main 这边**动了 schema.sql、server/migrations/（迁移顺序会变）、闸门本身（tools/gate.sh、pr_merge.sh、merge_drift.sh、.githooks/）或测试 / 检查类 CI（.github/actions/、.github/workflows/ 里没列进 RELAXABLE 的；PR 要在新库结构 / 新闸门 / 新 CI 下重测）。
#   只有 **PR 自己**改这些、main 没动时照常按下面的条件放宽：库结构（11-12，#229/#241：迁移已先在正式库跑、db-parity 绑库结构内容）、闸门 / 工作流（11-13，#253：被无关提交追着重跑）。
# 放宽后的兜底：压缩合并后 main 自己跑 tests-fast；浏览器测试由每天定时对最新 main 跑（12-05，#522），红了尽快 revert / 修；合并后照旧 bash tools/gate.sh <提交号>。
set -u
# 子命令 --db-parity（11-13，#241）：改了库结构的 PR，db-parity 算不算数——唯一实现（pr_merge.sh ④ 和 tools/merge_gate.mjs 都只调它）
#   bash tools/merge_drift.sh --db-parity <PR 提交号>   退出 0 = 算数（stdout：ok <运行号> <时间锚点>），1 = 不算（no <最近一次状态> <时间锚点>）
#   以「schema.sql / server/migrations 最后一次改动」的提交时间为锚点：只多合并 main / 改了别的文件不作废，库结构再改才作废；
#   取不到改动记录就退回头提交时间（原规则，更严）；_bundle.sql 是生成文件（ADR 0011）不算。放在这里而不是新脚本：tools 脚本数有上限（ADR 0012）
if [ "${1:-}" = --db-parity ]; then
  SHA="${2:?用法：bash tools/merge_drift.sh --db-parity <PR 提交号>}"; R=$(node "$(dirname "$0")/lib/repo.mjs"); cd "$(dirname "$0")/.."
  T=$(git log -1 --format=%cI "$SHA" -- schema.sql schema.d server/migrations ':!server/migrations/_bundle.sql' 2>/dev/null); [ -n "$T" ] || T=$(git show -s --format=%cI "$SHA" 2>/dev/null)
  [ -n "$T" ] || { echo "no 取不到提交$SHA -"; exit 1; }
  # 新增的迁移在正式库执行过以后又改了内容（#1274）：版本号记过就不会再执行，db-parity 也看不出数据类改动 → changed <文件> <时间锚点>
  B=$(git merge-base origin/main "$SHA" 2>/dev/null || git merge-base main "$SHA" 2>/dev/null) || { echo "no 找不到和main的共同祖先 $T"; exit 1; }
  if [ -n "$(git -c core.quotepath=off diff --name-only --diff-filter=A "$B" "$SHA" -- server/migrations ':!server/migrations/_bundle.sql')" ]; then
    MR=$(gh api "repos/$R/actions/workflows/staging-migrate.yml/runs?event=workflow_dispatch&status=success&per_page=100" 2>/dev/null) || { echo "no 读不到正式库迁移运行记录 $T"; exit 1; }
    CH=$(printf '%s' "$MR" | node tools/staging_migrate_check.mjs --ran-same --base="$B" --head="$SHA") || { [ -n "$CH" ] && echo "changed $CH $T" || echo "no 正式库迁移运行记录读不懂 $T"; exit 1; }
  fi
  RUNS=$(gh api "repos/$R/actions/workflows/db-parity.yml/runs?per_page=10" 2>/dev/null) || { echo "no 读不到db-parity运行记录 $T"; exit 1; }
  # 12-21（#1603）：运行名带 scoped <版本…> 的只核对了那几个迁移——要包含本 PR 新增的全部版本才算数；full / 旧运行名 = 完整比对，照旧算
  MV=$(git -c core.quotepath=off diff --name-only --diff-filter=A "$B" "$SHA" -- server/migrations ':!server/migrations/_bundle.sql' | sed 's|.*/||; s|\.sql$||' | tr '\n' ' ')
  printf '%s' "$RUNS" | T="$T" MV="$MV" node -e '
    const t = new Date(process.env.T).toISOString(); let j; try { j = JSON.parse(require("fs").readFileSync(0, "utf8")) } catch { console.log("no 运行记录读不懂 " + process.env.T); process.exit(1) }
    const mv = process.env.MV.split(" ").filter(Boolean), okScope = r => { const m = /scoped (\S+)/.exec(r.display_title || r.name || ""); return !m || mv.every(v => m[1].split(",").includes(v)) };
    const d = (j.workflow_runs || []).filter(r => r.created_at > t && okScope(r)).sort((a, b) => a.created_at < b.created_at ? 1 : -1)[0];
    if (d && d.status === "completed" && d.conclusion === "success") { console.log(`ok ${d.id} ${process.env.T}`); process.exit(0) }
    console.log(`no ${d ? (d.status + "/" + (d.conclusion || "-")) : "没有"} ${process.env.T}`); process.exit(1)'
  exit $?
fi
SHA="${1:?用法：bash tools/merge_drift.sh <PR 提交号> [main 引用]}"; MAIN="${2:-origin/main}"
cd "$(dirname "$0")/.."
git merge-base --is-ancestor "$MAIN" "$SHA" 2>/dev/null && { echo "main 已是祖先，可直接快进"; exit 0; }
base=$(git merge-base "$MAIN" "$SHA" 2>/dev/null) || { echo "找不到和 main 的共同祖先"; exit 1; }
theirs=$(git -c core.quotepath=off diff --name-only "$base" "$MAIN" | sort)
mine=$(git -c core.quotepath=off diff --name-only "$base" "$SHA" | sort)
HARD='^(schema\.sql|schema\.d/|server/migrations/|tools/(gate|pr_merge|merge_drift)\.sh$|\.githooks/|\.github/(workflows|actions)/)'
# 11-29（#522）：看板 / 部署 / 定时类工作流不决定 PR 上的测试结果，照常按重叠判断。只列放行的：新增、改名的工作流默认严格；给这里的工作流加 pull_request 触发要同时移出（单测盯着）
RELAXABLE='^\.github/workflows/(collab-board|deploy-notify|icons-lint|metrics|proposals|smoke|staging-migrate|staging-sync)\.yml$'
hit=$(echo "$theirs" | grep -E "$HARD" | grep -vE "$RELAXABLE" | head -3 | tr '\n' ' ')
[ -z "$hit" ] || { echo "main 动了库结构 / 闸门 / 测试类 CI（${hit}）：永远严格"; exit 1; }
if ! echo "$theirs" | grep -qvE '\.md$'; then echo "main 多出来的只有 *.md 文档，认 PR 上已测结果"; exit 0; fi
both=$(comm -12 <(echo "$theirs") <(echo "$mine") | grep . | head -3 | tr '\n' ' ')
[ -z "$both" ] || { echo "main 和 PR 同改了：$both"; exit 1; }
git merge-tree --write-tree "$MAIN" "$SHA" >/dev/null 2>&1 || { echo "合并预演有冲突（或 git 低于 2.38）"; exit 1; }
echo "main 多出来的文件和 PR 完全不重叠，合并预演干净"
