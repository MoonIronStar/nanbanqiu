---
日期: 2026-12-27
根因类别: 环境假设
---

# pr-target-startup-failure

**现象（用户看到的）**：#1957 合后，`pr-checklist` 的 `required` 作业在 PR 事件上全部 startup_failure（实测 3/3），PR 头提交只靠评论 / 测试跑完才写得上 ci-ok / nbq-gate。

**为什么漏**：公开仓库默认拦 `pull_request_target`（#522 时已踩过），守卫测试只盯 collab-board 一个文件；`pull_request_target` 只在合进 main 后才运行，PR 上测不到。

**拦截（做成了什么）**：`tests/unit/ci_paths.mjs` 禁止任何工作流用 `pull_request_target`。
