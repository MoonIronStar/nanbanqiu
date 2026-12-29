# Club Social · 数据流水线（收集 → 清洗 → 审核入库 → 保鲜 → 前台）

> 俱乐部模块的入口文档：`俱乐部模块_总方案.md`（全貌、决定汇总、全部分文档索引）。

2026-12-23 所有者授权做到测试站收尾。数据模型和审核队列见 `球场social数据方案.md` + ADR 0034；本页只写「怎么自动跑起来」，决定见 ADR 0036。

## 原则
1. **机器只提醒、不改线上数据**：任何对外可见的值，都要人在后台点过。错一条 = 球友白跑一趟。
2. **宁缺毋滥**：没写就空；核对超过 120 天不列；抓不到的不猜。
3. **不新起一套**：来源表、审核队列、后台「待审核」页、GitHub Actions、开 Issue 告警，全部沿用现有的。

## 链路

| 环节 | 做法 | 在哪 |
|---|---|---|
| 来源登记 | `venue_sources`（导入时已登记网址） | 库 |
| 定期抓取 | 每天跑一次、只抓到期的（读到的约每周一次，失败的次日重试；重试不计入心跳和过半告警），只抓「有未结束活动的球场」的官网 / 市政府页（Tennis Australia 平台 tennis.com.au、clubspark 不抓）；robots.txt 超时或 5xx 不抓；缺连接串算失败；被拒或过半没读到开 Issue。遵守 robots.txt、同一主机间隔 3 秒、单页 ≤ 1.5 MB、不跟到内网地址 | `metrics.yml` 的 `social-watch` 作业 → `server/social/` |
| 解析 | 只抽事实：带星期 / 时间 / 价格 / 取消字样的行；不存网页正文 | `server/social/extract.mjs` |
| 变化检测 | 对「事实清单」做指纹（整页指纹会被广告、日期、页脚天天改动，噪声太大）；第一次只记基线。原来读得出、现在读不到也进队列；连续 3 次失败（含超时 / 5xx）进队列 | `svc_social_watch_report` |
| 有变化 | 进审核队列（机器 · 页面有变化，附读到的几行事实），该球场活动的下次核对日提到今天 | 同上 |
| 打不开 | 连续 3 次 gone / blocked 提醒一次 | 同上 |
| 电话补全 | 页面上的**座机 / 1300 号**，球场没电话时提一条修改，审核通过才写；手机号一律丢弃 | 同上 |
| 审核入库 | 后台「待审核」页；通过 / 驳回 / 撤回 | 已有 |
| 保鲜 | 「该复核了」页签（14 天内到期）；超过 120 天接口和前台都不列 | 后台 + `api_social_list` |
| 停办例外 | 后台对某场活动「停一次 / 改时间 / 加场」 | `admin_social_date` |
| 假期 | 公共假期、学校假期提醒（已做） | 前台 |
| 新批次数据 | `social_seed.mjs --import E12`（`svc_social_import`，只填空、已上线的进队列）；已执行过的种子迁移不再跟着 CSV 变 | `server/seed/` |
| 质量指标 | 后台卡片 + 每周作业摘要：各状态场数、新鲜度、过期未核、待审最老天数、抓取失败、缺电话、数据问题 | `admin_social_health` |
| 告警 | 作业失败、过期超 14 天、待审超 7 天 → 开 Issue（同一周不重复） | `metrics.yml` |

## 取舍
- **不用模型抽取**（原方案 §6.3 设想过）：要新密钥和费用，且第一版本来就不自动改数据。规则抽取只负责「哪里变了、读到什么」，判断交给人。以后要加，接在同一个上报接口上。
- **不跑在 Cloudflare Worker**：Worker 单次子请求有上限；Actions 已有「连库脚本 + 失败开 Issue」的现成做法（看球赛程同步）。
- **不自动把过期活动改状态**：只在读的时候过滤，复核后立刻回来，不丢状态。

## 分期
- 本次：上表全部。
- 以后（有人用了再说）：球友结构化纠错表单（接口已有，前台现在走「联系我们」）、`venues.visitor` 汇总回写、公共假日表。

## 运维手册
| 事 | 怎么做 |
|---|---|
| 手动跑一次抓取 | Actions → metrics → Run workflow → watch 选 `social-dry`（只看不写）或 `social-write`。只能从 main 跑 |
| 正式库开启抓取 | 仓库变量 `NBQ_SOCIAL_WATCH_PROD=1`（另需已有的 `NBQ_SOCIAL_DB_URL_PROD`）。没设 = 只跑测试库 |
| 独立来源比对（不改数据） | Actions → metrics → `watch: social-verify`；每月 1 号自动跑；报告贴到 #1988。来源清单 `server/social/independent.json`（`ClubSocial_收尾方案.md` §3） |
| 来源深读（不改数据） | 每周日那次定时跑，手动同 `watch: social-verify`；报告贴到 #1988，含读到页数和周波动（过关：连续 2 周 < 20%）（`ClubSocial_数据自动化方案.md` §6） |
| 整个停抓 / 恢复 | 后台开关页「Club Social 停抓取」（`off_social_watch`，按库分开拨；迁移 20270192）。打开期间作业照跑、只报「没抓」 |
| 某一次抓取结果明显是错的 | 待审核页任一条该批提醒点「整批驳回」：撤掉这次运行的全部待审提醒。来源指纹和提早的复核日不回退；已通过的座机单条「撤回」 |
| 某来源不想再抓 | `update venue_sources set next_fetch_at='9999-01-01' where id=…` |
| 一批通过错了 | 待审核页「已通过」里撤回；活动上线错了用「改回草稿」 |
| 只停「问清再去」清单 | 后台开关 `off_social_ask`；某家俱乐部要求撤下：删 `src/shared/script/0636-社交夜_问清再去.js` 里那一行走 PR |
| 整个功能出事 | 后台开关 `off_social`（读写都停） |
| 去后一问自动暂停 | 后台开关 `off_social_autopause` 默认开着（= 不自动暂停）；关掉后，每日检查顺带把「两位登录满 24 小时的球友 21 天内最近两条回答都是没开」的上线场次改成暂停、核对日提到今天、审核队列留一条「球友说没开」。核对后在活动状态里改回上线，旧回答就不再算（迁移 20270185） |
| 每日检查报「公开接口读不到」 | 库里今天有该列的场次，`/api/social` 却是空的或报错：先看 Pages 最近一次部署和接口日志；后台熄灭着（`off_social`）时只记一行、不报（迁移 20270186） |
| 回退本次迁移 | 新列、新函数可留着不用；`api_social_list` / `venue_session_json` / `admin_social_sessions` 换回上一版迁移里的定义 |

## 正式库账号（所有者做一次）

1. Supabase 正式项目 `nanbanqiu-au` → SQL Editor，运行（密码自己生成，不发给任何人）：`create role nbq_collector_login login password '…' in role nbq_collector;`
2. 连接串照 `DB_URL` 的主机，用户名换成 `nbq_collector_login.<项目编号>`。
3. GitHub 仓库 → Settings → Secrets and variables → Actions：新建 Secret `NBQ_SOCIAL_DB_URL_PROD` 填连接串（和看球用的那个分开）。
4. Settings → Secrets and variables → Actions → Variables：新建 `NBQ_SOCIAL_WATCH_PROD`，值 `1`（正式库那一步只在有这个变量时跑，不加就试不到正式库连接串）。
5. 立刻手动运行 Actions → metrics → `watch: social-dry`（只看不写）看报告；有问题就删掉变量。
