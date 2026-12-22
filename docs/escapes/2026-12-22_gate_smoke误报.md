---
日期: 2026-12-22
根因类别: 流程
---

# gate.sh 对合并提交的 smoke 误报 ❌

**现象（用户看到的）**：#1650 合并后 `gate.sh` 报「smoke：没有运行记录」，看起来像没冒烟；实际这次推送只改了 tools / docs / tests，smoke 的 paths 不触发。

**为什么漏**：`gate.sh` 的 `changed()` 用提交的第一父比对。PR 分支是「合并 origin/main」后快进，第一父那一侧的差异含 main 上别人的 `server/**`，被当成会触发 smoke。

**拦截（做成了什么）**：目前只记经验（`nbq-dev-playbook/references/lessons.md`）：比对要用推送前的 main，对不上就手动 dispatch smoke。待升级：`gate.sh` 的 `changed()` 对合并提交改用推送前 main 做基线（同类第二次再做）。
