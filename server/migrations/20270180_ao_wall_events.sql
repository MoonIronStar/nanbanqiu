-- 现场墙埋点（可重复执行，内容与 schema.sql 同名行一致）：事件字典加 ao_wall_ball；ao_view 的 page 多 wall / wall_photo / wall_play / wall_screen（只改说明）。
-- 只往字典加 / 改说明，不改表结构、不改函数、不改旧事件。没执行前 ao_wall_ball 只被服务端丢弃，不报错。
-- 回滚：update event_definitions set status='deprecated' where event='ao_wall_ball';（只往前，不删行）
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('ao_view','看球','看球页里换到一个位置（首页 / 全部场次 / 场次页 / 球员页 / 帖子页 / 现场墙、墙上大图、放映、大屏）','page(home/schedule/session/player/post/wall/wall_photo/wall_play/wall_screen), key(场次键或球员键；只有 session、player 带)','client','active',null),
 ('ao_wall_ball','看球','现场墙给照片送一颗网球 / 收回的结果（不记是谁的照片）','on, ok, reason(失败时的错误码)','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props, category=excluded.category;
insert into schema_migrations(version) values ('20270180_ao_wall_events') on conflict do nothing;
