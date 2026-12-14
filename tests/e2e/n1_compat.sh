#!/usr/bin/env bash
# N-1 兼容实测（ADR 0013 / 0016，#508）：旧版本前台 × 当前接口处理程序 × 当前 schema。
#   bash tests/e2e/n1_compat.sh [发布标记或提交号]     默认 = 倒数第二个 deploy-* 标记（上一个生产版本）
# 做法：把旧版本的源码检出到临时目录、用它自己的 tools/build.mjs 拼出页面，再让 tests/e2e/fullstack.mjs 用
#   NBQ_FRONT_DIR 读这些页面；服务端和数据库用当前仓库的代码。旧版没有的功能（我的球拍）自动跳过。
set -euo pipefail
cd "$(dirname "$0")/../.."
REF="${1:-}"
if [ -z "$REF" ]; then
  git fetch --quiet --depth=1 origin 'refs/tags/deploy-*:refs/tags/deploy-*' 2>/dev/null || true
  REF=$(git for-each-ref --sort=-creatordate --format='%(refname:short)' 'refs/tags/deploy-*' | sed -n 2p)
fi
[ -n "$REF" ] || { echo "找不到 deploy-* 标记，请手动给一个标记或提交号"; exit 2; }
git rev-parse --verify --quiet "$REF^{commit}" >/dev/null || git fetch --quiet --depth=1 origin "$REF" || { echo "取不到 $REF"; exit 2; }
OLD=$(mktemp -d "${TMPDIR:-/tmp}/nbq-n1.XXXXXX")
trap 'git worktree remove --force "$OLD" >/dev/null 2>&1 || true' EXIT
git worktree add --detach --quiet "$OLD" "$REF"
node "$OLD/tools/build.mjs" >/dev/null
echo "N-1 实测：旧前台 = ${REF}（$(git log -1 --format='%h %ci' "$REF")）× 当前接口与 schema"
NBQ_FRONT_DIR="$OLD" node tests/e2e/fullstack.mjs
