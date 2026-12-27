> 俱乐部模块的入口文档：`俱乐部模块_总方案.md`（全貌、决定汇总、全部分文档索引）。

> 状态：**已定稿**（2026-12-20，Liu / MDD1102 共同所有者在任务线程回「定稿，开始东区」）。架构决定见 ADR 0034（docs/adr/0034-球场social-挂球场主档与统一修改队列.md）。实现按 §11 分片，迁移和接口各自单独 PR。
> 方案的讨论稿、东南区试点数据、291 家俱乐部总表和采集的批次表格放在项目文件夹 tennis-tonight/，不进仓库；导入正式库时走 §6.1 的导入脚本。
> Liu 12-20 原话：「如何才是这些 club social 活动数据库和数据表建设的最佳实践和最佳方案……考虑到当前现状，不足和未来拓展。实现一流的数据建设和接口建设。整体方案和框架高质量并且考虑周全，细致严谨。」
> 核对对象：仓库 main `d6374f6`（12-19）——`schema.sql`、81 份迁移、`server/api/handler.mjs`、`server/admin/api.mjs`、`开发规矩.md` §6/§8、ADR 0012/0013/0017/0022/0033、`tests/pg/rls.mjs`；试点数据 21 场（`试点数据_东南区_2026-12-19.csv`）。正式库读不到（§15）。

---

## 0. 结论

**一句话：以现有 `venues` 为唯一的地点主档，新增「固定活动 + 时间规则 + 例外 + 来源」四张表，把已有但没用上的 `venue_suggestions` 升级成统一的修改审核队列；所有读写走数据库函数，所有修改有来源、有审核、有历史；接口按「分开存、统一出」设计，今天出 social，以后同一个出口带上球局、网球墙、开放日。**

框架分四层：

| 层 | 管什么 | 本方案的东西 |
|---|---|---|
| 数据层 | 存什么、怎么分表、约束 | `venues` +11 列；新表 `venue_sessions`、`venue_session_times`、`venue_session_dates`、`venue_sources` |
| 治理层 | 信息从哪来、谁改的、能不能信、新不新 | 字段级来源、`venue_suggestions` 审核队列、操作日志、乐观锁、完整度和新鲜度 |
| 服务层 | 接口 | 公开读（今晚列表、详情、俱乐部页）、球友写（补充、信息不对）、后台、机器任务；统一的「活动卡」返回格式 |
| 运营层 | 数据怎么收、怎么保鲜、怎么衡量 | 采集流水线、自动发现变化、核对节奏、质量指标看板 |

**改动规模**：新建 4 张表；`venues` 加 11 列；扩展 1 张已有空表；`app_switches` 加 2 键、`rate_rules` 加 3 行；权限沿用 `venue.review`。全部是纯新增或放宽 / 收紧权限，不改写任何已有数据，按现有规矩可自动先测试库后正式库。

---

## 1. 现状与不足

### 1.1 现有体系的规矩（新东西全部照着来）

| 方面 | 现有做法 |
|---|---|
| 单一来源 | `schema.sql` 全貌 + 每次一份可重复跑的迁移（结尾记 `schema_migrations`、更新 `_bundle.sql`） |
| 迁移 | 只往前、先加后删；纯新增自动上正式库，丢数据 / 改写数据的执行前自动备份、不等人批；迁移单独小 PR，正式库跑完 + `db-parity` 一致再合 |
| 接口 | 只加不改（ADR 0013）；`handler.mjs` 的 `ROUTES` → `whoIs` + `db.asUser` → `api_*` 函数；只回错误码 |
| 权限（新做法） | 表开 RLS、只给 `nbq_service` 一条策略、对前台后台角色 `revoke all`，读写全走 `security definer` 函数（场边、看球、`venue_aliases`、`map_*`） |
| 后台 | 一律经 `nbq_admin_act` → 查 `admin_perms` → 写 `admin_audit_log`；限城市的管理员只能动本城 |
| 限频 / 熄灭 / 幂等 | `rate_rules` + `rate_hits`；`app_switches` 的 `off_*`；`idempotency_keys`（发局、网球墙提交在用） |
| 前台枚举 | 接口值进前台只走 `nbqFrom*`，枚举走 `nbqEnum`，不认识的值兜底并上报（`tests/unit/enum_cover.mjs`） |
| 命名 | 小写复数、领域前缀（`venue_`、`sb_`、`map_`……）；`uuid` 主键；对外短号 `no`；状态 `text + check`；位置 `geography` + GIST；城市外键 `cities` |
| 水平 / 星期 / 时间 | 球局用 UTR `numeric(4,2)`；星期两种并存（`game_series` 0 = 周日、`sb_week` 1 = 周一）；每周固定的用 `time` + 城市时区 |

### 1.2 球场相关的现有表

| 表 | 现状 |
|---|---|
| `venues`（291 家：263 俱乐部 / 25 公共 / 3 商业） | 在用。身份、位置、审核状态在用；「球场数据库第二期」的对外信息列（`visitor`、`price_per_hour`、`booking_method`、`facilities` 等）种子里没填 |
| `cities`、`suburbs`、`suburb_aliases`、`service_areas`、`venue_aliases`、`user_clubs` | 在用 |
| `games` / `game_series` / `invites` / `sb_posts` 的 `venue_id` | 在用 |
| `venue_fees`（年费，含 social 会员年费） | 建了没上线 |
| `venue_reviews`（星级评价，打过球才能评） | 建了没上线 |
| `venue_suggestions`（用户建议修改场地信息） | 建了没接口，老权限做法 |
| `hitting_walls` | 空表，已被网球墙地图取代 |
| `map_layers` / `map_places` / `map_place_posts` | 在用（网球墙，12-19 上线） |

### 1.3 不足（本方案要一并解决或绕开的）

| # | 不足 | 影响 | 本方案怎么处理 |
|---|---|---|---|
| G1 | `venues.visitor` 只有一个值 | 装不下「周几、几点、多少钱、给谁」 | 展开成活动明细；`visitor` 改由函数从明细汇总，不再手填 |
| G2 | 第二期对外信息列没数据，后台页用演示数据 | 现在看起来有，实际是空的 | 本次采集顺手补 `facilities`、`booking_url`；完整度指标把它们算进去 |
| G3 | `venue_suggestions` 是老权限做法、没接口 | 前台理论上能直接写表 | 收回直接授权，改走函数；升级成统一修改队列 |
| G4 | 63 家坐标是区中心估值 | 「离我多远」不准 | 有 social 的俱乐部优先核坐标（走现有 `admin_venue_geo`），采集表里标出来 |
| G5 | 球场库缺俱乐部（试点里 St Christopher's Syndal、Kings Park 都不在） | 有活动没地点挂 | 采集时发现的缺失球场，按现有「新增球场」迁移的做法补（如 12-13 Keysborough） |
| G6 | 前台内置名录 `0080-数据.js` 和种子各存一份（靠脚本同步），真实模式以接口为准 | 两份名单可能不一致 | social 数据只进数据库，不进前台内置名录；演示模式另给几条演示数据 |
| G7 | 没有公共假日表 | 「公共假日可能不开」做不了 | 新增可选表 `public_holidays`（§3.7），放第二期 |
| G8 | 组织方和场地没分开 | 有的活动是外部机构在俱乐部场地办的（East Malvern 的女士比赛由 Futures 学院办；Willison Park 四家轮流做东） | 活动表带 `organizer_name` / `organizer_url`；真需要时再建组织方表（§13） |
| G9 | 正式库名单读不到 | 采集只能以仓库名录为准 | 你放行网站或所有者导出；不拿也能开始，导入时按名字对一遍 |

## 2. 设计原则

1. **地点只有一份**：俱乐部就是 `venues` 一行；球局、场边、网球墙、social 都指向它。
2. **内容和时间分开**：活动表管「是什么、给谁、多少钱、怎么参加」；时间表管「什么时候」，一个活动可以有几段时间；例外表管「某一天」。
3. **按标准建模**：时间字段是 schema.org `Schedule` 和 iCalendar（RFC 5545）的子集；位置用现有 PostGIS；这样搜索页结构化数据、「加到手机日历」、地图都是直接转换。
4. **固定信息用约束，不用自由 JSON**：取值是检查约束里的固定词表，加新值走一条纯新增迁移；不另造属性登记机制。
5. **没写就空，不猜**：官网没写的字段存空值，前台显示「官网没写」；水平没写数字就不填 UTR。
6. **每个值都能回答「谁说的、哪天核的」**：行级主来源 + 字段级来源 + 核对日。
7. **所有修改走同一个审核队列**：球友、机器、后台、批量导入都先成为一条修改建议，审核后在一个事务里生效，留历史，可回滚。
8. **分开存、统一出**：social、球局、网球墙各自存在最合适的表里；接口层给一个统一的「活动卡」格式，前台不用关心数据来自哪张表。
9. **跟现有体系一致**：RLS + 函数、`nbq_admin_act`、`rate_rules`、`app_switches`、`nbqEnum`、迁移一条龙、接口只加不改，一条都不另起。

## 3. 数据层

### 3.1 关系图

```
cities ─< suburbs ─< venues（现有 + 11 列）
                       │
                       ├─< venue_sessions（新）─< venue_session_times（新）
                       │         │            └< venue_session_dates（新）
                       │         └── source_id ─> venue_sources（新）
                       ├─< venue_sources（新）
                       ├─< venue_suggestions（已有，升级为修改队列；可指向 venue 或 session）
                       ├─< venue_fees / venue_reviews / venue_aliases（已有，不动）
                       └─< sb_posts.venue_id（已有；球友感受 = 场边帖子）
public_holidays（可选，第二期）
```

### 3.2 `venues` 加 11 列（都可空或有默认值）

| 列 | 类型 / 约束 | 说明 |
|---|---|---|
| `website_url` | text, `~ '^https?://'` | 官网首页（订场仍用已有 `booking_url`） |
| `platform` | text check (`clubspark`,`own_site`,`facebook`,`council`,`other`) | 网站所在平台；多数是 Tennis Australia 的 play.tennis.com.au |
| `platform_slug` | text, `~ '^[A-Za-z0-9_-]{2,80}$'` | 平台上的俱乐部名，自动发现页面用 |
| `social_url` | text, `~ '^https?://'` | social 说明页 |
| `contact_email` / `contact_phone` / `contact_form_url` | text（格式检查） | **只存俱乐部官方渠道**（§8.3） |
| `parking_note` / `transport_note` | text, ≤ 120 字 | 停车说明、交通；有没有停车沿用 `facilities` 的 `park` |
| `social_state` | text not null default `unknown` check (`unknown`,`has_open`,`members_only`,`none_listed`,`site_missing`,`closed`) | social 查过没有、结论；「查过、确实没有」也要记 |
| `social_checked_at` | date | 这家 social 信息整体核对日 |

`visitor` 改为由 `nbq_venue_visitor(venue_id)` 从活动明细汇总（有非会员能直接去的 → `social`；有在线公开订场 → `open`；只有会员带入 → `guest`；只给会员 → `members`），由修改应用函数顺手回写，后台不再手填。

### 3.3 `venue_sessions` 固定活动

| 列 | 类型 / 约束 | 说明 |
|---|---|---|
| `id` | uuid pk default `gen_random_uuid()` | |
| `no` | bigint generated by default as identity unique | 对外短号（分享链接 `/s/<no>`，同 `map_places.no`） |
| `venue_id` | uuid not null → `venues` | |
| `title` | text not null, 1–80 字 | 官方名称原文 |
| `title_zh` | text, ≤ 30 字 | 中文叫法 |
| `kind` | text not null check (`social`,`social_comp`,`cardio`,`round_robin`,`open_day`,`come_try`) | |
| `access` | text not null check (`drop_in`,`weekly_signup`,`season_team`,`booking`,`members`,`members_guest`,`unknown`) — `unknown` = 官网写了有这场、没写怎么参加（12-20 采集东区时补），只能停在草稿 | 列表上最大的那行字 |
| `visitors` | text not null default `unknown` check (`yes`,`trial`,`guest`,`sub_only`,`no`,`unknown`) | 非会员能不能来 |
| `audience` | text[] not null default `{all}`，`<@ array['all','women','men','seniors','juniors','beginners']` | 多选 |
| `level_band` | text not null default `unknown` check (`all`,`beginner`,`intermediate`,`advanced`,`mixed`,`unknown`) | |
| `utr_min` / `utr_max` | numeric(4,2)，1.00–16.50，`utr_min <= utr_max` | 和球局同口径；官网写 NTRP 时换算，原话进 `level_text` |
| `level_text` | text, ≤ 60 字 | 原话中文转述 |
| `format` | text check (`doubles`,`singles`,`mixed_doubles`,`varies`) | |
| `fee_member` / `fee_visitor` | numeric(6,2)，0–500 | 每次参加的费用（年费在 `venue_fees`）；空 = 官网没写 |
| `fee_note` | text, ≤ 80 字 | 如「非会员 $15 含访客费 $5、灯光和球」 |
| `first_free` | boolean not null default false | |
| `trial_note` | text, ≤ 60 字 | 如「新人两周免费」 |
| `includes` | text[] not null default `{}`，`<@ array['balls','lights','food','drinks','bar','coach']` | |
| `bring` / `how_to_join` | text, ≤ 120 字 | 中文 |
| `join_url` | text, `~ '^https?://'` | |
| `organizer_name` / `organizer_url` | text | 外部机构办的活动才填（G8） |
| `status` | text not null default `draft` check (`draft`,`active`,`paused`,`seasonal_off`,`ended`) | |
| `source_id` | uuid → `venue_sources` | 主来源 |
| `field_sources` | jsonb not null default `{}`，键只能是本表列名 | `{"fee_visitor":{"src":"<uuid>","at":"2026-12-19"}}` |
| `verified_at` | date not null | 核对日 |
| `next_check_at` | date not null | 默认核对日 + 60 天 |
| `rev` | int not null default 1 | 乐观锁：每次修改 +1，后台带着读到的 `rev` 提交，不一致就拒绝（防两人同时改） |
| `created_at` / `updated_at` | timestamptz | |

索引：`(venue_id, status)`；部分唯一索引 `(venue_id, lower(title), kind) where status <> 'ended'` 防重复录入。

### 3.4 `venue_session_times` 时间规则

| 列 | 类型 / 约束 | 说明 |
|---|---|---|
| `id` | uuid pk | |
| `session_id` | uuid not null → `venue_sessions` on delete cascade | |
| `repeat` | text not null check (`weekly`,`monthly`,`once`) | |
| `dow` | smallint[]，每个值 1–7；`weekly` / `monthly` 必填 | **1 = 周一 … 7 = 周日**，同 `sb_week.dow` 和 PostgreSQL `isodow` |
| `month_week` | smallint[]，取值 -1、1–5；只在 `monthly` 时填 | 第几个周几；-1 = 最后一个 |
| `on_date` | date；只在 `once` 时填 | 开放日等单次活动 |
| `start_time` / `end_time` | time；都有时 `end_time > start_time` | 当地时间；没写就空 |
| `valid_from` / `valid_to` | date；`valid_to >= valid_from` | 赛季、比赛季以外才有 |

时区取球场城市的 `cities.tz`，不在行里重复存。夏令时由「当地日期 + 当地时间」天然处理。检查约束保证三种 `repeat` 各自的必填 / 必空组合。GIN 索引 `(dow)`。

### 3.5 `venue_session_dates` 例外

主键 `(session_id, on_date)`；`change` text check (`cancel`,`moved`,`extra`)；`start_time` / `end_time`（`moved` / `extra` 必填）；`note` ≤ 60 字；`source_id`。圣诞新年、公共假日、比赛日、临时取消记在这里。

### 3.6 `venue_sources` 来源

| 列 | 说明 |
|---|---|
| `id`、`venue_id` | |
| `url` | 唯一；电话 / 邮件 / 实地这类没有网址的用 `kind` + `note` 描述，`url` 为空（部分唯一索引） |
| `kind` | `club_site` · `clubspark` · `facebook` · `instagram` · `council` · `pdf` · `phone` · `email` · `visit` · `user` |
| `watch` | 要不要定时看它有没有变 |
| `last_seen_at`、`content_hash`、`last_change_at`、`fetch_status`（ok / gone / blocked / error） | 只存正文指纹，不存原文 |
| `note`、`created_at` | |

### 3.7 `public_holidays`（可选，第二期）

`(state, on_date)` 主键、`name`。维州公共假日每年一批，后台导入；列表在这些日期给活动加「公共假日，可能不开」。

### 3.8 不放进本方案的表

- **球友感受**：用场边帖子（`sb_posts.venue_id` 已有，开常驻话题）；以后真要挂到具体活动，再加 `venue_session_posts(post_id, session_id)`。
- **星级评价**：已有 `venue_reviews`，等球场页上线时一起启用。
- **年费**：已有 `venue_fees`（social 会员年费也在这里）。

## 4. 治理层

### 4.1 修改审核队列：升级 `venue_suggestions`

| 改动 | 内容 | 性质 |
|---|---|---|
| 加列 | `origin` (`user`,`machine`,`admin`,`import`) default `user`；`target` (`venue`,`session`,`time`,`date`) default `venue`；`target_id` uuid；`op` (`create`,`update`,`close`,`flag`)；`changes` jsonb（字段级旧值 / 新值）；`evidence` jsonb（来源编号、链接、「去过 / 官网 / 朋友说」）；`confidence` numeric(3,2)；`base_rev` int（提交时读到的版本）；`reviewed_by`、`reviewed_at`、`reject_reason`；`idempotency_key` | 纯新增 |
| 放宽 | `user_id` 去掉非空（机器和导入没有提交人） | 放宽约束 |
| 换约束 | `status` 加 `duplicate`、`reverted` | 只加取值 |
| 收权限 | 收回前台直接写表的授权，改由 `api_venue_suggest()` 写；从 `tests/pg/rls.mjs` 的 `USER_TABLES` 移出 | 收紧 |

`payload` 保留作原始提交。`flag` = 「信息不对」，不带具体新值也可以。

### 4.2 生效流程

```
提交（球友表单 / 机器抽取 / 后台编辑 / 导入）
  → api_venue_suggest() 或 admin_venue_suggest()：按词表校验、按 rate_rules 限频、幂等
  → status = pending
  → 后台审核：admin_venue_suggestion_apply(id, 改过的 changes?)
       一个事务内：检查 base_rev = 当前 rev → 写目标表（rev + 1、updated_at、field_sources）
                  → 回写 venues.visitor / social_state / social_checked_at
                  → 标 applied → nbq_admin_act('venue.review', …) 写操作日志（含前后值）
                  → 给提交的球友发站内通知（复用通知表，新类型，旧前台不认就安静跳过）
  → 回滚：admin_venue_suggestion_revert(id) = 生成一条反向修改再走一遍
```

后台直接编辑也走这条路（`origin = admin`，可以「提交即通过」），所以**任何一个值的变化都能在队列里找到来源**。不另建修改历史表。

### 4.3 可信度和新鲜度

- **来源等级**：A 俱乐部官网 / 官方平台；B 电话 / 邮件确认；C 俱乐部负责人认领后自己改（以后）；D 球友补充（审核后才算）。
- **新鲜度**（接口直接给）：`fresh` 核对 ≤ 60 天；`aging` 61–120 天（前台琥珀色「可能有变」）；`stale` > 120 天（不进默认列表）。
- **信息不对**：同一活动 30 天内 3 个不同球友 `flag`，前台自动加提醒，进复核队列最前。
- **完整度**（每家 0–100，夜间任务算，后台排队用）：查过 20 · 有官网 / social 页 15 · 每场有星期和开始时间 20 · 有能不能直接去和非会员价 20 · 有水平 10 · 停车 5 · 官方联系 5 · 60 天内核对 5。

### 4.4 一致性保证

- 数据库约束兜住词表、范围、必填组合。
- 夜间检查任务（`job_runs` 记一次）：`active` 的活动必须至少有一条时间规则；`venue_id` 指向的球场必须 `active`；`next_check_at` 过期的进队列；`visitor` 汇总值和明细一致。发现问题写进后台「数据问题」列表，不自动改。

## 5. 服务层（接口）

### 5.1 统一的「活动卡」格式

今天只有 social，以后同一个出口加球局、网球墙、开放日。每条返回：

```json
{ "kind": "social", "id": "s:1024", "title": "周四晚 social", "venue": {"id":"…","short":"Murrumbeena TC","suburb":"Murrumbeena","lat":-37.8998,"lng":145.0667},
  "date": "2026-12-24", "start": "19:30", "end": "21:30", "dist_m": 2300,
  "access": "drop_in", "visitors": "yes", "audience": ["all"], "level": {"band":"all","utr":null,"text":"所有水平"},
  "fee": {"member":5, "visitor":10, "first_free":false, "note":null},
  "freshness": "fresh", "verified_at": "2026-12-19", "flags": 0, "url": "/s/1024" }
```

前台按 `kind` 画卡片；枚举一律过 `nbqEnum`，不认识的值兜底并上报（现有规矩）。

### 5.2 接口清单

| 接口 | 谁 | 函数 | 要点 |
|---|---|---|---|
| `GET /api/social?city&date&lat&lng&km&access&audience&kind` | 任何人 | `api_social_list` | 按城市时区展开当天场次（含例外、季节、第 N 个）；默认只回 `fresh` + `aging`；`Cache-Control: public, max-age=300`（同 `/api/venues`） |
| `GET /api/social/:no` | 任何人 | `api_social_get` | 活动 + 球场档案 + 同俱乐部其他活动 + 未来 4 周日期 + 来源名称和核对日 |
| `GET /api/venues/:id/social` | 任何人 | `api_venue_social` | 一家俱乐部的全部活动（俱乐部页、搜索页用） |
| `POST /api/venues/suggest` | 登录 | `api_venue_suggest` | 补充 / 纠错 / 信息不对；结构化字段；幂等键；新号 24 小时不能提交（接口文档早有这一条，第一次实现） |
| `GET /api/social/:no.ics`（第二期） | 任何人 | 同 get | 「加到手机日历」 |
| `GET /admin/api/social/queue`、`POST /admin/api/social/review`（apply / reject / duplicate / revert） | `venue.review` | `admin_social_queue` / `admin_social_review` | 待审队列；通过时可改值；版本变了 409 `venue_stale`，确认后带 `force` |
| `POST /admin/api/social/session`、`/time`、`/date` | `venue.review` | `admin_venue_session_*` | 后台编辑 = 提交即通过的修改 |
| `POST /admin/api/social/verify` | `venue.review` | `admin_social_verify` | 改状态（上线 / 暂停 / 季节停 / 结束）+ 记核对日、顺延下次核对 |
| `GET /admin/api/social/venue/:id` | `venue.review`（只读也能看） | `admin_social_venue` | 一家的全部活动（含草稿）+ 来源 |
| 导入脚本 | `nbq_service` | `svc_social_import` | 采集批次 → 草稿；已上线的改成 import 待审核；可重跑 |
| 机器任务 | `nbq_service` | `job_social_watch` | 写 `origin = machine` 的修改建议 |

### 5.3 接口规矩

- 只加不改；新增字段旧前台忽略；枚举只加值。
- 错误码沿用 `nbq_err`：`invalid`（带字段名）、`not_found`、`rate_limited`、`social_off`、`stale_rev`。
- 熄灭：`off_social`（读写都停）、`off_social_write`（只停球友提交），服务端函数和前台都认。
- 限频：`venue_suggest_day`（每人每天 5 条）、`venue_suggest_item`（同一对象 30 天 1 条）、`venue_flag_day`（信息不对每人每天 10 条）。
- 埋点四处登记：`social_list_view`、`social_detail_view`、`social_official_click`（点「去官网」）、`social_nav_click`（点导航）、`social_suggest_submit`。「去官网 / 导航」的点击是「有人真去了」最接近的指标。

## 6. 运营层：采集、保鲜、自动更新

### 6.1 采集流水线（人工阶段和自动阶段同一套步骤）

```
发现：找到俱乐部官网 / play.tennis.com.au 页面 → 记 platform、platform_slug、social_url
抽取：读官方页面，按 §3.3 词表填字段（没写就空）
规整：时间转 24 小时、星期转 1–7、价格转数字、NTRP 转 UTR
校验：词表外的值为零；同一俱乐部不重复；缺失球场单独列出
审核：抽样复核（每批 3 家），有疑问标「待确认」
发布：建库后导入 → 每行写成 origin = import 的修改建议 → 批量应用（有来源、有历史、可回滚）
监测：来源网页定时看指纹（§6.3）
```

### 6.2 第一批数据：263 家俱乐部

- 存法：建库前按本方案列名存三份 CSV（球场补充列、活动、时间），放项目文件夹，每批一个文件。
- 规模：约 10 批、每批 25–30 家，一批一个工作会话。
- 顺序：东南区（已做 13 家）→ 东区 → 内东区 → 内城 → 北区 → 西区 → 南湾；同一批里有 social 的俱乐部顺手核坐标（G4）。
- 核实：这个会话读网页拿到的是工具缓存副本、看不到抓取日期，Tennis Australia 的平台也不能直连；所以表里写「读到的日期」，正式录库前再逐条打开官网确认一次。

### 6.3 自动更新

- `venue_sources.watch = true` 的网页每周读一次（12 月中、1 月底、6 月底这些赛季和假期切换前加密到每天）。
- 指纹没变 → 只记「看过」，顺延 `next_check_at`。变了 → 模型按词表抽取（固定输出格式，没写就空）→ 和现值比出差异 → 写修改建议（`origin = machine`，带把握分）→ 后台一键通过。
- 跑在 Cloudflare Worker 定时任务，记 `job_runs`，和现有通知、汇总同一套。标明身份、遵守 robots.txt、每页每周最多一次；上线前读来源网站的使用条款。
- 第一版机器不直接改线上数据；连续 3 个月审核通过率 ≥ 95% 后，再考虑让「核对过、没变化」自动生效。

### 6.4 质量指标（后台首页一张表）

| 指标 | 目标（第一版上线时） |
|---|---|
| 覆盖率：`social_state` 不是 unknown 的俱乐部占比 | 已发布区域 100% |
| 新鲜度：60 天内核对过的活动占比 | ≥ 90% |
| 准确度：每月抽 20 条人工复核的一致率 | ≥ 95% |
| 信息不对：每 100 次详情浏览的 flag 数 | 观察，越低越好 |
| 待审队列：超过 7 天没处理的条数 | 0 |

## 7. 统一出口，为「墨尔本网球活动地图」留好位置

| 以后要加的 | 存在哪 | 出口 |
|---|---|---|
| 开放日、免费体验课、Round Robin | 同一张 `venue_sessions`（`kind` + `repeat = once`） | 同一个 `/api/social` |
| 临时约球（球友发布） | 现有 `games` | 统一出口加 `kind = game` |
| 网球墙 | 现有 `map_places` | 统一出口加 `kind = wall`（没有时间，只在地图模式） |
| 澳网、戴维斯杯观赛 | 现有看球表 | 统一出口加 `kind = watch` |

做法：等第二种来源接进来时，把 `/api/social` 升级成 `/api/tonight`，内部按 `kind` 分别查各自的表再合并排序，返回同一个「活动卡」格式。现在不提前做这层，避免空架子。

## 8. 安全、隐私、合规

1. **权限**：新表全部 RLS + 只走函数；后台只用 `venue.review`，限城市照旧；机器任务只给 `nbq_service`。
2. **用户数据**：球友提交进 `api_export_me`；注销时提交人清空、内容保留（和场边一致）；隐私清单加一句「补充的场地信息会公开展示」。
3. **联系人**：只存俱乐部官方渠道；官网上负责人的个人手机号不搬过来（个人信息，澳洲隐私法 APP 3 / APP 6；人一换就过期）。详情页写「官网上有联系人」并链过去。
4. **版权**：只存事实（时间、费用、门槛）和中文转述；官方名称原文只存短标题；不存网页原文、照片、标志；处处写「非官方整理，以俱乐部为准」并带来源链接。
5. **俱乐部要求修改 / 下架**：页面底部入口 → 48 小时内处理；后台「下架」= 活动 `status = ended`，进操作日志。
6. **评价**：标签只做中性 / 正向描述，自由文本走场边审核（澳洲诽谤法下小公司和非营利组织可以起诉）。

## 9. 测试和验收

| 层 | 测试 | 必须覆盖 |
|---|---|---|
| 库 | 新增 tests/pg/venue_social.mjs | 每条约束的边界；RLS 和函数权限（`has_function_privilege`）；时间展开：每周、每月第 N 个、最后一个、单次、有效日期、例外取消 / 改时间 / 加场、跨夏令时那两周；修改队列：提交、限频第 N+1 次被拒、幂等、`base_rev` 冲突、应用、回滚、`visitor` 回写；导入可重复跑；夜间检查找得出 4 类问题 |
| 守卫 | 现有 `rls.mjs`、`admin_perms`、`api_contract`、`rate.mjs`、`enum_cover`、`privacy` | 同步登记 |
| 接口 | `pg/api_write` 加用例 | 公开读不登录可用、`off_social` 拦读写、错误码 |
| 前台 | 前台方案另定（产品方案 S3–S5） | — |
| 数据 | 每批 CSV 校验脚本 | 词表外值为零、每行有来源、重复为零 |

## 10. 迁移与上线顺序

| 步 | 迁移 | 性质 | 前台 |
|---|---|---|---|
| M1 | `日期_venue_social.sql`：`venues` 加 11 列；建 4 张表、索引、RLS、授权 | 纯新增，自动 | 无 |
| M2 | `日期_venue_suggestions_v2.sql`：加列、放宽、换约束、收权限 | 不动数据，自动 | 无 |
| M3 | `日期_venue_social_api.sql`：全部 `api_` / `admin_` / `job_` 函数、`visitor` 汇总、`rate_rules` 3 行、`app_switches` 2 键 | 纯新增，自动 | 无 |
| 导入 | 第一批数据（≥ 30 条 A / B 级）经导入脚本进库 | 数据 | 无 |
| F1… | 前台（开关预览开、正式关） | — | 产品方案 S3–S5 |

每步单独小 PR，正式库跑完、`db-parity` 一致再合；功能另开 PR。回退：熄灭 `off_social`；新表、新函数可删；`venues` 新列可空，`GET /api/venues` 不受影响。

## 11. 分片和验收

| 片 | 内容 | 验收 |
|---|---|---|
| D0 | 本方案定稿 → 本文件、ADR 0034、决定台账 | ✅ 2026-12-20 |
| D1 | 按 §6.2 分批采集（不碰代码，可马上开始） | 每批：词表外值为零、每行有来源、抽 3 家复核 |
| S1 | M1 + M2 + M3 + 测试（12-21 Liu 要加快，三个迁移都是能自动跑的，并成一个迁移 PR；HTTP 路由仍在 S2） | `pg/venue_social` 全绿，测试库跑过，db-parity 一致 |
| S2a | 采集数据导入：`server/seed/social/`（E1–E11 批次 CSV + 名录）→ `server/seed/social_seed.mjs` → 迁移 `20270101_venue_social_seed_1`–`_3`（一份不超过 100KB，按球场整家切开；只 insert：来源、草稿活动、时间规则；球场档案每家一条 import 待审核修改）。网址里有 `.net.au` 等的 7 家，迁移检查按规则当成碰 Supabase 内部 schema，另出 `20270102_venue_social_seed_owner`（`--owner` 生成，单独 PR，等所有者） 同 PR 加 `admin_social_sessions(status, limit)`（迁移 `20270101_venue_social_admin_list`，后台「活动待核对」按状态列活动） | `pg/venue_social_seed`：跑两遍不重复、全草稿、每条档案改动都能生效、后台能按状态列 |
| S2b | HTTP 路由 + 后台「social」栏 | 接口用例、后台能编辑和审核 |
| S3 | 前台（产品方案） | Liu 手机看 |
| S4 | 自动更新 | 30 家样本机器抽取和人工一致率 ≥ 90%，没有一条不经审核上线 |
| S5（第二期） | 公共假日、日历导出、到场打卡、适合谁标签、俱乐部认领、统一出口 `/api/tonight` | 另定 |

## 12. 刻意不做的

| 不做 | 理由 |
|---|---|
| 另建俱乐部表 | 俱乐部就是 `venues`，两份必然走样 |
| 一张宽表或一个 JSON 字段存 social | 多场活动、第 N 个周几、季节都装不下；没有约束 |
| 属性登记表（EAV） | 加取值走纯新增迁移更简单、可测；EAV 难查难约束 |
| 单独的修改历史表 | 修改队列 + 操作日志已经能回答「谁、何时、依据什么、改了什么」 |
| 机器直接改线上 | 先积累审核通过率 |
| 存网页原文 | 版权和体积；只存指纹 |
| 存负责人个人电话 | 隐私和过期 |

## 13. 以后的拓展（数据结构已经留好口子）

| 拓展 | 怎么接 |
|---|---|
| 球友体验标签（适合第一次去、一个人去也行……） | 场边帖子 + 以后加汇总表 `venue_session_tags`（每个标签存票数；谁投的票另存一张小表，用来防重复投票） |
| 到场打卡 | `venue_session_checkins(user_id, session_id, on_date)`，只存「到过」，不存坐标 |
| 「今晚我要去」 | 同上加一个状态；只显示人数，球友之间才看得到名字 |
| 俱乐部认领 | `venue_managers(user_id, venue_id, verified_via)`，官方邮箱验证后可直接提交 B 级修改 |
| 组织方（学院、社群） | 真有需要时建 `organizers`，把活动表的 `organizer_name` 迁过去 |
| 悉尼等新城市 | 已经按 `venues.city` 和 `cities.tz` 设计，不用改表 |
| 搜索页、日历订阅 | 时间字段已按 schema.org / iCalendar 设计 |

## 14. 定稿时定下的（2026-12-20，Liu 回「定稿，开始东区」，五项都按推荐）

| # | 事项 | 定了 |
|---|---|---|
| 1 | 总体框架 | `venues` 为主档 + 4 张新表 + `venue_suggestions` 升级为修改队列 + 统一「活动卡」接口 |
| 2 | 新表名 | `venue_sessions` / `venue_session_times` / `venue_session_dates` / `venue_sources` |
| 3 | 联系人 | 只存俱乐部官方渠道 |
| 4 | 正式库名单 | 先用仓库名录；能读到正式库时导入前按名字核对 |
| 5 | 下一步 | 先采集东区一批（项目文件夹，不碰代码），之后按 §11 开 S1 |

## 15. 291 家数据现在能读到什么

| 来源 | 能读吗 |
|---|---|
| 仓库名录 `src/shared/script/0080-数据.js`、种子 `server/seed/venues_seed.sql` | 能：291 家，已导成 `俱乐部总表_291家_2026-12-20.csv`，试点 13 家已标 |
| 正式库 | 不能（没有数据库账号） |
| 网站公开接口 `/api/venues` | 不能（这个会话的网络不允许访问 nanbanqiu.app）；放行后可读 |
