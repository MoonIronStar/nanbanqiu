-- 事件字典补三条 props 说明（#1274；owner_todo a2hs-props-backfill，HAN 12-15 同意改成迁移）。
-- 20261203_a2hs_events.sql 结尾这 3 条 update 是那份迁移在正式库执行之后才加的，正式库因此没有；值与 schema.sql 一致。
-- 只改后台接口 event_defs 的说明文字，不动任何数据；可重复运行。
update event_definitions set props='env, via(gate/other)' where event='a2hs_open';
update event_definitions set props='via(gate/other)' where event in ('a2hs_go','a2hs_back');
update event_definitions set props='trigger(apply/create/invite/chat/manual/sideline/...), gate(skip)' where event='login_open';
insert into schema_migrations(version) values ('20261215_a2hs_props_backfill') on conflict do nothing;
