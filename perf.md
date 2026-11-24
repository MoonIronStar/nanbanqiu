# 4d 查询速度（2026-10-22 14:59:12，数据量 ×0.05）

数据：球友 600 · 球局 2336 · 申请与参加 8601 · 通知 46323 · 会话 60000 · 事件 420145 · 库 299 MB（生成 20 秒）

| 查询 | 类别 | 用时 ms | 上限 ms | 结果 |
|---|---|---|---|---|
改写前后结果逐行相同：29 项对照（同一时刻、近 30 天和一年两个区间）

| 发现页：今天到 7 天后的公开球局 | api | 6.7 | 50 | ✓ |
| 球局详情（分享链接） | api | 1.2 | 50 | ✓ |
| 我的球局 | api | 1.5 | 50 | ✓ |
| 消息列表 | api | 1.2 | 50 | ✓ |
| 球员卡（一个人） | api | 2.6 | 50 | ✓ |
| 好评与好评率（一个人） | api | 1.3 | 50 | ✓ |
| 能不能申请（账号状态） | api | 1.5 | 50 | ✓ |
| 申请前检查屏蔽 | api | 0.5 | 50 | ✓ |
| 今天面板 today_board() | admin | 36 | 2000 | ✓ |
| 活跃人数 active_users() · 30 天 | admin | 139 | 2000 | ✓ |
| 活跃人数 active_users() · 一年 | year | 301 | 5000 | ✓ |
| 每日汇总 daily_metrics · 一年 | list | 11 | 3000 | ✓ |
| 开打时人齐 fill_rate() · 30 天 | admin | 3.6 | 2000 | ✓ |
| 开打时人齐 fill_rate() · 一年 | year | 3.0 | 5000 | ✓ |
| 申请按天 v_applications_daily · 一年 | list | 59 | 3000 | ✓ |
| 最活跃的球场 venue_activity() · 30 天 | admin | 6.9 | 2000 | ✓ |
| 区域 suburb_activity() · 30 天 | admin | 8.2 | 2000 | ✓ |
| 大家几点打球 start_heatmap() · 一年 | year | 19 | 5000 | ✓ |
| 从来访到打上球 visit_funnel() · 30 天 | admin | 132 | 2000 | ✓ |
| 从来访到打上球 visit_funnel() · 一年 | year | 291 | 5000 | ✓ |
| 最活跃的球友 user_activity() · 7 天 | admin | 129 | 2000 | ✓ |
| 最活跃的球友 user_activity() · 30 天 | admin | 130 | 2000 | ✓ |
| 留存 v_user_retention | list | 244 | 3000 | ✓ |
| 球员卡名单 player_cards（全部） | list | 41 | 3000 | ✓ |
| 等级卡住 v_level_stuck | list | 29 | 3000 | ✓ |
| 徽章稀有度 v_badge_rarity | list | 0.8 | 3000 | ✓ |
| 申请的结果 application_outcomes() · 30 天 | admin | 1.0 | 2000 | ✓ |
| 多人申请 v_multi_applicant_games · 30 天 | admin | 6.0 | 2000 | ✓ |
| 邀约的结果 v_invite_outcomes · 30 天 | admin | 8.2 | 2000 | ✓ |
| 算数的球局 v_counted_games · 一年 | year | 30 | 5000 | ✓ |
| 确认爽约 v_confirmed_noshow | list | 6.7 | 3000 | ✓ |
| 少遇到的效果 less_effect_counts() · 30 天 | admin | 2.0 | 2000 | ✓ |
| 提醒去了哪里 notification_route() · 30 天 | admin | 9.2 | 2000 | ✓ |
| 页面访问 page_traffic() · 30 天 | admin | 55 | 2000 | ✓ |
| 怎么进来的 entry_sources() · 30 天 | admin | 35 | 2000 | ✓ |
| 站内从哪里点进球局 game_view_via() · 30 天 | admin | 29 | 2000 | ✓ |
| 球员卡被查看 card_views() · 30 天 | admin | 40 | 2000 | ✓ |
| 分享带来的人 share_attribution() · 30 天 | admin | 2.8 | 2000 | ✓ |
| 手机 / 电脑对比 device_compare() · 30 天 | admin | 134 | 2000 | ✓ |
| 打开方式 env_usage() · 30 天 | admin | 18 | 2000 | ✓ |
| 添加到主屏幕 pwa_install_funnel() · 30 天 | admin | 8.2 | 2000 | ✓ |
| 微信 / 小红书里的球友 inapp_handoff_funnel() · 30 天 | admin | 28 | 2000 | ✓ |
| 某事件去重人数 distinct_people() · 30 天 | admin | 123 | 2000 | ✓ |
| 最活跃的球友 user_activity() · 一年 | year | 315 | 5000 | ✓ |
| 页面访问 page_traffic() · 一年 | year | 296 | 5000 | ✓ |
| 怎么进来的 entry_sources() · 一年 | year | 283 | 5000 | ✓ |
| 站内从哪里点进球局 game_view_via() · 一年 | year | 303 | 5000 | ✓ |
| 球员卡被查看 card_views() · 一年 | year | 242 | 5000 | ✓ |
| 打开方式 env_usage() · 一年 | year | 76 | 5000 | ✓ |
| 手机 / 电脑对比 device_compare() · 一年 | year | 277 | 5000 | ✓ |
| 分享带来的人 share_attribution() · 一年 | year | 3.7 | 5000 | ✓ |
| 提醒去了哪里 notification_route() · 一年 | year | 19 | 5000 | ✓ |
| 申请的结果 application_outcomes() · 一年 | year | 3.6 | 5000 | ✓ |
| 区域 suburb_activity() · 一年 | year | 26 | 5000 | ✓ |
| 最活跃的球场 venue_activity() · 一年 | year | 38 | 5000 | ✓ |
| 风险分 user_risk | list | 0.3 | 3000 | ✓ |

最大的表：daily_event_dims 37 MB · events_2026_10 25 MB · events_2026_09 20 MB · events_2026_08 17 MB · daily_people 16 MB · notifications 15 MB

## 负载与连接池（2026-11-24，#136，测试环境 staging，匿名读接口）
工具：`tests/lib/loadtest.mjs`（只许打测试环境）。一个「会话」= 点开一次页面，请求 4 个接口（`/api/version`、`/api/games` 等）。#136 负载模型 1× ≈ 2 会话/秒（300 人群 30% 点开）；下面的 10 / 30 会话/秒是它的 5 / 15 倍。

| 连接方式 | 压力 | 错误率 | p95 | 后端连接数 |
|---|---|---|---|---|
| 5432 会话池（基线） | 10 会话/秒 | 0.34%（`/api/version` 1 个 503） | 834 ms | — |
| 5432 会话池（基线） | 30 会话/秒 | **11–16%，全是 503** | ≤ 556 ms（快速失败） | 封顶 15–16 |
| 6543 事务池（换后） | 30 会话/秒（871 个会话） | **0%** | ≤ 631 ms | 稳定 18 |

结论：
- 30 会话/秒的 503 是连接池名额用完，不是库慢（错误都是快速失败、p95 不涨；`max_connections`=60 没满）。`DB_URL` 主机是 Supavisor 池，端口 5432 = 会话模式，池大小默认 15；改 6543 事务模式后同一个池子复用，错误降到 0。原因高度吻合，但没有逐项证伪。
- 代码侧：每个请求本来就是「begin → set local role → set_config(…, true) → commit」，状态都在事务内，换事务池不用改。`tests/static/txpool_guard.mjs` 把这一点锁住：`server/` 里出现会话级 SET / LISTEN / 会话级 advisory lock / 命名预处理语句 / 连接层会话参数会变红。
- `GET /api/version` 原来每次连两次库（心跳 + 迁移版本），是最重的匿名接口、压测里最先出 503；现在合成一次连接（#632），新测试数连接次数守住。合并前后的压测数字没有分开测，上表是合并前的数据。
- 50 会话/秒没跑；正式环境同样是 5432 会话池，同一个天花板，一期规模下余量够用，换池是保险不是闸门；换不换正式环境见 owner-todo: prod-db-pooler-switch（低峰、先留原串、验 `/api/health?db=1` 与 smoke）。
- 局限：只测了匿名读接口，没测登录用户的写接口和推送发送程序；测试环境不等于正式环境的机器规格。

### 推送积压模拟（#136 第 5 步，`tests/pg/notify_backlog.mjs`）
- 发送程序每分钟 4 轮、每轮最多 200 条，名义上限 800 条/分钟。1000 条同时到期 + 积压期间新来 1 条：第 1 分钟发 800，第 2 分钟 2 轮发完，**一条不丢、每台设备恰好 1 次、新来的排在最后不插队**，清空后再跑不发。
- 每轮是一个事务内逐条推送。假推送下 200 条约 0.4 秒；真实单条推送延迟 50 / 150 / 300 ms 时，一轮要 10 / 30 / 60 秒，4 轮 40 / 120 / 240 秒；再加 3 个 15 秒轮间隔（`run.mjs`：passes=4、gapMs=15000）共 45 秒，总时长 85 / 165 / 285 秒，**单条 50 ms 起就超过一分钟**，会和下一分钟的任务重叠（`for update skip locked` 保证不重发，但名义上的 800 条/分钟会提前失效）。一期规模（热门群几百人，一轮 200 条内）不受影响。
- 没验证、属于二期：真实推送服务的延迟与限流；Workers 单次调用的子请求上限（取决于套餐，见 owner-todo: load-quota-facts）；一轮事务过长时是否要把推送移出事务或并发发送。
