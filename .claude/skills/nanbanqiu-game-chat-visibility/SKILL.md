---
name: nanbanqiu-game-chat-visibility
description: 南伴球改球局群聊的成员可见范围、成员变化提示、退出/加入文案，或有人问「对方有没有收到/看到我的消息」「新成员能不能看到之前的聊天」时使用：现状代码位置、已定口径、不做的事、文案原则、当事人心理三问、复盘教训。
---

# 球局群聊：谁能看到什么（2026-12-21 立，来自线上真实事件）

## 一、事件（线上）
Han 发起球局 → Lauren 申请 → Han 通过并发起球局聊天、发了消息 → Lauren 随即取消 → 下午 Tim 申请、Han 通过 → Tim 进了**同一个**聊天室，看到了上午那条消息；Han 一直无法确定 Lauren 有没有看到。

## 二、现状（读代码得出，未查线上库）
- 一局一个聊天室：`threads_game_uq`（schema.sql 约 578 行）；`api_thread_game` 没有就建。
- 成员实时算：`thread_member()` = 发起人 或 `game_participants.status='approved'`（`game_member`）。聊天室不记谁何时进出。
- **消息无可见窗口**：`GET /api/threads/:id/messages`（server/api/handler.mjs）、行级策略 `msg_read`、`GET /api/threads` 的最后一条/未读数，都只看「现在是不是成员」+ `hidden`。
- 通过的人取消：`api_leave` → 状态 `left`，立刻失去访问；聊天里无任何痕迹；发起人只收到 `player_left` 通知。`messages.sender_id` 为 not null，没有系统消息。
- `thread_reads` 只用于自己的未读数；群聊发送者看不到任何已读/送达。
- 前台 `chatGameBtn`（0190-消息.js）要求已通过人数 ≥2 才显示入口：入口显隐与聊天室实际存在不一致。
- `approved_at` 已存在；重新申请时会被清空再重写（schema.sql 约 3193），可作为「可见起点」。

## 三、已定口径（所有者 2026-12-21）
1. **新成员只看到自己最近一次通过之后的消息**；发起人看全部。
2. **不做已读、送达、「未送达」、正在输入**等任何展示他人行为的状态。涉及隐私，不做，也不要再提议。
3. 所有文案朴实、贴切、真诚：只说事实，不替人下判断，无感叹号、无表情。
4. 球局详情是时间/地点的唯一准确来源，聊天只负责人和人说话。

## 四、方案（修订版，未实现）
| 位置 | 做法 |
|---|---|
| 消息可见 | 按 `approved_at` 起算：改 `msg_read`、messages 查询、threads 列表最后一条/未读数；发起人不限 |
| 成员变化 | 加系统消息类型（放宽 `sender_id`），写「Lauren 退出了球局」「Tim 加入了球局」；本人视角写「你加入了球局」；不推送 |
| 只剩发起人一人 | 输入框置灰：「现在群里只有你一个人，有人加入后再聊。」（这是「屋里有谁」的事实，不是回执） |
| 入口 | 聊天室存在就显示，不再用人数判断 |
| 退出确认 | **不加任何聊天相关提示**；沿用 `ugLeaveTxt` 的「算不算临时退出」 |
| 新人/重进 | **不写**「加入前的消息不会显示」（会让人猜之前有什么），只写「你加入了球局」 |
| 收尾 | `业务规则.md` 写明可见规则；测试用 Han/Lauren/Tim 场景先红后绿，含退出再加入、发起人看全部 |

## 五、当事人心理三问（写任何文案前先答，答不出就别写）
对每个角色问：①他此刻在做什么决定；②他最怕什么；③这句话能帮他做这个决定吗？
- Lauren（退出）：怕被记一笔、怕 Han 不高兴；**不在乎聊天**。→ 只讲临时退出是否影响等级。
- Han（发起人）：真正要的是「这个位置要重新找人」，不是她读没读。→ 退出本身就是答案，给清楚的下一步。
- Tim（新人）：想知道这局谁在。→ 干净的聊天，从「你加入了球局」开始。

## 六、复盘：这次踩的坑
1. **把系统状态变化当成用户在乎的事**：先提了「退出后你就看不到聊天了」，被所有者指出 Lauren 想走了不会在乎。教训：文案先过第五节三问，再落笔。
2. **提议了涉及行为可见的功能**（已读、「她还没读」）：被否。教训：默认保守，已读/在线/输入中这类先不提；要提也先标「涉及隐私，需你拍板」。
3. **想用「说明规则」补体验**（告诉新人之前有消息）：反而让人猜。教训：能靠默认行为自然成立的，就不要用文字解释。
4. **线上事实云会话查不到**：Lauren 是否收到/看到，这个会话没有线上库权限，只能如实说「确认不了」。教训：区分「代码规则」与「线上事实」，后者要么要人查，要么直说没有结论，不推测。
5. **起手没挂载仓库**：工作目录是空的，先 `list_repos` → `add_repo`（只读）→ 克隆到 `/home/user/moonironstar/nanbanqiu`；要开 PR 须 `add_repo` 带 `access:"push"`，会得到另一个路径 `/home/user/nanbanqiu`，需重新克隆。
6. 把「发送者想知道什么」换成**可以给的事实**：不是「她读了没」，而是「现在屋里有谁」。这个转换是本次最有价值的设计动作，可复用到其他「对方知不知道」类焦虑。

## 七、查线上事实的只读 SQL（需后台权限，**不要选 body**）
```sql
-- 以 <thread>/<lauren>/<msg> 代入；时间一律换算墨尔本
select m.id, m.created_at at time zone 'Australia/Melbourne' as sent_at,
       tr.last_read_at at time zone 'Australia/Melbourne' as lauren_last_read,
       gp.status, gp.approved_at at time zone 'Australia/Melbourne' as approved_at,
       gp.left_at at time zone 'Australia/Melbourne' as left_at
  from messages m
  left join thread_reads tr on tr.thread_id = m.thread_id and tr.user_id = '<lauren>'
  left join threads t on t.id = m.thread_id
  left join game_participants gp on gp.game_id = t.game_id and gp.user_id = '<lauren>'
 where m.thread_id = '<thread>' order by m.id;
select created_at at time zone 'Australia/Melbourne', read_at from notifications
 where user_id = '<lauren>' and kind = 'chat' and thread_id = '<thread>';
```
解读：`last_read_at` 晚于消息时间只说明她打开过会话，不等于看到那句话。

## 八、下一步
见 `docs/交接_2026-12-21_球局聊天可见范围.md`。
