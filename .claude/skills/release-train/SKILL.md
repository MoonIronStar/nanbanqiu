---
name: release-train
description: 做发版、冻结、上线后核对、回滚、改迁移或前台开关、写复盘之前使用：本项目的每周发布节奏、已有的自动检查、出事时先做什么，以及不要重复造的东西。
---

# 发布与回滚（先读 `docs/发布工程.md`，决定见 ADR 0016）

## 先别重复造（已有，先读）
`tests/unit/release_safety.mjs` + `tests/spec/release_contract.json`（开关 / 路由 / 存储键 / manifest id 棘轮）· `tools/migration_audit.mjs` · `tools/gate.sh` · `tools/smoke_prod.mjs` · `tools/weekly_metrics.mjs`。新增自动化**并入这些文件**：`tools/` 脚本与工作流数已满（ADR 0012）。

## 做事顺序
1. 判风险类别（PR 模板）：登录 / 推送 / 数据读写与迁移 / 启动流程 / SW = 较大风险 → 单独成车，周三前合并，预览站 + 真机。
2. 新功能带开关合进 main；前台 `NBQ_*_ON` / `sbFlag` 一律经 `nbqFF` 求值（本地值 AND 未被远程关，ADR 0017）；后台「开关」页「前台功能」栏写 `off_<功能>`，用户下次打开生效。新增开关 = 登记 `release_contract.json` + 加进后台 `RSW_FF` 清单（`release_safety` ③ 守着）。
3. 迁移：只加不删、可重复执行；**先正式库迁移再合并前端**；删旧的至少隔一个发布。
4. 上线后 `gate.sh <sha>` 三绿才说「已上线」；用已装旧账号的真机打开确认没掉登录（真机清单 §4b）。
5. 出事：关开关 → **暂停合并** → Cloudflare 回滚前端（核对 `version.json`）→ 推送坏回滚发送程序 → 数据只恢复到新库再拷回，不覆盖正式库。回滚后补测试、登记 `逃逸缺陷.md`。

## 三天一版（ADR 0016 修订 1，提案 #717，下一步 Issue #720）
- 方案全文只在 ADR；P0–P4 不改线上流程，P5 切 `release` 生产分支是单向门（仅 SMG562，登记 `release-branch-cutover`）。P5 前线上仍是「main 即生产 + 周四冻结」，别按新流程说话。
- 登录零丢失靠不变量冻结 + 历史夹具 + 升级链测试，不靠人勾清单；改存储格式走三班车（先能读、再写、再删）。

## 不要做
自动回滚（要令牌，单向门）· 改 manifest `id` / 域名 / 登录存储键而没在 staging 用旧安装验证 · 周五或周末发较大风险 · 把「记下 PITR 时间」当前提（是否开了 PITR 先查，没开就确认最近备份时间）。

## 踩过的坑（2026-11-21，证据：PR #513 / Issue #514 的起草过程）
- **先查已有机制再建议**：泛泛给出的「最佳实践」里一半仓库早有（#63 的 426 / SW 提示、#507 发布安全网、周报 DORA）；动手前 `grep` 关键词 + 读 `tests/spec/release_contract.json`，别凭通用经验排期。
- **前台开关与后台开关是两回事**：说「关开关秒级」前先看开关怎么求值（`const NBQ_*_ON=`），不要把 localStorage 开关当远程开关。
- **别预设基础设施**：PITR、令牌、额度是否有，先查文档与 `docs/演练记录.md`，再写进方案；**推测写「待核」，用代码 / 数据收口再进 ADR**（11-25：怀疑多标签刷新踢下线，查后发现 `own` 会话令牌不轮换，风险只在 Supabase 路径）。

## 踩过的坑（2026-11-22，证据：#533 / #549 / #551）
- **迁移只能在 PR 合并前触发**：`staging-migrate` 的 plan 只认「ref 分支相对 main 新增的迁移」，合并后是空差集必失败（别猜 sha）；ref 填 PR 分支、sha 填其头提交。漏了就在 PR 留言，所有者手动。
- **启动时新增任何请求，先改 `tests/frontend/real_data.js` 的预期请求清单**（#549 的 `GET /api/switches` 让它红过）；请求走 `NBQ_NET.get(..., {noauth:true})` 才带构建号头。
- **较大风险前台 PR 描述要有「真机怎么测：…」一行**（≥8 字），否则 pr-checklist 红；真机项只有所有者能点，AI 先交草稿 + 写清怎么测。

## 踩过的坑（2026-11-25，证据：#717 / #718）
- **根因在「合并 = 上线」**：加冻结窗口只是绕开；回滚会被下一次 push main 盖掉（11-20 演练）。设计发布流程先问「合并和上线是不是同一个动作」。
- **land_pr 换头与 CI**：每次合 main 都换提交号，复核留言要对最新头；只改文档的合并提交不触发 tests-fast（paths），用 workflow_dispatch 补，不推空提交；升级链测试见 #722（观察档，WebKit 待改 CI）。台账冲突 `bash tools/sync_main.sh`。
