-- 「留个时间」（Issue #1676）第 4 步：埋点事件名进字典。只加行，可重复执行。
-- 只记动作和数量：不记对方是谁、不记位置。回滚：update event_definitions set status='deprecated' where event like 'avail\_%';
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('avail_open','留个时间','打开选时间的弹层','from(empty/nudge/full/me/status/create/moment)','client','active',null),
 ('avail_save','留个时间','保存时间（n = 0 表示全部清掉）','n, matched(0/1)','client','active',null),
 ('avail_nudge','留个时间','首页提示条：出现 / 点开 / 关掉','act(shown/tap/dismiss)','client','active',null),
 ('avail_intro','留个时间','打开引荐弹层','','client','active',null),
 ('avail_answer','留个时间','回答引荐','a(yes/no/withdraw), made(0/1)','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;
insert into schema_migrations(version) values ('20270204_avail_events') on conflict do nothing;
