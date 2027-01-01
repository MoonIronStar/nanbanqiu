# 南伴球 · 后端接口规格 v1（第四批 4f）

> 这份文件是后端接口的唯一来源：前台两端调用、数据库函数（schema ⑪，4f-2 起）、接口测试都按它对齐。
> 规则本身以「进度记录 §3 业务规则速查」为准；这里写的是每个接口**按什么顺序检查、写什么、通知谁、记什么、出错返回什么**。
> 每个写接口对应一个数据库函数（`api_` 开头，列在标题后），后端只负责登录态、参数格式和调用；规则都在数据库里，前台的提示只是提前拦。

---

## 0. 通用约定

### 0.1 请求与身份
- 只走 HTTPS；请求和返回都是 JSON；时间用 ISO 8601 带时区（`2026-10-24T18:30:00+11:00`）。
- 登录态：手机验证码登录后，refresh token 放 httpOnly Cookie，access token 15 分钟。未登录可以浏览（发现页、球局详情、球员卡分享页），写操作一律 401 `login_required`。
- **每个前台请求在一个事务里执行**：`begin; set local role nbq_user; select set_config('nbq.uid', <登录用户 id>, true); <调用 api_ 函数或查询>; commit`。数据库的行级权限（schema ⑩）按这个身份判断，接口漏了检查也读写不到别人的数据。
- 定时任务、发送通知、写事件用 `nbq_service`；后台用 `nbq_admin` / `nbq_viewer`（§9）。
- **时间显示**：前台按手机时区显示（2026-10-21 决定，保持现状）；接口返回带时区的绝对时间。规则里的「天」「夜间 22:00–08:00」「6:00–21:30」一律按墨尔本时间，由数据库判断（mel_day_start / mel_today），与手机时区无关。

### 0.2 写操作的三条规矩
1. **带当前状态条件**：改申请 / 邀约 / 球局时，数据库函数里一律 `where status = <调用时看到的状态>`。影响 0 行 = 别人刚改过，返回 409 `state_changed`，前台重新读取后提示。
2. **同时操作**：数据库已保证不超员、不死锁（schema ⑧）。收到 40P01（死锁）/ 40001（序列化冲突）时整笔重试一次，仍失败返回 503 `busy_retry`。
3. **重复提交**（#276）：发起球局（含批量 `POST /api/games/batch`）、发消息、场边发帖、场边回复、手帐写一条（`POST /api/growth`）、手帐写体会（`POST /api/growth/insight`）、看球发帖（`POST /api/watch/posts`）、地图标新点（`POST /api/map/:layer`）、地图写感受（`POST /api/map/place/:no/feel`）、球场 social 补充 / 纠错（`POST /api/venues/suggest`）这 11 个会新插一行的接口认 `Idempotency-Key` 请求头（16–64 位字母、数字、`_`、`-`；前台每次点击生成一个，同一次点击的重发沿用）：同一个人同一个 key 24 小时内再来，返回第一次的结果、不再做一遍；同一个 key 用到别的接口 → 409 `idempotency_key_reused`；不带 key 照旧。其余写接口靠唯一约束或状态条件挡住重复（申请 → `already_applied`、约人 → `invite_pending`、举报 → `report_duplicate`，盘点见 #63），不认这个头。

### 0.3 前置拦截（多数写接口都先过这三关，顺序固定）
1. 登录：未登录 → 401 `login_required`
2. 账号状态：`can_act(uid, action, target, women)` 不为空 → 403 `account_<状态>`（`account_review` / `account_limited` / `account_suspended` / `account_banned` / `account_deleted`），前台显示账号状态说明（§3.11）
3. 球友约定：第一次申请、直接加入、发起、约人、接受邀约前 `users.pact_accepted_at` 为空 → 428 `pact_required`，前台弹出约定，同意后自动重试

### 0.4 频率限制（schema ⑭，5a-1）
- 规则在 `rate_rules` 表（后台可看；改数值只改表）。成功的操作才计次（失败整笔回滚），同一人同一类操作排队检查，同时点也不会超。
- 时间窗是滚动的：「每天」= 最近 24 小时，和邀约上限一致。
- 超限返回 429（进行中球局上限是 409），错误码见 §1；数据库错误的 detail 是还要等的秒数，接口放进 `Retry-After` 响应头和 `detail.retry_after`。

| 操作 | 限制 | 错误码 |
|---|---|---|
| 获取验证码 | 同一号码 60 秒 1 次、每天 5 次；同一 IP 每小时 10 次 | otp_too_fast / otp_daily_limit / rate_limited |
| 输入验证码 | 连错 5 次锁 30 分钟（输对后清零） | otp_locked |
| 发起球局 | 每天 10 个（墨尔本自然日，0 点清零）；进行中（未开打、未取消）最多 10 个 | game_daily_limit / game_open_limit |
| 申请 + 直接加入（合计） | 每小时 10 次、每天 30 次；同一局每天 3 次 | apply_hourly_limit / apply_daily_limit / apply_same_limit |
| 发消息 | 每分钟 10 条 | message_too_fast |
| 新账号私信 | 注册 7 天内，每天最多主动和 3 位没一起打过球的人开始聊天（对方先发的不算） | dm_new_limit |
| 邀约 | 不变：每天 3 个、新球友 2 位 | invite_daily_limit / invite_new_limit |
| 举报 | 每天 5 次 | report_daily_limit |
| 改昵称 | 30 天 2 次（注册 24 小时内不计） | nickname_limit |
| 开放时通知我（未开放城市） | 同一 IP 每小时 5 次（R3-2） | rate_limited |
| 场边发布（第七批） | 每小时 5 条、每天 20 条 | sb_post_hourly_limit / sb_post_daily_limit |
| 场边新建话题（第七批） | 每天 3 个 | sb_topic_daily_limit |
| 场边回复（第七批） | 每分钟 6 条 | message_too_fast |
| 点网球（第七批） | 每分钟 30 次 | rate_limited |
| 球场 social 补充 / 纠错（ADR 0034） | 每天 5 条、同一球场或活动 30 天 3 条；报「不办了」每天 10 次 | venue_suggest_limit / venue_flag_limit |

### 0.5 被拒的操作记风险信号（schema ⑮，5a-2）
- 被拒的操作整笔回滚，数据库里留不下记录。后端收到下面的错误码后，另开一个事务以 nbq_service 调 `risk_log_rejected(user_id, 错误码, 相关对象)`：
  - `message_link` → 反复尝试发链接（link_spam）
  - `women_only` → 未确认性别反复试女生局（women_probe）
  - 各种频率上限（§0.4 表里的错误码、`invite_daily_limit` / `invite_new_limit` / `game_open_limit`）→ 反复触发频率限制（rate_hit）
  - 场边（第七批）的发链接、频率上限同样记，见 §14.10
- 成功的操作由数据库自己记：新账号私信里留联系方式（只记、不拦，不存内容）、申请中撤回。
- 风险分每小时由 `job_risk_scores()` 重算（§11），规则见 risk_rules；只提示运营查看，不自动处罚。

### 0.6 页面注入与链接安全（5a-3）
- 接口返回的用户文字（昵称、留言、说明、私信、球场名、举报说明等）**原样返回、不做转义**；页面显示时一律先 `esc()`（三个页面同一个函数，转义 & < > " '），由 `tests/frontend/xss.js`、`tests/admin/xss.js` 保证。
- 推送只带 id（notif_id / kind / game_id / invite_id），点开由 sw.js 拼本站地址；`data.url` 不是本站的一律回到首页。邮件里只有本站链接和退订链接。
- 后台导出 CSV：以 = + - @ 开头的文字前面加 `'`，防止 Excel 当公式执行。
- 安全响应头见 `server/headers.mjs`（内容安全策略、只走 HTTPS、禁止被嵌入等），5g 部署时接上。

### 0.7 隐私（schema ⑯，5b-2；依据 隐私清单.md）
- **注册**：最低 18 岁。新号码登录后，前台在填资料页请用户勾选「我已满 18 岁」并同意用户协议和隐私政策 → `api_consent_accept(true)`（记确认时间、协议 / 政策版本）。
- **改版**：`legal_docs` 插入新版本；前台登录后调 `api_consent_state()`，`need = true` 时弹出这一版的更新说明请重新同意 → `api_consent_accept()`。
- **下载我的数据**：GET /api/me/export → `api_export_me()`（JSON，每天 1 次 → 429 `rate_limited`）。不含：别人对我的少遇到 / 多遇到、谁举报 / 反馈了我、风险分、登录 id、退订 token；收到的印象 / 好评只给数量。
- **关闭「使用数据」**：之后事件、会话、分享打开记录都不写；已写的去掉账号关联。
- **保存期限**（每晚 `job_retention`）：原始事件 / 会话 / 分享打开 25 个月 · 通知 12 个月 · 补发邮件记录 90 天 · 已处理举报的说明 2 年 · 后台操作日志 2 年 · 注册 IP 30 天 · 风险信号 90 天 · 频率计数 31 天 · 私信和聊天一直保留。
- **注销满 30 天**：手机号、昵称、首字母、微信号、邮箱、性别、头像设置、注册设备 / IP、退订 token 清空；设备、推送订阅、本人设的偏好、改性别记录删除；待发邮件不再发。球局记录、聊天（显示「已注销」）、印象和好评（计入汇总）保留。

### 0.8 城市（schema ⑲，地区扩展 R1；设计见 地区扩展设计.md）
- 城市配置 `cities`：时区、中心、上线状态（off / prep / beta / on）、发局时段（默认 6:00–21:30）、夜间不打扰（默认 22:00–08:00）、顺延截止（默认 23:00）、分享话题。前台只读得到 beta / on 的城市。
- GET /api/cities → 已开放的城市列表（含 slug、center_label）。
- **每个城市一个网址**（R3，schema ㉒，10-22 定）：`nanbanqiu.app/<slug>`（melbourne / sydney / brisbane / perth / adelaide / canberra）；打开的网址决定页面上的城市，**不做城市切换**；不带城市（`nanbanqiu.app`）→ 墨尔本。前台两端的 `CITIES` 与 cities 表逐条相同（tests/static/cities_front.mjs）。
- **分享链接保持短链接** `/g/码`、`/p/编号`：后端按球局 / 球员所在城市跳到 `/<slug>/g/码`（R3-2 server/routes.mjs）。
- 打开还没开放的城市（如 `/sydney`）→ 页面盖一层「悉尼即将开放」+ 留邮箱「开放时通知我」+ 已开放城市的入口（R3-2）。
  - POST /api/city-waitlist `{city, email}`（不用登录；`server/api/handler.mjs`，11-13 补路由，之前 404）→ 后端以 nbq_service 调 `api_city_waitlist(city, email, cf-connecting-ip)`，返回 200 `{ok:true, added}`；城市 key 不是 `^[a-z]{2,12}$` / 邮箱不是文字或超 200 字在接口层就 422；只收未开放 / 筹备中的城市（否则 422 `invalid` detail=city）；邮箱格式不对 → 422 `invalid` detail=email；同一城市同一邮箱只记一次（返回 false，页面照样显示「已登记」）；同一 IP 每小时 5 次 → 429 `rate_limited`。存在 area_demand（kind=city_waitlist）。
  - 城市开放后由运营发通知并填 notified_at（R4 后台）；通知后 30 天删除，没通知的最多保留 2 年。
- **后端路由** `server/routes.mjs`（5g 接到托管平台）：`/` → 302 `/melbourne/`；`/g/码`、`/p/编号` → 302 到球局 / 球员常用城市（`route_city`，找不到按墨尔本）；`/<slug>` → 301 补斜杠、大写转小写；认不出的城市 → 302 `/melbourne/`；`/<slug>/…` 手机返回 PWA、电脑返回网页端，按城市替换 `<title>`、og 标题 / 描述、安装配置地址、canonical；`/<slug>/manifest.webmanifest` 每个城市一份（id / start_url / scope 都是 `/<slug>/`）；`/<slug>/community` → 城市的社群链接。/api、/admin、/icons、/privacy.html、/terms.html、/sw.js 不经过它。
- **手机号按国家**：登录页的国家代码来自 `COUNTRIES`（= countries 表里已开放的国家，现在只有 +61），发验证码前按格式检查（0412 345 678、+61 412 345 678 都认）。原来的 +86 选项去掉了（后端从 5a-1 起就只收澳洲手机号）。
- **当地时间**：手机时区和城市不同时，球局列表和详情在时间后面另标「当地 18:30」。
- 埋点公共字段 `city`（当前网址的城市 key），后端写进 events.city。
- 球场的城市由所在区决定；球局的城市 = 球场的城市；邀约的城市 = 球场的城市（自填场地时 = 发起人的常用城市）。
- **时间规则按事情发生的城市**：发局 / 邀约时段、「接下来 7 天」、顺延截止按球场城市的当地时间；赛后提醒等夜间不打扰按收提醒的人常用城市的当地时间。城市没开放 → 409 `city_closed`。
- 用户 `home_city`（常用城市）：注册时按定位选最近的已开放城市，可在「我的」里改（只能改成已开放的城市）；球员卡显示。
- 页面显示的时间仍按手机时区；球局城市的时区和手机不同时，卡片另标「当地 18:30」（R3）。
- **埋点带城市**（R1-2）：events / sessions / link_visits 有 city 列；POST /api/events 时后端填入客户端上报的当前城市（公共字段 city，R3 加），没有就用本人常用城市；默认墨尔本。
- **按城市统计**：每个城市按自己的当地日期算「一天」；每天汇总按（城市, 当地日期）存，每晚一次汇总所有城市最近 3 天。统计函数（people_between、active_users、distinct_people、event_dims_between、card_views、user_activity、today_board、start_heatmap、share_attribution）都多一个可选参数 city：给 = 只算这个城市，不给 = 全部城市；视图 admin_game_slots、v_applications_daily、v_user_retention 带 city 列。后台接口统一加 `?city=`（R4 把其余统计也接上）。
- 同一城市里区名唯一（跨城市可以同名，如 Brighton VIC / SA）；区的别名按城市。
- **国家**（R2，schema ㉑）：`countries` 每国一行（现在只有澳洲 AU）：国家代码、手机号格式（E.164 正则）、输入框提示、短信服务商、发件名、验证码模板。前台只读得到已开放国家的号码格式和提示（GET /api/cities 一并返回 `countries: [{code, dial, phone_re, phone_hint}]`，R3 用来校验输入），读不到短信配置。城市的国家必须在表里。
- **发送程序按收件人城市**（R2）：夜间不打扰用收提醒的人常用城市的时区和 quiet_start / quiet_end；每天最多 5 封邮件按他那边的自然日；推送和邮件里的开打时间按球局城市当地时间，收件人常用城市时区不同时前面加「当地」。
- **定时任务**：每晚任务 16:10 UTC（此时澳洲 6 个城市都已过当地午夜、都早于 06:00），汇总所有城市最近 3 天；其余任务按分钟跑，时间规则在函数里按城市算。

### 0.9 返回格式
- 成功：`200`（查询 / 修改）或 `201`（新建），返回对象本身。
- 失败：`{ "error": "<错误码>", "message": "<给用户看的中文>", "detail": {…可选} }`，HTTP 状态见 §1。

### 0.10 路由对照附录（11-25，`tests/static/api_contract.mjs` 机器核对：后端每条路由都必须在本规格出现）
下面几条是正文里没有单独成节的路由，补在这里：
- `GET /api/venues`：全部启用球场（`id, name, short_name, suburb, surfaces, courts, lights, indoor, booking_url, aliases, lat, lng`（`aliases`：`[{t, k}]`，k = former / alias / zh，只含已批准的别名；ADR 0022，只加不改）），匿名可读，`Cache-Control: public, max-age=300`。
- `GET /api/games/mine`：我发起或参加的球局（近 60 天，≤ 200）+ 参与者 + 相关球员卡 `{games, participants, profiles}`；需登录。
- `GET /api/invites`：我收到 / 发出的邀约（待回应的 + 近 30 天，≤ 100）+ 球员卡 `{invites, profiles}`；需登录。
- `GET /api/profile?id=<uuid>` · `GET /api/profiles?ids=<uuid,…≤ 50>`：别人的公开球员卡（只含 `public_profiles` 的列）；需登录；`/api/profile` 的 `id` 不合法 400 `bad_id`、找不到 404 `not_found`；`/api/profiles` 的 `ids` 为空 / 超 50 个 / 含非法 uuid 一律 422 `invalid`。
- `DELETE /api/games/:id/noshow`：撤回自己标的「没来」，见 §7 `POST /api/games/:id/noshow`。
- `POST /api/threads {user_id | game_id}`（二选一）：打开私信 / 球局群聊，返回 `{id}`；`POST /api/threads/:id/read`：标记已读（不在对话里 = 404）。
- `POST /api/buddies/requests/:id/ignore`：忽略球友申请（与 accept 对称，返回 `{status}`），见 §6 球友。
- `POST /api/me/push-diag {endpoint?}`：本人设备推送自检（只读；用 POST 是为了不把推送地址放进网址）。
- `PUT /api/sideline/posts/:id/ball`：给帖子点网球（`DELETE` 取消；每分钟 30 次）。
- 场边照片（二进制）：`PUT /api/sideline/photos/:name` · `PUT /api/sideline/photos/:uid/:name`（上传，登录 + 大小校验）· `GET /api/sideline/photo/:uid/:name`（读取，签名链接）。

---

## 1. 错误码

| 错误码 | HTTP | 给用户看的话（前台已有的文案优先） | 谁判断 |
|---|---|---|---|
| login_required | 401 | 请先登录 | 后端 |
| unauthorized | 401 | 显示通用提示，前台按「登录已过期」处理（令牌坏了） | 后端 |
| not_registered | 403 | 显示通用提示，前台引导去注册（已登录但还没有用户行） | 后端 |
| session_revoked | 401 | 显示通用提示，前台回到登录（登录交接的令牌已被撤销） | 后端 |
| handoff_invalid | 401 | 显示通用提示，前台提示重新登录（交接码无效 / 过期） | 后端 |
| handoff_unavailable | 404 | 不报错，前台当没有登录交接功能（服务端没配密钥） | 后端 |
| push_unavailable | 404 | 不报错，前台当没有推送功能 | 后端 |
| phone_taken | 409 | 显示通用提示（这个手机号已注册，请直接登录） | 后端 |
| bad_json | 400 | 显示通用提示（请求体不是合法 JSON，前台正常不会出现） | 后端 |
| bad_code | 400 | 显示通用提示（球局分享码格式不对） | 后端 |
| bad_id | 400 | 显示通用提示（球员 id 格式不对） | 后端 |
| too_large | 413 | 显示通用提示（请求体 / 照片过大） | 后端 |
| method_not_allowed | 405 | 显示通用提示（路径存在但方法不对，前台正常不会出现） | 后端 |
| db_unavailable | 503 | 显示通用提示（数据库暂时连不上；前台已把 5xx 归到这个码） | 后端 |
| account_review / account_limited / account_suspended / account_banned / account_deleted | 403 | 显示账号状态说明 | 数据库 can_act |
| pact_required | 428 | 弹出球友约定 | 数据库 |
| forbidden | 403 | 没有权限做这件事 | 数据库行级权限 |
| not_found | 404 | 这场球局已不存在 / 内容不存在 | 后端 |
| state_changed | 409 | 状态已更新 | 数据库（影响 0 行） |
| bad_transition | 409 | 同上 | 数据库 gp_guard / invites_guard |
| busy_retry | 503 | 网络繁忙，请稍后重试 | 后端 |
| invalid | 422 | 按字段提示（例：结束时间要晚于开始时间 · 选一个场地吧） | 后端 + 数据库约束 |
| game_full | 409 | 刚刚满员了，看看附近其他球局 | 数据库 gp_guard |
| limit | 409 | 已经到上限了，删掉一些再写 | 数据库（#992 手帐：每人 5000 条记录、每条想改进 20 条体会） |
| game_closed | 409 | 这局已经取消了 | 数据库 |
| game_started | 409 | 这局已经开打了 | 数据库 |
| postpone_once | 409 | 只能顺延一次 | 数据库 |
| postpone_too_late | 422 | 顺延后会超过 23:00 结束，可以改时间或取消 | 数据库 |
| application_expired | 409 | 申请已失效 | 数据库 gp_guard |
| already_applied | 409 | 已经没有空位或已报名 | 数据库 |
| join_not_allowed | 409 | 这场需要发起人确认，请发送申请 | 数据库 |
| level_mismatch | 409 | 水平不在这局的范围内，可以发送申请 | 数据库 |
| women_only | 403 | 女生局只对女生开放 / 女生局需要登录并确认是女生 | 数据库（同时记 women_apply_blocked） |
| blocked | 403 | 暂时无法约这位球友 / 有屏蔽关系（不说明是谁屏蔽了谁） | 数据库 is_blocked |
| not_host | 403 | 你不是发起人 | 数据库 |
| host_cannot_leave | 409 | 你是发起人，可以取消球局 | 数据库 |
| invite_self | 422 | 不能约自己 | 数据库 |
| invite_closed | 403 | TA 暂时不接受邀约 | 数据库 |
| invite_played_only | 403 | TA 只接受一起打过球的球友邀约 | 数据库 |
| buddy_self | 422 | 这是你自己的码 | 数据库（#110） |
| buddy_limit | 429 | 暂时无法发送，请稍后再试（30 天内被同一人忽略 2 次，或 24 小时内已发 10 个；同一个码，不泄露被忽略过） | 数据库（#110） |
| buddy_request_ended | 409 | 这条申请已经处理过或失效了 | 数据库（#110） |
| card_lookup_limit | 429 | 操作太频繁，请稍后再试 | 数据库 rate_rules card_no（#110） |
| invite_daily_limit | 429 | 今天已经发出 3 个邀约了，明天再约吧 | 数据库 |
| invite_new_limit | 429 | 今天已经约了 2 位新球友，明天再约吧 | 数据库 |
| invite_declined_twice | 403 | 对方暂不接受邀约 | 数据库 |
| invite_pending | 409 | 已发出邀约，等待对方回复 | 数据库（invites_open_pair） |
| invite_ended | 409 | 邀约已结束 | 数据库 |
| counter_once | 409 | 只能换一次时间 | 数据库 invites_guard |
| counter_same | 422 | 时间和地点未变，请直接接受 | 数据库 |
| invite_game_fixed | 409 | 邀约已成局 | 数据库 invites_guard |
| time_past | 422 | 这个时间已经过了 | 数据库 |
| time_out_of_range | 422 | 只能约接下来 7 天、6:00–21:30 | 数据库 |
| recap_closed | 409 | 这局已经过了可以填写的时间 | 数据库 |
| noshow_window_closed | 409 | 结束 48 小时后不能再反馈 | 数据库 |
| removed_from_game | 409 | 发起人已把你移出这一场，不能再加入 | 数据库 gp_guard；写名字与账号互换身份的由接口层查 |
| already_named | 409 | 你已经写名字加入了这一场 | 接口层 notNamed（这部手机在这一场已有名字，账号不再申请 / 加入，免得占两个位） |
| names_cookie | 409 | 浏览器没让我们记住你，换个浏览器打开 | 接口层（写请求没带 cookie `nbq_nm`） |
| name_taken | 409 | 这个名字有人用了，换一个 | 数据库 api_name_join（同一场里和在场的人重名） |
| filled_below_names | 409 | 有人写名字加入了，已有人数不能比他们少 | 数据库 games_capacity_guard |
| not_in_game | 403 | 已不在这局 | 数据库 |
| report_duplicate | 409 | 你已经举报过，我们正在处理 | 数据库 reports_one_open |
| idempotency_key_reused | 409 | 这次操作已经提交过了，刷新看看 | 数据库 idem_begin（同一个 Idempotency-Key 用在了别的接口上；#276） |
| report_note_required | 422 | 选「其他」时写一句说明 | 数据库 reports_source_chk |
| message_link | 422 | 暂不支持发送链接 | 数据库 |
| chat_closed | 409 | 这局的群聊已关闭 | 数据库 |
| message_muted | 200 | 不报错：对方「少遇到」时照常发出，只是不提醒对方 | — |
| gender_m2f_used | 409 | 已经改过一次，不能再改为女生 | 数据库 users_gender_guard |
| restore_expired | 410 | 这个账号已注销超过 30 天，可以用手机号重新注册 | 后端 |
| rate_limited | 429 | 操作太频繁，请稍后再试 | 数据库 nbq_rate（验证码同一 IP） |
| game_daily_limit | 429 | 今日发布球局已达 10 个上限 | 数据库 nbq_rate |
| game_open_limit | 409 | 进行中的球局已达 10 个上限 | 数据库 |
| apply_hourly_limit | 429 | 操作太频繁，请稍后再试 | 数据库 nbq_rate |
| watch_off | 403 | 看球页暂时关闭了 | 数据库 watch_gate（开关 off_ao；发帖回复另认 off_ao_social） |
| watch_bad_key | 422 | 这个球员、场次或投票找不到，刷新看看 | 数据库（不在最新已发布配置里；detail = player / session / poll） |
| watch_session_past | 422 | 这一场已经结束了 | 数据库 watch_session_over |
| watch_poll_closed | 422 | 投票已经截止了 | 数据库 |
| watch_follow_limit | 429 | 操作太频繁，稍后再试 | 数据库 nbq_rate |
| watch_vote_limit | 429 | 操作太频繁，稍后再试 | 数据库 nbq_rate |
| watch_ticket_trade | 422 | 票请走官方转售渠道，这里不能转票、出票、加价收票 | 数据库 api_watch_post（词拦截） |
| watch_post_limit | 429 | 操作太频繁，请稍后再试 | 数据库 nbq_rate |
| watch_meet_limit | 429 | 今日发起次数已达上限 | 数据库 nbq_rate |
| watch_meet_full | 409 | 这个约看已经满员了 | 数据库 api_watch_join |
| watch_meet_closed | 409 | 这个约看已经取消或结束了 | 数据库 api_watch_join |
| watch_cannot_join | 403 | 你现在不能加入这个约看 | 数据库 api_watch_join / leave / remove |
| watch_join_limit | 429 | 今日加入次数已达上限 | 数据库 nbq_rate |
| map_off | 403 | 地图暂时关闭了 | 数据库 map_gate（off_map / off_map_write；ADR 0033） |
| map_new_account | 403 | 新注册的账号要过一天才能标新地点 | 数据库 api_map_submit |
| map_out_of_city | 422 | 这个位置不在城市服务范围内 | 数据库 api_map_submit |
| map_closed | 409 | 这张地图暂时不收新地点和感受 | 数据库 api_map_submit / api_map_feel（图层停收） |
| map_feel_once | 409 | 你 30 天内已经写过这里的感受了 | 数据库 api_map_feel |
| avail_off | 403 | 这个功能暂时关闭了 | 数据库 api_avail_set / api_avail_answer（开关 off_avail；#1676） |
| map_place_limit | 429 | 今日标记已达 10 个上限 | 数据库 nbq_rate（每天 10 个，墨尔本自然日 0 点清零） |
| map_feel_limit | 429 | 今日评价已达 10 条上限 | 数据库 nbq_rate（每天 10 条，墨尔本自然日 0 点清零） |
| apply_daily_limit | 429 | 今日申请已达 15 次上限 | 数据库 nbq_rate |
| apply_same_limit | 429 | 今日该球局申请已达 3 次上限 | 数据库 nbq_rate |
| message_too_fast | 429 | 操作太频繁，请稍后再试 | 数据库 nbq_rate |
| dm_new_limit | 429 | 新账号今日新聊天对象已达 3 位上限 | 数据库 nbq_rate |
| report_daily_limit | 429 | 今日举报次数已达上限 | 数据库 nbq_rate |
| nickname_limit | 429 | 30 天内只能改 2 次昵称 | 数据库 nbq_rate |
| otp_too_fast | 429 | 验证码已发送，60 秒后可以重新获取 | 数据库 auth_otp_send |
| otp_daily_limit | 429 | 今日验证码次数已达上限 | 数据库 auth_otp_send |
| otp_locked | 429 | 验证码错误次数太多，请 30 分钟后再试 | 数据库 auth_otp_verify |
| nickname_not_allowed | 422 | 昵称里不能有链接、联系方式或「官方」「客服」等字样 | 数据库 nbq_nickname_problem |
| adult_required | 422 | 请先确认你已满 18 岁 | 数据库 api_consent_accept |
| city_closed | 409 | 这个城市还没开放 | 数据库 nbq_check_slot / 常用城市 |
| topic_too_generic | 422 | 话题过于宽泛，请写得更具体 | 数据库 sb_topic_resolve（sb_generic_words）（场边 §14，F1b 并入） |
| topic_name_not_allowed | 422 | 话题名里不能有链接、联系方式或「官方」等字样 | 数据库 nbq_nickname_problem（场边 §14，F1b 并入） |
| topic_ended | 409 | 这个话题已经结束了 | 数据库 api_sb_post（场边 §14，F1b 并入） |
| sb_post_hourly_limit | 429 | 发得有点多，过一会儿再发吧 | 数据库 nbq_rate（场边 §14，F1b 并入） |
| sb_post_daily_limit | 429 | 今日发帖已达 20 条上限 | 数据库 nbq_rate（场边 §14，F1b 并入） |
| client_outdated | 426 | 有新版本 · 点一下刷新 | 后端（环境变量 NBQ_MIN_BUILD 设了且请求头 X-NBQ-Build 低于它 / 没带；默认不启用，ADR 0013）；前台同时显示顶部新版本提示 |
| register_paused | 403 | 暂时不接受新用户注册，请稍后再来 | 后端（运行时开关 register_paused 开，新号码注册；#49） |
| maintenance | 503 | 系统维护中，请过几分钟再试 | 后端（运行时开关 maintenance 开，除开关读取与后台外的接口；带 Retry-After；#49） |
| sb_topic_daily_limit | 429 | 今日发起话题已达 3 个上限 | 数据库 nbq_rate（场边 §14，F1b 并入） |
| replies_closed | 409 | 作者关闭了回复 | 数据库 api_sb_reply（场边 §14，F1b 并入） |
| photo_too_big | 413 | 这张照片太大了，换一张小一点的 | 后端 PUT /api/sideline/photos/:name（文件字节 / 像素 / 边长超限；场边 §14.16，#393 P1） |
| photo_bad_format | 422 | 这张图片格式不支持，请换一张 JPG 照片 | 后端 PUT /api/sideline/photos/:name（不是干净的 JPEG：魔数 / 结尾 / 拼接；§14.16） |
| photo_exif | 422 | 这张照片带着位置信息，请重新选择 | 后端 PUT /api/sideline/photos/:name（含 EXIF·XMP·IPTC；客户端重绘本应已去掉，这是二道防线；§14.16） |
| photo_conflict | 409 | 这张照片已经传过了，请重新选择 | 后端 PUT /api/sideline/photos/:name（同键已有不同内容，不覆盖；§14.16） |
| photo_hourly_limit | 429 | 上传过于频繁 | 数据库 nbq_rate（规则 sb_photo_hour，经 api_sb_photo_gate；§14.16） |
| photo_daily_limit | 429 | 今日照片上传已达上限 | 数据库 nbq_rate（规则 sb_photo_day；§14.16） |
| photos_paused | 503 | 照片上传暂时关闭 | 后端（运行时开关 photos_paused 开；已发的图照常显示；§14.16） |
| photos_unavailable | 503 | 照片服务暂时不可用，请稍后再试 | 后端（没有配置对象存储绑定 PHOTOS；§14.16） |
| photo_forbidden | 403 | 图片链接已失效，请刷新 | 后端 GET /api/sideline/photo/:uid/:name（签名不对 / 过期时间离谱；§14.17，#393 P2；图片地址一般不弹提示，重读列表换新地址）|
| photo_expired | 410 | 图片链接已失效，请刷新 | 后端 GET /api/sideline/photo/:uid/:name（地址过期超过 60 秒时钟偏差；§14.17）|

---

## 2. 登录与账号

### 登录·发验证码 `{phone}`（Supabase Auth 提供，非本站接口）
> **现状（11-17 实查）：这条后端接口没有实现，前台直连 Supabase Auth（`/auth/v1/otp`、`/auth/v1/verify`，见 `src/shared/script/0490-Supabase登录.js`）；下面是当初的设计，上线前不按它做。登录漏斗埋点（#297）挂在前台拿到结果的地方。**
- 检查：后端以 nbq_service 调 `auth_otp_send(phone, ip)`：按号码认出已开放的国家（`countries.phone_re`，澳洲 +61 4xx xxx xxx），认不出 → 422 `invalid`；锁定中 → 429 `otp_locked`；同一 IP 每小时 10 次 → 429 `rate_limited`；同一号码 60 秒 1 次 → 429 `otp_too_fast`、每天 5 次 → 429 `otp_daily_limit`
- 写入：Supabase Auth 发短信验证码；`auth_otp_send` 返回 `{country, provider, sender, template}`，后端按这个国家的服务商和模板发
- 事件：login_send_code（前端）

### 登录·验证验证码 `{phone, code}`（Supabase Auth 提供，非本站接口） → `{user, is_new, status}`
- 检查：校验前 `auth_otp_verify(phone, ip)` 锁定中 → 429 `otp_locked`；验证码错误 / 过期 → 422 `invalid`，并 `auth_otp_verify(phone, ip, false)` 记一次（输对 → `true` 清零）；`users.status = 'banned'` → 403 `account_banned`（前台显示说明并退出）
- 写入：新号码 → 建 users（资料待填；记 `signup_device` = 当前设备匿名 id、`signup_ip`，IP 30 天后清空）；`identity_links` 把当前设备匿名 id 关联到账号
- 已注销 30 天内 → 返回 `status: 'deleted'`，前台问「恢复账号？」；超过 30 天 → 410 `restore_expired`
- 事件：login_success（前端，带 is_new）

### POST /api/me/restore · `api_account_restore()`
- 检查：status = deleted 且 status_since 在 30 天内，否则 410 `restore_expired`
- 写入：status → 注销前的状态（正常 → active；暂停没到期 → 接着原来的到期时间，已到期 → active；待核实 / 受限 / 封禁照旧）；user_status_log；之前退出的球局不恢复
- 事件：account_restore（前端）· account_status_change（服务端）

### DELETE /api/me · `api_account_delete()`
- 写入：status → deleted；连带处理同封禁（§3.11：待确认申请撤回、已加入未开打的局退出并通知发起人、发起的未开打球局取消并通知、进行中的邀约撤回）；30 天后由定时任务匿名化
- 通知：受影响的发起人 player_left、受影响的球友 game_cancelled；本人不发
- 事件：account_delete {upcoming_left, hosted_cancelled}（前端）· account_status_change（服务端）

### 退出登录（Supabase Auth 提供，非本站接口；本站只有 POST /api/session/logout）
- 写入：作废 refresh token；前台换新匿名 id
- 事件：logout（前端）

---

## 3. 我的资料

### GET /api/me · 新增只读返回字段 `installed`（11-15，`api_me_installed()`，只加不改，ADR 0013）
- `installed: boolean`：这个人有没有从主屏幕图标打开过（服务器记的 `sessions.standalone`）。前台读到 true 就永久记「已添加到桌面」；旧前台忽略。

### GET /api/me · 新增只读返回字段 `played` / `hosted` / `kudos`（游戏化 P0a，只加不改，ADR 0013）
- 全部历史（不受「我的球局」60 天限制），和球友卡片（`player_cards`）同一口径；前台缺这些字段时按本机数据算。

### GET /api/me · 新增只读返回字段 `stats`，`level` 改为库里现算（游戏化 P0b，`api_my_stats()`，迁移 20270122；只加不改）
`stats` = 场次 / 组局 / 早晚场 / 场地 / 球场 / 固定搭子 / 连续周 / 好评人数 / 爽约 / `level`(1–5)；读的同时写 `users.level`、`user_level_log`。库没跑迁移时不返回。

### PATCH /api/me · 直接 update users（行级权限只允许改资料类的列）
- 可改：nickname（1–20 字）、last_initial、avatar_kind / avatar_animal / avatar_color / seal_roll、card_theme、wechat_id、main_club_id、invite_from（all / played / none）、email、email_prefs、analytics_opt_out
- 不可改：status、level、member_no、手机号、utr / utr_estimated（11-07 起只走 PUT /api/me/utr）等 → 403 `forbidden`
- 频率：改昵称 30 天 2 次 → 429 `nickname_limit`（注册 24 小时内不计）
- 昵称规则（前台 NICK_BAD 与数据库 nbq_nickname_problem 同一套）：不能有链接、联系方式（8 位以上数字、微信 / vx / WhatsApp 等说法）、「官方 / 南伴球 / 客服 / 管理员 / 系统 / admin」等字样、不可见字符、同一个字连续 5 次 → 422 `nickname_not_allowed`（detail = link / contact / impersonate / invisible / repeat）
- 事件：card_customize / invite_setting / email_settings_save / analytics_off / analytics_on（前端，按改的内容）

### PATCH /api/me `{gender}`
- 检查：男 → 女第二次 → 409 `gender_m2f_used`（数据库触发器）
- 写入：gender_changes 记录；gender_m2f_at
- 事件：gender_set（前端，不记值）

### POST /api/me/a2hs `{event}` · `api_me_a2hs_put(event)`；GET /api/me 的 `a2hs` · `api_me_a2hs()`
- 读（随 /api/me）：`a2hs:{confirmed, claimed_at?, claim_ttl_days?, dismiss_count, last_dismissed_at?, passive_count, last_passive_at?}`，时间是毫秒；`confirmed` = 记过确认或有从主屏幕图标打开过的会话，只增不减
- 写：event ∈ shown / dismiss / claim / ask_yes / ask_no / confirm，时间用服务器 now()，只改自己那一行；返回最新状态。event 不是文字 / 不在白名单 → 422 invalid；每小时 30 次，超了 429 `rate_limited`；没登录 → 401
- 前台规则见 `src/pwa/script/0262`（`nbqA2hsDecide`）；事件：a2hs_suppressed（后续 PR 接入时登记）

### POST /api/me/pact · `api_pact_accept()`
- 写入：pact_accepted_at = now()，pact_version = 1
- 事件：pact_accept（前端）

### GET /api/me/moments · POST /api/me/moments/seen `{ids[] ≤ 100}`（游戏化 P1b，`api_my_moments()` / `api_moments_seen(p_ids)`，迁移 20270123）
打开时现扫，返回未看的全部 + 看过的最近 200 条；库没跑迁移时返回空。

### GET /api/me/kindness · `api_my_kindness()`（游戏化 P2，迁移 20270124）
「收下的好意」：`{people, kinds:[{k,n}]}`，只有人数和印象名，不含任何人；次日 9 点口径、屏蔽不计。

### GET /api/me/badges · POST /api/me/badges `{codes[] ≤ 20}` · POST /api/me/badges/seen `{code}`
- 读：`{badges:[{code, earned_at, seen_at}]}`，只有自己的（RLS）
- 写：`api_badges_claim` 只收白名单 12 个 code（first / ten / fifty / hundred / host10 / night / early / surface / explorer / streak / kudos / partner），已有的不改；`api_badge_seen` 只记一次 seen_at
- 徽章规则在前台算，服务端只记录；codes 不是数组 / 超过 20 个 / code 不是文字 → 422 invalid

### GET /api/me/rackets · PUT /api/me/rackets `{rackets[] ≤ 3}` · `api_set_rackets(p_rackets jsonb)`（#60）
- 返回 `{rackets:[{slot, brand, series}]}`（GET 和 PUT 一样，按 slot 排）；接口层只转发 brand / series 两个字段，rackets 不是数组 / 超过 3 个 / 元素不是对象 / 字段类型不对 → 422 invalid
- 读：`user_rackets` 只能读自己的（RLS）；前台不能直接写表，只能调这个函数
- 写：`[{brand, series}, …]` 整组替换，数组顺序 = slot（1 = 主力），最多 3 把；brand 为空 / 省略 = 「其他」；返回 `[{slot, brand, series}]`
- 清洗：去控制字符、连续空白并成一个、去首尾空白（含全角空格）；同一把（品牌 + 系列，不分大小写）重复 → 失败
- 校验（将来球员卡公开，一次到位）：各 ≤ 30 字、系列必填、拒绝 http / www、@ / ＠、连续 6 位以上数字 → 422 invalid，detail = `rackets`（不是数组 / 超过 3 把 / 元素不是对象）· `brand` · `series` · `duplicate`；失败时原来的不丢
- 产品库（#60 A4，ADR 0009）：`GET /api/rackets/catalog` 不用登录，`{catalog:[{id, brand, series}]}` 只给 active，缓存 1 小时。PUT 的元素可以是 `{catalog_id}`（只转 id；隐藏的只有本来就有的人能留、合并掉的跟到新条目，不合法 → 422 detail `catalog_id`）或 `{brand, series}`（按品牌 + 系列 / 整串 / 别名不分大小写自动归到产品库，名字换成产品库的写法）。返回和 GET 都带 `catalog_id`（自由文字归不上为 null）
- 品牌 → 系列（#377，ADR 0014，数据层已就绪、接口层 PR2 再转发）：函数 `api_set_rackets` 另收 `{brand_id, series_id | other_text, other_brand_text?, nickname?}`（nickname ≤ 12 字符，series_id 与 other_text 同给 → 422 detail `series`），返回另带 brand_id / series_id / other_text / other_brand_text / nickname；别人可见的读取用 `api_player_rackets2(uuid[])`（旧 `api_player_rackets` 不变）
- 品牌 → 系列接口层（#377 PR2，只加不改）：`GET /api/rackets/lib` 不用登录，`{brands:[{id, name, series:[{id, name, is_other, aliases[]}]}]}`，只给 active，「其他系列」排各品牌最后，缓存 1 小时；`GET/PUT /api/me/rackets` 与球友卡片 `rackets[]`（读自 `api_player_rackets2`，不带 user_id）另带 `brand_id / series_id / other_text / other_brand_text / nickname`；PUT 元素新形状 `{brand_id, series_id | other_text, other_brand_text?, nickname?}`，旧形状 `{catalog_id}` / `{brand, series}` 也可带 `nickname`；字段类型不对 → 422 invalid，细项 detail 由函数给

### 我的网球手帐（#992，ADR 0025 D2）· `GET /api/growth` · `POST /api/growth` · `DELETE /api/growth/:id` · `POST /api/growth/insight` · `POST /api/growth/ask-later` · `POST /api/growth/assess` · `POST /api/growth/skip` · `POST /api/growth/open`
- 读 `api_growth_get()`：`{logs:[{id, game_id, played_on, kind, fmt, venue_id, place, partners[], opponents[], score, coach, lesson_kind, fee, dur_h, created_at, updated_at, notes:[{id, pos, kind, skill, body, asked_on, created_at, updated_at, insights:[{id, said_on, body, created_at}]}]}]}`，按 played_on、created_at 倒序；只有自己的（三张表 RLS，前台不能直接写表）
- 写 `api_growth_save(p jsonb)` → `{log}`（同上一条的形状）：带 `id` = 更新（记录字段整条覆盖，`game_id` 不能改；例外：没传 `venue_id` 键且地点名没变时保留原 `venue_id`）；笔记**按 id 合并**：带 id 的改、不带的新建、没出现的删（体会跟着笔记走，不会因为重存而丢）；带 `Idempotency-Key` 幂等
- 校验 → 422 invalid，detail：`format`（日期 / 数字 / uuid 解析失败）· `played_on`（1990-01-01 到当地明天）· `kind` · `fmt`（只对打球）· `lesson`（打球带了教练 / 课费 / 课型）· `lesson_kind` · `fee`（0–99999.99）· `dur_h`（0–12 不含两端）· `venue_id` · `place`（≤ 30）· `score`（≤ 30）· `coach`（≤ 20）· `partners`（≤ 3）· `opponents`（≤ 6，每个 ≤ 12）· `notes`（≤ 20）· `note_id`（不是这条记录下的）· `note_kind`（good / fix / idea）· `note_skill`（六项或空）· `note_body`（1–300）· `game_id`（不是自己发起 / 已通过参与的、未结束、已取消，或更新时想换）· `game_dup`（同一局已经记过）；文字都清洗并拒绝链接、@、连续 6 位以上数字
- 不是自己的记录 / 笔记 → 404 not_found（detail `log` / `note`）；每人 5000 条记录、每条想改进 20 条体会 → 409 limit（detail `logs` / `insights`）
- `POST /api/growth/insight {note_id, body}` → `{insights[]}`（该条全部体会），只对 `fix`，同时写 `asked_on` = 当地今天；`POST /api/growth/ask-later {note_id}` → `{asked_on}`；`DELETE /api/growth/:id` → `{ok}`，笔记、体会级联
- 读回另带 `assess:[{assessed_on, serve, forehand, backhand, volley, footwork, mental, created_at, updated_at}]`（按日期升序，历史全留）和 `skips:[game_id]`（P1a-2）
- `POST /api/growth/assess {serve?, forehand?, backhand?, volley?, footwork?, mental?}` → `{assess}`（当天那行）：各项 1–5 整数或 null，至少一项；一人一天（墨尔本）一行，当天再交 = 整行覆盖（没给的项变空）；不认幂等头（主键挡重复）。422 invalid detail：`body`（不是对象）· 项名（不是 1–5 整数）· `empty`（全空）
- `POST /api/growth/skip {game_id}` → `{ok}`：球局「先不写」，存库（换设备不再冒出来）；只收自己发起 / 已通过参与、未取消且已结束的，否则 422 invalid detail `game_id`；重复点不报错
- 导出 `api_export_me` 多一项 `growth:{logs, assessments, skips}`；注销满 30 天匿名化时删（`nbq_growth_wipe`，自评、先不写同删）
- 一期（#1254，ADR 0025 D11）：`POST /api/growth/open`（无请求体）→ `{first, added}`：每人只有第一次 `first:true`，同一事务里把打过的球局（`v_counted_games`，最多最近 200 场，记过 / 「先不写」过的除外）写成记录（球友名字不含注销中 / 已匿名化 / 封禁的账号、这场被记爽约的球友；昵称里的 `/ ／ 、 , ，` 换成空格）；之后一律 `{first:false, added:0}`。`GET /api/growth` 多 `opened`（是否打开过），每条记录多 `auto`（服务器带入、本人还没保存过）
  - `auto` 的记录：不带 `id`、带同一个 `game_id` 的打球写入会**并到这条上**（返回它的 `id`；没给的场地号 / 地点名 / 对手 / 时长 / 单双打保留带入值，空值当没给、不能用来清空；`fmt=solo` 不留带入的对手；填进搭档的名字从对手里去掉；换了地点名且没传 `venue_id` 就清掉场地号），不回 `game_dup`；任何一次保存都把 `auto` 清掉
  - `DELETE /api/growth/:id`：记录带 `game_id` 时同时记一条「先不写」（不再带回、不再提示补记）
  - 导出 `growth` 再多 `opened_at`；注销匿名化同删 `growth_opens`

### GET /api/me/utr · PUT /api/me/utr `{utr, estimated, profile?}` · `api_set_utr(p jsonb)` / `api_my_utr()`（#101）
- 返回 `{utr:{utr, estimated, profile, updated_at}}`（GET 和 PUT 一样）；updated_at 没确认过 = 注册时间；接口层只转发这三个字段，类型不对 → 422 invalid
- 两种：正式（estimated = false）/ 自评（estimated = true，前台显示 ≈）；utr 1–16.5、最多两位小数，否则 422 invalid detail=`utr`；estimated 不是布尔 → detail=`estimated`
- profile：不传 = 不动；null / 空串 = 清掉；纯数字（4–12 位）或 UTR 主页链接（utrsports.net / universaltennis.com 的 `/profiles/<数字>`）→ 只存数字；其他 → 422 invalid detail=`profile`
- 数值或类型变了：记一行 `utr_changes`（只许本人读）+ 频率 24 小时 5 次 → 429 `rate_limited`；只改链接、原样再确认只刷新 updated_at，不计次数
- 隐私：profile 只在 users（本人可读），public_profiles 不加；注销匿名化时清掉 profile 和历史（触发器 `trg_users_utr_wipe`）

### PUT /api/me/clubs `{venue_ids[] ≤ 3}` · PUT /api/me/suburb `{suburb, postcode}`
- 写入：user_clubs（整组替换）· user_suburb_picks
- 事件：home_clubs_save / loc_suburb_pick（前端）

### POST /api/push/subscriptions `{endpoint, keys, platform}` · DELETE /api/push/subscriptions
- 写入：user_devices 推送字段；推送服务返回 404 / 410 时由发送任务清空
- 事件：push_enable {result}（前端）

---

## 4. 球局

### GET /api/games?city&date&lat&lng&radius_km(2|5|10|20|50)&levels&types&tags&utr_lo&utr_hi
- 读 `api_game_cards`（只含我能看到的局：公开且双方没有屏蔽，或我参加的私人局）；只返回今天起 7 天
- 女生局：只对 gender = 'f' 且不是待核实的人返回（已加入 / 已申请的人仍能看到自己那一局）
- 排序：开打时间；多遇到的人的局排前、少遇到的人的局排后（less_effect type=rank）
- **匿名浏览（10-30 定）**：请求里没有 `Authorization` 也能调（令牌是坏的仍 401）：只返回公开的、非女生局的、未开打的球局，响应带 `anon: true`；不含私人局、不含我的参与记录；字段和登录后的卡片一致（发起人昵称 / UTR、人数、余位，无手机号等内部列）。按 IP 限流在 Workers 入口做（待做）

### GET /api/game?code=<分享码>（实际路径；早期规格写作 `/api/games/:code`，后端从未提供该路径，11-25 对齐）
- 分享落地页也用这个；记 link_visits（来源 s / f 参数）
- 匿名（无 Authorization）也能调，同样只给公开的、非女生局的；私人局、女生局对匿名一律 404
- 非女生打开女生局：只返回 `{tags:['women']}`，不返回时间、地点、球友
- 404 `not_found`（已删除）· 已取消的返回 status=cancelled，前台显示「这局已经取消了」

### POST /api/games · `api_game_create(…)`
- 请求：venue_id 或 venue_name（私人）、starts_at、duration_min（60 / 90 / 120）、game_type、utr_min ≤ utr_max、filled（双打 0–2）、tags（match / relax 二选一，newbie，women）、join_mode、note ≤ 60、repeat_weekly
- 检查：前置三关（action = create）→ 开打时间在今天起 7 天、6:00–21:30、半点粒度，否则 422 `time_out_of_range` / `time_past` → women 标签只有女生能加 → join_mode = instant 只在开打前 2 小时内 → 进行中的球局已有 10 个 409 `game_open_limit` → 每天 10 个 429 `game_daily_limit`
- 写入：games；发起人那一行由触发器补；repeat_weekly → game_series
- 通知：多遇到 TA 的人 follow_game（每人每周最多 1 次、水平相差 0.5 以内、可见、未屏蔽）
- 事件：game_create_submit（前端）· follow_notify（服务端）

### PATCH /api/games/:id · `api_game_edit(…)`
- 已开打：只许改 `filled`（发起人现场「人齐了」），且要在结束前；其余字段 → 409 `game_started`（11-04）；满员后没处理的申请由 sync_game 结束（full_auto）并通知
- 谁：发起人，否则 403 `not_host`
- 检查：已取消 → 409 `game_closed`；已开打 → 409 `game_started`；人数不能少于已加入的人（数据库 games_capacity_guard → 409 `game_full`）
- 写入：games；game_changes（is_major = 改时间 / 改球场）；改时间后已加入的人 change_ack = pending（可以不算临时退出地退出）
- 通知：已加入的人 changed
- 事件：game_edit（前端）

### POST /api/games/batch `{games: [发局参数 × 1–7]}` · 逐场 `api_game_create`
- 本周球局单（#2125 ③）多选日期。同一事务：任一场不合格整批不发，`detail = n<第几场，从 0 起>`（429 的 `detail` 仍是秒数）。支持 `Idempotency-Key`。返回 `{games:[{id, share_code}]}`。

### POST /api/games/:id/postpone · `api_game_postpone()`
- 顺延 1 小时，只能一次（409 `postpone_once`），顺延后结束不晚于 23:00（422 `postpone_too_late`）；同上检查；写 postponed_at / original_start；通知 postponed；开打前 30 分钟提醒按新时间再算
- 事件：game_postpone（前端）

### POST /api/games/:id/cancel · `api_game_cancel()`
- 谁：发起人
- 检查：已取消 / 已开打 → 409
- 写入：status = cancelled（cancelled_at 由触发器写）；待确认的申请由数据库随取消结束（games_cancel_cleanup）
- 通知：已加入和待确认的人 game_cancelled；开打前 24 小时内取消且已有人加入 → 风险信号 host_late_cancel
- 事件：game_cancel（前端）

### POST /api/games/:id/unfilled `{action: share | widen | postpone | keep}`
- 「还缺人」卡片的处理；widen = 放宽水平（走 api_game_edit）；postpone 走顺延
- 事件：unfilled_action（前端）

### PATCH /api/series/:id `{active:false}`
- 谁：发起人；停止每周发布，已发的那一场照常
- 事件：series_end（前端）

---

## 5. 申请与参加

### POST /api/games/:id/requests `{message ≤ 140, eta?: 1–120}` · `api_apply(game_id, message, eta)`
- `eta` = 预计几分钟到（11-04）：只有开打后才申请的才记（开打前传了也不记）；超出 1–120 → 400 `invalid`；只有发起人和本人在参与记录里看得到 `eta_min`
- 检查（顺序）：前置三关（action = apply，women = 女生局）→ 球局可见（看不到 → 404 `not_found`）→ 已取消 409 `game_closed` / 开打超过 30 分钟 409 `game_started`（11-04：开打后 30 分钟内仍可申请 / 直接加入） → 女生局非女生 403 `women_only`（记 women_apply_blocked）→ 屏蔽 403 `blocked` → 已有待确认 / 已加入 409 `already_applied` → 满员 409 `game_full` → 频率（和直接加入合计）：每小时 5 次 429 `apply_hourly_limit`、每天 15 次 429 `apply_daily_limit`、同一局每天 3 次 429 `apply_same_limit`
- 写入：game_participants（撤回 / 退出 / 被婉拒 / 失效后再申请，复用同一行：status = pending、created_at = now()）
- 通知：发起人 request（同一人再次申请只保留最新一条；同一局 10 分钟内只推一次）
- 事件：game_apply_submit（前端）

### POST /api/games/:id/join · `api_join(game_id)`
- 开打后（宽限期内）不能直接加入：409 `join_not_allowed`（detail `started`），要发申请由发起人确认（11-04）
- 直接加入（instant 局）
- 检查：同申请，另加：join_mode 不是 instant → 409 `join_not_allowed`；水平不在范围 → 409 `level_mismatch`；发起人对我「少遇到」→ 409 `join_not_allowed`（对方不知道原因，记 less_effect type=join）；频率同申请
- 写入：game_participants status = approved、via = instant、approved_at；满员由数据库处理（其余申请 full_auto 并通知）
- 通知：发起人 joined
- 事件：game_join_instant（前端）

### POST /api/games/:id/requests/:uid/approve · `api_approve(game_id, user_id)`
- 谁：发起人，否则 403 `not_host`
- 检查：带状态条件 `status = 'pending'`（影响 0 行 → 409 `state_changed`）；过了申请截止 → 409 `application_expired`；刚好被占满 → 数据库按「满员自动结束」处理并通知申请人，接口返回 200 `{status:'rejected', reason:'full_auto'}`
- 写入：status = approved、decided_at、approved_at
- 通知：申请人 approved；满员时其余申请人 full
- 事件：host_decide {decision: approve}（前端）

### POST /api/games/:id/requests/:uid/decline `{reason: known|level|pass, note ≤ 30}` · `api_decline(…)`
- 谁：发起人；带状态条件
- 写入：status = rejected、decline_reason、decline_note
- 通知：申请人 rejected（文案写明时间和球场，不说理由以外的话）
- 事件：host_decide {decision: decline, reason}（前端）

### POST /api/games/:id/players/:uid/remove · `api_game_remove(game_id, user_id)`
- 谁：发起人，否则 403 `not_host`
- 检查：只能移出已加入的球友（否则 409 `state_changed`）；已取消 → 409 `game_closed`；开打满 30 分钟 → 409 `game_started`
- 写入：status = left、left_at、removed_at、change_ack = out（不算临时退出）
- 通知：对方 removed；开打前 1 小时以上、非私人局 → reopen（同退出）
- 之后对这一场的加入 / 申请 → 409 `removed_from_game`（数据库 gp_guard）

### 本周球局单（#2125，迁移 20270221_host_board，`pg/board`）
- `POST /api/me/board` · `api_board_mine()` → `{code}`：自己的清单码（12 位小写字母数字，一人一张，没有就生成）
- `GET /api/board?code=[&j=球局码.球员编号]`（可匿名）→ `{host, own, joiner, games:[球局卡片 + players:[昵称], direct]}`。只列发起人今天起 7 天（墨尔本日期）里没开打、已开放 / 已满的公开球局；匿名不列女生局；`direct = false` = 看的人这里按「需要确认」走；`j` 对得上（此人确在那一场）才回 `joiner`。码格式不对 400 `bad_code`；不存在 / 停用 / 发起人注销封禁 / `off_board` → 404
- `POST /api/board/:code/join {game_id}` · `api_board_join(code, game_id)` → `{status:'approved'}`：和 `api_join` 同一套检查，唯一区别是不要求发起人开「不用我确认」；场次不属于这张清单 → 404；水平不在区间 409 `level_mismatch`（前台转申请）

### 写个名字就加入（#2181，迁移 20270225_game_names，`pg/game_names` `pg/names_api`）
- 认人：cookie `nbq_nm`（32 字节随机码，HttpOnly、Secure、SameSite=Lax、Path=/api、400 天），由 `GET /api/names` 发；库里只存 sha256
- `GET /api/names?code=`（可匿名）→ `{host, own, name, games:[{id, starts_at, duration_min, capacity, venue, city, seats, left}]}`。只列这位发起人没开打、已开放 / 已满的公开场次，女生局登录了也不列。`seats` 按顺序：发起人（`host:true`）、已加入的球友、写名字的人、线下补位（`name:null`）；自己的座位带 `mine: name | account`；只有发起人本人能拿到 `uid` / `nid`（移出用）。`name` = 这部手机上次写的名字，没有就用账号昵称。码格式不对 400 `bad_code`；不存在 / 停用 / `off_names` → 404（不看 `off_board`）
- `POST /api/names/join {code, game_id, name?}`（可匿名）· `api_name_join` → `{name}`：不填名字 = 用上次的；已在场原样返回。登录着：账号被移出过这一场 → 409 `removed_from_game`；已用账号加入或就是发起人 → 409 `already_applied`；账号申请还没确认 → 先撤回申请再加入
- `POST /api/names/leave {game_id}`（可匿名）· `api_name_leave` → `{left}`；`off_names` 开着也能退
- `POST /api/games/:id/names/:nid/remove` · `api_name_remove`：只有发起人；`off_names` 开着也能移出。之后这部手机对这一场写名字、用账号加入 / 申请 / 清单加入 → 409 `removed_from_game`

### DELETE /api/games/:id/requests/me · `api_leave(game_id)`
- 撤回申请（pending → withdrawn）或退出（approved → left），都写 left_at；发起人 → 409 `host_cannot_leave`
- 已加入的人在开打满 30 分钟后（含结束后）不能退出 → 409 `game_started`（已取消的局不限）；待确认的申请照常能撤
- 临时退出：开打前 24 小时内退出且不在通过后 10 分钟内 → 计一次（风险信号 late_leave、等级半次）；改时间后选择退出（change_ack = out）不算
- 通知：已加入的退出 → 发起人 player_left；开打前 1 小时以上、非私人局 → 之前因满员没排上的人 reopen（一次）
- 事件：apply_withdraw / game_leave（前端）

### POST /api/games/:id/change-ack `{choice: ok | out}` · `api_change_ack(game_id, choice)`
- 改时间后已加入的人确认：ok 继续；out 退出且不算临时退出

### POST /api/games/:id/attendance/:uid `{came | no_show}` · `api_attendance(…)`
- 谁：发起人；结束后 48 小时内

### PATCH /api/games/:id/me `{show_wechat}`
- 只在私人球局里有效；微信号只在双方都打开时可见（my_private_contacts）

---

## 6. 邀约

### POST /api/invites `{to_user, starts_at, ends_at, venue_id | venue_name, game_type: singles|rally, note ≤ 30}` · `api_invite(…)`
- 检查（顺序）：前置三关（action = invite，target = to_user）→ 不能约自己 422 `invite_self` → 屏蔽 403 `blocked` → 对方「谁可以约我」：none 403 `invite_closed` / played 且没一起打过 403 `invite_played_only` → 对方对我「少遇到」403 `invite_closed`（对方不知道，记 less_effect type=invite）→ 今天已约 2 位新球友 429 `invite_new_limit` → 今天已发 3 个 429 `invite_daily_limit` → 30 天内被同一人婉拒 2 次 403 `invite_declined_twice`（同时记风险信号 invite_declined）→ 已有进行中的邀约 409 `invite_pending` → 时间：接下来 7 天、6:00–21:30、时长 1 / 1.5 / 2 小时 422 `time_out_of_range`
- 写入：invites（expires_at = 48 小时后）
- 通知：对方 invite
- 事件：invite_send（前端）

### POST /api/invites/:id/accept · `api_invite_accept(id)`
- 谁：接收人（status = pending），或发起人确认对方换的时间（status = counter）
- 检查：前置三关（action = accept，target = 对方）→ 已失效 / 已结束 409 `invite_ended` → 带状态条件
- 写入（一个事务）：建私人球局（capacity 2，场地按当前时间地点）→ 对方那一行 approved、via = invite → invites.status = accepted、game_id。重复点击第二次整笔失败（数据库 invite_game_fixed），不会多建一局
- 通知：发起人 invite_accepted（换时间后由发起人确认时，通知接收人）
- 事件：invite_accept（前端）

### POST /api/invites/:id/counter `{starts_at, ends_at, venue_id | venue_name}` · `api_invite_counter(…)`
- 谁：接收人；只能一次（409 `counter_once`）；和原来一样 422 `counter_same`；账号状态受限时不拦（§3.11）
- 写入：counter_*、countered_at、status = counter；expires_at 重新算 48 小时
- 通知：发起人 invite_counter
- 事件：invite_counter_send（前端）

### POST /api/invites/:id/decline `{reason: week|rest|pass, note ≤ 30}` · `api_invite_decline(…)`
- 谁：接收人（pending），或发起人拒绝换的时间（counter）
- 通知：对方 invite_declined
- 事件：invite_decline（前端）

### POST /api/invites/:id/withdraw · `api_invite_withdraw(id)`
- 谁：发起人（撤回邀约）或接收人（撤回自己提的新时间 → 回到 pending；仍算用过一次「换个时间」，不能再换）
- 事件：invite_withdraw（前端）

### 定时任务：邀约失效（4g）
- 每 15 分钟：pending / counter 且 48 小时到期或已过开打时间 → expired，通知等待回复的一方 invite_expired

### 球友（#110 PR-A，迁移 20261108_buddies）：当面扫码加球友
- 关系只有两种来源：一起打过（`nbq_played_together` 实时算，不落表）· 当面扫码 + 对方确认（`buddies`，`user_a < user_b` 一对一行）。没有远程申请入口（前台只在扫码落地页提供）
- `GET /api/buddies` · `api_buddies()` → `{buddies:[{user_id, since}], incoming:[{id, from_user, created_at, expires_at}], outgoing:[{id, to_user, created_at, expires_at}], profiles:{id: 球员卡}}`（profiles 由接口层按这三组里的人取，和 /api/invites 一样）；去掉封禁 / 注销的人和有屏蔽关系的人；outgoing 含被忽略但未失效的（不给状态）
- `POST /api/buddies/requests {to_user}` · `api_buddy_request(p_to)` → `{status:'pending', id}` 或 `{status:'buddies'}`。检查（顺序）：账号不是正常状态 403 `account_*`（暂停到期按正常）→ 扫自己 422 `buddy_self` → 对方不存在 / 封禁 / 注销 404 → 屏蔽 403 `blocked` → 已是球友 → buddies → 对方已在等我确认 → 直接成为球友（通知对方 buddy_accepted）→ 24 小时内已有一条（含被忽略的）→ 返回那条、不重复提醒 → 30 天内被同一人忽略 2 次或 24 小时内已发 10 个 429 `buddy_limit` → 新建，通知对方 buddy_request
- `POST /api/buddies/requests/:id/accept | ignore` · `api_buddy_respond(p_id, 'accept'|'ignore')` → `{status:'buddies'|'ignored'}`；只有被扫的人能处理（别人 404）；已处理 / 超过 24 小时 409 `buddy_request_ended`；确认通知发起人 buddy_accepted，忽略不通知任何人
- `DELETE /api/buddies/:uid` · `api_buddy_remove(p_user)`：删除，不通知；一起打过的关系不受影响
- 表权限：`buddy_requests` 前台不能读写（防止看到 ignored）；`buddies` 只能读自己相关的行，写只走函数
- 推送：buddy_request「X 想加你为球友 / 点开确认」、buddy_accepted「你和 X 成为球友了」，都属于 ANYTIME（当面扫码，立刻推）
- 来源 `source`：`POST /api/buddies/requests {to_user, source?}`，qr（球员卡背面，默认）/ link（分享图、链接）/ other，别的值 422 invalid detail=`source`；确认方式 `accepted_via`：confirm / mutual（只在后台统计里用）
- 风控：忽略时写 `risk_events(kind='buddy_ignored', user_id=发起人, ref=忽略的人)`；规则 buddy_ignored = 7 天内被 ≥3 个不同的人忽略，权重 10
- 后台 `GET /admin/api/buddies/stats?from&to`（默认最近 30 天，跨度 ≤ 366 天，不合法 422）· `buddy_stats(p_from, p_to, p_cities)`：权限 page.view（只读角色只有汇总数字）；限城市的管理员只算自己城市；返回 requests / senders / receivers / accepted_confirm / accepted_mutual / ignored / expired（pending 且过了 24 小时）/ pending / from_link / accept_rate（成了 ÷ 已有结果，没有 = null）/ median_accept_min（只算对方确认的）/ new_pairs / total_pairs
- 埋点（前台两端发，PR-B 起）：buddy_scan_view / buddy_request_send / buddy_request_open / buddy_respond / buddy_remove / buddy_list_open（见 events_spec.md）
- 注销满 30 天匿名化时删除这个人的球友关系和申请（job_anonymize_deleted）
- `GET /api/players/no/:no` · `api_card_by_no(p_no)`：扫码 / 链接落地按球员编号取卡片（原来只能在已读进内存的人里找，扫陌生人的码打不开）；必须登录；限频每小时 60、每天 300 次 → 429 `card_lookup_limit`；封禁 / 注销 / 有屏蔽关系看不到 → 404；返回 `{player}`，和 `GET /api/players/:id` 同一份卡片
- 本期不做（PR-A2 起）：球友 = 一起打过的权限（约 / 私信）、api_export_me 带上球友（并入 #71）

---

## 7. 打完之后

### PUT /api/games/:id/recap `{feel?: hard|ok|easy, prefs: {uid: more|ok|less}, impressions: {uid: [kind…]}, done}` · `api_recap(game_id, p)`
- 谁：这局已加入、计入场次的人；结束后 7 天内（请求里只有 `impressions` 时 14 天，同 `api_kudos`），否则 409 `recap_closed`
- 写入：game_feel；player_prefs（随缘 = 删除这一行；少遇到同时写 player_pref_mutes）；impressions（给每位同场球友，可撤回）
- 对方不收到任何通知；多遇到 / 少遇到只影响自己的推荐
- 事件：feel_set / pref_set / impression_give / recap_done（前端）

### PUT /api/players/:id/pref `{more | ok | less}` · `api_pref_set(user_id, pref)`
- 在球员卡上设置，规则同上（不需要一起打过）
- 事件：pref_set（前端）

### POST /api/players/:id/kudos `{game_id}` · `api_kudos(game_id, user_id?)`
- 14 天内一起打过、每场每人一次 → 写 impressions（印象记为「友善」）；一键「都点个赞」= 不传 user_id，对同局每人各一次
- 事件：impression_give（前端）

### POST /api/games/:id/optout `{kind}` · DELETE（撤销）· `api_game_optout(game_id, kind)` / `api_game_optout_undo(game_id)`
开打后到结束 48 小时内。`rain` 我这场没打成；`me` 我没去（按临时退出记）；`off` 发起人说全场没打成（同局收到 `game_cancelled` 通知）。读回在 `GET /api/me/after` 的 `optouts`。

### DELETE /api/games/:id/optout · `api_game_optout_undo(game_id)`
撤销上面那一次；全场的撤销只有发起人能做。

### POST /api/games/:id/noshow `{target_id}` · DELETE（撤回）· `api_noshow_report(game_id, target_id)` / `api_noshow_undo(…)`
- 谁：同局已加入的人；结束后 48 小时内，否则 409 `noshow_window_closed`
- 写入：noshow_reports；达到确认条件（发起人反馈 / 两人局另一位 / ≥2 人）→ 被反馈人收到 noshow 通知（不显示是谁）
- 事件：noshow_report / noshow_undo（前端）· noshow_confirm（服务端）

### POST /api/games/:id/appeal `{reason: came|told|other, note ≤ 200}` · `api_noshow_appeal(…)`
- 谁：被确认爽约的本人；申诉期间不计入
- 事件：noshow_appeal（前端）

---

## 8. 聊天、举报、屏蔽、通知

### GET /api/threads · GET /api/threads/:id/messages?before
- 打开对话：私信 `api_thread_dm(user_id)`（没有就建，屏蔽时 403 `blocked`）· 球局群聊 `api_thread_game(game_id)`（发起人和已加入的人）
- 只返回我在的对话（行级权限）；被隐藏的消息只有发送人自己看得到
- 球局群聊可见范围（#1616，`pg/chat_visibility`）：发起人看全部；成员只看自己**最近一次通过（`approved_at`）之后**的消息（行级策略 `msg_read` + `msg_visible()`，所以消息、会话列表最后一句、未读数一起变）；私信不受影响。不做已读、送达这类展示他人行为的状态
- 成员变化（触发器 `gp_chat_sys`）：有人通过 / 加入 → 一条 `sys_kind='join'` 系统行，通过的人退出或被移出 → `leave`；`sender_id` 为空、`sys_user` = 当事人，不推送、不算未读、不当会话列表的最后一句。聊天室没建就在第一次通过时建。`GET …/messages` 默认**不含**系统行（旧前台不认空发送人），带 `?sys=1` 才下发，每条多 `sys_kind` / `sys_user`

### POST /api/threads/:id/messages `{body 1–200}` · `api_message_send(…)`
- 检查：不在对话里 403 `forbidden` → 球局群聊开打 48 小时后关闭 409 `chat_closed` → 前置两关（action = chat，私信 target = 对方）→ 屏蔽 403 `blocked` → 空 / 超过 200 字 422 `invalid` → 含链接 422 `message_link` → 注册 7 天内主动开始和新的人聊天每天 3 位 429 `dm_new_limit` → 每分钟 10 条 429 `message_too_fast`
- 对方对我「少遇到」：照常发出，不提醒对方（同局开打前 24 小时到结束后 2 小时除外），记 less_effect type=dm
- 通知（11-04）：收到消息 → 对方（球局群聊 = 同局其他已加入的人）生成 `chat` 通知（`thread_id` + 发送人，不带 game_id），发送程序推到手机：文字直白、不带发送人和内容：私信「你收到一条新私信」、群聊「球局群聊有新消息」，正文留空（iOS 自带「from 南伴球」，共两行；11-04 用户要求），夜里也立刻推；点开 `/melbourne/?t=<会话>`。不通知：有屏蔽关系；对方把我设成「少遇到」（同局开打前 24 小时到结束后 2 小时除外）；同一会话里上一条通知还没读且 5 分钟内已通知过（打开会话 = `api_chat_notif_read`，通知标已读，之后新消息立刻再推）
- 事件：chat_send（前端，不含内容）

### POST /api/reports `{target_type: user|game, target_id, reason: pact_violation|harass|no_show|fake_profile|other, note ≤ 200, via: card|chat, context_ref}` · 直接 insert reports
- 检查：选 other 必须写说明 422 `report_note_required`；同一对象未处理时重复 409 `report_duplicate`；每天 5 次 429 `report_daily_limit`
- 被举报人不知道是谁举报的
- 事件：report_submit（前端，不含说明）

### GET /api/reports/mine · 我举报过谁 `{reports:[{target_type,target_id,reason,created_at}]}`（11-05；只返回自己的、处理中 open 的，已处理的不再返回即可重新举报；不含说明和举报人；登录时读入前台「已举报」标记，刷新 / 换设备后还在；不需要迁移，RLS rp_mine）

### GET /api/me/after · 赛后读回 `{prefs:[{target_id,pref,game_id,updated_at}], feels:[{game_id,feel,closed_at}], impressions, noshows, appeals}`（11-04 6d；只返回自己的：全部多遇到 / 少遇到、近 8 天的赛后感受、近 15 天给的印象与没到场反馈、申诉；登录时读入前台）

### GET /api/blocks · 我屏蔽的人 `{blocks:[{user_id, created_at}], profiles}`（只返回我屏蔽的，不返回谁屏蔽了我；登录时读入前台屏蔽名单）

### POST /api/blocks `{user_id}` · DELETE /api/blocks/:user_id · `api_block(uid)` / `api_unblock(uid)`
- 屏蔽：对方在我球局里的待确认申请自动婉拒（decline_reason = blocked），对方不收到通知；双方互相看不到对方发起的球局、不能申请、不能约、不能私信
- 事件：user_block / user_unblock（前端）

### GET /api/notifications · POST /api/notifications/read `{ids[] | all}` · `api_notif_read(ids?)`
- 只能标自己的通知已读；待处理的（待确认申请、待回复邀约）处理完之前保持未读
- 列表每行 `{id, kind, game_id, invite_id, actor_id, read_at, created_at}`；邀约类（invite / invite_counter / invite_accepted / invite_declined / invite_expired）带 invite_id（11-04 起）
- 事件：notif_open（前端）

---

## 9. 球员卡、分享、球场

### 【计划，后端未实现】GET /api/players/:id/card · GET /p/:member_no
- 读 player_cards、public_profiles；不返回手机号、邮箱、微信号、性别、账号状态原因
- 记 card_view（不含看自己）

### GET /api/players/:id/invite-state
- 球员卡按钮状态：can_invite | pending_out | pending_in | counter | upcoming_game | only_played | hidden（屏蔽时）

### POST /api/venues/suggest · POST /api/venues/:id/reviews
- `POST /api/venues/suggest` 已改成球场 social 的补充 / 纠错入口（ADR 0034，形状见「球场 social 活动」一节），写 venue_suggestions 待审核
- `POST /api/venues/:id/reviews`：球场评价，球场页目前「未上线」（第二批决定）

### POST /api/events（批量上报埋点）
- 用 nbq_service 写入；关闭「使用数据」的用户由数据库丢弃；字段按 events_spec.md
- **实现（第 5 轮，10-30 起）**：body `{v:2, events:[{ev, at, uid, anon, sid, device, build, env, os, city, scr, props}]}`，一批最多 100 条、整体不超过 96KB。没登录也能调（sendBeacon 带不了请求头）；带了有效令牌，且事件自称的 `uid` = 令牌对应的人，才记 `user_id`，其余按匿名；令牌坏了也记（匿名）。只收字典里 `source=client` 且 active 的事件名，字段不合格的整条丢弃，不返回错误细节。同时维护 `sessions`（首次建、之后累加 events_n / last_event_at；session_start 的落地页 / 来源参数补进去）；收到本人的 `login_success` 才写 `identity_links`。关了「使用数据」的人服务端直接不记。**还没做**：按 IP 限流（放 Workers 入口）。
- **自动化流量不入库**（11-27，只加不改）：Pages / Workers 入口设 `dropAutomation`，`POST /api/events` 的 User-Agent 命中无头浏览器 / 爬虫（`server/api/bot_ua.mjs`：Headless、Playwright、Puppeteer、Selenium、Lighthouse、Googlebot 等 `*bot`、crawl、spider）时直接返回 200 `{ok:true, n:0}`，不写 events / sessions。真人 UA（含微信内置浏览器）、空 UA 照常入库；本机测试服务器不设该开关，浏览器测试里的埋点不受影响。测试 `unit/events_ua_filter`。
- **推送公钥** `GET /api/push/key` → `{key}`（环境变量 VAPID_PUBLIC，Pages / Workers 都要设；没配 404 `push_unavailable`，前台安静跳过）。
- **运行时开关（#49）** `GET /api/switches`（不需要登录、不缓存）→ `{switches:{register_paused, maintenance, sms_paused, photos_paused}}`，默认全 false。`register_paused` 开 → 新号码 `POST /api/me/register` 返回 403 `register_paused`（已有资料的重复提交照旧）；`maintenance` 开 → 除 `/api/switches`、`/api/version`、`/api/client-errors` 外所有 `/api/*` 返回 503 `maintenance`（带 Retry-After）；后台接口不受影响（要靠它关）；`sms_paused` 只存状态，短信由前台直连 Supabase 发，由前台读到后不发。**远程关前台功能（ADR 0017）**：另有 `off_<功能名>`（`^off_[a-z0-9_]{1,40}$`），后台 set 时不存在则新建；`GET /api/switches` 只返回已开（true）的 `off_*`，前台求值 = 本地值 AND 未被远程关。**远程开放（ADR 0017 修订 1，迁移 20270228）**：另有 `on_<功能名>`，同样只返回已开的；后台 set 只放行登记名单（`release_contract.json` 的 `remote_on`，现在只有 `on_social`），其余 `on_*` 返回 422；`off_*` 永远压过 `on_*`；服务器接口不看 `on_*`。库读不到时返回 `{switches:{}}`（连固定四项都没有），调用方要当「没读到」处理。后台：`GET /admin/api/switches`、`POST /admin/api/switches/set {key, on, reason}`，权限 `switch.set`（仅 owner，必须填理由，留痕 target = 开关名）。
- **发送程序版本** `GET /api/version`（不需要登录）→ `{sender:{version, at, heartbeat_age_s}}`：`version` = 部署时写进 Worker 的代码指纹（`node tools/worker_version.mjs`），Worker 每分钟写进心跳表 `ops_heartbeats`（名字 `sender@<指纹>`）；`heartbeat_age_s` = 距上次发送心跳的秒数。和仓库指纹对得上 = 线上是最新代码。
- **健康检查可选参数** `GET /api/health?db=1&sender=1`（#50，只加不改）：`sender=1` 时读发送心跳，超过 300 秒或从没写过 → 503 `why: sender_stale`，返回里带 `sender.heartbeat_age_s`；不带 = 旧行为。供外部探测（UptimeRobot）发现「站点 200 但发送程序停了」。

---

## 10. 后台（/admin/api，schema ⑰，5c）

### 10.1 登录与会话（server/admin/auth.mjs）
- POST /admin/api/login `{email, password, code | recovery}` → `adminLogin()`：`admin_login_begin` 查锁定 → scrypt 校验密码 → TOTP 校验（前后各容忍 30 秒；同一个码不能用两次）或一次性恢复码 → `admin_login_finish` 记结果、建会话。
  - 任何一步不对都只回 401 `admin_bad_login`（不说是哪一步，避免猜账号）；连错 5 次锁 15 分钟 → 429 `admin_locked`（detail = 剩余秒数）。
  - 成功：Set-Cookie `nbq_admin=<令牌>`（HttpOnly、Secure、SameSite=Strict、Path=/admin），数据库只存令牌的 sha256。
- 每个请求 → `adminRequest()`：`admin_session_check`（未撤销、12 小时内、闲置不超过 1 小时、管理员没被停用；否则 401 `admin_session_expired`）→ owner / operator 以 nbq_admin、viewer 以 nbq_viewer 开事务，`set_config('nbq.admin', 管理员 id)`、`nbq.admin_ip`。
- POST /admin/api/logout → `admin_session_revoke`。
- **已实现（11-05，#27 第 1 步 PR-A，server/admin/api.mjs）**：`GET /admin/api/health[?db=1]` · `POST /admin/api/login` · `POST /admin/api/logout` · `GET /admin/api/me`（→ `{name, role, cities, perms:[{action,label,need_reason}]}`）。其余接口（§10.3）随数据页逐个接入，每条在 `ROUTES` 里声明所需权限。
  - 域名白名单 `ADMIN_HOSTS`（生产 = nanbanqiu.app；预览 = *.nanbanqiu-preview.pages.dev）：没登记的域名（含预览站根域名，它和正式站是同一个生产部署但没有 Access）一律 404；没配 = 全部 404。
  - 防跨站：除 health 外必须带 `X-NBQ-Admin: 1`；POST 还要 `Origin` = 本站、`Content-Type: application/json`、请求体 ≤ 8KB → 否则 403 `csrf` / 415 / 413 / 400 `bad_json`；参数格式不对 422 `invalid`。
  - 按 IP 限流：同一 IP 15 分钟内登录失败 ≥ 20 次（含不存在的邮箱）→ 429 `rate_limited`（Retry-After）；在算 scrypt 之前检查。邮箱不存在也照算一次 scrypt（耗时不泄露账号是否存在）。
  - 数据库登录角色 `nbq_admin_api`（NOINHERIT，只属于 nbq_admin / nbq_viewer，只能直接调 6 个门禁函数）；连接只用密钥 `ADMIN_DB_URL`。数据库连不上 503 `db_unavailable`；没见过的错误 500 `server_error`（不带原文）。所有响应 no-store。
  - 第一个管理员：`node tools/admin_create.mjs --email= --name= --role=owner` 在本机生成 SQL（只含哈希）+ 验证器密钥 + 恢复码，粘到 Supabase SQL Editor 运行。
- 新管理员：owner 在后台添加（`admin_add`），系统生成临时密码、两步验证二维码（otpauth://）和 10 个恢复码，只显示一次；第一次登录后改密码（至少 12 位）。
- 管理员：你 + 1 位备用 owner（10-22 决定）；至少保留 1 位 owner，少于 2 位时后台提示（`admin_health`）。离职：`admin_update(停用)`，会话立即失效。

### 10.2 权限（admin_perms，后台页面 ADMIN_PERMS 与它逐条相同）

| 操作 | owner | operator | viewer | 必须填理由 |
|---|---|---|---|---|
| 查看统计和名单 | ✓ | ✓ | ✓ | |
| 查看操作日志 | ✓ | ✓ | | |
| 待核实 / 受限 / 暂停 / 恢复正常 | ✓ | ✓ | | ✓ |
| 永久封禁、恢复已封禁或已注销的账号 | ✓ | | | ✓ |
| 重置昵称 / 头像 · 性别处理 | ✓ | ✓ | | ✓ |
| 给球友发通知 · 处理举报 · 审核球场 · 处理风险提醒 · 导出统计 | ✓ | ✓ | | |
| 查看被举报的对话 · 隐藏消息 / 评价 | ✓ | ✓ | | ✓ |
| 查看完整手机号 · 导出带用户 ID 的数据 · 修改风险 / 频率规则 · 管理管理员 | ✓ | | | ✓ |

- 后台**不能直接改业务表、不能直接读私信**：所有写操作和敏感读取都走 `admin_` 函数（查权限 → 查理由 → 做事 → 写操作日志，同一个事务）。理由至少 4 个字，记进日志。
- 私信只能在处理举报时看：`admin_report_messages(举报, 理由)` 只返回被举报的那段对话（聊天举报 = 那个对话；球员卡举报 = 两人的私信），举报前 7 天到举报后 1 天。

### 10.3 接口 → 函数
- **已实现的写法（11-12 起）**：对象 id 放在 JSON 里，不放路径（路由表是「方法 路径」精确匹配）；球友一律用会员编号 `no`，不暴露内部 id。下面是最初的规划写法，实现以 `server/admin/api.mjs` 的 ROUTES 为准。
- 已实现 · 球友（#27 第 4 步）：GET /users/detail?no= · POST /users/status `{no,status,reason_code,reason,days?}` · POST /users/reset `{no,what,reason}` · POST /users/gender `{no,action,reason}` · POST /users/phone `{no,reason}`（编号→id 在后台角色的行级安全下查：限城市的管理员查不到别的城市 → 404）
- 已实现 · 风险（#27 第 4 步）：GET /risk?view=open|watching|done · POST /risk/handle `{id,status,note?,watch_days?}` · GET /rules · POST /rules/set `{kind: risk|rate, rule, patch, reason}`（rate 的时间窗用秒 win_s）
- 已实现 · 场边举报（#27 第 4 步）：GET /sideline/reports（按内容合并）· POST /sideline/hide `{kind: post|reply, id, hide, reason}`（隐藏时同事务把该内容的未处理举报标成已处理）· POST /sideline/dismiss `{kind,id}`；GET /reports 不再含场边举报。限城市：场边内容和它的举报都按发布所在城市判断（#195，迁移 20270120）
- 已实现 · 后台看球帖管理（一月看球 #1006 #22）：GET /admin/api/watch/posts?status=all|visible|hidden&session=&cursor=（report.handle；只列 scene 非空且未删除的帖子，每页 30，`next` 为下一页游标；限城市）。隐藏 / 恢复复用 POST /sideline/hide；GET /sideline/reports 每行多返 `scene`（看球帖 'ao27'、场边为 null），用于「看球」标
- 已实现 · 管理员（#27 第 4 步）：GET /admins（owner）· POST /admins/update `{id, role?, disable?, reason}` · POST /admins/cities `{id, cities|null, reason}` · GET /audit?action=&before=（owner、运营；action 不带点 = 按类别）。新增管理员仍用 tools/admin_create.mjs（需迁移 20261114_admin_step4 补列读权限）
- 已实现 · 城市（#27 第 4 步）：GET /cities（page.view）· POST /cities/status · POST /cities/set `{city, patch:{community_url|hashtag|center_label}, reason}`（city.manage）· POST /cities/waitlist（→ emails）· POST /cities/waitlist/done（city.waitlist）
- 已实现 · 统计（#27 第 4 步）：GET /stats?fns=a,b&from=&to=&city=（page.view；fns 只能是 server/admin/api.mjs 里 STATS 白名单的名字，每批 ≤ 12；每个查询独立保存点；去掉内部 uuid；personal 的只读角色拿不到）
- 已实现 · 场边配置（#27 第 4 步，sideline.config）：GET /sideline/config（草稿 + 最近 20 版 + 待放出话题）· POST /sideline/config/set `{part, value, base}` · /config/discard `{base}` · /config/publish `{note, base}` · /config/rollback `{version, base, note?}` · POST /sideline/topics/release `{topic}`；base 不是最新 → 409 admin_config_stale；内容不合格 → 422
- 已实现 · 爽约申诉（#195）：GET /appeals?view=pending|done · POST /appeals/handle `{game: 分享码, no, status: upheld|rejected, note?}` → `admin_noshow_appeal`（report.handle；迁移 20261114_admin_step4）
- 已实现 · 导出（#27 第 4 步）：POST /export `{dataset, with_ids, reason?, from?, to?}`（dataset = STATS 白名单名字；先 admin_export 留痕：不带 ID = data.export，带 ID = data.export_ids 只有 owner + 理由；不带 ID 时去掉编号 / 昵称 / 作者 / 内容列；限城市的管理员不能导出）
- POST /admin/api/users/:id/status `{status, reason_code, reason, days?, note?}` → `admin_user_status`（暂停 1 / 3 / 7 / 30 / 90 / 180 天；连带处理同 §3.11；发 account_status 通知；写 user_status_log）
- POST /admin/api/users/:id/reset `{what: nickname | avatar, reason}` → `admin_user_reset` · POST /admin/api/users/:id/gender `{action: clear | unlock, reason}` → `admin_user_gender`
- POST /admin/api/users/:id/phone `{reason}` → `admin_reveal_phone`（owner）
- POST /admin/api/reports/:id `{action: actioned | dismissed, note?}` → `admin_report_handle` · GET /admin/api/reports/:id/messages?reason= → `admin_report_messages`
- POST /admin/api/messages/:id/hide `{reason}` → `admin_message_hide`
- POST /admin/api/review/venues/:id `{action: approve | merge | reject, merge_into?}` → `admin_venue_review`
- POST /admin/api/risk/:id `{status: watching | handled | ignored, note?}` → `admin_risk_alert`
- POST /admin/api/export `{dataset, with_ids, reason?}` → `admin_export`（先拿许可、记日志，再导出；带用户 ID 只有 owner）
- PATCH /admin/api/rules/:kind/:rule `{patch, reason}` → `admin_rule_set`（owner；日志记改前改后）
- POST /admin/api/admins · PATCH /admin/api/admins/:id → `admin_add` / `admin_update`（owner）

### 10.4 后台错误码

| 错误码 | HTTP | 给管理员看的话 |
|---|---|---|
| admin_bad_login | 401 | 邮箱、密码或验证码不对 |
| admin_locked | 429 | 输错次数太多，请 15 分钟后再试 |
| admin_session_expired | 401 | 登录已过期，请重新登录 |
| admin_forbidden | 403 | 你的角色不能做这件事 |
| admin_reason_required | 422 | 请填写理由（至少 4 个字） |
| admin_last_owner | 409 | 至少要保留一位超级管理员 |
| admin_city_not_ready | 409 | 这个城市还没准备好：检查清单里还有没通过的项 |
| admin_config_stale | 409 | 别人刚发布了新版本，请刷新后再改 |

### 10.5 城市（schema ㉔，地区扩展 R4）
- **按城市授权**：`admin_users.cities`（空 = 全部城市；超级管理员一律全部）。会话 `admin_session_check` 返回 `cities`，后台页面据此默认筛选。
  - 读：球友、球局、球场三张表只显示负责的城市；统计函数（经过 `stat_cities`）只算负责的城市，给了不负责的城市返回空。其余明细表和汇总视图不按城市隔离。
  - 写：处理类操作按对象的城市检查（球友 = 常用城市、举报 = 举报人（场边内容的举报 = 内容发布城市）、消息 = 发送人、球场、风险提醒 = 那位球友、城市本身），不负责 → 403 `admin_forbidden` detail=city；导出、改规则、管理管理员只有「全部城市」的人能做。
  - 越权请求进审计（#45，迁移 20270119_admin_denied）：403 `admin_forbidden` 时接口层另开事务调 `admin_denied_note`，审计记 `denied`（权限名、接口名、IP）；同一人同一接口同一权限 1 分钟只记一条；记不上不影响返回。
- GET /admin/api/cities → `admin_city_overview()`：每个城市的状态、试运行 / 正式开放时间、区、球场、球友、近 30 天球局、开放时通知我（登记 / 待通知）、检查清单。
- **检查清单** `city_checklist(city)`：区 ≥ 20（试运行前）· 球场 ≥ 10（试运行前）· 时区 / 中心 / 网址 / 默认位置 / 话题（筹备前）· 当地社群链接（正式前）· 试运行满 14 天（正式前）。
- POST /admin/api/cities/:city/status `{status, reason}` → `admin_city_status`（`city.manage`，超级管理员，要理由）：off → prep → beta → on，往前要过对应的检查项（否则 409 `admin_city_not_ready`，detail = 没过的项，逗号分隔），往回不检查；进入试运行记 beta_at，第一次正式开放记 launched_at。
- PATCH /admin/api/cities/:city `{community_url?, hashtag?, center_label?, reason}` → `admin_city_set`（社群链接只能是 https）。
- GET /admin/api/cities/:city/waitlist?reason= → `admin_city_waitlist`（`city.waitlist`，超级管理员，要理由；试运行 / 正式之后才行）→ 还没通知的邮箱（CSV）；POST …/waitlist/done → `admin_city_waitlist_done` 标记已通知（30 天后删除）。
- PATCH /admin/api/admins/:id/cities `{cities, reason}` → `admin_set_cities`（`admin.manage`）。
- 顶部城市筛选：两个以上城市试运行 / 正式后出现；各页面接口带 `?city=`。

---

## 11. 定时任务（schema ⑫，4g）
都是 `job_` 函数，nbq_service 运行，可重复执行，每次运行记 job_runs；装了 pg_cron 时自动登记。
- 每分钟：job_expire_applications（申请失效）· job_start_checks（开打时人数检查、没凑齐 unfilled_end、结束的局标 completed）· job_soon_reminders（开打前 30 分钟）
- 每 5 分钟：job_unfilled_reminders（开打前 2 小时还缺人）· job_monitor（16 项检查与报警，5d，见 §13）
- 每 10 分钟：job_recap_notices（赛后提醒，22:00–08:00 顺延到 8 点，超过 24 小时不发）· job_restore_suspended（暂停到期恢复）
- 每 15 分钟：job_expire_invites（邀约失效）
- 每小时（第 7 分钟）：job_risk_scores（风险分与风险提醒，5a-2）
- 每小时（第 17 分钟）：job_sb_hourly（场边：话题放出 / 沉下去、今日推荐、浏览明细 30 天后删，第七批 S3，见 §14.14）
- 每天 16:25（UTC）：job_watch_cleanup（一月看球：2027-03-31 墨尔本之后删 ao27 的投票，关注 / 我要去保留；方案 §4.5，tests/pg/watch_cleanup.mjs）
- 每天 03:10：job_nightly（汇总最近 3 天 + 注销满 30 天匿名化 + 清理频率计数 31 天、风险信号 90 天、注册 IP 30 天）
- 发送通知与邮件由后端的发送程序做（按 §3.6 的路由规则读 notifications），不在数据库里，见 §12。

## 12. 通知发送程序（server/notify，schema ⑬，4h）

- 常驻进程 `node server/notify/adapters.mjs`，以 `nbq_service` 连接；可开多个，`for update skip locked` 保证每条只发一次。
- **dispatch（每 15 秒）**：读 `pushed_at` 为空、`coalesce(send_after, created_at) ≤ now` 的通知，依次：
  1. 夜间 22:00–08:00 不紧急的 → `send_after` = 墨尔本 8:00、`deferred` = true，下一轮再看（夏令时那夜按墙上 8 点）
  2. 过时的（已读 / 拉黑 / 已取消 / 已开打 / 申请已处理 / 不在局里 / 已满或已加入 / 邀约已结束）→ 不推，记 `none / stale:<原因>`
  3. 同一局的申请 10 分钟内已推过 → 记 `none / merged`，并进还没发出的申请邮件
  4. 8 点到期的顺延提醒：同一人只推一条（`deferred_night`），其余 `merged`
  5. 选设备：正在用（60 秒内有心跳）→ 页面里提醒 `in_app`；出发类且正在用的是电脑 → 另推手机 `go_kind`；都没在用 → 手机 `mobile_first`，没有才电脑 `no_mobile_push`；手机推送失败 → 改推电脑 `mobile_failed`
  6. 只推到电脑或推不到 → 排补发邮件（§3.6 邮件规则）；推不到又不能发邮件 → `none / no_push`
- **推送**：Web Push（VAPID）。2xx → `user_devices.push_ok_at`；404 / 410 → 清空这台设备的推送字段（设置页显示「推送已关闭」）；其他 → 这次算没推到，订阅保留。
- **flushEmail（每分钟）**：发到期的 `email_outbox`，改动 > 结果 > 申请；不发的记 `skip_reason`：`email_bad`（退信 / 投诉）· `pref_off` · `pushed`（期间手机或页面已送达）· `seen` · `stale`（已开打 / 已取消 / 申请都已处理）· `daily_cap`（墨尔本自然日 5 封，第 5 封附说明）。发出的记 `email / unread_5min`（推不到的第一去向记 `email / no_push`）。邮件服务出错 → `failed`。
- **邮件回调**（Resend webhook，先校验签名）：`email.bounced` / `email.complained` → `users.email_status`，那封记 `bounced`，之后不再发。
- 场边互动通知（sb_ball / sb_reply / sb_reply_to）见 §14.8b。
- 测试：`tests/pg/notify.mjs`（假推送 / 假邮件服务）。

---

## 13. 上线后盯什么（schema ⑱，5d；处理办法见 出事处理手册.md）

- **16 项检查** `monitor_checks()`（阈值在 `monitor_thresholds`，改数值只改表）：
  - 系统：定时任务没在跑 · 提醒积压 · 发送程序没在跑 · 推送失败率 · 邮件退信率 · 邮件发送失败 · 验证码输错激增 · 频率限制触发激增 · 页面报错 · 数据库连接数 · 慢查询 · 恢复演练
  - 业务：人齐率骤降 · 新注册骤降 · 举报激增 · 申请失效率
  - 数据量不够时（如推送尝试 < 20 次）不判断，避免夜里误报。
  - **业务类按城市**（R2）：每个正式开放（on）的城市各算一行（球局按球场城市，注册、举报按本人常用城市），`monitor_checks()` 多返回 city / city_name；试运行（beta）的城市不报警。
- **报警**：`job_monitor()` 每 5 分钟；同一项（业务类：同一项同一城市）同时只有一条未恢复的报警，名称带城市（「人齐率骤降 · 悉尼」）；城市退回试运行 / 关闭后它的报警自动关掉；新出现、警告升严重、6 小时仍未恢复、恢复 → 由 `server/ops/monitor.mjs` 发邮件给所有在职 owner。后台「管理员 → 系统状态」看当前状态。
- **页面报错**：三个页面监听 error / unhandledrejection，只报错误信息和出错位置（文件名、行号），同一条只报一次、每页最多 20 条 → POST /api/client-errors（后端按 IP 限流，每分钟 30 条）→ `client_error_log()`，按小时合并计数。
- **送达失败**：发送程序把推送非 2xx（404 / 410 订阅失效除外）和邮件服务出错记进 `delivery_errors`；每轮处理写心跳 `ops_heartbeats`。
- **备份**：Supabase 每日备份 + 时间点恢复（建议开）；每天一份 AES-256-GCM 加密逻辑备份放异地；每月 `server/ops/backup.mjs drill` 演练（导出 → 加密 → 恢复到新库 → 18 张表对数 → `ops_verify()` 自检 → 记 `ops_drills`）。

---

## 14. 场边 24h（schema ㉕，第七批 S2；设计稿 南伴球_场边设计稿_v35.html）

本批只做到数据库和接口；场边错误码在第八批 F1b 并入了 §1 和两端的 API_ERR（tests/static/api_err.mjs 只对照 §1）。

### 14.1 读（#369 PR-A，11-18 加；三个读接口都在 `server/api/handler.mjs`，只加不改，不需要库迁移）
规则仍由库里的行级权限决定（schema ㉕ `sb_post_public` / `sb_post_readable` / `sb_reply_read`），接口只拼查询、分页、整理返回：没登录也能看 24 小时内公开的；屏蔽双方互相看不到；点了不感兴趣的看不到；停用、封禁、注销的人发的看不到；后台隐藏的、本人删除的、还没到公开时间的看不到；自己的（没删的）一直看得到，删了就没了。前台拿不到：后台隐藏原因（`hidden_reason`）、照片识别标签、审核人。

**时效（2026-12-08，`20261208_sb_forever`）**：`POST /api/sideline/posts` 可带 `forever: true`（新版前台恒带）→ 长期公开；不带 → 仍按 `public_hours`（24 小时），老帖与旧版页面的承诺不变。动态流没有时间下限，可选 `topic`、`venue`（uuid，格式不对 422）筛选；翻页用 `before` 游标。本节其余「24 小时」只指 `forever = false` 的帖子。
- **GET /api/sideline/feed**（参数都可选，不传就用默认值，**别传空串**，空串 422：`city`=melb、`topic`、`before`、`limit`=20；不用登录；带令牌则以本人身份，屏蔽 / 不感兴趣才生效）：本城（默认 melb）24 小时内公开的动态，按公开时间倒序。`topic` 可选（话题 id）；`limit` 1–50，默认 20，超过按 50。**游标分页**：返回 `next`（最后一条的游标，没有下一页为 `null`），下一页带 `before=<next>`；游标 = 公开时间（微秒）+ id，同一时间的两条也不丢不重；游标格式不对 → 422 `invalid`。
  - 返回 `{ posts, next, topics, profiles }`。`posts[]`：`id, user_id, city, body, topic_id, floor, venue_id, photo_count, photos, tone, replies_open, publish_at, balls, replies, mine, my_ball`。**`photo_count` 与 `photos` 从第一天就在，加照片不改形状；11-19（#393 P2）起 `photos` 是 `[{idx, w, h, state, url?, t?, b?}]`，见 §14.17**。`topics`：`{id: {id, title, kind}}`（只含这页用到的；已下线的话题查不到，前台用配置里的名字兜底）；`profiles`：`{user_id: {id, member_no, nickname, last_initial, avatar_*, seal_roll, card_theme, level, gone}}`（和 `public_profiles` 一致，不含手机 / 微信 / 性别）。
  - 参数格式不对（city 不是 2–12 位小写字母、topic 不是话题 id 格式、limit 不是数字）→ 422 `invalid`；带了无效令牌 → 401（不悄悄当匿名）。
- **GET /api/sideline/posts/:id**（不用登录）：帖子详情 + 回复。返回 `{ post, replies, topics, profiles }`；`post` 同上再加 `status`（`visible` / `hidden`，只有作者能看到 `hidden` 的）与 `public`（是否还在公开期，作者看过期的自己的帖时为 `false`）。`replies[]`（按时间正序，最多 200）：`id`（数字）、`user_id`、`to_user`、`body`、`created_at`、`mine`、`hidden`；已删除的回复不返回，后台隐藏的只有回复作者本人看得到，被屏蔽的人的回复看不到。**看不到的（过期的别人的 / 被屏蔽 / 不感兴趣 / 隐藏 / 已删 / 停用账号）和不存在的一样返回 404 `not_found`**；id 不是 uuid 也是 404。
- **GET /api/sideline/mine**（参数 `before`、`limit`=30 同上可选；要登录，没登录 401）：我发过的，按公开时间倒序、同样的游标分页（`limit` 默认 30，最大 50）。包含已过 24 小时只剩自己看得到的、被后台隐藏的、还没到公开时间的；已删除的没有。返回 `{ posts, next, topics, profiles }`，`posts[]` 多 `status` 与 `public`。
- 话题列表不另开接口：前台读 `GET /api/sideline/config`（后台发布的最新版配置里的 `topics`）。
- 浏览统计上报（`POST /api/sideline/views`）一期不接；读接口本身不计浏览。

### 14.2 POST /api/sideline/posts · `api_sb_post(p)` → `{id, topic_id, floor, new_topic, publish_at}`
- p：`{body ≤ 60, topic_id | topic_title, venue_id, city, photos: [{key, w, h}] ≤ 3, tone: ''|warm|film|dawn, later, replies_open}`
- 检查顺序：没登录 401 `login_required` → 停用 / 封禁 / 注销 403 `account_<状态>`（待核实、受限可以发；场边不需要先同意球友约定）→ 超过 300 字（后台可调，10–500）、没字也没照片 422 `invalid`（detail = body）→ 含链接 422 `message_link`（和私信同一条规则，被拒记风险信号）→ 照片超过 3 张、不是本人上传的键（`sb/<本人 id>/<8–64 位>.jpg|webp`）、同一张两次 422 `invalid`（photos）→ 色调不对 422 `invalid`（tone）→ 球场不存在或未审核 422 `invalid`（venue）→ 城市没开放 409 `city_closed`
- 城市：带球场用球场的城市，否则 p.city，否则本人常用城市。
- 话题：`topic_id` = 选已有的；`topic_title` = 输入的名字（可以带 #），依次：名字不在 2–12 字 422 `invalid`（topic_title）→ 太宽的词 422 `topic_too_generic` → 相似词、同名（不分大小写）并入已有话题 → 名字里有链接、联系方式、冒充官方 422 `topic_name_not_allowed`（detail = 原因）→ 新建（大家发起；到门槛前不出现在「大家在聊」和搜索里，拿到链接的人能发），每天 3 个 429 `sb_topic_daily_limit`。两个人同时新建同名话题，后到的自动并入。
- 选的话题不存在 404 `not_found`（topic）；已下线、限时话题不在时间内 409 `topic_ended`；合并掉的话题发到合并进的那个；别的城市的话题 422 `invalid`（topic_city）；沉下去的话题有人发就浮上来。
- 编号 No.N：话题行加锁递增，同时发不重复；发布失败不占编号；删掉的编号不回收。
- `later = true`：2 小时后再公开（`sb_settings.later_hours`），之前只有自己看得到。
- 频率：每小时 5 条 429 `sb_post_hourly_limit`、每天 20 条 429 `sb_post_daily_limit`（detail = 要等的秒数）。
- 照片先发后审：发出立刻可见；识别程序（nbq_service）随后调 `sb_photo_scan(post, idx, tags, suspicious)` 写标签，可疑的改成 blurred（打码）送后台审核；人工审过的不再被自动改。

### 14.3 DELETE /api/sideline/posts/:id · `api_sb_delete(id)`
- 只能删自己的；不存在、别人的、已删的 404 `not_found`（post）。删了大家和自己的相册里都没了。
- 带照片的帖子（#393 P6a）：软删成功后接口立刻删 R2 里这条帖子每张图的 3 个对象（原图 / `-t` / `-b`），隐私清单承诺 1 小时内；删图失败不让删帖失败（交给孤儿清理补删，P6b），只认 `sb/<id>/<名>.jpg` 格式的键。响应不变（只加不改，ADR 0013）。

### 14.4 POST /api/sideline/posts/:id/replies `{body 1–60, to}` · `api_sb_reply(post, body, to)` → 回复 id
- 检查：没登录 401 `login_required` → 停用 / 封禁 / 注销 403 `account_<状态>` → 这条现在对我不公开（没公开、过了 24 小时、删了、被隐藏、屏蔽、我点了不感兴趣）404 `not_found`（post，不说明原因）→ 作者关了回复 409 `replies_closed`（作者自己还能回）→ 空 / 超过 60 字 422 `invalid`（body）→ 含链接 422 `message_link` → to 不是作者、也不是这条下面我看得到的回复人，或者是自己 422 `invalid`（to）→ 每分钟 6 条 429 `message_too_fast`
- 回复数（sb_posts.replies）= 没删、没被后台隐藏的回复，由触发器重算。

### 14.5 DELETE /api/sideline/replies/:id · `api_sb_reply_delete(id)` · PATCH /api/sideline/posts/:id `{replies_open}` · `api_sb_replies_open(post, open)`
- 只能删自己的回复；只有作者能开关回复（发出后也能改）。不是自己的 / 不存在 404 `not_found`。

### 14.6 PUT / DELETE /api/sideline/posts/:id/ball · `api_sb_ball(post)` / `api_sb_unball(post)` → 现在的网球数
- 点：要求对我公开（否则 404 `not_found`），停用中 403 `account_suspended`，每分钟 30 次 429 `rate_limited`；重复点、重复取消都不报错。自己的也能点。
- 网球数和 sb_balls 一致，同时点也不会多算少算。

### 14.7 POST /api/sideline/posts/:id/hide `{reason: none|topic|user|far}` · `api_sb_hide(post, reason)`
- 先隐藏（none），选了原因再调一次补上。自己的 422 `invalid`（post）；原因不对 422 `invalid`（reason）；看不到的 404 `not_found`。不通知对方，对方也查不到。

### 14.8 举报 · 浏览 / 分享
- 举报：POST /api/reports，`via = sideline`，`target_type = sb_post | sb_reply`，原因 `harass | photo | fraud | other`（不要求写说明），其余规则同 §8（每天 5 次、重复 409 `report_duplicate`）。只能举报自己现在看得到的（否则 404 `not_found`）、不能举报自己的（422 `invalid`，target）。举报照片：这条没人工审过的照片立刻打码送审。
- 浏览：POST /api/sideline/views `{post_ids ≤ 50, device}` · `api_sb_view(ids, device)`；分享：POST /api/sideline/posts/:id/share `{device}` · `api_sb_share(post, device)`。返回算上的条数。
  - 一个人一天只算一次（日期按这条所在城市）；没登录按设备匿名 id（16–64 位字母数字，存的是哈希），没有或格式不对 422 `invalid`（device）；自己的、对我不公开的不算；超过 50 条 422 `invalid`（posts）。
  - 没登录能调（看和分享不算互动）；同一 IP 刷设备 id 由后端按 IP 限流。

### 14.8b 互动通知（S2b+，10-26 定：是重要的心理满足）
- 写入（数据库，和互动在同一个事务里）：
  - 网球 `sb_ball` → 作者。第一下新建一条（会推）；作者还没看（read_at 为空）时，后面的网球并进这一条：`sb_count` = 上一条网球提醒看过之后点的人数，`actor_id` = 最近点的人，不再推；看过之后再有新网球 → 新的一条。取消网球跟着重算，0 人就把没看的那条拿掉。自己点自己的不提醒。
  - 回复 `sb_reply` → 作者；回复某人 `sb_reply_to` → 被回复的人（回复的是作者时只给作者一条）。自己回自己的不提醒。同一条发布 10 分钟内的并进同一条（`sb_count` = 不同的人数，`sb_reply_id` = 最近一条），不再推；超过 10 分钟新的一条。
  - 通知带 `sb_post_id`（发布真删时一起删）、`sb_reply_id`、`sb_count`；前台按 id 打开那条发布。
  - 俱乐部活动更正被采纳 `social_fixed` → 提交人（迁移 20270216）：带 `social_no`（活动编号），前台点开去那一场；off_social / off_social_thanks 熄灭时不发。
- 发送（§12，server/notify）：不紧急（夜里顺延到 8 点）；不发邮件；推送前 `sb_notif_stale(id)` 判过时（发布 / 回复被删或被后台隐藏 → `none / stale:removed`），屏蔽了也不推。
- 文字：网球「Leo 给你点了赞」/「Nia 和另外 2 人给你点了赞」，正文引用发布前 24 字（只有照片时「你的照片」）；回复「Leo 回复了你」/「Mia 等 2 人回复了你」，正文是回复内容（前 40 字）。

### 14.9 错误码（场边新增）

第八批 F1b 起已并入 §1 和两端的 API_ERR（下表留作出处）。

| 错误码 | HTTP | 给用户看的话 | 谁判断 |
|---|---|---|---|
| topic_too_generic | 422 | 话题过于宽泛，请写得更具体 | 数据库 sb_topic_resolve（sb_generic_words） |
| topic_name_not_allowed | 422 | 话题名里不能有链接、联系方式或「官方」等字样 | 数据库 nbq_nickname_problem |
| topic_ended | 409 | 这个话题已经结束了 | 数据库 api_sb_post |
| sb_post_hourly_limit | 429 | 发得有点多，过一会儿再发吧 | 数据库 nbq_rate |
| sb_post_daily_limit | 429 | 今日发帖已达 20 条上限 | 数据库 nbq_rate |
| sb_topic_daily_limit | 429 | 今日发起话题已达 3 个上限 | 数据库 nbq_rate |
| replies_closed | 409 | 作者关闭了回复 | 数据库 api_sb_reply |

### 14.10 被拒的操作记风险信号（S2c，沿用 §0.5）
- 后端收到下面的错误码后，另开事务以 nbq_service 调 `risk_log_rejected(user_id, 错误码, 相关对象)`：
  - 发布 / 回复 `message_link` → link_attempt（相关对象：回复填发布 id，发布不填）。
  - 话题名 `topic_name_not_allowed` 且 detail = `link` 时，按 `message_link` 记（相关对象 `topic`）；detail 是联系方式、冒充官方等其他原因的不记。
  - 场边频率上限 `sb_post_hourly_limit` / `sb_post_daily_limit` / `sb_topic_daily_limit` / `message_too_fast`（回复）/ `rate_limited`（网球）→ rate_hit。
  - 其他拒绝（`invalid`、`not_found`、`topic_too_generic`、`topic_ended`、`replies_closed`、`account_*`）不记。
- 规则沿用已有的两条：7 天内 3 次发链接 →「反复尝试发链接」，1 天内 5 次触发频率限制 →「反复触发频率限制」；只提示运营，不自动处罚。

### 14.11 没登录一律不能写（S2c）
- 发布、删除、回复、删回复、开关回复、点 / 取消网球、不感兴趣、下载我的数据：没登录、或登录的账号已不存在 → 401 `login_required`（数据库 nbq_me 判断），不说别的原因，什么都不写。举报是直接写表：后端先回 401，数据库的行级权限也不让写。
- 只有浏览、分享计数没登录也能调（按设备，§14.8）。
- 场边的表前台一律不能直接改（只能调上面的函数）；场边函数 PUBLIC / anon 都不能调，只能由后端以 nbq_user 调。

### 14.12 下载我的数据（S2c，§8 `api_export_me` 加 `sideline` 一栏）
- `posts`：自己的发布（含后台隐藏的、过了 24 小时只在相册里的；删了的不含）：时间、公开时间、城市、文字、话题名、编号、球场、色调、是否开回复、照片键、网球 / 回复 / 浏览 / 分享数。
- `replies`（回复谁、内容、时间）、`balls_given`、`not_interested`（原因）、`topics_started`、`viewed_count`。
- 不含：后台隐藏原因、照片识别标签和审核结果（和前台一样拿不到）；别人对我的不感兴趣、别人的回复内容。

### 14.13 同时操作（S2c，tests/pg/sb_race.mjs）
- 每个场景「A 先 / B 先 / 自由并发 25 次」：同一话题同时发编号不重、不跳号（其中一笔失败回滚不占号）；同时新建同名话题只建一个；网球数（两人同时点、同一人点和取消、双击、点的同时作者删除）和网球提醒人数始终和实际一致；回复数（同时回复、回复和删回复、回复的同时作者关回复）和实际一致；同一人同时浏览只算一次。
- S2c 修了一处：同时回复时回复数会少算 1（触发器先锁作者行再数）。

### 14.14 定时任务（S3，`job_sb_hourly`，每小时第 17 分钟，tests/pg/sb_jobs.mjs）
- 放出：大家发起的话题，最近 `release_days`（7）天有 `release_people`（3）个不同的人发过（没隐藏、没删除）→ `released_at`；后台提前放出的不改。
- 沉下去：放出后 `sink_days`（30）天没人发（没帖子按放出时间算）→ `sunk_at`；有人再发时 `api_sb_post` 清掉。常驻 / 限时不沉。
- 今日推荐 `sb_today(city, day)`：每座开放（beta / on）的城市按当地日期一条。顺序：特别安排（按日期、话题已上线且在时间内）→ 周历（`alt_topic_id` 隔周轮换：ISO 周数单数用它；`auto_hot` = 前 7 天不同发帖人最多的已放出、没沉、没并入的大家发起话题，同城）→ 兜底（排序第一个、周历里没有的常驻话题）。当天已选的「本周最热」不再换；其余跟着排期变。「雨停了」要天气数据，还没接。
- 前台读 `sb_today_topic(city)` → `{day, topic_id, source}`（没登录也能读；任务还没写今天这条时当场算；没开放的城市返回 null）。
- 浏览去重明细 `sb_views` 30 天后删；总数在 `sb_posts.views / shares`。
- 「2 小时后再公开」「24 小时收进相册」按 `publish_at` 实时判断，任务不改发布。
- 监控「定时任务没在跑」加上 sb_hourly（2.5 小时没成功算异常）。

### 14.15 配置下发（S4，tests/pg/sb_config.mjs）
- 配置 = 一份 JSON，9 块：`topics`（常驻 / 限时；大家发起的不在里面）· `alias` · `generic` · `settings` · `hints` · `slots` · `starters` · `week` · `specials`。正式的配置表是唯一口径，版本里存的是它的导出（`sb_config_export()`）；建库时存第 1 版（= 设计稿 v35）。
- 前台：GET /api/sideline/config?v=<手上的版本> → `sb_config(v)`（没登录也能读）→ 版本没变 `{version, same: true}`；否则 `{version, published_at, config}`，只含上线的话题、上线的特别安排，不含周历 / 特别安排的说明。
- 后台（`sideline.config`：超级管理员、运营；只负责部分城市的不能改；只读能看）。所有写操作带 `base` = 页面上看到的版本号，别人这期间发布过 → 409 `admin_config_stale`（detail = 最新版本号）：
  - GET /admin/api/sideline/config → `admin_sb_config_draft()` → `{version, published_at, config, changed[], updated_by, updated_at}`（草稿只有一份，大家共用；没有草稿 = 最新版本）
  - PUT /admin/api/sideline/config/:part `{value, base}` → `admin_sb_config_set(part, value, base)`：替换草稿的一块，保存时就整份检查（错了 422 `invalid`，detail = `config:<块>[:<项>]`，草稿不变）；改回和正式一样就没有草稿。
  - DELETE /admin/api/sideline/config `{base}` → `admin_sb_config_discard(base)`
  - POST /admin/api/sideline/config/publish `{note 1–60, base}` → `admin_sb_config_publish` → 新版本号；写进正式表、清草稿、马上刷新今日推荐。没改动 422 `invalid unchanged`。
  - POST /admin/api/sideline/config/rollback `{version, base, note?}` → `admin_sb_config_rollback` → 新版本号（记 from_version，说明默认「退回到 vN」）；没发布的草稿一起清掉。
  - GET /admin/api/sideline/versions → `admin_sb_config_versions(limit)` → 每版 `{version, note, published_by, published_at, from_version, changed[]}`
  - POST /admin/api/sideline/topics/:id/release → `admin_sb_topic_release(id)`（提前放出，不走版本；只负责部分城市的只能放自己城市的）
- 后台审核（待审核页「场边」；A1）：后台对场边表只读，写操作一律走函数。
  - POST /admin/api/sideline/posts/:id/hide `{hide, reason}` → `admin_sb_post_hide(post, hide, reason)`（`message.hide`，要理由；只负责部分城市的只能管自己城市）：hide = true → 别人看不到、作者仍在相册看到，`hidden_reason` 作者能看到；hide = false → 恢复。不存在或作者已删 404 `not_found`。
  - POST /admin/api/sideline/replies/:id/hide `{hide, reason}` → `admin_sb_reply_hide`（同上；回复数自动重算）。
  - GET /admin/api/sideline/photos（`report.handle`）→ `{items:[{post, idx, why, body, at, author_no, author}]}`：`review = blurred` 且帖子未删的照片（最多 100，新的在前）；限城市的管理员只看自己城市的；不返回存储键。
  - GET /admin/api/sideline/photos/file?post=&idx=（`report.handle`，要带 X-NBQ-Admin）→ 这张待审照片的缩略档（-t）JPEG；不是待审 / 不存在 / 不在负责城市 404；没绑桶 503 `photos_unavailable`。
  - POST /admin/api/sideline/photos/review `{post, idx, action: keep|remove}` → `admin_sb_photo_review`（`report.handle`）：只处理 `review = blurred`（自动识别可疑 / 被举报「不当照片」）的；keep → ok，remove → removed（别人看不到）；记审核人和时间，之后不再被自动改；不是待审核状态 409 `state_changed`；限城市的管理员处理别的城市 404。**remove 成功后立刻删 R2 里这张的三个档（原图 / -t / -b）**，回 `{ok:true, files_deleted}`；删文件失败（或没绑桶）不让审核失败，`files_deleted:false`，漏网的由孤儿清理（P6b）补删。keep 回 `{ok:true}`。
  - 举报本身的状态仍用 `admin_report_handle`；操作日志 target = `sbpost:<id>` / `sbreply:<id>` / `sbphoto:<id>:<idx>`。
- 话题规则：配置里没列出的常驻 / 限时 → 下线（话题不删，旧帖子还挂着）；大家发起的列进来写成常驻 = 转为常驻（不能改成限时）；下线的话题还被时段 / 周历用着 → `config:slots:topic` / `config:week:topic`。
- 每次成功的操作记 admin_audit_log（action = sideline.config，target = draft:<块> / discard / publish / rollback:<版本> / 话题 id；发布记说明和改了哪几块）。
- 「雨停了」暂不做（10-27）：话题和特别安排都在，不上线。

### 14.16 上传 PUT /api/sideline/photos/:name 或 /:uid/:name（名带 -f|t|b 后缀）（#393 P1，ADR 0015；库迁移 20261124_sb_photo_upload）
- 请求体 = JPEG 原始字节（不信 Content-Type）。`f` 原图（长边 ≤1600、≤1.5 MB）→ 键 `sb/<本人 id>/<名>.jpg`；`t` 缩略（≤960、≤250 KB）→ `<名>-t.jpg`；`b` 极小图（≤48、≤4 KB）→ `<名>-b.jpg`。`<名>` = 16–24 位 `[A-Za-z0-9_-]`，**不能以 `-t` / `-b` 结尾**（会和另一张图的缩略 / 极小图撞键，404）。路径带 `<用户 id>` 段时必须等于登录人，否则 403 forbidden；不带则取登录人。
- 顺序：没登录 401 → 没配桶 503 photos_unavailable → 开关 photos_paused 503 → Content-Length 超限 413 → `api_sb_photo_gate`（账号状态同 nbq_sb_gate：停用 / 封禁 / 注销 403 account_*；频率规则 sb_photo_hour 30 / sb_photo_day 100，**只数 `f`**，超了 429 photo_hourly_limit / photo_daily_limit + Retry-After）→ 流式读体、到上限即断 413 → 校验。
- 校验：魔数 FFD8FF 且正好以 FFD9 结尾、中间不能有第二张图（拼接 / polyglot → 422 photo_bad_format）；读 SOF 得宽高，像素 ≤ 4 MP、长边不超变体上限（413 photo_too_big）；含 APP1（EXIF / XMP）或 APP13 Photoshop 资源（IPTC）→ 422 photo_exif。
- 写入：不覆盖（R2 `onlyIf etagDoesNotMatch *`）。同键已有且字节相同 = 200（重试幂等）；不同 = 409 photo_conflict。返回 `{key, size, w, h}`。
- 开关：`GET /api/switches` 多返回 `photos_paused`（默认 false）；后台「运行时开关」可切（owner + 理由）。前台读到 true 隐藏相机入口（P4）。

### 14.17 读图 GET /api/sideline/photo/<用户 id>/<名>?v=full|t|b&e=<过期秒>&s=<签名>[&p=1]，与读接口的 photos（#393 P2，ADR 0015；无库结构改动）
- **photos 形状**（feed / 我的 / 详情都带，只加不改）：`[{ idx, w, h, state, url?, t?, b? }]`。`state`：`ok` 给 `url`（原图）/ `t`（缩略）/ `b`（极小图）三个签名地址；`blurred`（打码）只给 `b`；`removed`（行级权限只让作者读到）一个地址都不给，只剩 `state` / 宽高。缺省 = 不可见。没配密钥 `NBQ_PHOTO_KEY` 时只剩 `state` / 宽高，不发任何地址。没有图的帖子（`photo_count` = 0）`photos` 是 `[]`，也不多查库。
- **签名**：HMAC-SHA256(`NBQ_PHOTO_KEY`, `<uid>/<名>|<变体>|<过期>|<p>`)，base64url（43 位）。过期 = 当前 15 分钟时段的结尾再加一个时段 → 剩余有效期 15–30 分钟；同一时段所有人拿到同一个地址，边缘缓存才命中。`p=1` = 仅作者可见的帖子（`public` = false：过 24 小时 / 被后台隐藏），签名也覆盖它，响应用 `private` 缓存。前台缓存只存地址和过期时间，过期后等重读列表，不拿过期地址渲染。
- **GET 读图**（不用登录、不查库）：格式不对 / 名字以 -t·-b 结尾 / uid 不是 uuid / `p` 不是 1 → 404；没配桶或密钥 → 503 `photos_unavailable`；签名不对或过期时间离现在超过 1 小时 → 403 `photo_forbidden`；过期超过 60 秒时钟偏差 → 410 `photo_expired`；对象不存在 → 404。成功 200：`Content-Type: image/jpeg`（强制）、`X-Content-Type-Options: nosniff`、`Content-Disposition: inline`、`Cache-Control: public|private, max-age=<剩余有效期>`。Service Worker 不缓存图片。
- **下架**：`removed` 不再发地址；已发出的地址最多再活 30 分钟。同步删 R2 对象随 P6 的后台审核接线做（本 PR 不动后台）。

## 登录交接（11-14）：Safari 登录 → 添加到主屏幕 → 桌面图标不用再登录
iPhone 的 Safari 和桌面图标不共用存储。登录后的页面要一个一次性交接码，写进安装配置的启动网址；桌面图标第一次打开时拿码换登录。接口层自己签发令牌（ES256，密钥 `NBQ_SESSION_KEY`，iss = `https://nanbanqiu.app/session`，sub 仍是 Supabase 的 auth id），和 Supabase 的令牌并行，接口两种都认。没配密钥 = 整套不启用（404 `handoff_unavailable`）。
- `POST /api/session/handoff`（要登录）→ `{code, expires_at}`。码 43 位随机、24 小时有效、只能用一次、库里只存 sha256；每人每天 5 个（429 `rate_limited`）；封禁 / 注销中 403。
- `POST /api/session/redeem {code}`（不用登录）→ `{access_token, refresh_token, expires_in, user:{id, phone}}`；码不对 / 用过 / 过期 / 账号被封一律 401 `handoff_invalid`，不说明原因。
- `POST /api/session/refresh {refresh_token}` → 新令牌（凭证不变）；凭证不在 / 账号被封 401 `session_revoked`（同时删掉这份登录）。
- `POST /api/session/logout {refresh_token}` → 作废凭证，并把这个人还没用掉的码一并作废；总是 200。
- `POST /api/session/handoff/check {code}`（要登录）→ `{ok}`：这个码是不是我的、没用过、还剩 1 小时以上；只读。Safari 每次打开页面核对一次本机缓存的码（#299）。
- `POST /api/session/handoff/revoke`（要登录）→ `{ok, revoked}`：作废自己还没用掉的码（Supabase 登录的页面退出前调）；没启用也是 200。
- 期限与限次：交接出来的登录从交接那一刻起最多 90 天（到期 401 `session_revoked`，重新登录一次）；换码同一 IP 每小时 30 次（429 `rate_limited`）。
- `GET /api/manifest?h=<码>` → 站点的 manifest，只是 `start_url` 多一个 `h`；不查库，码格式不对 404。
- 测试：`pg/api_handoff`（安全性质）· `unit/sb_auth`（前台登录模块）· `frontend/handoff`（什么时候要码 / 换码）。真机才能确认的：iPhone 是否把带码的启动网址记进桌面图标。

## 地图图层 · 网球墙（ADR 0033，`pg/map_api`；规则全在 `api_map_*` / `admin_map_*`）

- 图层 `:layer` 是 `^[a-z][a-z0-9_]{1,23}$`（现在有 `wall`、`court`）；点的编号 `:no` 是数字。远程熄灭：`off_map`（读写都停，403 `map_off`）、`off_map_write`（只停写）。
- `GET /api/map/:layer`（没登录也能看）→ `{layer:{key, title, city, topic_id, kinds, attrs, photo_max, dup_m, active}, places:[{id, no, kind, name, suburb, lat, lng, attrs, status, mine, created_at, reject_reason, feels, last:{body, at}|null, cover:{post_id, photo:{idx,w,h,state,url?,t?,b?}}|null}]}`：只有已验证的点 + 自己提交还在审核的（`mine`）。照片可选，没封面时 `cover = null`。
- `GET /api/map/:layer/:no?before=&limit=`（没登录也能看）→ `{place, posts, next, topics, profiles}`（`posts` 同场边帖子的形状）；已合并的点 → `{moved_to: no}`；下线、不存在、别人的待审核 / 被驳回 → 404。自己提交的待审核、被驳回的点自己看得到（含 `reject_reason`），自己那条还在审核的感受也在 `posts` 里。
- `POST /api/map/:layer/nearby {lat, lng}`（登录）→ `{places:[…, m]}`：`dup_m` 米内已验证的点 + 自己在审核的点，近的在前，最多 10 个。
- `POST /api/map/:layer {kind, name?, lat, lng, attrs?, body 1–60, photos?: [{key, w, h}] ≤ photo_max}`（登录 · 幂等，`Idempotency-Key`）→ `{id, no, status:'pending', suburb, post_id}`：新点先待审核，第一条感受 = 场边帖（话题 = 图层的 `topic_id`，长期），审核前只作者看得到。注册不到 24 小时 403 `map_new_account`；不在城市服务范围 422 `map_out_of_city`；类型 / 名字 / attrs / 照片 / 坐标不对 422 `invalid`；链接 422 `message_link`；图层停收 409 `map_closed`。限频：每天 10 个（`map_place_limit`，墨尔本自然日 0 点清零，detail = 到次日 0 点的秒数），不算场边发帖次数。
- `POST /api/map/place/:no/feel {body 1–60, photos?}`（登录 · 幂等）→ `{id, no}`：只能写已验证的点（否则 404），直接公开；同一个人同一个点 30 天一条（409 `map_feel_once`）；每天 10 条（`map_feel_limit`，墨尔本自然日 0 点清零），不算场边发帖次数。点还没封面、这条带图 → 成为封面。
- 后台 `GET /admin/api/map/review?layer=&status=`、`POST /admin/api/map/review {id, action: verify|merge|reject|hide|unmerge|edit, name?, kind?, into?, reason?: dup|place|unplayable|private|photo|other, attrs?}`（`attrs` 只在通过时生效：键 → 文字，取值按图层检查；迁移 `20270106_map_import`）、`GET /admin/api/map/photo?post=&idx=`（权限 `map.review`）。通过 / 合并：放出 `map_pending` 的感受、提交人收到 `map_ok`；驳回：感受改 `map_rejected`（仍只作者可见）、提交人收到 `map_no`；下线：地图上不再出现。已上线 / 已下线的点也能合并（`20270111_map_admin_merge`，后台待审核页最下面「地图已上线的地点」）：感受和封面搬到目标、以前并进它的点改指目标、来源编号留在被合并的点上（收集器不再导入），不发通知；已下线的点 `verify` = 重新上线。非待审核列表新的在前。`unmerge`（`20270130_map_admin_unmerge_edit`）：已合并 → 已上线、不再指向目标，合并时记下的感受（`map_place_posts.moved_from`）搬回、封面跟着照片走，来源编号不动，不发通知；`edit`：已上线 / 已下线的点改 `name`（≤ 60）/ `kind` / `attrs`（检查同通过），状态不动。列表多给 `into`（合并目标）、`moved`（撤销时能搬回几条感受）。
- 图层（`map_layers`）：`wall` 墨尔本网球墙（attrs 恒为空）、`court` 墨尔本公共网球场（迁移 `20261230_map_court`）。`court` 的 `attrs` 全部可不填：`fee` free|paid、`book` walkin|book、`light` yes|no、`courts` 1–20（字符串）、`surface` hard|syn|clay；不在取值表里的值 400 `invalid`（触发器 `map_places_attrs_chk` 按 `map_layers.attrs` 的 `o` / `n` 检查）。后台审核列表每项带 `attrs`；自动收集导入的点另带 `src`（`source` osm、`refs` 编号、`tier` A|B、`reasons`），没有提交人（迁移 `20270106_map_import`，导入函数 `map_import` 只由迁移调用）。对外链接 `/melbourne/courts`、`/c/<编号>`。点的名字 `name` 可空、1–60 字（迁移 `20261231_map_name_60`，两层一样；超过 400 `invalid`）。

## 球场 social 活动 · 数据库函数（ADR 0034，`pg/venue_social`；规则全在 `api_social_*` / `api_venue_*` / `admin_social_*`）

- S1（迁移 `20261229_venue_social`、`20261230_venue_suggestions_v2`、`20261231_venue_social_api`）是数据库函数；S2 加 HTTP 路由（下面四条 + 后台两条，接口层用例在 `pg/venue_social_http`）；前台提示文案随 S3 搬进 §1。远程熄灭只管前台四条接口：`off_social`（读写都停，403 `social_off`）、`off_social_write`（只停写）；后台审核、核对接口不受这两个开关控制。
- `GET /api/social?city=&date=&days=&lat=&lng=&km=&all=1&access=drop_in,weekly_signup&audience=`（没登录也能看）→ `api_social_list` 的结果；数字参数不是数字、`all` 不是 1 / 0 / true / false → 422 `invalid`，范围由数据库判。
- `GET /api/social/:no`（没登录也能看）→ `api_social_get`；草稿 / 已结束 / 不存在 404。
- `GET /api/venues/:id/social`（没登录也能看）→ `api_venue_social`；球场不存在 404。
- `POST /api/venues/suggest {venue_id, target?, op?, session_no?, changes?, evidence?}`（登录 · 幂等，`Idempotency-Key`）→ `{id, status:'pending'}`；别的字段不传给数据库。
- 后台（权限 `venue.review`，待审核页「俱乐部活动信息待审核」）：`GET /admin/api/social/queue?status=&venue=&limit=1–200` → `{items}`（`admin_social_queue`；先列球友 / 机器 / 后台的，再列批量导入的，各按提交先后，迁移 `20270219_social_queue_order`）；`POST /admin/api/social/review {id, action: apply|reject|duplicate|revert, reason?, force?, changes?, verified?}` → `admin_social_review` 的结果；版本冲突 409 `venue_stale`（页面确认后带 `force` 再提交）。导入的球场档案可在页面上「这一页导入的全部通过」（逐条调同一接口）。
- `POST /admin/api/social/reject_run {run}` → `{rejected}`（`admin_social_reject_run`，权限 `venue.review`，迁移 `20270192_venue_social_stop`）：把某次抓取运行（待审提醒的 `evidence.run`）的待审机器提醒整批驳回；`run` 格式不对 422。开关 `off_social_watch` 打开时抓取排期为空（停抓，不影响前台接口）。
- `GET /admin/api/social/health` 另带 `channels {auto, club, manual, none, none_nos}`（`admin_social_channels`，迁移 `20270193_venue_social_channels`）：上线场次各靠什么保鲜。有未结束活动的球场，改官网 / social 页会自动登记为来源。
- 俱乐部资料建议（迁移 `20270194_venue_social_club`）：抓取作业把俱乐部官网上的座机、公共邮箱（职务地址）、社交链接交给 `svc_social_club_report`，和库里不同才进待审队列；开关 `off_social_club` 停。没有单独的心跳（和场次抓取是同一次运行）。
- `GET /admin/api/social/health` 另带 `info_due {total, items[{venue_id, name, fields[{grp, value, checked_at}]}]}`；`POST /admin/api/social/info_check {venue_id, grp: website|phone|email|social}` 记今天核对过（迁移 `20270195_venue_social_info_due`，权限 `venue.review`；超过 180 天再列）。
- 后台「俱乐部活动待核对」：`GET /admin/api/social/sessions?status=draft|active|paused|seasonal_off|ended&limit=1–200` → `{total, items}`（`admin_social_sessions`，带球场、时间规则、来源、把握、备注；权限 `venue.review`）；`POST /admin/api/social/verify {no, status, next?: YYYY-MM-DD, rev?, force?, seen?, read?}` → `{no, status, rev}`（带 `rev` 且和库里不一样 → 409 `venue_stale`，页面确认后带 `force`，#1621）（`admin_social_verify`）：上线要知道怎么参加、有写了开始时间的规则、有能回头查的来源（俱乐部 / 市政自己的网页，或电话 / 邮件 / 实地；第三方汇总站和总会首页不算），否则 422 `invalid`（迁移 `20270171_venue_social_gate`）；Tennis Australia / ClubSpark 网址默认也拦，只有带 `seen: true`（核对人声明打开过原页，后台弹确认框）才放行并记操作记录 `social_seen_source`（迁移 `20270217_social_source_no_ta`）；`read: true` = 程序读过原页（记 `social_read_source`，不算人工核对，迁移 `20270218_social_program_read`）；`POST /admin/api/social/source {no, kind, url?}` → `admin_social_source` 补来源；`geo_source=suburb_centroid` 的球场对外不给坐标和距离；下次核对默认 90 天后。
- 保鲜与维护（迁移 `20270151_venue_social_pipeline`，ADR 0036）：`GET /admin/api/social/sessions?status=due` 列 14 天内该复核的；`POST /admin/api/social/date {no, date, change: cancel|moved|extra|remove, start?, end?, note?}` → `admin_social_date`（今天起 180 天内）；`POST /admin/api/social/venue {venue_id, changes}` → `admin_social_venue_set`（走审核队列、可撤回）；`GET /admin/api/social/health` → `admin_social_health` 质量指标（`20270181` 起另带 `verified_45d`、`fixes{total,applied,rejected,median_hours}`）。公开列表超过 120 天没核对的活动不列；`/api/social/:no` 仍能打开。`POST /admin/api/social/session {no, rev, changes, verified?}` → `admin_social_session_set`（迁移 `20270190`）：直接改场次（草稿和上线；不含来源、状态），记成后台来源的修改当场通过、可撤回；版本对不上 409 `venue_stale`。
- 发布闸门（迁移 `20270171_venue_social_gate`）：上线要有可回查的官方来源和开始时间（`invalid` `source` / `start`）；不给下次核对日时按编号错开在 75–105 天。`POST /admin/api/social/source {no, kind, url?}` 补来源。
- 程序读到一致（迁移 `20270225_social_session_reads`）：`GET /admin/api/social/read_matches` → `[{no, rev, title, venue, when, url, line, read_at}]`（`admin_social_read_matches`：14 天内程序读原页、星期和开始时间都吻合、读后没改过的草稿）；`POST /admin/api/social/verify_batch {nos: [1–100 个编号]}` → `{applied, skipped}`（`admin_social_verify_batch`：逐条再核证据，过了才按「程序读过原页」上线，闸门 / 版本不过的跳过）。权限 `venue.review`；参数不对 422。
- 读（没登录也能看）：`api_social_list({city?, date?, days? 1–14, lat?, lng?, km? 1–60, all?, access?, audience?})` → `{city, from, days, items:[{no, title, kind, access, visitors, audience, fee_*, fresh, date, start, end, change, venue, km}]}`：只列上线的活动，默认只列外人能去的（`visitors` = yes / trial），按日期、开始时间、距离排；三个读接口里的 `venue` = `{id, name, short_name, suburb, lat, lng, surfaces, courts, lights}`（后三项迁移 `20270141_venue_social_brief_court`；`courts` 没填 = null，`lights:false` = 不知道，不等于没灯）；`api_social_get(no)` → `{session, venue_social}`（上线 / 暂停 / 季节停的能打开，草稿和已结束 = 404）；`api_venue_social(venue_id)` → 球场档案 + 对外的活动。
- 写（登录）：`api_venue_suggest({venue_id, target: venue|session, op, session_no?, changes?, evidence?})` → `{id, status:'pending'}`：一律进 `venue_suggestions` 待审核。注册不到 24 小时 403 `venue_new_account`；字段不在名单 / 类型不对 / 网址不是 https / 手机号 → 422 `invalid`；文字带链接 422 `message_link`。限频：每天 5 条、同一球场或活动 30 天 3 条（`venue_suggest_limit`），报「信息不对 / 不办了」每天 10 次（`venue_flag_limit`）。
- 后台（权限 `venue.review`）：`admin_social_queue(status, venue?, limit)`、`admin_social_venue(venue_id)`（只读管理员也能看）；`admin_social_review(id, apply|reject|duplicate|revert, {changes?, force?, reason?, verified?})`（迁移 `20270161_venue_social_corrections`：flag 带 changes 通过即写入、可撤回；verified = 记今天核对、90 天后再看；备注上限 300 字，含手机号 / 邮箱 422 `invalid` detail `note_contact`；依据类型多 `club_confirmed`）：提交时的版本和现在不一样 409 `venue_stale`（detail = 现在的版本，确认后带 `force`）；`admin_social_verify(no, status, next?)`：上线必须知道怎么参加、有时间规则；五参 `admin_social_verify(no, status, next, rev, force)`（迁移 20270182，旧三参下一版删）：版本不对 409 `venue_stale`，其余同三参。
- 导入（只给服务角色）：`svc_social_import({venue_id, venue?, sources?, sessions?})`：球场字段只补空的；活动没有就建草稿、还是草稿就更新、已上线的改成一条 import 待审核修改；可重复跑。

| 错误码 | HTTP | 给用户看的话 | 出处 |
|---|---|---|---|
| social_off | 403 | 俱乐部活动暂时关闭了 | 数据库 social_gate（off_social / off_social_write；ADR 0034） |
| venue_new_account | 403 | 新注册的账号要过一天才能提交补充 | 数据库 api_venue_suggest |
| venue_suggest_limit | 429 | 今天提交得有点多，明天再来吧 | 数据库 nbq_rate（每天 5 条、同一项 30 天 3 条） |
| venue_flag_limit | 429 | 今天报得有点多，明天再来吧 | 数据库 nbq_rate（每天 10 次） |
| venue_stale | 409 | 这条信息刚被改过，请刷新后再看 | 数据库 admin_social_review（后台） |

## 一月看球内容（#1006，ADR 0028，`pg/watch_content` · `pg/admin_watch_content`）
- `GET /api/watch/content?v=<手上的版本>`（不用登录）→ `{version, published_at, doc}`；版本没变 `{version, same: true}`；还没发布过 `{version: 0}`。
- 后台（`watch.publish`：超级管理员、运营；只负责部分城市的不能改）。写操作带 `base` = 页面上看到的版本号，别人刚发布过 → 409 `admin_config_stale`。
  - `GET /admin/api/watch/content` → `{draft:{version, published_at, doc, has_draft, updated_at, updated_by}, problems[], changes, versions[]}`；`changes` = 有草稿时和线上最新版的差别 `{lines[], need:[{id, moved}]}`（没草稿 null）
  - `POST /admin/api/watch/content/save {doc, base}` → `{draft, problems[], changes}`：整份存草稿，不完整也能存；含 NUL 字符 422。
  - `POST /admin/api/watch/content/publish {note 1–60, base, fix?[]}` → `{version}`；内容校验不过 422 `invalid` + `problems[]`。已发布比赛的场次 / 时间 / 球场 / 顺序 / 对阵改了，要么该场状态是 `moved` 且有 `was`，要么 `fix` 里带这场的 id（录错），否则同样 422。
  - `POST /admin/api/watch/content/rollback {version, base, note?}` → `{version}`；旧版过不了现在的校验同样 422。

## 一月看球 · 关注 / 我要去 / 投票（#1006 #12，ADR 0028，`pg/watch_state`）
- 都写「目标状态」不是切换，重试安全；开关 `off_ao` 开着 → 403 `watch_off`（服务端拦，前台开关只管藏界面）。事件固定 `ao27`。
- `GET /api/watch/summary`（登录可选）→ `{event, going{场次:人数}, fans{球员:关注数}, votes{投票:{选项:票数}}, hot[], me}`；`me` 登录后才有：`{follows[], attends[], votes{投票:选项}}`；`hot` 在 #13 发帖读帖落地前恒为空。
- `PUT /api/watch/follow {player, on}` → `{player, on, fans}`；球员键不在最新已发布配置 422 `watch_bad_key`。
- `PUT /api/watch/attend {session, on}` → `{session, on, going}`；场次已结束（墨尔本：日场 18:00、夜场次日 02:00）422 `watch_session_past`。
- `PUT /api/watch/vote {poll, choice}` → `{poll, choice}`；可改票；选项越界 422 `invalid`；配置里该投票有 `closes` 且已过 422 `watch_poll_closed`。
- 限频：关注 / 我要去每分钟 30 次（`watch_follow_limit`），投票每分钟 10 次（`watch_vote_limit`）。

## 一月看球 · 发帖与读帖（#1006 #13，ADR 0028，`pg/watch_posts`）
- 看球帖 = `sb_posts`（`scene='ao27'`、`forever`、城市 `melb`、无话题）+ `watch_post` 扩展行；**场边的 feed / mine 一律过滤 `scene is null`**（统计函数见后续 PR）。回复、删除、举报、屏蔽复用场边接口。
- `POST /api/watch/posts {text 1–60, player?, session?}`（登录 · 幂等，`Idempotency-Key`）→ `{id, publish_at, player, session}`；可带 `meet:{at, place, capacity}` 发起约看（见下一条）；链接 422 `message_link`；转票词 422 `watch_ticket_trade`；球员 / 场次键不在配置里 422 `watch_bad_key`；`off_ao` 或 `off_ao_social` 开着 403 `watch_off`。限频：每小时 5 条、每天 20 条（`watch_post_limit`）。
- 发起约看 = 同一接口带 `meet:{at:'HH:MM', place, capacity: 2|4|6|null}` 且必须带没结束的 `session`；时间 / 地点只认内容里的 `meetTimes[d|n]` / `places[].label`，没配时用固定值（日场 09:45 / 10:45 / 11:15，夜场 17:00 / 17:45 / 18:30；Garden Square 入口 / Birrarung Marr 入口 / Grand Slam Oval），否则 422 `invalid`；场次已结束 409 `watch_meet_closed`；`off_ao_meet` 开着 403。同事务建组线程、发起人入组、补「我要去」。限频每天 3 次（`watch_meet_limit`）。
- 账号转注销 / 封禁（`pg/watch_posts`）：自己发起的约看取消（组里发提示）、退出所有组释放名额。组聊天在场次过去 90 天后由 `job_watch_chat_cleanup` 删除。
- `GET /api/watch/posts?session=&player=&kind=player|session&cursor=&limit=`（登录可选）→ `{posts[{…场边帖字段, player_key, session_key}], next, topics, profiles}`；游标分页，默认 20、最多 50；`off_ao` 开着 403。
- `GET /api/watch/posts/:id`（登录可选）→ `{post, replies[], profiles}`；不是看球帖 / 看不到（隐藏、删除、屏蔽）一律 404。约看帖（列表与详情）多 `meet:{at, place, capacity, members, cancelled, closed, joined, removed, thread, last, people}`：`members` 是在组人数；`people:[{id,is_host}]` 列表最多 3 个、详情全部，匿名为空，过滤互相屏蔽的人，资料并进 `profiles`；`thread` / `last:{body,at,sender}` 只给在组成员；`off_ao_meet` 开着不带 `meet`。`?mine=1` 只列我在组里的帖子（「我的搭子组」）。

## 一月看球 · 现场墙（ADR 0035，`pg/watch_wall` · `pg/watch_wall_api`）
- `POST /api/watch/posts {wall:true, photos 1–3, text 0–60, spot?: stand|grounds|tv|other, lat?, lng?, taken_early?}` → 另返 `held`（照片打码待审）、`onsite`；位置只算是 / 否不落库；`off_ao_wall` 403 `watch_off`。
- `GET /api/watch/wall?filter=on|off&cursor=&limit=`（登录可选，默认 12）→ 同看球帖列表形状，另带 `spot`、`onsite`、`taken_early`；只出有过审照片的墙帖（自己待审的也给自己）。
- `GET /api/watch/wall/head`（不用登录，缓存 10 秒）→ `{v, today}`：`v` 变了才重拉列表。

## 一月看球 · 约看加入 / 退出 / 移出 / 取消（#1006 #24，ADR 0028，`pg/watch_join`）
- `POST /api/watch/posts/:id/join {hello?}`（登录）→ `{post, joined:true, members}`；一个事务里锁 `watch_post` 父行、查开关 / 可见 / 没取消 / 场次没结束 / 没被移出 / 与在组成员无屏蔽 / 限频，再锁内数人（满员 409 `watch_meet_full`）。已在组再点 = 成功且不计限频；退出后再加入 = 清空 `left_at`（可能已满）；加入时顺手补「我要去」。招呼 ≤ 60 字、禁链接与转票词，**只校验不落地**（第一条组消息在 #25）。
- `POST /api/watch/posts/:id/leave`（登录）→ `{post, joined:false}`；不在组 / 已退出也成功；发起人退出 403 `watch_cannot_join`（只能取消）。`off_ao_meet` 开着也能退。
- `POST /api/watch/posts/:id/remove {user}`（发起人）→ `{post, removed}`；被移出的人立即不在组且不能再加入；非发起人 403 `not_host`；移出自己 403 `watch_cannot_join`；对方从没入过组 404。
- `POST /api/watch/posts/:id/cancel`（发起人）→ `{post, cancelled:true}`；幂等；取消后加入 409 `watch_meet_closed`，成员行保留（组只读与通知成员在 #25）。
- 不是约看帖 / 看不到（隐藏、删除、屏蔽）404；`off_ao` 或 `off_ao_meet` 开着 403 `watch_off`（退出除外）。限频：加入每天 10 次（`watch_join_limit`）。


## 一月看球 · 搭子组聊天与通知（#1006 #25，ADR 0028，`pg/watch_chat`）
- 首次有人加入时建 `watch` 线程；招呼写成第一条组消息；发起人收 `watch_join`（附 `sb_post_id`）。读写沿用 `/api/threads/:id/messages`、`/read`，只限在组成员。
- `GET /api/threads` 默认不含 `watch`；`?watch=1` 才含，每行多 `post_id`。
- 只读（409 `chat_closed`）：约看取消、帖子删除 / 隐藏、场次结束 48 小时后。`off_ao` / `off_ao_meet`：发 403 `watch_off`，读为空。
- 取消、删帖、隐藏时组里自动发「这个约看取消了」；退组 / 被移出的人不再收到推送。

## 留个时间（#1676，ADR 0039，`pg/avail`）
时段 `part`：0 清早 6–9 · 1 上午 9–12 · 2 下午 12–17 · 3 傍晚 17–19 · 4 晚上 19–22（球局城市当地时间）。返回里**永远没有**别人的时间表、经纬度、回答。
- `GET /api/avail?city=`（登录）· `api_avail_state` → `{off, slots[{day,part}], last[{day,part}], intro|null, gone|null}`。`intro` = `{id, day, part, starts_at, game_id, mine:'yes'|null, area, courts[], other{球员卡字段}}`；`gone` = 我答过「想打」、48 小时内没约上的那条（不说原因）。`off_avail` 开着 → `off:true`、其余为空。
- `POST /api/avail/peers {city, lat?, lng?}`（登录）· `api_avail_peers` → `{peers:[{day,part}]}`：水平、距离过关的人也想打的时段；不给人数和是谁。位置不落库，查询时粗到一位小数（约 10 公里）；每小时 240 次（429 `rate_limited`）。
- `PUT /api/avail {city, slots:[{day, part}] ≤ 35, lat?, lng?}`（登录）· `api_avail_set` → `{matched: 0|1}`：整组替换接下来 7 天，随即撮合。非空保存要先同意球友约定（428 `pact_required`）；`off_avail` → 非空保存 403 `avail_off`（清空仍放行）；每小时 60 次（429 `rate_limited`）。
- `PUT /api/avail/notify {on}`（登录）· `api_avail_notify` → `{notify}`：「有合适的，提醒我」开关，关掉后撮合仍记录、不发推送；默认开。
- `PUT /api/avail/women {on}`（登录）· `api_avail_women` → `{women_only}`：「只和女生匹配」个人开关，默认关；只有已确认的女生能开（否则 403 forbidden）。`GET /api/avail` 另带 `women_only`、`women_can`、`need_place`（没位置也没常去场地，配不了）。
- `POST /api/avail/intros/:id {answer: yes|no|withdraw}`（登录）· `api_avail_answer` → `{game_id|null}` 或 `{gone:true}`。两人都 `yes` 才建私人单打局；别人的引荐 404。

