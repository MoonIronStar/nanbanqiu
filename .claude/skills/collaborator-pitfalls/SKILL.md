---
name: collaborator-pitfalls
description: 协作者（非所有者）在南伴球仓库开工、提交、开 PR、交给所有者真机测之前使用：本仓库踩过的坑、机器会拦的事、不能碰的东西、PR 前自检清单。
---

# 协作者踩坑清单

先确认身份：`gh api user --jq .login` 不是 `SMG562` → 你是协作者，CLAUDE.md 里标「仅所有者」的条款不适用于你。入口顺序见 `AGENTS.md`。过往事故见 `逃逸缺陷.md`（同类第二次必须做成自动检查，所以下面很多条是机器会直接拦你的）。

**「继续上次的」也先分身份**（11-10，#113）：身份以 `gh api user --jq .login` 为准，不看浏览器里登录的是谁（MDD1102 = 协作者）。协作者说「继续上次的」→ 读自己最近的交接（自己负责的 Issue 里最新一条「交接」评论，例如 #110），**不读 `进度记录.md`**：那是所有者的入口，照它做会去碰所有者的 PR 和正式库。

## 一、开工前
1. 有 Issue 才开工；没有就先开 Issue（feature / bug 模板），写清用户价值和范围。
2. 分支只用 `bash tools/new_branch.sh feature/<名>`：从最新 main、本地名 = 远端名、立刻推。不要在 main 上直接改，不要用 worktree 直推 main。
3. 先搜有没有现成实现（`grep -rn`），再写；优先改已有代码，不另起一套。
4. 首次 clone 后执行 `git config core.hooksPath .githooks`，否则提交前检查不生效，到 CI 才红。
5. Mac 本机只跑得动 `node tools/build.mjs`、`node tools/lint.mjs`、`node tests/run_all.mjs --grep=static/,unit/`。数据库测试要 PostgreSQL + PostGIS + pglast，`tools/setup_env.sh` 只支持 Linux/apt，**不要在 Mac 上硬装**，交给 PR 的 CI。
6. `--changed` 会因为你改了测试入口而选中全部，导致本地报「环境不满足」：改用 `--grep=`。

## 六、卡住了
先在 Issue 里写：做了什么、期望什么、实际什么、已查过什么（命令输出或截图）。所有者一个工作日内回复。不要把推测当结论说。

## 按需读（同目录，原文整节搬出，未改字）
- `日常.md`：**改代码、提交、开 PR 前必读**（改什么 / 不能碰什么、AI 生成代码、提交与 PR、我的球拍）
- `复盘与标准.md`：11-09/11-10 复盘、与所有者对齐的标准、提流程怎么写
- `省token.md`：先诊断再对症、经验自动提炼
- `分支与PR.md`：叠加 PR 被 squash、串着合 / 接手分支

