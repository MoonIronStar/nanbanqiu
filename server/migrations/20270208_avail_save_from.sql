-- 「留个时间」（Issue #1676）第 8 步：保存事件带上来源（只问一天那种弹层要看保存比例和人均时段数）。只改字典里一行说明，可重复执行。
--   回滚：重跑 20270204_avail_events。
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('avail_save','留个时间','保存时间（n = 0 表示全部清掉）','n, matched(0/1), from','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;

insert into schema_migrations(version) values ('20270208_avail_save_from') on conflict do nothing;
