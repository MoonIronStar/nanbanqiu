-- 一起看澳网埋点事件字典（可重复执行，内容与 schema.sql 同名行一致）。
-- 只往字典加事件名（active）；不改表结构、不改函数、不改旧事件。
-- 回滚：update event_definitions set status='deprecated' where event in ('ao_open', 'ao_view', 'ao_follow', 'ao_attend', 'ao_vote', 'ao_post_submit', 'ao_group', 'ao_chat_send', 'ao_reply_submit', 'ao_invite');（只往前，不删行）
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('ao_open','看球','打开「一起看澳网」页（从没显示变成显示）','via(link/entry/notif/other)','client','active',null),
 ('ao_view','看球','看球页里换到一个位置（首页 / 全部场次 / 场次页 / 球员页 / 帖子页）','page(home/schedule/session/player/post), key(场次键或球员键；只有 session、player 带)','client','active',null),
 ('ao_follow','看球','关注 / 取消关注球员的结果','player, on, ok, reason(失败时的错误码)','client','active',null),
 ('ao_attend','看球','「我要去」某一场 / 取消的结果','session, on, ok, reason(失败时的错误码)','client','active',null),
 ('ao_vote','看球','投票的结果（不记是谁投的哪个，只记议题和选项序号）','poll, choice, ok, reason(失败时的错误码)','client','active',null),
 ('ao_post_submit','看球','发帖的结果（不记内容）','kind(meet/chat), where(session/player/none), ok, reason(失败时的错误码)','client','active',null),
 ('ao_group','看球','搭子组操作的结果（加入 / 退出 / 取消 / 移出）','act(join/leave/cancel/kick/other), ok, reason(失败时的错误码)','client','active',null),
 ('ao_chat_send','看球','组聊天发消息的结果（不记内容）','ok, reason(失败时的错误码)','client','active',null),
 ('ao_reply_submit','看球','给帖子写回复的结果（不记内容）','ok, reason(失败时的错误码)','client','active',null),
 ('ao_invite','看球','点「邀朋友」复制场次链接','session','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props, category=excluded.category;
insert into schema_migrations(version) values ('20270110_ao_events') on conflict do nothing;
