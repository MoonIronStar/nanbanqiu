#!/usr/bin/env bash
# 落地一个 PR：收尾一条命令（11-09 起只管纯文档；11-23 扩成所有 PR，因为收尾提示原来停在「@所有者等审批」，见 逃逸缺陷.md 11-23）。
#   bash tools/land_pr.sh <PR 号>           真落地：全绿就合并（输出首行「将合并」，11-24 起）
#   bash tools/land_pr.sh <PR 号> --dry     只看检查、不动任何东西（不转 Ready、不合 main、不合并）；--check 是同义词
#   （11-24 逃逸：以为 --check 只检查，实际被忽略、真合并了 → 现在认这两个旗标，别的旗标一律拒绝）
# 流程：已合并→直接说 · 草稿→转 Ready（pr_state 核对描述；缺测试戳就先补跑 run_all --changed，需停在 PR 分支且等于 PR 头；本机起不了浏览器就云端代跑 ci_wait --local）· 分支落后 main→先问 merge_drift.sh，可放宽就不动分支，否则合并 main 并推（纯文档 PR 或你正在这个分支上才做）·
#   等 CI（ci_wait）→ 复查 pr_merge --check，只在「还没跑完」时再等 → 全 ✅ 就用最新 main 上的 pr_merge.sh 合并 → 回帖「已合并」。
# 只有红线 / 要独立复核 / 4 类单向门（ADR 0012）才停下：自动发「交接」@ 所有者（写明卡在哪），不用另发；CI 红 / 描述没过 → 打印原因，退出 1，自己修了再跑。
# 为什么在最新 main 上跑 pr_merge.sh：旧分支上的旧脚本会把文档 PR 判成要跑测试，白烧 Actions（逃逸缺陷 11-09）。
# 切到最新 main / PR 提交一律用游离 HEAD，不建、不挪任何本地分支（11-30，#909：各 worktree 共用 landing 分支会互相挪动、报假的脏工作区）。
set -u; N=""; DRY=0; STACK=0
export NBQ_REPUSH="${NBQ_REPUSH:-land_pr 合并 main 以便快进}"   # 这里的推送是为了合并，本就要重跑 tests（pre-push 否则会拦）
for a in "$@"; do case "$a" in --dry|--check) DRY=1;; --stack) STACK=1;; -*) echo "❌ 不认识的旗标：${a}（只有 --dry / --check：只检查不合并）"; exit 2;; *) [ -z "$N" ] && N="$a" || { echo "❌ 多余参数：$a"; exit 2; };; esac; done
[ -n "$N" ] || { echo "用法：bash tools/land_pr.sh <PR 号> [--dry] [--stack]"; exit 2; }
R=$(node "$(dirname "$0")/lib/repo.mjs"); cd "$(dirname "$0")/.."
. tools/lib/gh_read.sh
# 12-27：会话不自己合并，交给 collab-board.yml 的 automerge 机器人。机器人真合要 owner_todo automerge-token；没配时它只回帖演练，
#   这时交出去 = 没人合。12-28 起机器人已真合，开为 1；机器人停用时改回 0（照旧由本脚本合）。
BOT_LIVE=1
# 12-25（复盘 12-24 §11 T6，R043）：合并列车 --stack <底层 PR>：从底层起顺着「基 = 下层分支」往上找成一条链，一个一个落地；
#   每合一层，上一层的基若没被 GitHub 自动改成 main 就改（PATCH base=main），再对它跑一次普通 land_pr（它会并 main、等 CI、过闸门再合）。
#   任一层没过就停，上面的不动。链里有 PR 改了库结构 / 迁移 → 整条不开（迁移的 PR 单独落地，正式库迁移一次只走一个）。--dry 只列链、只检查底层。
if [ "$STACK" = 1 ]; then
  [ "$BOT_LIVE$DRY" != 10 ] || { echo "❌ 合并机器人不按叠层顺序合：只对最底层跑 land_pr.sh ${N}，它进 main 后再跑上一层"; exit 2; }
  pp=$(for pg in 1 2 3 4 5; do gh api "repos/$R/pulls?state=open&per_page=100&page=$pg" 2>/dev/null || printf '[]'; echo; done)
  chain=$(printf '%s' "$pp" | node tools/lib/wip_stale.mjs --chain "$N" 2>/dev/null); [ -n "$chain" ] || chain="$N"
  gh_stop
  echo "🚆 合并列车：$(printf '#%s ' $chain)（从底层往上）"
  # 12-25（§11.7 子任务建议）：原来链上任一层改迁移就整条不开——两条长链（13、12 层）都有迁移层，列车一层也合不了。
  #   改成走到第一个改库结构 / 迁移的层前停下：下面的照常合；迁移层单独 land_pr（自动走测试库 → 正式库 → db-parity，一次只走一个），合了再从它上一层接着 --stack
  keep="" mig=""; for n in $chain; do if gh api "repos/$R/pulls/$n/files?per_page=100" --jq '.[].filename' 2>/dev/null | grep -qE '^(schema\.sql|schema\.d/|server/migrations/)'; then mig="$n"; break; fi; keep="$keep $n"; done
  gh_stop; keep="${keep# }"; after=""; [ -z "$mig" ] || after=$(printf '%s\n' $chain | awk -v m="$mig" 'f{print; exit} $0==m{f=1}')
  if [ -n "$mig" ] && [ -z "$keep" ]; then echo "❌ 底层 #${mig} 改了库结构 / 迁移：先单独 bash tools/land_pr.sh ${mig}${after:+，合了再 bash tools/land_pr.sh $after --stack}"; exit 1; fi
  if [ -n "$mig" ]; then echo "ℹ️ #${mig} 改了库结构 / 迁移：列车只合它下面的 $(printf '#%s ' $keep)；之后单独 bash tools/land_pr.sh ${mig}${after:+，再 bash tools/land_pr.sh $after --stack}"; chain="$keep"; fi
  if [ "$DRY" = 1 ]; then bash tools/land_pr.sh "${chain%% *}" --dry; exit $?; fi
  for n in $chain; do
    b=$(gh api "repos/$R/pulls/$n" --jq .base.ref 2>/dev/null || echo "")
    if [ -n "$b" ] && [ "$b" != main ] && [ "$n" != "${chain%% *}" ]; then gh api -X PATCH "repos/$R/pulls/$n" -f base=main >/dev/null && echo "▶ #$n 的基改成 main（原来是 ${b}）"; fi
    bash tools/land_pr.sh "$n" || { echo "❌ 列车停在 #${n}：上面的 PR 没动；修好后 bash tools/land_pr.sh $n --stack 接着走"; exit 1; }
  done
  echo "✅ 列车合并：$(printf '#%s ' $chain)${mig:+；下一步单独 bash tools/land_pr.sh $mig}"; exit 0
fi
stage() { echo "$1" >"$STAGEF"; }   # 走到哪一步，失败时记下（见文末）
# 整个脚本包进函数：中途 checkout 到别的分支会换掉本文件，bash 是边读边执行的，不包起来会读到新文件的内容
cloud() {   # 12-12：本机起不了浏览器（云会话）→ 在 GitHub 上代跑同一条命令（.github/workflows/local-tests.yml），绿了 pr_state 认
  echo "▶ 改在 GitHub 上代跑本机测试（测 PR 头 ${SHA:0:7}；不占本机）"
  local i=0 crc=3; while [ "$crc" = 3 ] && [ "$i" -lt 12 ]; do bash tools/ci_wait.sh --local "$N" ${SMK:+--smoke} | tail -8; crc=${PIPESTATUS[0]}; i=$((i + 1)); done
  [ "$crc" = 0 ] || { echo "❌ 云端代跑没过（ci_wait 退出 ${crc}），不转 Ready"; exit 1; }
}
# 12-18（#1572 B）：开跑前预告「选了几项、本机串行大约多久」——别跑了 2 小时才知道（#1559：约 320 项 ≈ 7960 秒）。只列不跑（run_all --list）；NBQ_EST_SEC = 每项经验秒数（默认 25）
preview() {
  [ "$(git rev-parse HEAD 2>/dev/null)" = "$SHA" ] || { echo "ℹ️ 预告：本地不在 PR 头，数不了项数"; return 0; }
  git fetch -q origin main 2>/dev/null || true
  local n j=${NBQ_LAND_JOBS:-2}; [ -z "${CLAUDE_CODE_REMOTE:-}" ] || j=1   # 云沙箱串行
  local lst br; lst=$(node tests/run_all.mjs --changed=origin/main --list 2>/dev/null | grep -v '^-' || true)
  n=$(printf '%s\n' "$lst" | grep -c . || true)
  br=$(printf '%s\n' "$lst" | awk '$1 ~ /^(frontend|visual|regression)(\/|$)/' | grep -c . || true)   # 要浏览器的套件
  # 12-25（复盘 12-24 §11.7，提速）：选到的全是不要浏览器的（static / unit / pg / admin / schema）且不超过 400 项 → 云会话也直接本机跑。
  #   12-25 实测：只改脚本选 194 项（static 31 + unit 162），沙箱串行 251 秒；云端代跑约 20 分钟。要浏览器、或项数多，照旧云端代跑（4 机并行）
  if [ "${br:-0}" = 0 ] && [ "${n:-0}" -gt 0 ] && [ "${n:-0}" -le "${NBQ_LOCAL_MAX:-400}" ] && [ "$START" = "$REF" ]; then LOCALOK=1
    echo "ℹ️ 预告：补跑选了 ${n} 项，都不要浏览器 → 本机直接跑（约 $(( n * ${NBQ_EST_SEC_NB:-2} / 60 + 1 )) 分钟，比云端代跑约 20 分钟快）；要强制云端设 NBQ_LOCAL_VIA_CI=1"
  else
    echo "ℹ️ 预告：补跑选了 ${n:-0} 项，本机约 $(( ${n:-0} * ${NBQ_EST_SEC:-25} / j / 60 )) 分钟（要浏览器的 ${br:-0} 项）；云端代跑（4 机并行）约 20 分钟"
  fi
  # 12-18（#1572 C，ADR 0032）：公共层兜底命中时冒烟集明显更少 → 转 Ready 只补冒烟（全量交 tests.yml，合并前仍须全绿）；NBQ_SMOKE=0 = 仍补全量
  SMK=""; if [ "${NBQ_SMOKE:-}" != 0 ]; then local m; m=$(node tests/run_all.mjs --changed=origin/main --smoke --list 2>/dev/null | grep -v '^-' | grep -c . || true)
    if [ "${m:-0}" -gt 0 ] && [ "${m:-0}" -lt "${n:-0}" ]; then SMK=1; echo "ℹ️ 公共层兜底命中：只补冒烟集 ${m} 项（全量交 CI）；要补全量设 NBQ_SMOKE=0"; fi; fi
}
review_early() {   # 12-25（复盘 12-24 §11.7，提速）：要独立复核的 PR，开头就说并在 PR 留一句——看板据此在 CI 跑的时候就把球给复核，复核和测试同时跑（#1885 等测试绿了才发现要复核，多等一轮）
  local files lv pass
  files=$(gh api "repos/$R/pulls/$N/files" --paginate --jq '.[].filename' 2>/dev/null) || return 0
  lv=$(printf '%s\n' "$files" | node tools/decision_card.mjs --level 2>/dev/null) || return 0
  [ "$lv" = review ] || return 0
  pass=$(gh api "repos/$R/issues/$N/comments" --paginate --jq '[.[]|{body, user: {login: .user.login, type: .user.type}, author_association}]' 2>/dev/null | node tools/review_state.mjs pass 2>/dev/null || true)
  [ ! -s "$NBQ_GH_FAIL" ] || return 0   # 读不到就别发「请复核」
  printf '%s\n' "$pass" | grep -qx "${SHA:0:7}" && return 0
  echo "⚠️ 这个 PR 要独立复核（改了公共层 / 接口 / 迁移 / 测试入口）：现在就派复核会话，和测试同时跑，别等测试绿了再派"
  bash tools/pr_say.sh "$N" 请复核 "${SHA:0:7}" "这个 PR 要独立复核，测试已经开始跑。请现在就另开一个没看过过程的会话只读复核，不用等测试；通过就在 PR 留言，第一行写「独立复核：通过 <提交号前 7 位>」。" >/dev/null 2>&1 || true
}
supplement() {   # 只在「本地 = PR 头」时补跑（工作区干净前面已查）；任何一步不成立都停，PR 留在草稿。NBQ_LOCAL_VIA_CI=1 = 直接云端代跑
  preview
  # 12-18（#1572 A）：云会话（CLAUDE_CODE_REMOTE）默认直接云端代跑，不在沙箱串行补跑；NBQ_LOCAL_VIA_CI=0 回退本地补跑
  if [ "${NBQ_LOCAL_VIA_CI:-}" = 1 ] || { [ -n "${CLAUDE_CODE_REMOTE:-}" ] && [ "${NBQ_LOCAL_VIA_CI:-}" != 0 ] && [ "$LOCALOK" != 1 ]; }; then cloud; return 0; fi
  [ "$START" = "$REF" ] || { echo "❌ 不能自动补测：当前分支 ${START} 不是 PR 分支 ${REF}"; exit 1; }
  [ "$(git rev-parse HEAD)" = "$SHA" ] || { echo "❌ 不能自动补测：本地 HEAD $(git rev-parse --short HEAD) 不是 PR 头 ${SHA:0:7}（先推送或拉取）"; exit 1; }
  git fetch -q origin main || { echo "❌ 不能自动补测：拉不到 origin/main"; exit 1; }
  local log trc; log=$(mktemp)
  echo "▶ 补跑相关测试（可能超过 10 分钟，land_pr 请放后台）· 完整日志：$log"
  # 12-09（#1155）：本机默认并发（4）在 Mac 上让 buddies / a2hs_v2 超时、venue_add_real 偶发报错；本机限 2 路（NBQ_LAND_JOBS 可调），CI 上不变
  local J=(); [ -n "${CI:-}" ] || J=("--jobs=${NBQ_LAND_JOBS:-2}")
  # 12-28：测试不许继承本脚本的读失败记录（gh_read 的 export -f gh）——单测里假仓库的读失败会记进来，之后 gh_stop 误报退出 7
  (unset -f gh; unset NBQ_GH_FAIL; node tests/run_all.mjs --changed=origin/main ${SMK:+--smoke} ${J[@]+"${J[@]}"}) >"$log" 2>&1; trc=$?
  tail -15 "$log"
  if [ "$trc" = 2 ] && grep -qE '浏览器启动不了|找不到 playwright' "$log"; then echo "ℹ️ 本机起不了浏览器"; cloud; return 0; fi
  [ "$trc" = 0 ] || { echo "❌ 补测没过（run_all 退出 ${trc}，2 = 环境不满足），不转 Ready；日志：$log"; exit 1; }
}
# 12-18（ADR 0012 补充 10，所有者授权正式库迁移自动执行）：别的检查都绿、只差「正式库还没跑迁移」→ 自己触发 staging-migrate target=production
#   （同一次运行先跑本分支的测试库，绿了才执行正式库，结束自动跑 db-parity），等两者出结果再回到复查；失败才 @ 所有者。不等 CI 绿就不跑（迁移后又改 = 不许合）
MIGRATED=0
SMK=""   # 补测是否只补冒烟集（supplement/preview 里定）
LOCALOK=0   # 12-25：选到的都不要浏览器 → 云会话也本机补跑（preview 里定）
migrate_prod() {   # 返回 0 = 完成；1 = 失败（已 @ 所有者）；3 = 运行停在环境审批（12-22 起不该出现；已 @，处理后再跑 land_pr 会接着等同一个运行）
  local t0 t1 run="" st="" i url asked="" envs=""
  local title="staging-migrate production $REF@${SHA:0:7}"
  t0=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  # 12-18：同一个提交已有没跑完的运行（比如在等所有者批准）就接着等它，不再触发第二个
  run=$(gh api "repos/$R/actions/workflows/staging-migrate.yml/runs?event=workflow_dispatch&per_page=30" --jq "[.workflow_runs[]|select(.display_title==\"$title\" and .status!=\"completed\")]|sort_by(.created_at)|last|.id // empty" 2>/dev/null || true)
  env_stop   # 查不到有没有在跑的运行 → 别再触发一个
  if [ -n "$run" ]; then echo "▶ 正式库迁移：接着等已有的运行 ${run}（${title}）"
  else
    echo "▶ 正式库迁移（所有者已授权自动执行）：触发 staging-migrate target=production ref=$REF sha=${SHA:0:7}（先测试库、再正式库、再 db-parity；撤不回的先自动备份涉及的表）"
    gh api -X POST "repos/$R/actions/workflows/staging-migrate.yml/dispatches" -f ref=main -f "inputs[target]=production" -f "inputs[ref]=$REF" -f "inputs[sha]=${SHA:0:7}" >/dev/null \
      || { echo "❌ 触发正式库迁移失败（权限或参数）"; return 1; }
  fi
  for i in $(seq 1 120); do sleep 15   # 最多约 30 分钟
    rm -f "$NBQ_GH_FAIL"   # 中途一次读失败下一轮重读
    [ -n "$run" ] || run=$(gh api "repos/$R/actions/workflows/staging-migrate.yml/runs?event=workflow_dispatch&per_page=20" --jq "[.workflow_runs[]|select(.display_title==\"$title\" and .created_at>=\"$t0\")]|sort_by(.created_at)|last|.id // empty" 2>/dev/null)
    [ -n "$run" ] || continue
    st=$(gh api "repos/$R/actions/runs/$run" --jq '"\(.status) \(.conclusion // "")"' 2>/dev/null); case "$st" in completed*) break;; esac
    # 12-22（PR 1660 误报）：带 environment 的作业即使没设审批人，也会先记约 1 秒的 waiting 再排队 → 只凭状态会乱 @。pending_deployments 里有带审批人的环境才算
    case "$st" in waiting*) [ -n "$asked" ] || { envs=$(gh api "repos/$R/actions/runs/$run/pending_deployments" --jq '[.[]|select((.reviewers|length)>0)|.environment.name]|join(",")' 2>/dev/null) || envs=""
      [ -z "$envs" ] || { asked=1   # 12-22 起不该再出现（撤不回的改成自动备份）；万一环境还设着审批人，只 @ 一次
      bash tools/pr_say.sh "$N" 需要你操作 "${SHA:0:7}" "@SMG562 正式库迁移运行停在 GitHub 环境审批：https://github.com/$R/actions/runs/$run 。12-22 起迁移不用人批（撤不回的改成执行前自动备份），出现这个说明 $envs 环境还设着审批人：Settings → Environments → $envs → 取消 Required reviewers 保存即可；这次可先在运行页 Approve。合并由会话接着做。" >/dev/null 2>&1 || true
      echo "⏸ 运行停在环境审批，已在 PR 上 @ 所有者：https://github.com/$R/actions/runs/$run"; }; };; esac
  done
  case "$st" in completed*) ;; *) env_stop;; esac   # 读不到结果 ≠ 迁移失败：不 @ 人
  url="https://github.com/$R/actions/runs/${run:-?}"
  case "$asked:$st" in *":completed success") echo "✅ 正式库迁移完成：$url";;
    1:waiting*) echo "⏸ 还停在环境审批：${url}（处理后再跑一次 land_pr，会接着等这个运行）"; return 3;;
    *)
    echo "❌ 正式库自动迁移没完成（${st:-没找到运行}）：$url"
    bash tools/pr_say.sh "$N" 需要你操作 "${SHA:0:7}" "@SMG562 本 PR 的正式库迁移自动执行没成功（${st:-没找到运行}）：$url 。常见原因：迁移被安全检查拦下（角色 / 权限 / 外联 / 动态 SQL，只能你在 SQL Editor 手动执行）、测试库执行出错、分支头变了、执行前自动备份失败（或超过 2GB 上限）。运行页 Summary 写了原因。" >/dev/null 2>&1 || true
    return 1;; esac
  t1=$(date -u +%Y-%m-%dT%H:%M:%SZ)   # apply 最后自动触发 db-parity：等它结束再复查（pr_merge 只认结构最后改动之后通过的那次）
  for i in $(seq 1 60); do sleep 15
    st=$(gh api "repos/$R/actions/workflows/db-parity.yml/runs?per_page=10" --jq "[.workflow_runs[]|select(.created_at>=\"$t0\")]|sort_by(.created_at)|last|\"\\(.status) \\(.conclusion // \"\")\"" 2>/dev/null)
    case "$st" in completed*) break;; esac
  done
  echo "ℹ️ db-parity：${st:-还没出结果}（正式库完成于 ${t1}）"
}
# 12-22 复盘 A4（escapes 12-21）：停下时顺手打印相关待办，别把登记过的事当新问题
todo_hint() {
  local h; h=$(node tools/lib/owner_todo.mjs --brief --grep '审批|环境|密钥|Secret|迁移|migrat|权限|真机' 2>/dev/null | grep '⏳' | head -5 | cut -c1-200)
  [ -z "$h" ] || printf 'ℹ️ 相关的未完成待办（先看是不是卡在这里；全文 owner_todo.mjs --grep）：\n%s\n' "$h"
}
# 交给人 / 机器人之前都不碰合并。协作者的 PR、别的会话的分支：不贴标签（贴了 = 让机器人替会话合掉，绕过拦截）
mine_or_stop() {
  local me who; me=$(gh api user --jq .login) && who=$(gh api "repos/$R/pulls/$N" --jq .user.login) || { gh_stop; echo "❌ 读不到账号 / PR 作者，没动"; exit 1; }
  [ "$who" = "$me" ] || { echo "⛔ #$N 是 $who 开的，会话不替别人贴「自动合并」、不合：由本人处理"; exit 2; }
  [ "$(git symbolic-ref -q --short HEAD)" = "$REF" ] || { echo "⛔ #$N 属于分支 ${REF}，当前不在上面：由那个会话处理"; exit 2; }
}
handoff_bot() {
  local has last
  has=$(gh api "repos/$R/issues/$N" --jq '.labels[].name') || { gh_stop; echo "❌ 读不到标签，没交出去"; exit 1; }
  if ! printf '%s\n' "$has" | grep -qx 自动合并; then
    last=$(gh api "repos/$R/issues/$N/events?per_page=100" --paginate --jq '.[]|select(.label.name=="自动合并")|"\(.event) \(.actor.login // "")"') || { gh_stop; echo "❌ 读不到标签记录，没交出去"; exit 1; }
    # 01-02（#2207）：人摘的 = 暂缓；看板（github-actions[bot]）从不替人暂缓，它摘的是误冲掉的，贴回。看不出是谁 → 按人算
    last=$(printf '%s\n' "$last" | tail -1)
    case "$last" in
      'unlabeled github-actions[bot]') echo "ℹ️ 「自动合并」是看板机器人冲掉的，不是人摘的：贴回";;
      unlabeled*) echo "⏸ 「自动合并」标签被 ${last#unlabeled } 摘过 = 暂缓：不贴回。要合就到 PR 网页手动贴"; exit 2;;
    esac
    gh api -X POST "repos/$R/issues/$N/labels" -f "labels[]=自动合并" >/dev/null || { echo "❌ 标签没贴上，机器人看不到这个 PR"; exit 1; }
  fi
  # 已经绿着的 PR 没有新事件，不叫就要等下次 main 前进或 6 小时定时
  gh api -X POST "repos/$R/actions/workflows/collab-board.yml/dispatches" -f ref=main >/dev/null 2>&1 || echo "ℹ️ 没叫醒机器人：等下次 main 前进或定时"
  bash tools/pr_say.sh "$N" 交接 "${SHA:0:7}" "已转 Ready、贴「自动合并」，交给合并机器人：闸门全过就合。CI 红或描述没过它不回帖，看看板或 land_pr.sh ${N} --dry。" | tail -1
  echo "✅ 已交给合并机器人，本会话到此结束（没有合并）"
}
handoff_person() {
  # 01-02：作者是共同所有者、且红线路径的 CODEOWNERS 都写了他 → 他自己就能合，@ 他；原来一律 @SMG562，近 3 天 9 个全 @ 错人。判法同 pr_merge.sh
  local who me; who=SMG562; me=$(gh api user --jq .login 2>/dev/null || true)
  if [ -n "$me" ] && git show origin/main:.github/CO_OWNERS 2>/dev/null | grep -v '^#' | grep -qxF "$me" && printf '%s\n' "$files" | node tools/decision_card.mjs --co-ok "$me" >/dev/null 2>&1; then who="$me"; fi
  bash tools/pr_say.sh "$N" 交接 "${SHA:0:7}" "@$who 红线 PR，检查已绿，合并机器人合不了（也不由会话合）：请你在本机最新 main 上跑 bash tools/pr_merge.sh ${N}。" | tail -1
  echo "→ 红线：已 @${who} 请人合，本会话到此结束（没有合并）"
}
MAX_WAITS=20   # 每次 120 秒；连同首次 420 秒共约 47 分钟，tests.yml 一轮 23–25 分钟（12-17：原 8 次约 23 分钟，CI 没跑完就退出）
main() {
P=$(gh api "repos/$R/pulls/$N" --jq '[.state,(.merged|tostring),(.draft|tostring),.head.ref,.head.sha]|join(" ")') || { gh_stop; echo "❌ 读不到 PR #$N"; exit 1; }
read -r ST MG DR REF SHA <<<"$P"
[ "$MG" = true ] && { echo "✅ #$N 已合并，无事可做"; exit 0; }
[ "$ST" = open ] || { echo "❌ #$N 已关闭，没合并"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "❌ 工作区有没提交的改动，先处理"; exit 1; }
# 12-25：最便宜的检查放最前——缺 @ / 风险类别 / 真机清单这类，原来要等补测或整轮 CI 之后才报
[ "$DRY" = 1 ] || [ -n "${NBQ_PR_OVERRIDE:-}" ] || [ ! -f tools/pr_body_check.mjs ] || node tools/pr_body_check.mjs "$N" || { [ $? != 3 ] || exit 7; echo "❌ PR 描述没过核对（见上），先改描述再跑；模板 .github/pull_request_template.md"; exit 1; }
START=$(git symbolic-ref -q --short HEAD || git rev-parse HEAD); SYNCED=""   # 原来就是游离 HEAD 的，记提交号
back() {
  git checkout -q "$START" 2>/dev/null || return 0
  [ -z "$SYNCED" ] || git merge -q --ff-only "$SYNCED" 2>/dev/null || echo "ℹ️ 本地 $START 没快进（有没推的提交？），远端已是 ${SYNCED:0:7}"
}
at() { git checkout -q --detach "$1" || { back; echo "❌ 切不到 $1，没合并"; exit 1; }; }
env_stop() { [ ! -s "$NBQ_GH_FAIL" ] || back; gh_stop; }   # 读接口失败 → 切回原分支再停，不往下判、不发评论
sync_pr() {   # 在 PR 提交上合最新 main 并推回 PR 分支，然后回到最新 main
  at "$SHA"
  git merge -q --no-edit -m "合并 origin/main，为快进合并做准备" origin/main || { git merge --abort; back; echo "❌ 合并冲突：#$N 要作者处理"; exit 3; }
  node tests/lib/stamp.mjs restamp-merge 2>/dev/null || true   # 12-18（#1572 D）：同 sync_main.sh，文件不重叠、预演干净 → 沿用本机测试戳
  git push -q origin "HEAD:refs/heads/$REF" 2>&1 | grep -v '^remote:' || true
  SHA=$(git rev-parse HEAD); [ "$START" != "$REF" ] || SYNCED="$SHA"
  sleep 4; at origin/main   # 等 GitHub 更新 PR 的头提交
}
presync() {   # 12-27（#1813）：反正要补测，落后 main 就先合再测——旧分支撞上 main 已修的红，整轮白跑。已有测试戳的不走这里
  [ "$START" = "$REF" ] && [ "$(git rev-parse HEAD)" = "$SHA" ] || return 0
  git fetch -q origin main || return 0
  git merge-base --is-ancestor origin/main "$SHA" && return 0
  echo "▶ 要补测且落后 main：先合最新 main 再测"; sync_pr; back
}
if [ "$DRY" = 1 ]; then   # 只检查：全程只读（fetch + 在最新 main 上跑 pr_merge --check），不转 Ready、不推、不合并
  echo "🔎 --dry：只检查，不会合并 #$N"
  git fetch -q origin main; at origin/main
  OUT=$(bash tools/pr_merge.sh "$N" --check 2>&1); rc=$?; back; [ "$rc" != 7 ] || { printf '%s\n' "$OUT" | grep '环境问题'; exit 7; }; gh_stop; printf '%s\n' "$OUT" | tail -15
  if printf '%s\n' "$OUT" | grep -q '^❌'; then echo "→ 现在不会合并（见上面的 ❌）"; todo_hint; exit 1; fi
  echo "→ 检查全绿：去掉 --dry 再跑就会真合并"; exit 0
fi
LV=""
if [ "$BOT_LIVE" = 1 ]; then
  mine_or_stop
  files=$(gh api "repos/$R/pulls/$N/files" --paginate --jq '.[].filename') && LV=$(printf '%s\n' "$files" | node tools/decision_card.mjs --level) || { gh_stop; echo "❌ 判不出改动级别，没动"; exit 1; }
  echo "▶ 落地 #$N ：会话不合并，检查过了交出去（只想看检查用 --dry）"
else echo "▶ 将合并 #$N （真落地，全绿就合；只想看检查用 --dry）"; fi
stage 转Ready; review_early   # 12-25：要独立复核就开头说、留一句，复核和测试同时跑
if [ "$DR" = true ]; then
  bash tools/pr_state.sh "$N" ready; rc=$?; [ "$rc" != 7 ] || exit 7
  # 12-06：只缺「相关测试全绿」戳（退出 5）→ 在这里补跑一次再重试；判戳口径只在 pr_state，不另抄。绝不设 NBQ_UNTESTED
  if [ "$rc" = 5 ]; then presync; supplement; bash tools/pr_state.sh "$N" ready; rc=$?; [ "$rc" != 7 ] || exit 7; fi
  [ "$rc" = 0 ] || { echo "❌ 转 Ready 没过（见上），修好再跑"; exit 1; }
fi
stage 交出
[ "$BOT_LIVE" != 1 ] || [ "$LV" = owner ] || { handoff_bot; exit 0; }
stage 合并检查
NON=$(gh api "repos/$R/pulls/$N/files" --paginate --jq '.[].filename' | grep -v '\.md$' || true)
gh_stop
git fetch -q origin main "$SHA"
at origin/main   # 最新 main 上的 merge_drift.sh / pr_merge.sh
if ! git merge-base --is-ancestor origin/main "$SHA" && { [ -z "$NON" ] || [ "$START" = "$REF" ]; }; then
  # 11-29：落后不一定要合 main——merge_drift 判可放宽（只多文档 / 文件不重叠且预演干净）就认已测结果，别推新提交让 CI 重跑
  if DRIFT=$(bash tools/merge_drift.sh "$SHA" 2>&1); then echo "ℹ️ main 前进了，但${DRIFT}：不合 main、不重跑"
  else sync_pr; fi
fi
[ -z "$NON" ] || bash tools/ci_wait.sh "$N" --timeout=420 | tail -6
# --check 里的红分三类：①还没跑完 → 等（最多 MAX_WAITS 次）②不能快进（等 CI 期间 main 又前进了）→ 自己合 main 并推，重等 CI（最多 2 次）③其余立刻停
BAD=""; WAITS=0; SYNCS=0
while :; do
  git fetch -q origin main; at origin/main   # 等 CI 期间 main 会前进，每轮都换到最新，否则 pr_merge 会报「检查脚本和 origin/main 不一致」
  rm -f "$NBQ_GH_FAIL"; OUT=$(bash tools/pr_merge.sh "$N" --check 2>&1); rc=$?; [ "$rc" != 7 ] || { back; printf '%s\n' "$OUT" | grep '环境问题'; exit 7; }; env_stop
  BAD=$(printf '%s\n' "$OUT" | grep '^❌' || true)
  [ -z "$BAD" ] && break
  if printf '%s' "$BAD" | grep -q '不能快进' && [ "$SYNCS" -lt 2 ] && { [ -z "$NON" ] || [ "$START" = "$REF" ]; }; then
    SYNCS=$((SYNCS + 1)); git fetch -q origin main; sync_pr; bash tools/ci_wait.sh "$N" --timeout=420 | tail -4; continue
  fi
  if [ "$MIGRATED" = 0 ] && printf '%s' "$BAD" | grep -q '改了数据库：需要' && [ -z "$(printf '%s\n' "$BAD" | grep -v '改了数据库：需要')" ]; then
    MIGRATED=1; stage 正式库迁移; migrate_prod; mrc=$?; [ "$mrc" = 0 ] || { back; [ "$mrc" = 3 ] && echo "→ 正式库迁移停在环境审批（已 @），处理后再跑 land_pr.sh $N" || echo "→ 正式库迁移没完成，已在 PR 上 @ 所有者（见上）"; todo_hint; exit 2; }; continue
  fi
  printf '%s' "$BAD" | grep -qE '还没有运行记录|in_progress|queued|pending|waiting' && [ "$WAITS" -lt "$MAX_WAITS" ] || break
  WAITS=$((WAITS + 1)); bash tools/ci_wait.sh "$N" --timeout=120 >/dev/null 2>&1
done
if [ -z "$BAD" ]; then
  [ "$BOT_LIVE" != 1 ] || { back; handoff_person; exit 0; }
  bash tools/pr_merge.sh "$N"; rc=$?; back
  [ $rc -eq 0 ] && bash tools/pr_say.sh "$N" 已合并 "${SHA:0:7}" "按 ADR 0012 自助合并（非红线、检查全绿），无需所有者审批。" | tail -1
  exit $rc
fi
back; printf '%s\n' "$BAD"
if printf '%s' "$BAD" | grep -qE '改了红线文件|需要独立复核'; then
  OWN="@SMG562$(git show origin/main:.github/CO_OWNERS 2>/dev/null | grep -vE '^#|^$' | sed 's/^/ @/' | tr -d '\n')"
  bash tools/pr_say.sh "$N" 交接 "${SHA:0:7}" "$OWN 待你们：$(printf '%s' "$BAD" | head -2 | tr '\n' ' ')。其余检查已绿；你们点头后会话用 land_pr.sh 合并。" | tail -1
  echo "→ 红线 / 需复核：已自动发交接，等所有者；其余不用再通知"; todo_hint; exit 2
fi
todo_hint; echo "→ 不是所有者的事（CI 红 / 描述没过 / 不能快进等）：按上面原因修，推新提交后再跑 land_pr.sh（PR #$N 分支：${REF}）"; exit 1
}
# 12-29（台账 R047）：没成功就在本机记一行（各 worktree 共用一份），复盘时才数得出卡在哪一步
#   用子 shell 取退出码，不用 EXIT trap（bash 3.2 会吞掉 set -u 报错的退出码，见 lib/gh_read.sh）；整段写在花括号里一次读完——main 中途会 checkout，本文件可能已换掉
{ STAGEF="${NBQ_GH_FAIL:-${TMPDIR:-/tmp}/nbq-land.$$}.stage"; stage 起步; ( main "$@" ); rc=$?
  [ $rc = 0 ] || [ "$DRY" = 1 ] || echo "$(date +%FT%T) pr=$N rc=$rc 阶段=$(cat "$STAGEF" 2>/dev/null)" >>"$(git rev-parse --git-common-dir)/nbq_land_fail.log"
  rm -f "$STAGEF"; exit $rc; }
