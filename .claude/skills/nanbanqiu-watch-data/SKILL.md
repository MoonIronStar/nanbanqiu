---
name: nanbanqiu-watch-data
description: 做澳网 / 大满贯看球的赛程、球场、球员、活动数据，或公共球场等地点数据（搜集、核验、导入、同步、查漏收）时使用：来源分级、已踩的错、版本规则。
---

# 看球数据（澳网等）：来源、核验、分层、赛期同步（2026-12-10，#1197 / #1202 沉淀）

公共球场、练习墙等**地点数据**先读 [公共地点数据采集.md](公共地点数据采集.md)。

## 一、铁律
1. **不编数据**。没有来源的格子留 `null` / `pending_official`，不填"合理值"。外部给的整份日程（含 AI 生成稿）一律当线索，不当事实。
2. **证据三级**：A=官网 / 官方接口原文；B=媒体转述官方公布（标 `reported`，写来源 URL）；C=无来源（不入库）。推算的标 `inferred`，并写推算依据。
3. 汇报前先查"官方发布了没有"：官方未发布的东西（2027 场次、出场顺序）不存在，别用第三方站补。

## 二、先找官方接口，再搜网页
- 官网自己用的只读接口：`https://prod-scores-api.ausopen.com/year/{年}/period/{MD|Q}/day/{N}/schedule`。`MD`=正赛，`Q`=资格赛；返回 courts / events / players（含国籍、排名、照片）/ rounds / teams。发布前返回 `No Schedules`。
- 同步脚本：`docs/design/ao2027/sync_matches.mjs <年> <输出目录>`（行为见 `赛期同步.md`，单测 `tests/unit/ao_sync.mjs`）。**用上一年的官方数据当"结构对照"**（输出到空目录）：2026 Day N → 2027 Day N（轮次、双打/混双/青少年/轮椅首末日、各馆场次开始时间）。
- 官网页面静态 HTML 常读不到内容（JS 渲染）；先在页面源码里搜接口 URL。tennis.com.au 对本机爬取返回 403 → 只能用搜索摘要，降为 B。

## 三、本次已核实的事实（2027）
官网：赛事 01-10 至 01-31；01-10 是热身周首日（儿童日，无比赛），01-11 资格赛首日（官方临时赛程 PDF 日期列从 11/01 起，资格赛 11–16、正赛 17–24、25–31）。热身周节目：ausopen.com/whats-on 页源码里的内嵌 JSON 有原文（页面正文读不到），`events.json` 中 confirmed=官网原文，reported=仅媒体。官方场次与签表：签表约 01-14，出场顺序前一天，**未发布前一律空**。

## 四、外部稿常见错误（逐项用上一年官方数据核）
- 夜场开始时间：2026 官方 RLA/MCA 夜场 19:00（决赛周 19:30）、JCA 夜场 17:00 且第 8 天起只有日场；外部稿的 19:15 / 18:00 不可信。**2027 例外**：官网 12-22 公布 RLA 夜场改 18:45（以官方当年公告为准，别拿往年当死规则）。
- 八强不是"全在 RLA"（RLA + MCA）。
- 决赛周归属：2026 第 13 天日场=混双决赛+男单首场半决赛；第 14 天日场=男/女双打决赛、夜场=女单决赛；第 15 天日场=青少年单打决赛、夜场=男单决赛。外部稿把双打决赛放夜场是错的。
- 轮椅正赛开始 = 第 11 天（非第 10 天）；2026 资格赛 4 天：Q1 前两天、Q2 第三天、Q3 第四天（2027 临时赛程写 01-11 至 01-16，天数别照抄往年）。
- 门票价格、免费入园、各日"热度/小贴士"、容量、排队时长：无官方来源的不入库（座位数标 `capacity_unverified`）。

## 五、分层与文件（`docs/design/ao2027/`）
- 静态：`venues.json` `courts.json`（`has_roof` 仅 RLA/MCA/JCA；`access_type` 待官方票务页）。
- 日历骨架：`daily_schedule.json`（confirmed / inferred 分开标）。
- 增量（同步脚本覆盖）：`matches.json`（含 `scheduling_rule` fixed_start/not_before/followed_by、`ioc`、`cn_team`、`venue_id`、ISO-8601 `+11:00` 时间）、`events.json` `practice.json` `fan_experience.json`。
- **编辑内容单独成层**：`editorial.json` 按官方 `match_id` 挂靠，同步脚本永不写它（否则每天同步会丢）。
- 每个文件带 `version` + `changelog`；`schema_version` 在 daily_schedule。社区 UGC 在南伴球数据库，不放这里。
- 所有者决定：「中国军团」只认 `ioc==CHN`（港台不算）。

## 六、工程踩坑
- `docs/prototypes` 被忽略，数据放 `docs/design/`。
- 主目录有别的会话未提交的改动 → 开独立工作区提交，别碰脏文件：`git worktree add --no-track -b <分支> <目录> origin/main`（漏了 `--no-track` 会跟踪 main，推送被 pre-push 拦）。
- tools 脚本数已满（ADR 0012）：数据脚本放数据目录，不进 `tools/`。
- `tools/lib/owner_todo.mjs` 传 `--help` 会真跑；先 `head -20`。

## 七、迭代方法
每次拿到外部日程稿：先逐条分级 → 用上一年官方数据 diff → 只把 A/B 级入库 → 错误类型补到本技能「第四节」。同类错误第二次出现时，写成同步脚本里的自动校验。

## 八、赛期每天同步 / 写同步脚本
**01-11 起每天跑一次**，或要改 / 新写同步脚本时，先读 [赛期同步.md](赛期同步.md)（步骤、报错怎么办、检查单）。
