# 协作说明（两人及以上开发）

仓库所有者：SMG562（负责正式库、部署、密钥、进度记录、最终合并）。协作者：按下面走 PR。

底线见 [docs/constitution.md](docs/constitution.md)，文档地图见 [docs/README.md](docs/README.md)。细则和评审清单见 [协作实践.md](协作实践.md)（小批量、评审标准、功能开关、迁移分步、测试、事故复盘）。

## 第一次上手
1. `git clone` 后 `git config core.hooksPath .githooks`
2. 读 `CLAUDE.md`、`开发规矩.md`、`tests/README.md`；跑 `node tools/build.mjs && node tools/lint.mjs`
3. 照 Issue #68 的上手清单做；你的 AI 助手先读 `AGENTS.md`，并用 `.claude/skills/collaborator-pitfalls` 自查
4. 领一个小 Issue，走一遍「分支 → PR → CI → 落地合并」

## 日常流程
- **领任务**：在 Issue 里指定自己为负责人；已有人领的不重复做。大改动、动公共层或数据库前，先在 Issue 说一声。
- **没有 Issue 就没有开发**：先有 Issue（目的、范围、验收标准），再开分支；口头 / 微信里的需求先回到 Issue 写清。
- **需要所有者做的事**（建桶、配 Secret、手动 SQL…）：登记 `docs/owner_todos/<id>.json`（一项一个文件，不改共享清单），描述只写 `owner-todo: <id>`，不写文字清单；做没做由机器核对（ADR 0019）。
- **开分支**：`bash tools/new_branch.sh feature/<名字>`（或 `fix/<名字>`、`refactor/<名字>`；从最新 main 出发）。一个分支一个任务，**合并后立即删除，永不复用**；**不直推 main**，一个问题一个小 PR。第一次用带斜杠的分支名，确认预览站能打开。
- **架构级决定**：先读 `docs/adr/`；碰到公共接口、库结构、目录结构、新依赖，先在 Issue 讨论，所有者拍板后写 ADR。所有者不在时按 [`docs/所有者不在时.md`](docs/所有者不在时.md)（提案 + 静默期，先做的只停在分支上）。
- **PR**：用模板，写清「入口清单」「风险类别」「回退方式」；**目标 ≤ 200 行、硬上限 500 行手写改动，分支 ≤ 3 天，每人同时 ≤ 2 个在制品**；改公共层（`src/shared` 01xx/02xx、弹窗、通用监听）写「影响面 × 反例测试」。
- **评审**：一个工作日内给第一轮意见；让代码更健康就批准，风格问题用 `nit:` 不阻塞。
- **大功能**：拆成「扩展库 → 界面（开关关）→ 开开关」三个小 PR，每步合并后线上都安全。
- **合并**：`bash tools/land_pr.sh <PR号>`（Ready→等 CI→自助合并）；仅红线（含库结构 / 迁移）要所有者 / 共同所有者，自动 @；公共层 / 接口要独立复核。
- **协作者走不走合并机器人（现在：不走）**：机器人的真合并还没开，照上一条做。下面是开了以后（`land_pr.sh` 里 `BOT_LIVE=1`，草案 PR #2018 / ADR 0038）的分工：
  - **要做**：在自己 PR 的分支上跑 `land_pr.sh <PR号>`；推完订阅或自己回来看，CI 红、描述没过、冲突都自己修（机器人对前两种不回帖）；要真机的改动勾完清单前保持草稿；说「已上线」前跑 `bash tools/gate.sh <合入提交号>`。
  - **不用做**：非红线不用自己点合并、不用等所有者。
  - **不要做**：网页点合并；给别人的 PR 贴「自动合并」/「入队」。摘掉自己 PR 的「自动合并」= 暂缓。
  - **红线**：机器人合不了，仍等人合。
- **本地测过再转 Ready、改动攒成一次推送**（脚本拦，所有人同一套，#522）：改了代码要先在 PR 头提交上跑绿 `node tests/run_all.mjs --changed=origin/main`，`pr_state.sh ready` / `land_pr.sh` 才转 Ready（`land_pr.sh` 缺戳时：云会话自动云端代跑，本机补跑一次须停在该分支且等于 PR 头、请放后台；改动只落在公共层兜底规则时只补冒烟集（ADR 0032，`NBQ_SMOKE=0` 补全量，全量交 CI）；跳过 `NBQ_UNTESTED="原因"`，会留在 PR 上）；Ready 的 PR `tests` 在跑时 `pre-push` 拦重推（跳过 `NBQ_REPUSH="原因"`）。拦不到的：GitHub 网页点 Ready / Update branch、没配 `core.hooksPath` 的检出；跑不了本地测试的云会话带原因跳过。CI 侧不兜底（它看不到本地戳，转 Ready 后照样跑全套）。
- **分支归开它的那个会话或人**；别人只在 PR 留言，或从它开叠加分支，不往别人分支推（包括合 main）。功能 PR 不改 `进度记录.md`，进度写提交信息或 Issue。（#179 E1 E4）
- **平时不追 main**：合并前先 `bash tools/pr_merge.sh <号> --check`；只有它说「不能快进」才 `bash tools/sync_main.sh`，等一次 CI 后马上合并。main 多的只是文档、或文件和你不重叠时它直接放行。`sync_main.sh` / `land_pr.sh` 合了 main 后，同样条件（不重叠、预演干净）下本机测试戳自动沿用、不重跑（#1572）；同改文件、动了库结构 / 闸门 / 测试类 CI 仍严格。（#179 E2）

## 分工边界（默认）
> 已归档：本节原文在 docs/历史/文档归档.md（搜「分工边界（默认）」）；规则没变，要看细节再读。

## 容易冲突的东西
- 三个页面 HTML（南伴球_PWA / Web / 后台）和 `_bundle.sql` 不入库（ADR 0011）：PR 里只会有 `src/`，冲突只解决 `src/`；本地要看 HTML 先 `node tools/build.mjs`。
- `tests/spec/*.json`（actions、inputs、persist_allow）：PR 保持小，开 PR 前先 `git merge origin/main`。
- 分支落后时 `git merge origin/main`，不 rebase 已推送分支，不强推。

## 协作者的权限边界
- 可以：开分支、推自己的分支、开 PR、用分支预览站（连测试库 staging）看效果。
- PR 先开草稿（Draft，只跑快速检查）；改完、本地测过再点「Ready for review」，这时才跑浏览器测试（省 Actions 额度）。本机没有浏览器（云会话）：`bash tools/ci_wait.sh --local <PR号>` 在 GitHub 上代跑，PR 头那次绿了就算本地测过（开发规矩.md §2）。
- 不可以：推 main、把密钥写进仓库 / PR / Issue。
- **共同所有者**（`.github/CO_OWNERS`，11-13 起）还可：合并红线 PR（限 CODEOWNERS 对应行也写了他的路径）、执行正式库迁移（先正式库再合前端）、部署、用独立 owner 后台账号；收回 = 删名单一行。
- 仓库里的 `.claude/settings.json` 放行清单是所有者的（含 push）；协作者用自己的助手配置，防线是 `main` 分支保护。助手令牌用 fine-grained、只授权本仓库。
- AI 工具入口：`AGENTS.md`（指向 `CLAUDE.md`）。
- 用 Claude Code 的协作者：`CLAUDE.md` 里标「仅所有者」的条款对你不适用（如直推 main、同步到所有者电脑）。
