-- 20270173 俱乐部场次埋点的事件字典（可重复执行，内容与 schema.sql 同名行一致）。只往字典加事件名；不改表结构和函数。
-- 回滚：update event_definitions set status='deprecated' where event in ('social_list', 'social_open', 'social_act', 'social_feedback');（只往前，不删行）
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('social_list','发现','看到发现页的俱乐部场次（每次打开页面每个日期一次）','off, n','client','active',null),
 ('social_open','发现','打开俱乐部场次详情','no, via(app/link)','client','active',null),
 ('social_act','发现','在详情里点了下一步（打电话 / 报名 / 官网 / 分享 / 纠错）','no, act(call/join/site/link/share/fix)','client','active',null),
 ('social_feedback','发现','去过之后回答「和写的一样吗」','no, ans(same/time/price/closed/nogo)','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props, category=excluded.category;
insert into schema_migrations(version) values ('20270173_social_events') on conflict do nothing;
