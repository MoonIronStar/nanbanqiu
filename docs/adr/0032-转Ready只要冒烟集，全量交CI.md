# 0032 转 Ready 的本机测试：公共层兜底命中只要冒烟集，全量交 CI

- 状态：已接受
- 日期：2026-12-18　· 拍板：所有者 SMG562（12-18 在对话里「A、B、C、D、E 全部同意并授权」，C = 放宽转 Ready 口径、补一条 ADR；提案 Issue #1572）
- 相关：Issue #1572；ADR 0010、0012（只有 4 类单向门问所有者）；`tests/lib/select.mjs`、`tools/pr_state.sh`

## 背景
1. #1559 实测：`land_pr` 在转 Ready 前补跑「相关测试」≈7960 秒（>2 小时）。原因：改了 `src/shared|pwa|web/` 下没有更具体规则的文件时，`select.mjs` 的兜底规则把 `frontend/`（约 150 个浏览器项）全选。
2. 同一批测试，Ready 之后 `tests.yml`（4 分片并行）约 16–20 分钟就全量跑一遍，且 `pr_merge` 要求它对同一提交全绿才合并。本机补跑和 CI 测的是同一批东西，纯重复。
3. 补跑 2 小时期间 main 约每 20 分钟前进一个提交，戳（绑树）和云端代跑（绑提交号）反复作废，等于追不上。

## 决定
1. **转 Ready 前的「本机测试」口径放宽一档**：改动只落在公共层兜底规则时，只需**冒烟集**（`select.mjs` 的 `SMOKE`，约 18 个浏览器项）全绿——本机 `run_all --changed=origin/main --smoke` 盖的 `nbq_smoke_ok`，或云端代跑 `ci_wait.sh --local <PR> --smoke`（运行标题以 `@提交号·冒烟` 结尾）。其余口径一律不变：有更具体规则的文件照旧选对应测试；改了测试入口 / 公共库（HARNESS）照旧整个快速档；`NBQ_SMOKE=0` 仍可补全量。
2. **合并口径不变**：`pr_merge --check` 仍要求 `tests`、`tests-fast` 对同一提交全绿——全量没有被跳过，只是从「转 Ready 之前」后移到「转 Ready 之后、合并之前」，由 CI 并行跑。
3. 冒烟戳**不冒充**全量戳：`stampable()` 对 `--smoke` 返回 false；`pre-push`（推 main）仍只认全量戳，不动。
4. 冒烟集漏测的代价 = CI 红一次再修（Draft→Ready 后的往返），不会进 main。

## 守它的测试
- 决定 1 →（`tests/unit/select.mjs`）断言：`--smoke` 只替换兜底规则、浏览器项 ≤ 30 且远少于全量；具体规则与 HARNESS 不被削弱；冒烟集每个名字都对得上真实测试。
- 决定 1 →（`tests/unit/ready_gate.mjs`）断言：当前树的冒烟戳 / 提交号对得上的云端冒烟代跑放行，对不上的拦下。
- 决定 1 →（`tests/unit/land_pr.mjs`、`tests/unit/ci_wait.mjs`）断言：冒烟更少才走冒烟，`NBQ_SMOKE=0` 回全量，`--smoke` 触发带 `inputs[smoke]=true`，完整代跑不认冒烟运行。
- 决定 3 →（`tests/unit/select.mjs`）断言：`stampable({smoke:true})` 为 false、`smokeStampable` 才为 true。
- 决定 2 → 人工核对：`tools/pr_merge.sh` 本 PR 未改（diff 里没有它）。

## 否决的方案
- 不放宽、只靠云端代跑提速：代跑仍是 4 台 × 约 20 分钟，与 CI 重复，Actions 分钟翻倍。
- 冒烟集也放进合并闸门：等于削弱 CI 全量，4 类单向门之外不该动。
- 让 `pre-push` 也认冒烟戳：那是推 main 的闸门，口径不动。

## 后果
好处：公共层 PR 的转 Ready 等待从约 2 小时降到约 10 分钟；Actions 分钟不重复。代价：冒烟漏测的问题晚到 CI 才暴露（多一次往返）。

## 什么情况下回头重看
一个月内「冒烟绿、CI 全量红」的 PR 占公共层 PR 的比例 > 20%，或出现一次因此进 main 的缺陷 → 扩大冒烟集或回退到全量口径（`NBQ_SMOKE=0` 设为默认，一步）。

## 来源
Issue #1572（提案与所有者「同意」留言）；PR #1559 现场数据；PR #1573（A+B）、#1574（D）、#1575（E-量）、#1576（C 第 1 步）。
