---
日期: 2026-12-26
根因类别: 环境假设
---

# gh-read-fail-as-red

**现象（用户看到的）**：12-25 GitHub 限流返回 403 时，`pr_merge --check` 打出「❌ tests：{」，`land_pr` 当成红线在 PR 上误发【交接】@ 所有者；`pr_state` 把读不到远端分支报成「远端已不在」。

**为什么漏**：脚本默认接口一定读得到：`gh api` 出错时报错 JSON 进 stdout，被当成检查结果；「读失败」和「不存在」没分开。

**拦截（做成了什么）**：`tools/lib/gh_read.sh`（读失败且非 404 → 不输出、记下，下结论 / 发评论前 `gh_stop` 退出 7）+ `tests/unit/gh_read_fail.mjs`（假 `gh` 返回 403）。
