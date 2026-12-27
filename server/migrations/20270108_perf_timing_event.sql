-- 耗时埋点（#1630 第 1 项；可重复执行，内容与 schema.sql 同名行一致）。只加一个事件名到字典；不改表结构、不改函数。
-- 回滚：update event_definitions set status='deprecated' where event='perf_timing';（只往前，不删行）
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('perf_timing','访问','页面切换 / 打开会话用了多久（只记毫秒）','kind(tab/chat/push_warm/push_cold), ms, tab','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;
insert into schema_migrations(version) values ('20270108_perf_timing_event') on conflict do nothing;
