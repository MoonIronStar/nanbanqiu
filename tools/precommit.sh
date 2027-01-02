#!/usr/bin/env bash
# 提交前检查（E1，2026-10-27；E2 加规则单元测试）：拼接核对 + 代码检查 + 静态检查 + 规则单元测试，十几秒。
#   由 .githooks/pre-commit 自动调用；clone 后跑一次 `git config core.hooksPath .githooks` 启用。
#   也可以手动跑：bash tools/precommit.sh
#   只改了文档（.md 等）的提交跳过前三项，只查进度记录大小。
#   确实要跳过（比如提交一半的工作）：git commit --no-verify，并在提交信息里写原因。
cd "$(git rev-parse --show-toplevel)" || exit 1
fail=0

# 0. 合并状态丢了（11-13 逃逸：解完冲突后 git stash / 切分支，MERGE_HEAD 没了，main 的改动被当成普通提交）：
#    不在合并中、main 也不是 HEAD 的祖先，暂存区却把 main 新改过的文件改成了 main 的版本 → 拦（看内容不看提交信息）
if [ ! -f "$(git rev-parse --git-path MERGE_HEAD)" ] && git rev-parse -q --verify origin/main >/dev/null && ! git merge-base --is-ancestor origin/main HEAD 2>/dev/null && mb=$(git merge-base HEAD origin/main 2>/dev/null); then
  lost=$(git -c core.quotePath=false diff --cached --name-only | while IFS= read -r f; do m=$(git rev-parse -q --verify "origin/main:$f" 2>/dev/null)
    [ "$(git rev-parse -q --verify ":$f" 2>/dev/null)" = "$m" ] && [ "$(git rev-parse -q --verify "$mb:$f" 2>/dev/null)" != "$m" ] && echo "$f"; done)
  [ -z "$lost" ] || { echo "提交前检查：这些文件被改成了 main 上的版本，但这次提交不是合并（合并状态丢了，多半是解冲突后用了 git stash / 切了分支）："; echo "$lost" | head -5 | sed 's/^/  /'
    echo "  重来：git reset --hard HEAD && git merge origin/main，冲突照刚才的解；合并没提交前不要 stash / checkout / switch，看 main 的文件用 git show origin/main:<文件>"; fail=1; }
fi

# 0b. 解冲突留下标记 / 误伤别处（12-09 逃逸：#1123 用「替换第一个 =======」删冲突，删到了 schema.sql 第 1 行注释横线末尾，
#     真分隔线留在文件里，CI 数据库测试全红）。①新增行里有冲突标记 → 拦；②合并提交删掉了两个父提交都有的行 → 拦
#     （正确解冲突只在两边内容里取舍）。确属有意：NBQ_MERGE_OK="原因" git commit …
cm=$(git -c core.quotePath=false diff --cached -U0 | grep -nE '^\+(<{7}|={7}|>{7})( |$)' | head -3)
[ -z "$cm" ] || { echo "提交前检查：暂存内容里有冲突标记（<<<<<<< / ======= / >>>>>>>）："; echo "$cm" | sed 's/^/  /'; echo "  解冲突请逐处改（编辑器 / Edit），别用「替换第一个匹配」的脚本"; fail=1; }
mh=$(git rev-parse -q --verify MERGE_HEAD 2>/dev/null || true)
if [ -n "$mh" ] && [ -z "${NBQ_MERGE_OK:-}" ]; then
  both=$(git -c core.quotePath=false diff --cached --name-only HEAD | while IFS= read -r f; do
    rm1=$(git -c core.quotePath=false diff --cached -U0 HEAD -- "$f" | grep -E '^-' | grep -vE '^--- (a/|/dev/null)' | sort -u); [ -n "$rm1" ] || continue
    rm2=$(git -c core.quotePath=false diff --cached -U0 "$mh" -- "$f" | grep -E '^-' | grep -vE '^--- (a/|/dev/null)' | sort -u)
    hit=$(comm -12 <(printf '%s\n' "$rm1") <(printf '%s\n' "$rm2") | grep -v '^-$' | head -2); [ -z "$hit" ] || printf '%s\n' "$f:" "$hit"; done)
  [ -z "$both" ] || { echo "提交前检查：合并结果删掉了两边原本都有的行（多半是解冲突时误伤）："; echo "$both" | head -8 | sed 's/^/  /'
    echo "  核对：git diff --cached HEAD -- <文件> 与 git diff --cached MERGE_HEAD -- <文件>；确属有意：NBQ_MERGE_OK=\"原因\" git commit"; fail=1; }
fi

# 1. 改了源文件，却有一部分没 add（检查的是工作区，漏 add 会让提交的和检查的不一样）
un=$(git -c core.quotePath=false diff --name-only -- src tools)
if [ -n "$un" ]; then
  echo "提交前检查：下面这些改了但没 git add，提交的内容会和检查的不一样："; echo "$un" | sed 's/^/  /'; fail=1
fi

# 2. 只有涉及代码的提交才跑检查
staged=$(git -c core.quotePath=false diff --cached --name-only)
if echo "$staged" | grep -qE '^(src/|tools/|tests/(static|spec|lint|unit)/|南伴球_|schema\.sql|schema\.d/|server/|sw\.js|manifest)'; then
  node tools/build.mjs >/dev/null || { node tools/build.mjs | tail -5; echo "提交前检查：src 拼不出 HTML（上面是原因，多半是新文件没写进 list）"; fail=1; }   # ADR 0011：HTML 不入库，这里只验证能拼
  out=$(node tests/run_all.mjs --grep=static/check,static/build,static/lint,static/persist_audit,static/action_audit,static/input_audit,static/migration_audit,static/doc_budget,unit/ 2>&1)
  echo "$out" | grep -qE '全部通过' || { echo "$out" | grep -vE '^\s*$' | tail -15; echo "提交前检查：静态检查没过（报告见上）"; fail=1; }
elif [ -n "$(git diff --cached --name-only --diff-filter=A)" ]; then
  # 12-27（#1813）：docs/ 等处新增的文件类型不在上面的范围，「要么触发测试、要么登记不测」到云端才红——新增文件就先跑这一项（约 2 秒）
  out=$(node tests/run_all.mjs --grep=unit/ci_paths 2>&1)
  echo "$out" | grep -qE '全部通过' || { echo "$out" | grep -vE '^\s*$' | tail -15; echo "提交前检查：新增文件没过 unit/ci_paths（报告见上）"; fail=1; }
fi

# 2b. 核心文档体量预算（ADR 0020：分档，只拦「比 origin/main 变大」且越线；超线搬不删：--spill-plan）
if echo "$staged" | grep -qE '\.md$|tests/spec/doc_budget\.json'; then
  node tools/doc_budget.mjs | grep -E '^(❌|⚠|doc_budget:.*nbq:block)' ; node tools/doc_budget.mjs >/dev/null || { echo "提交前检查：文档超预算（见上）"; fail=1; }
fi

# 3. 进度记录保持精简（约 15KB；超过 20KB 提醒，不拦）
sz=$(wc -c < 进度记录.md)
[ "$sz" -gt 20480 ] && echo "提醒：进度记录.md 已 $((sz/1024))KB（目标约 15KB）——已完成的移到 docs/历史/（最新月份文件，≤30KB，并在 进度记录_历史.md 索引补一行）"

# 4. 测试断言净减少提醒（11-19 教训：改写测试时误删断言没人发现；只提醒，不拦）
rm_n=$(git diff --cached -U0 -- 'tests/*.mjs' 'tests/**/*.mjs' 2>/dev/null | grep -E '^-[^-]' | grep -cE '(^|[^A-Za-z0-9_])T\(') || true
ad_n=$(git diff --cached -U0 -- 'tests/*.mjs' 'tests/**/*.mjs' 2>/dev/null | grep -E '^\+[^+]' | grep -cE '(^|[^A-Za-z0-9_])T\(') || true
[ "${rm_n:-0}" -gt "${ad_n:-0}" ] && echo "提醒：暂存的测试里删掉的断言（T(）比新增的多 $((rm_n-ad_n)) 条——确认不是误删（git diff --cached tests/）"

[ $fail -eq 0 ] && echo "提交前检查通过" || echo "提交被拦下[nbq:block:precommit]。修好再提交；确实要跳过用 git commit --no-verify 并写明原因"
exit $fail
