---
name: release-train
description: 做发版、冻结、上线后核对、回滚、改迁移或前台开关、写复盘之前使用：本项目的每周发布节奏、已有的自动检查、出事时先做什么，以及不要重复造的东西。
---

# 发布与回滚（先读 `docs/发布工程.md`，决定见 ADR 0016）

## 先别重复造（已有，先读）
`tests/unit/release_safety.mjs` + `tests/spec/release_contract.json`（开关 / 路由 / 存储键 / manifest id 棘轮）· `tools/migration_audit.mjs` · `tools/gate.sh` · `tools/smoke_prod.mjs` · `tools/weekly_metrics.mjs`。新增自动化**并入这些文件**：`tools/` 脚本与工作流数已满（ADR 0012）。

## 做事顺序
1. 判风险类别（PR 模板）：登录 / 推送 / 数据读写与迁移 / 启动流程 / SW = 较大风险 → 单独成车，周三前合并，预览站 + 真机。
2. 新功能带开关合进 main；注意**前台 `NBQ_*_ON` 不能远程关**，只有后台 `register_paused / maintenance / sms_paused / photos_paused` 是运行时开关。新增开关先登记 `release_contract.json`。
3. 迁移：只加不删、可重复执行；**先正式库迁移再合并前端**；删旧的至少隔一个发布。
4. 上线后 `gate.sh <sha>` 三绿才说「已上线」；用已装旧账号的真机打开确认没掉登录（真机清单 §4b）。
5. 出事：关开关 → **暂停合并** → Cloudflare 回滚前端（核对 `version.json`）→ 推送坏回滚发送程序 → 数据只恢复到新库再拷回，不覆盖正式库。回滚后补测试、登记 `逃逸缺陷.md`。

## 不要做
自动回滚（要令牌，单向门）· 改 manifest `id` / 域名 / 登录存储键而没在 staging 用旧安装验证 · 周五或周末发较大风险 · 把「记下 PITR 时间」当前提（是否开了 PITR 先查，没开就确认最近备份时间）。
