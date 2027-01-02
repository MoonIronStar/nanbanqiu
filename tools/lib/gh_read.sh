# 读 GitHub 接口失败 ≠ 检查结果（12-25 逃逸：限流 403 时报错 JSON 被当成结果打「❌」、land_pr 当红线自动 @ 所有者、分支被报「远端已不在」）。
# source 本文件后，gh 的读取（gh api 且不带 -X / -f 等写参数）失败且不是明确的 404：不往 stdout 吐报错 JSON，记进 ${NBQ_GH_FAIL}。
# 调用方在下结论 / 发评论前跑 gh_stop。export -f：子脚本（merge_drift.sh、main 上的旧 pr_merge.sh）里的读取也记进同一个文件。
NBQ_GH_FAIL="${TMPDIR:-/tmp}/nbq-ghfail.$$"; export NBQ_GH_FAIL; rm -f "$NBQ_GH_FAIL"   # 有失败才建文件；不用 EXIT trap（bash 3.2 会吞掉 set -u 报错的退出码）
gh() {
  local a o e rc
  [ "${1:-}" = api ] || { command gh "$@"; return; }
  for a in "$@"; do case "$a" in -X|--method|-f|-F|--field|--raw-field|--input) command gh "$@"; return;; esac; done
  o=$(mktemp); e=$(mktemp); command gh "$@" >"$o" 2>"$e"; rc=$?
  cat "$e" >&2
  if [ "$rc" = 0 ]; then cat "$o"
  # Actions 自带令牌读 /user 恒 403（不是故障）：记成读失败会让合并机器人对全绿 PR 一律 exit 7；限流照旧记
  elif ! grep -q 'HTTP 404' "$e" && ! { [ "$2" = user ] && grep -q 'Resource not accessible by integration' "$e"; }; then printf '%s（%s）\n' "$2" "$(head -1 "$e" | cut -c1-120)" >>"$NBQ_GH_FAIL"; fi
  rm -f "$o" "$e"; return "$rc"
}
export -f gh
# 有读失败 → 说明并以退出码 7 停下（7 = 环境问题，结果未知；4 / 5 是 pr_state 的描述没过 / 没测）
gh_stop() {
  [ -s "$NBQ_GH_FAIL" ] || return 0
  echo "⚠️ 环境问题（限流 / 网络），结果未知：读接口失败 $(head -1 "$NBQ_GH_FAIL")。没判红、没发评论，过一会重跑。"; exit 7
}
