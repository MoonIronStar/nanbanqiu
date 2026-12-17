# 南伴球（MoonIronStar/nanbanqiu）专用——只放指针，规则以仓库文件为准

- 身份：`gh api user --jq .login`；MDD1102 是共同所有者（`.github/CO_OWNERS`），能合红线 PR；合前 `bash tools/land_pr.sh <号> --dry`。经验在 `collaborator-pitfalls/分支与PR.md`。
- 入口：`AGENTS.md` → `CLAUDE.md`；进度 `进度记录.md`（先跑 `bash tools/handoff_check.sh`）；skill：`collaborator-pitfalls`、`frontend-state-ui-consistency`、`nanbanqiu-empty-state-ux`。
- 所有者不在：`docs/所有者不在时.md`（PR #87，批准后生效）。
- 本地：`node tools/build.mjs && node tools/lint.mjs && node tests/run_all.mjs --grep=<套件>`；数据库测试先 `bash tools/setup_env.sh` 和根目录 `npm ci`。
- 前台只改 `src/`；新动作登记 `tests/spec/actions.json`、新输入框登记 `tests/spec/inputs.json`；用户可改数据按「入口 × 写服务器 × 刷新后还在」。
- 迁移文件名决定执行顺序（`migrate_bundle.mjs` 用 localeCompare，`_` 排在 `.` 前面）：依赖前一个迁移时，名字要在两种排序下都靠后，并在开头检查依赖的表已存在。
- 纯文档改动：`new_branch.sh` → 草稿 PR → `node tools/pr_body_check.mjs <号>` → `land_pr.sh <号>`；描述别写「待所有者」字样（会被拦，改登记 owner_todos）。
- 仓库技能入口 SKILL.md 贴着 M1 预算（`doc_budget.mjs`）：新经验放子文件，入口不动；先看 main 上同一文件最新的节号，别撞号。
- 判断旧 PR 是否已被覆盖：先看 PR 上协作看板机器人列的「同改文件的 main 提交」。
- 开关定义那一行末尾不加注释（测试会在后面拼代码求值，注释会吃掉后半截），注释另起一行。
