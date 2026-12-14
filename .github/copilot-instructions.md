# GitHub Copilot 开工须知

先读 [`AGENTS.md`](../AGENTS.md)，再读其中列的 `CLAUDE.md`、`CONTRIBUTING.md`。以下是 Copilot 参与的 PR 踩过的坑，**每条都必须遵守**：

1. **服务端代码跑在 Cloudflare Workers，不是 Node**（#1395 复盘）。`server/`、`functions/` 里不要用 `import.meta.url`、`__dirname`、`fs`、`createRequire(...)` 和按路径动态加载：打包后这些都不存在，Worker 一启动就崩，Node 里的单测却照样全绿。#1384 一行 `createRequire(import.meta.url)('jpeg-js')` 让正式站和测试站部署失败约 5 小时。新加的 npm 依赖必须能被打包进 Worker。
2. **PR 上的「Cloudflare Pages」检查必须是绿的**，红了不合并，也不要当成「全站问题」「不是本 PR 引起的」。拿不准就在 PR 里写明，并请所有者看 Cloudflare 的构建日志。
3. **不用 `git commit --no-verify` 跳过提交前检查**。本机缺依赖就跑 `node tests/run_all.mjs --grep=<相关测试>,pg/`，依赖会自动装上；确实要跳过，用 `NBQ_UNTESTED="原因"`。只在提交说明里写一句「跳过了」不算数。
4. **说法先实查再写**：Issue / PR 编号、「已上线」、影响范围，写之前用 `gh` 或脚本查过，不照着旧文档或别人的交接转述。
