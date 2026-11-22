---
name: nanbanqiu-daily-digest
description: 做「每日球局海报 / 小红书球局推广图 / 黑板报」的样稿、改风格、挑版式、或开发 ADR 0018 的自动出图时使用：固定流程、所有者口味、出图检查、省 token 的硬规矩。
---

# 每日球局海报（ADR 0018）

## 〇、开工（照抄，不读别的）
1. `bash marketing/digest/setup.sh`（只装缺的；齐全时一行输出）
2. 读 `marketing/digest/README.md`（版式一览 + 命令）和 Issue #567；**不读**旧对话、进度记录全文、版式源码全文
3. 样稿编号在 `marketing/digest/样稿/编号.md`（D 单张 / S 总览 / P 过程稿）；预览站「宣传物料 → 专题」能看全部

## 一、改风格 / 做新版式（发散 → 收敛，一次一个阶段）
1. **先要 brief，再动手**：参考图 + 「要什么 / 不要什么」+ 现在倾向的编号。缺一项就一次问齐（不分几轮问）。
2. **发散**：同一份演示数据一次出 **2–3 个方向**，`render.py a b c` → 只看它最后打印的 `_看全部.jpg`，发给所有者，让他回编号。
3. **收敛**：方向定了再精修；**一轮只改一个变量**（构图 / 配色 / 字号 / 装饰选一个），改完重出，看「-看.jpg」。
4. **点评即规则**：所有者说的「要 / 不要」当轮写进本文件 §三（一行 + 日期），不等交接。
5. 新版式 = 新文件（`marketing/digest/<名>.py` 的 `html()` / `svg()`），共用内容从 `bigboard.py` / `chalkframe.py` 取，不复制粘贴；皮肤 × 创意走 `chalkframe.SKINS` / `chalk4.py`。

## 二、质量靠机器，不靠看图
- `render.py` 每张一行 ✓ / ✗（出界、文字互压、插画压字、截断、内容溢出边框、二维码、标题数字 OCR）。**✗ 就改，✓ 才看图**。
- 新装饰一律包 `<g class="art">`；有意叠在字上的光晕 / 影子标 `data-fx`；数字核对用模块里的 `EXPECT()` / `HEADLINE()`。
- 改了 `render.py` 的检查 → 跑 `python3 marketing/digest/selftest.py`（4 张坏图必须全被拦）；漏报一次 = 加一张坏图进 selftest。
- 定稿进样稿：图放 `样稿/`、编号写进 `编号.md`，再 `python3 marketing/digest/topics.py` 同步预览站专题。

## 三、所有者口味（逐轮点评累积，11-08）
- 要：创意正好对应「报名」动作、大家真说过的话（点名册「还有谁没到？」最好、传纸条、占座）；教室后墙真实黑板报（实木框、粉笔槽）+ 墙上「好好打球 天天向上」；黑板大、占满画面、字清楚；安静的傍晚空教室感。
- 不要：底色 + 一条条横卡片；硬套的梗（应用题）；照到字上的光；虚化前景、课桌、地板、储物柜等无关元素；颜色重、老旧；讲台（黑板报在后墙）。
- 尺寸：小红书竖版 3:4（1080×1440，上传用 1440 版）；黑板报用「立式 / 后墙」理解，不做横版。

## 四、省 token 硬规矩（钩子会拦一部分）
- **只读 `-看.jpg`（约 60KB）或 `_看全部.jpg`**；1080 原图约 300–600KB，读一次以后每轮都重带，钩子拒绝 >250KB 的图。要看细节用 PIL 裁一小块。
- **一个会话一个阶段**：探索风格、定稿、每个开发 PR 各开一个会话；上下文超过约 200K 就交接（`handoff-protocol`）。
- 汇报不复述图里有什么，只写「改了什么 + 检查结果 + 要所有者回什么（给推荐编号）」；非红线不问「要我…吗」。
- 后台出图：一次命令出完所有组合（`xargs`），等完成通知，不轮询。

## 五、环境与仓库坑
- 容器没有中文字体 / Python Playwright / 霞鹜文楷 → `marketing/digest/setup.sh`；浏览器用 `/opt/pw-browsers/chromium`（脚本已处理）。
- Chromium 中文最小 12px：整体缩放不低于 0.86。build.py 的文字检查接收 `[宽, 高]`。
- PNG 被 `.gitignore`；样稿 / 过程稿只收 JPG；预览站专题用 webp（`topics.py`）。
- 容器访问不了预览站域名，线上效果要人工打开分支预览 `/materials`。
- ADR 编号先查 main（`git ls-tree --name-only origin/main docs/adr/`）；ADR 索引页 3072 字节上限。

## 六、开发拆分 PR 的坑（11-22，PR 1–2 实做）
- 7 个小 PR 叠着做：PR 2 的基线先设成 PR 1 的分支，PR 1 合并后改基线到 main（`tools/sync_main.sh`）；PR 1 是迁移 = 较大风险：周日冻结、正式库迁移要所有者批，别排周末。
- `digest_snapshot` 用库内 `now()` 校验日期：pg 测试的「此刻」必须落在真实今天（`tests/pg/digest_run.mjs` 的 `at(h,m)` 做法）。
- 库里没有 `app_config`，`app_switches` 的 key 有 check：新开关用 Worker 环境变量（`DIGEST_ENABLED`），别为开关再迁移。管理员无推送订阅，owner 提醒走邮件。
- `run_all --changed` 本地常超 120s：放后台跑（`run_in_background`），别手写轮询；推送带 `NBQ_UNTESTED` 说明原因。
- 看板说「CI 没跑」：`pr_state.sh <号> draft` 再 `ready` 重触发；tests-fast 在 `pr_merge.sh` 正式合并时自动手动触发。
- 11-22 简化：出图 CI 不连库、`nbq_digest` 不设密码（见 ADR 0018「11-22 简化」）；快照经 R2 交给 CI，状态由发送程序更新，别再提「设 nbq_digest 密码 / digest 环境连库」。
- 下一步：PR 3 `marketing/digest/` 时刻表 + 精选模板 + fixture（小修）；PR 4 寻宝图。
