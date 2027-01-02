#!/usr/bin/env bash
# 等一个提交的 CI 跑完，并一次输出紧凑结果（11-11）。会话里不用再手写轮询循环、也不用逐个读注解——那样既费 token 又容易漏看「偶发失败」。
#   bash tools/ci_wait.sh [<提交号 | PR 号 | 运行号 | 分支名>]   默认 HEAD
#       运行号（8 位以上纯数字）只等、只报这一次运行：同一提交上别的运行（如草稿的「跳过」）不混进来（11-30，#909）
#   --shots [--from=目录] <PR号>   截图基准一步更新：从这个提交失败的 tests 运行里取回 *.新.png 覆盖 tests/visual/baseline/（只改工作区，
#       看过每张图再提交推送，不用再手动重拍、推空提交）。只认现有基准的同名图；同一轮还有别的失败项就不动。--from 用已下载的报告目录。
#   --timeout=秒      最多等多久（默认 540，留在单次命令 10 分钟上限内；超时退出 3，再调一次接着等）
#   --no-wait         不等，只看现在的状态
#   --local <PR号|提交号>   【12-12】本机测试云端代跑：云会话装不了浏览器时，在 GitHub 上跑 run_all --changed=origin/main（.github/workflows/local-tests.yml）。
#       同一提交已有在跑 / 已通过的就沿用，否则触发一次；然后照常等这一次运行。绿了 pr_state.sh ready 会认（见 开发规矩.md「本机测试云端代跑」）。
#     --grep=<名字里的字,…> / --only=<套件,…>   【#1330】选测：只跑点名的测试（几分钟出结果，调一个测试用）。每次都新触发；不算本机测过（运行标题不以 @提交号 结尾）。
#       失败注解带每项 FAIL 行和日志最后约 20 行，本脚本原样打出（不用下载日志）。
#     --smoke   【12-18，#1572 C】冒烟档（公共层兜底只选冒烟集，ADR 0032）：几分钟出结果，绿了 pr_state.sh ready 认；全量仍由 tests.yml 在转 Ready 后跑、合并前必须全绿。
#   --stuck [--min=分钟] [--max=分钟] [--say]   【11-19】排队 / 等审批看门狗：列出停在「等审批（waiting）」或「排队（pending / queued）」的运行，
#       排队的写明排在哪个运行后面；--say 发留言 @ 审批人（有 PR 发 PR，否则 #65；同一结论只发一次）。--min 默认 3，--max 默认 1440（更久的算僵尸只数个数）。
#       来历：#402 的正式库迁移排在 #399 的 staging 审批后面一直 Pending，没人知道。定时跑见 .github/workflows/queue-watch.yml；退出码 0 没卡住 / 4 有卡住。
# 输出：每个工作流的结论和用时（按任务起止算，重跑也准）、tests 各分片的项数（总数对不对一眼看出）、偶发失败（重跑才过的，同一条出现两次要开 Issue）、
#       失败项的报错行、最慢 5 项。退出码：0 全部成功（跳过也算）；1 有失败；3 还没跑完（超时）。
# 【11-20 所有者授权】机器人重拍截图基准的提交（作者 github-actions（登录名 actions-user）、提交说明以「截图基准：」开头、只改 tests/visual/baseline/）会被 GitHub 标成 action_required（等人工批准），
#       等 CI 时本脚本自动批准这类运行并继续等；其他任何提交的待批准运行一律不碰，只提示要所有者批准。
# 只用 REST（会话里 GraphQL 被拦）；注解是读取结果的唯一办法（日志 / 附件下载被拦）。
set -u
R=$(node "$(dirname "$0")/lib/repo.mjs"); TMO=540; WAIT=1; ARG=""; RUN=""; STUCK=0; MIN=3; MAX=1440; SAY=0; SHOTS=0; FROM=""; LOCAL=0; GREP=""; ONLY=""; SMOKE=""
for a in "$@"; do case "$a" in --timeout=*) TMO="${a#--timeout=}";; --no-wait) WAIT=0;; --local) LOCAL=1;; --smoke) SMOKE=1;; --grep=*) GREP="${a#--grep=}";; --only=*) ONLY="${a#--only=}";; --stuck) STUCK=1;; --min=*) MIN="${a#--min=}";; --max=*) MAX="${a#--max=}";; --say) SAY=1;; --shots) SHOTS=1;; --from=*) FROM="${a#--from=}";; -*) echo "❌ 不认识的旗标：${a}（用法见 tools/ci_wait.sh 开头）"; exit 2;; *) ARG="$a";; esac; done   # 01-02：未知旗标原来被当成提交号；守卫 unit/tool_args
cd "$(dirname "$0")/.."
if [ -n "$GREP$ONLY" ]; then
  [ "$LOCAL" = 1 ] || { echo "--grep / --only 只配 --local 用：bash tools/ci_wait.sh --local <PR号> --grep=<名字里的字>"; exit 2; }
  printf '%s%s' "$GREP" "$ONLY" | grep -qE '^[A-Za-z0-9_,./@-]+$' || { echo "--grep / --only 只能有字母、数字和 _ , . / @ -"; exit 2; }
fi

if [ "$SHOTS" = 1 ]; then
  if [ -z "$FROM" ]; then
    [ -n "$ARG" ] || { echo "用法：bash tools/ci_wait.sh --shots <PR号>"; exit 2; }
    SHA=$(gh api "repos/$R/pulls/$ARG" --jq .head.sha) || exit 2
    [ "$SHA" = "$(git rev-parse HEAD)" ] || { echo "当前检出的不是 PR $ARG 的最新提交 ${SHA:0:7}：先切到那个分支并对齐"; exit 1; }
    id=$(gh api "repos/$R/actions/runs?head_sha=$SHA&per_page=100" --jq '[.workflow_runs[]|select(.path==".github/workflows/tests.yml" and .conclusion=="failure")]|sort_by(.created_at)|last|.id // empty')
    [ -n "$id" ] || { echo "${SHA:0:7} 没有失败的 tests 运行"; exit 1; }
    FROM=$(mktemp -d); gh run download "$id" --repo "$R" -p 'reports-*' -D "$FROM" || exit 2
  fi
  # 每个分片只看最后一轮（失败项重跑过的以重跑为准）：还有截图以外的失败项（版式量尺等）就不收新图，免得把坏画面写成基准
  other=$(node -e 'const fs=require("fs"),p=require("path"),d=process.argv[1],out=new Set();
    const walk=x=>fs.readdirSync(x,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(p.join(x,e.name)):[p.join(x,e.name)]);
    const last={};for(const f of walk(d).filter(f=>p.basename(f)==="results.json").sort())last[p.relative(d,f).split(p.sep)[0]]=f;
    for(const f of Object.values(last))for(const r of JSON.parse(fs.readFileSync(f)).results)if(!r.ok)out.add(r.id);
    console.log((out.delete("visual/shots")?"":"没有-截图-失败 ")+[...out].join(" "))' "$FROM") || exit 2
  case "$other" in 没有-截图-失败*) echo "这次失败里没有截图对比（visual/shots），不换基准"; exit 1;; esac
  [ -z "$other" ] || { echo "还有别的失败项，先修好再更新基准：$other"; exit 1; }
  n=0
  while IFS= read -r f; do
    name=$(basename "$f" .新.png); [ -f "tests/visual/baseline/$name.png" ] || continue
    cp "$f" "tests/visual/baseline/$name.png"; echo "已换：tests/visual/baseline/$name.png"; n=$((n+1))
  done < <(find "$FROM" -name '*.新.png' | sort)
  [ "$n" -gt 0 ] || { echo "报告里没有新截图（不是截图失败，或附件没传上）"; exit 1; }
  echo "共 $n 张。逐张打开确认都是预期改动，再提交推送（没看过别提交）。"; exit 0
fi
if [ "$STUCK" = 1 ]; then
NOW=$(date +%s); FOUND=0; ZOMBIE=0
F='.workflow_runs[]|[.id,.workflow_id,.name,(.display_title|gsub("[\\t\\n]";" ")),.head_sha[0:7],.created_at,.html_url,.head_branch]|@tsv'
# 所有「还没跑起来」的运行 + 正在跑 / 等审批的（排队时找「前面是谁」用）
ALL=$(for s in waiting pending queued in_progress; do gh api "repos/$R/actions/runs?status=$s&per_page=50" --jq "$F" 2>/dev/null | sed "s/\$/\t$s/"; done)
[ -z "$ALL" ] && { echo "没有排队或等审批的运行。"; exit 0; }
age() { echo $(( (NOW - $(jq -rn --arg t "$1" '$t|fromdateiso8601')) / 60 )); }   # 不用 date -d：macOS 的 date 不认
# 这个提交对应的 PR 号（没有就空）
prof() { gh api "repos/$R/commits/$1/pulls" --jq '.[0].number // empty' 2>/dev/null; }
say() { # 号 标签 提交 正文
  [ "$SAY" = 1 ] || return 0
  local n; n=$(prof "$3"); n="${n:-65}"
  bash "$(dirname "$0")/pr_say.sh" "$n" "$2" "$3" "$4" >/dev/null 2>&1 || true; }
while IFS=$'\t' read -r id wf name title sha created url br st; do
  case "$st" in waiting|pending|queued) ;; *) continue;; esac
  m=$(age "$created"); [ "$m" -ge "$MIN" ] || continue
  [ "$m" -le "$MAX" ] || { ZOMBIE=$((ZOMBIE+1)); continue; }
  FOUND=1
  if [ "$st" = waiting ]; then
    PD=$(gh api "repos/$R/actions/runs/$id/pending_deployments" 2>/dev/null)
    ENV=$(printf '%s' "$PD" | jq -r '[.[].environment.name]|unique|join("、")' 2>/dev/null); ENV="${ENV:-环境}"
    WHO=$(printf '%s' "$PD" | jq -r '[.[].reviewers[]?|select(.type=="User")|.reviewer.login]|unique|map("@"+.)|join(" ")' 2>/dev/null); WHO="${WHO:-@SMG562}"
    echo "⏸ #$id ${name}「${title}」等 $ENV 审批 ${m} 分钟 → $url"
    say "$id" 等审批 "$sha" "$WHO 运行 #${id}（${name}：${title}）在等 $ENV 环境审批，批准页 $url 。它没批之前，同一并发组里排在后面的运行都会一直 Pending；不想执行就在同一页取消它。"
  else
    # 前一个 = 同一个工作流里更早创建、还在等审批 / 在跑的运行（并发组按工作流划分，足够准确）
    AHEAD=$(echo "$ALL" | awk -F'\t' -v me="$id" -v w="$wf" -v c="$created" '$2==w && $1!=me && $6<c && ($9=="waiting"||$9=="in_progress"){print $1"("$9")"}' | head -3 | paste -sd, -)
    if [ -n "$AHEAD" ]; then
      echo "⏳ #$id ${name}「${title}」排在 #${AHEAD} 后面 ${m} 分钟 → 它批准 / 跑完 / 取消后自动开始"
      say "$id" 排队中 "$sha" "运行 #${id}（${name}：${title}）排在 #${AHEAD} 后面（同一并发组，一次只跑一个）；前面那个批准、跑完或取消后自动开始，不用重触发。"
    else
      echo "⏳ #$id ${name}「${title}」$st ${m} 分钟，前面没有同组运行：可能是 Actions 平台排队，超过 15 分钟再查 githubstatus.com"
    fi
  fi
done <<< "$ALL"
[ "$ZOMBIE" -gt 0 ] && echo "ℹ️ 另有 $ZOMBIE 个超过 $((MAX/60)) 小时的排队运行（多半是永远不会跑的僵尸，可在 Actions 页批量取消，不影响合并）"
[ "$FOUND" = 0 ] && { echo "没有卡住的运行（排队 / 等审批都不到 ${MIN} 分钟）。"; exit 0; }
exit 4
fi
if [ "$LOCAL" = 1 ]; then
  [ -n "$ARG" ] || { echo "用法：bash tools/ci_wait.sh --local <PR号|提交号>"; exit 2; }
  PRN=""; BR=""
  case "$ARG" in
    *[!0-9]*) LSHA=$(git rev-parse "$ARG^{commit}" 2>/dev/null) || { echo "找不到 $ARG"; exit 2; };;
    *) PRN="$ARG"; read -r LSHA BR < <(gh api "repos/$R/pulls/$ARG" --jq '[.head.sha,.head.ref]|join(" ")' 2>/dev/null) && [ -n "$LSHA" ] || { echo "找不到 PR #$ARG"; exit 2; };;
  esac
  printf '%s' "$BR" | grep -qE '^[A-Za-z0-9._/-]*$' || BR=""   # 分支名进 jq 字符串：怪字符就只认 main
  W="repos/$R/actions/workflows/local-tests.yml"
  # 只认从 main（工作流定义不受 PR 改动影响）或 PR 自己的分支触发的运行——和 pr_state.sh ready 同一口径
  # 选测的标题后缀和 local-tests.yml 的 run-name 一字不差；完整代跑没有后缀（pr_state.sh ready 只认以 @提交号 结尾的）
  SUF=""; [ -z "$GREP$ONLY" ] || SUF="（只跑${GREP:+ grep=${GREP}}${ONLY:+ only=${ONLY}}）"
  [ -z "$SMOKE" ] || SUF="${SUF}·冒烟"   # 12-18（#1572 C）：冒烟档，标题以 @提交号·冒烟 结尾（pr_state.sh ready 认）
  pick() { gh api "$W/runs?event=workflow_dispatch&per_page=50" --jq "[.workflow_runs[]|select((.display_title|endswith(\"@${LSHA}${SUF}\")) and (.head_branch==\"main\" or .head_branch==\"${BR:-main}\") and (.conclusion==null or .conclusion==\"success\") $1)][0].id // empty" 2>/dev/null; }
  ID=""; [ -n "$SUF" ] && [ -z "$SMOKE" ] || ID=$(pick "" | grep -xE '[0-9]+' || true)   # 工作流还没登记时 gh 把 404 正文打到标准输出，只认纯数字；选测每次新触发
  # 12-23（Actions 分钟）：直接 --local（不带 --smoke）也按 ADR 0032 自动判冒烟——12-14~22 全量代跑约 60 分钟/次、占 local-tests 九成，
  #   不少是公共层兜底命中却走了全量（land_pr 只在本地 = PR 头时才判）。口径同 land_pr preview：冒烟集项数 > 0 且少于全量才走；NBQ_SMOKE=0 回全量；已有完整代跑照旧沿用
  if [ -z "$ID$SUF" ] && [ "${NBQ_SMOKE:-}" != 0 ]; then
    if [ -n "${NBQ_SMOKE_COUNTS+x}" ]; then read -r LN LM <<< "$NBQ_SMOKE_COUNTS"   # 测试用：直接给「全量 冒烟」项数
    else LN=0; LM=0; TD=$(mktemp -d)
      { git cat-file -e "$LSHA^{commit}" 2>/dev/null || git fetch -q origin "$LSHA" 2>/dev/null; } && git fetch -q origin main 2>/dev/null && git worktree add -q --detach "$TD/w" "$LSHA" 2>/dev/null && {
        LN=$(cd "$TD/w" && node tests/run_all.mjs --changed=origin/main --list 2>/dev/null | grep -v '^-' | grep -c . || true)
        LM=$(cd "$TD/w" && node tests/run_all.mjs --changed=origin/main --smoke --list 2>/dev/null | grep -v '^-' | grep -c . || true)
        git worktree remove --force "$TD/w" >/dev/null 2>&1; }
      rmdir "$TD" 2>/dev/null || true
    fi
    if [ "${LM:-0}" -gt 0 ] && [ "${LM:-0}" -lt "${LN:-0}" ]; then
      SMOKE=1; SUF="·冒烟"; echo "ℹ️ 公共层兜底命中：只代跑冒烟集 ${LM} 项（全量 ${LN} 项交 tests.yml，ADR 0032）；要全量设 NBQ_SMOKE=0"
      ID=$(pick "" | grep -xE '[0-9]+' || true)
    fi
  fi
  if [ -n "$ID" ]; then echo "↺ 沿用提交 ${LSHA:0:7} 已有的代跑：https://github.com/$R/actions/runs/$ID"
  else
    REF=main   # 用 main 上的工作流定义（PR 改不了它）；手动工作流没进过 main 时 GitHub 不让触发
    T=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    gh api -X POST "$W/dispatches" -f ref="$REF" -f "inputs[sha]=$LSHA" ${PRN:+-f "inputs[pr]=$PRN"} ${GREP:+-f "inputs[grep]=$GREP"} ${ONLY:+-f "inputs[only]=$ONLY"} ${SMOKE:+-f "inputs[smoke]=true"} >/dev/null || { echo "❌ 触发失败（从 $REF 触发 local-tests.yml；GitHub 只认已进过 main 的手动工作流）"; exit 2; }
    for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do sleep 5; ID=$(pick "and .created_at >= \"$T\"" | grep -xE '[0-9]+' || true); [ -n "$ID" ] && break; done
    [ -n "$ID" ] || { echo "❌ 已触发，但 60 秒内没找到这次运行：到 Actions 页看 local-tests"; exit 2; }
    echo "▶ 已触发本机测试代跑${SUF}（从 ${REF}，测 ${LSHA:0:7}）：https://github.com/$R/actions/runs/$ID"
    [ -z "$SUF" ] || [ -n "$SMOKE" ] || echo "  选测只帮你定位，不算本机测过：转 Ready 前仍要一次完整代跑（bash tools/ci_wait.sh --local <PR号>）"
  fi
  ARG="$ID"
fi
case "$ARG" in
  "") SHA=$(git rev-parse HEAD);;
  *[!0-9]*) SHA=$(git rev-parse "$ARG^{commit}" 2>/dev/null || git rev-parse "origin/$ARG^{commit}" 2>/dev/null) || { echo "找不到 $ARG"; exit 2; };;
  *) if [ "${#ARG}" -ge 8 ]; then RUN="$ARG"; SHA=$(gh api "repos/$R/actions/runs/$ARG" --jq .head_sha 2>/dev/null) || { echo "找不到运行 $ARG"; exit 2; }   # 8 位以上的纯数字 = 运行号
     else SHA=$(gh api "repos/$R/pulls/$ARG" --jq .head.sha 2>/dev/null) || { echo "找不到 PR #$ARG"; exit 2; }; fi;;
esac
runs() {
  local q="runs?head_sha=$SHA&per_page=100" f='.workflow_runs[]|'; [ -z "$RUN" ] || { q="runs/$RUN"; f=''; }
  gh api "repos/$R/actions/$q" --jq "$f"'"\(.id) \(.status) \(.name)"' 2>/dev/null; }
# 11-20：自动批准机器人截图基准提交的待批准运行（条件见文件头；每个提交只判断一次）
ELIG_SHA=""; ELIG=0
approve_bot() {
  local pend; pend=$(gh api "repos/$R/actions/runs?head_sha=$SHA&per_page=100" --jq '.workflow_runs[]|select(.conclusion=="action_required" and .head_repository.full_name=="'"$R"'")|.id' 2>/dev/null)
  [ -z "$RUN" ] || pend=$(printf '%s\n' "$pend" | grep -x "$RUN")
  [ -n "$pend" ] || return 0
  if [ "$ELIG_SHA" != "$SHA" ]; then ELIG_SHA="$SHA"
    [ "$(gh api "repos/$R/commits/$SHA" --jq '(.commit.author.name=="github-actions" and (.author.login=="actions-user" or .author.login=="github-actions[bot]")) and (.commit.message|startswith("截图基准：")) and ((.files|length)>0) and ([.files[].filename|startswith("tests/visual/baseline/")]|all)' 2>/dev/null)" = true ] && ELIG=1 || ELIG=0
  fi
  if [ "$ELIG" = 1 ]; then for id in $pend; do gh api -X POST "repos/$R/actions/runs/$id/approve" >/dev/null 2>&1 && echo "✅ 已自动批准机器人截图基准提交 ${SHA:0:7} 的运行 #$id"; done
  else echo "⏸ ${SHA:0:7} 有运行等人工批准（不是机器人截图基准提交，不自动批准）：$(echo $pend | tr ' ' ',')"; fi
}
T0=$(date +%s)
while :; do
  case "$ARG" in ""|*[!0-9]*) ;; *) [ "${#ARG}" -ge 8 ] || SHA=$(gh api "repos/$R/pulls/$ARG" --jq .head.sha 2>/dev/null || echo "$SHA");; esac   # PR 号：机器人推了新提交就跟到新提交
  [ "$WAIT" = 0 ] || approve_bot
  L=$(runs)
  if [ -n "$L" ] && ! echo "$L" | grep -qE ' (in_progress|queued|waiting|pending|requested) '; then break; fi
  [ "$WAIT" = 0 ] && break
  if [ -z "$RUN" ] && [ -z "$L" ] && [ $(( $(date +%s) - T0 )) -gt 90 ]; then echo "CI ${SHA:0:7}：90 秒内没有任何运行（这个提交可能没碰任何会触发测试的路径，如只改了 .md）"; exit 0; fi
  [ $(( $(date +%s) - T0 )) -ge "$TMO" ] && { echo "CI ${SHA:0:7}：还没跑完（已等 ${TMO}s）。再调一次接着等。"; echo "$L"; [ "$LOCAL" != 1 ] || echo "  提示：本机测试代跑改了测试入口 / 公共库时会选整个快速档（约 400 项，分 4 台并行；并行前单机 55–70 分钟），慢不等于卡死；别取消，取消后重触发要从头跑（不能续跑）。"; exit 3; }
  sleep 10
done
SHA="$SHA" R="$R" RUN="$RUN" python3 - <<'PY'
import json, os, re, subprocess, sys, datetime as d
R, SHA, RUN = os.environ['R'], os.environ['SHA'], os.environ['RUN']
def gh(path, jq=None):
    c = ['gh', 'api', path] + (['--jq', jq] if jq else [])
    p = subprocess.run(c, capture_output=True, text=True); return p.stdout if p.returncode == 0 else ''
ts = lambda s: d.datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
if RUN:
    one = gh(f'repos/{R}/actions/runs/{RUN}')
    if not one: print(f'读不到运行 {RUN}，结果未知：再调一次'); sys.exit(2)
    runs = [json.loads(one)]
else: runs = json.loads(gh(f'repos/{R}/actions/runs?head_sha={SHA}&per_page=100') or '{"workflow_runs":[]}')['workflow_runs']
def jobs_of(r): return json.loads(gh(f"repos/{R}/actions/runs/{r['id']}/jobs?per_page=50") or '{"jobs":[]}')['jobs']
def reused_run(jobs): return bool(jobs) and any(j['name'] == 'reuse' and j['conclusion'] == 'success' for j in jobs) and all(j['conclusion'] == 'skipped' for j in jobs if j['name'] != 'reuse')
by = {}
for r in sorted(runs, key=lambda r: r['created_at']):
    k = r['path'].split('/')[-1].rsplit('.', 1)[0]   # 工作流文件名（run 的 name 在推送时是提交说明）
    r['_jobs'] = jobs_of(r); r['_reused'] = reused_run(r['_jobs'])
    # 同一工作流：优先显示真正跑过测试的最新一次；只有「复用」的才显示复用（PR 上跑过、合并后 main 复用——要看的是 PR 上那次）
    if k not in by or not r['_reused'] or by[k]['_reused']: by[k] = r
bad = 0; slow = []; lines = []; notes = []
for name, r in sorted(by.items()):
    jobs = r['_jobs']
    js = [j for j in jobs if j.get('started_at') and j.get('completed_at')]
    dur = int(max(ts(j['completed_at']) for j in js) - min(ts(j['started_at']) for j in js)) if js else 0
    concl = r['conclusion'] or r['status']
    ok = concl in ('success', 'skipped'); bad += 0 if ok else 1
    shards = []; flaky = []; info = []
    for j in jobs:
        if not j.get('id') or j['conclusion'] in (None, 'skipped') or j['name'] in ('reuse',): continue
        for a in json.loads(gh(f"repos/{R}/check-runs/{j['id']}/annotations?per_page=60") or '[]'):
            t, m = a.get('title') or '', a.get('message') or ''
            if t == '测试结果' and j['name'].startswith('test ('):
                n = re.match(r'(\d+) 项，失败 (\d+)', m); shards.append((j['name'], int(n.group(1)) if n else 0, int(n.group(2)) if n else 0))
            elif t.startswith('偶发失败'): flaky.append(f"{j['name']}: {m[:160]}")
            elif t == '本机测试代跑': info.append(m[:200])
            elif t == '用时最长': slow += [(int(x.group(2)), x.group(1)) for x in re.finditer(r'([^\s、；]+) (\d+)s', m.split('；')[0])]
            elif a['annotation_level'] == 'failure' and not ok: notes.append(f"  ✗ {j['name']} · {t}: {m[:1800 if name == 'local-tests' else 240]}")   # #1330：代跑的注解带日志尾巴，整段打出
    extra = ''
    if shards:
        extra = f"  分片 {len(shards)}：{'+'.join(str(s[1]) for s in sorted(shards))}={sum(s[1] for s in shards)} 项" + (f"，失败 {sum(s[2] for s in shards)}" if any(s[2] for s in shards) else '')
    reused = r['_reused']
    lines.append(f"{'✅' if ok else '❌'} {name:<13} {concl:<9} {dur:>4}s{extra}{'  （复用同一提交已通过的结果，没重跑）' if reused else ''}")
    for f in flaky: lines.append(f"   ⚠ 偶发失败（重跑才过）{f}")
    for m in info: lines.append(f"   {m}")
print(f"CI {SHA[:7]}（{'只看运行 #' + RUN if RUN else f'{len(by)} 个工作流'}）")
print('\n'.join(lines))
if notes: print('\n'.join(notes[:12]))
if any('· visual/shots:' in x for x in notes): print('提示：界面改动是预期的 → bash tools/ci_wait.sh --shots <PR号> 取回新基准，看过图再提交')
if slow: print('最慢：' + '、'.join(f"{n} {s}s" for s, n in sorted(slow, reverse=True)[:5]))
sys.exit(1 if bad else 0)
PY
