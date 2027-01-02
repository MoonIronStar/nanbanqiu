#!/usr/bin/env bash
# 在 PR / Issue 上留言，带去重（11-12）：同一个「标签 + 提交号 + 正文」只会发一次，不会两个会话各回一遍，也不会重复刷屏。
#   bash tools/pr_say.sh <PR或Issue号> <标签> <提交号7位|-> "<正文>"       例：bash tools/pr_say.sh 185 请转草稿 ab7d5ed "排队在 #184 后"
# 第一行自动写成【标签 提交号】；隐藏标记 nbq-say:<标签>:<提交号>:<正文哈希>。查重只看这个标记，不依赖账号（同账号的多个会话也分得出）。
set -eu
N="${1:?用法：bash tools/pr_say.sh <号> <标签> <提交号7位|-> \"<正文>\"}"; TAG="${2:?缺标签}"; SHA="${3:?缺提交号（没有写 -）}"; BODY="${4:?缺正文}"
# 01-02：参数认不出就退出 2，绝不当默认动作往下走（同 pr_merge.sh 误合 #2231；守卫 unit/tool_args）
case "$#:$N" in 4:*[!0-9]*|[!4]:*|[1-9][0-9]*:*) false;; *) case "$TAG" in -*) false;; esac; esac || { echo "❌ 参数不对：要正好 4 个（号、标签、提交号或 -、加引号的正文），没有旗标。没有发。"; exit 2; }
R=$(node "$(dirname "$0")/lib/repo.mjs")
# 11-12（#201）：标签不是复核类，正文里却出现「独立复核：通过 / （提交号）：要改」句式 → 会被看板 / pr_merge 当成复核结论。
# 11-29：原来是拒发（exit 3），台账 #349 累计 128 次拦截、改了提示仍反复撞，每次多白跑一轮。改成自动把这两种句式的「独立复核」改写成「复核结论」再发送（降级方向，不会伪造复核），只打一行提示。
case "$TAG" in 独立复核*) ;; *) NEW=$(printf '%s' "$BODY" | perl -Mutf8 -CSDA -pe 's/独立复核(?=：通过 *[0-9a-f]{7,40})/复核结论/g; s/独立复核(?=（[0-9a-f]{7,40}[^）]*）[:：])/复核结论/g'); if [ "$NEW" != "$BODY" ]; then BODY="$NEW"; echo "⚠️ [nbq:warn:pr_say_review] 正文里的「独立复核：通过 / 独立复核（提交号）：…」已自动改写成「复核结论…」再发送（否则会被看板当成真复核）。要发正式复核结论：标签写成「独立复核：通过」（会生成首行【独立复核：通过 提交号】，口径见 tools/review_state.mjs）" >&2; fi;; esac
case "$TAG" in 交接*) printf '%s' "$BODY" | grep -q "预览" || echo "ℹ️ 交接留言建议贴「node tools/preview_url.mjs --contents」的输出（预览含 / 不含哪些未合并分支，#454）" >&2;; esac
H=$(printf '%s' "$BODY" | sha1sum | cut -c1-6); KEY="nbq-say:$TAG:$SHA:$H"
. "$(dirname "$0")/lib/gh_read.sh"
SAID=$(gh api --paginate "repos/$R/issues/$N/comments?per_page=100" --jq '.[].body') || { gh_stop; echo "读不到 #$N 的评论，没发"; exit 1; }   # 查不了重就不发
if printf '%s\n' "$SAID" | grep -F "<!-- $KEY -->" >/dev/null; then echo "已经说过（${KEY}），不重复发"; exit 0; fi
# 12-14（#1398 ⑤）：发出前补证据——#编号后补标题和状态、提到上线 / 部署就附发布标记（tools/lib/say_evidence.mjs）。去重哈希用补之前的正文；补失败就原样发
# 12-26：同一步再做两件——问所有者就自动查待办附一行、正文里的地址逐个核对（对不上分支 / 404 → 退出 3 不发，确认没错用 NBQ_URL_OK=1）
NB=$(printf '%s' "$BODY" | node "$(dirname "$0")/lib/say_evidence.mjs" --strict) && rc=0 || rc=$?
[ "$rc" != 3 ] || exit 3; [ "$rc" != 0 ] || [ -z "$NB" ] || BODY="$NB"
HEAD1="【$TAG$([ "$SHA" = - ] || echo " $SHA")】"
gh api -X POST "repos/$R/issues/$N/comments" -f body="<!-- $KEY -->
$HEAD1 $BODY" --jq .html_url
