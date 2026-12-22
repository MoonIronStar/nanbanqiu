---
name: release-train
description: 做发版、冻结、上线后核对、回滚、改迁移或前台开关、写复盘之前使用：本项目的每周发布节奏、已有的自动检查、出事时先做什么，以及不要重复造的东西。
---

# 发布与回滚（先读 `docs/发布工程.md`，决定见 ADR 0016）

## 先别重复造（已有，先读）
`tests/unit/release_safety.mjs` + `tests/spec/release_contract.json`（开关 / 路由 / 存储键 / manifest id 棘轮）· `tools/migration_audit.mjs` · `tools/gate.sh` · `tools/smoke_prod.mjs` · `tools/weekly_metrics.mjs`。新增自动化**并入这些文件**：`tools/` 脚本与工作流数已满（ADR 0012）。Cloudflare Pages / Workers 红灯诊断见按需读 `改自动化工作流.md`「常踩」。

## 做事顺序
1. 判风险类别（PR 模板）：登录 / 推送 / 数据读写与迁移 / 启动流程 / SW = 较大风险 → 单独成车，周三前合并，预览站 + 真机。
2. 新功能带开关合进 main；前台 `NBQ_*_ON` / `sbFlag` 一律经 `nbqFF` 求值（本地值 AND 未被远程关，ADR 0017）；后台「开关」页「前台功能」栏写 `off_<功能>`，用户下次打开生效。新增开关 = 登记 `release_contract.json` + 加进后台 `RSW_FF` 清单（`release_safety` ③ 守着）。
3. 迁移：只加不删、可重复执行；**先正式库迁移再合并前端**；删旧的至少隔一个发布。
4. 上线后 `gate.sh <sha>` 三绿才说「已上线」；用已装旧账号的真机打开确认没掉登录（真机清单 §4b）。
5. 出事：关开关 → **暂停合并** → Cloudflare 回滚前端（核对 `version.json`）→ 推送坏回滚发送程序 → 数据只恢复到新库再拷回，不覆盖正式库。回滚后补测试、登记 `逃逸缺陷.md`。

## 三天一版（ADR 0016 修订 1+2，提案 #717，P2 方案 #732）
- 全文只在 ADR；P0–P4 不改线上流程，P5 切 `release` 是单向门（仅 SMG562，评估 2–3 次发版后再定）。P5 前线上仍是「main 即生产」；冻结窗口已于 11-27 取消。
- 变更分 A（`nbqFF` 隔离）/ B（`sw.js`、登录存储、迁移、公共层、依赖，每班 ≤ 1）；暂停标记 `off_release_hold` 是流程闸门；内部账号标记 + 排除先于内部灰度。
- Supabase 两库刷新令牌轮换开、重用宽限 10 秒 → 多标签并发刷新会撤销整条会话，锁优先于 persist；`login_lost` 测不到整库 localStorage 被清。

## 不要做
自动回滚（要令牌，单向门）· 改 manifest `id` / 域名 / 登录存储键而没在 staging 用旧安装验证 · 周五或周末发较大风险 · 把「记下 PITR 时间」当前提（是否开了 PITR 先查，没开就确认最近备份时间）。

## 踩过的坑（2026-11-22，证据：#533 / #549 / #551）
- **迁移只能在 PR 合并前触发**：`staging-migrate` 的 plan 只认「ref 分支相对 main 新增的迁移」，合并后是空差集必失败（别猜 sha）；ref 填 PR 分支、sha 填其头提交。漏了就在 PR 留言，所有者手动。
- 跑过的迁移改了就换名；工作流见 `改自动化工作流.md`。
- **启动时新增任何请求，先改 `tests/frontend/real_data.js` 的预期请求清单**（#549 的 `GET /api/switches` 让它红过）；请求走 `NBQ_NET.get(..., {noauth:true})` 才带构建号头。

## 踩过的坑（2026-11-25，证据：#717 / #718）
- **land_pr 换头与 CI**：每次合 main 都换提交号，复核留言要对最新头；只改文档的合并提交不触发 tests-fast（paths），用 workflow_dispatch 补，不推空提交。台账冲突 `bash tools/sync_main.sh`。

## 踩过的坑（2026-12-16，证据：#1490 / #1485 三连 PR 收尾）
- **三连 PR 前置 squash 进 main 后，后一个 PR 的 `schema.sql` 必冲突**（main 一侧是空段）：保留本分支段，用脚本按整行删标记并断言各只有 1 处；别用 `sed -i -e`（Mac 的 BSD sed 会失败，预提交钩子会拦残留标记）。
- **db-parity 只能 `gh workflow run db-parity.yml --ref main -f confirm=production`**：用分支触发 2 秒红、steps 为空（production 环境只放行 main）。合并检查要求它在 `schema.sql` 最后一次改动**之后**绿，所以先 `sync_main` 到最新再触发；连正式库，需所有者在对话里点头。
- **`land_pr.sh` 超 590s 会转后台，别再起第二份**（两份同时合会报 405 `Merge already in progress`，PR 其实已合）；结论以 `pr_state.sh <号> status` 为准，回帖若被打断再补一条。

## 踩过的坑（2026-11-26，证据：#717 / #728 / #732 / #736）
- 多方对齐只认 Issue 评论（对方 artifact 可能读不到）；PR 描述不写「待所有者」清单，只写 `owner-todo: <id>`（否则 `land_pr` 拦）。
- 迁移 PR：迁移文件 + `schema.sql` 同段落 + 真库测试，写完故意改坏一处授权确认测试会红；两库先执行再合并。正式库由 `land_pr.sh` 自动跑，撤不回的才停在 `production-migrate-manual` 审批（ADR 0012 补充 12），审批人以 `pending_deployments` 实查为准；对方说「批了」也要实查，仍 `waiting` 就给运行链接再请批（等用 `ci_wait.sh <运行号>`）。方案先写「测不到什么」。

## 带迁移的多个 PR 一起收尾（2026-12-16，证据：#1378 / #1504）
- **db-parity 比的是整库**：别的未合并 PR 的迁移只进了测试库，也会让本 PR 红。看日志「仅测试库记过：<版本>」，那条也要先上正式库（要人批或被自动模式拦下的逐条点名请人同意，「都同意」不够）。
- **顺序**：正式库迁移全部跑完 → `sync_main` → 等 CI → `db-parity` → `land_pr`；中途 main 改了库结构就得从 sync 重来。
- **`land_pr` 从干净的 worktree 跑**（主检出多会话共用，别人的未跟踪文件会拦）；动手前先 `pr_state.sh <号> status`，可能已被所属会话合了。
- **整档代跑**：`ci_wait.sh --local` 退出码 0 不等于通过（超时也可能是 0），只认 ✅ / ❌ 那一行。

## 复盘 CI 用量与测试流水线（12-06，证据：#870 / #1074 / #1075）
- **先定目标再量**：仓库公开期间 Actions 标准机器免费，目标是到绿时间 / 误报 / 漏网，分钟只做转私有前的保险（决定：先保持公开、不转 Blacksmith）。
- **量法**：`node tools/lib/actions_usage.mjs --since=<日> --until=<日>`（7 天约 4 分钟；Mac 没有 `timeout`，别前面加）；按标题拆「草稿空运行」「真跑」，每提交号运行数，红的看失败步骤；别拿整周均值评价当周才生效的改动。
- **方案与路线**在 `docs/参考_理想测试流水线与小团队工程文化.md`（§六 六步落地）；结论与口径在 `docs/效率工程.md` §九。别重提 P3、按端选测、PR 只跑冒烟、自托管 runner。
- 读 Issue 走 REST（`gh api repos/<仓库>/issues/<号>`；gh 的 issue 子命令走 GraphQL 会被钩子拦）；主检出脏时用 `git worktree add` 开独立工作区。

