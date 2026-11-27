-- 登录丢失事件（#732 2-5，可重复执行；内容与 schema.sql 同名段落一致）。只动事件字典：加 login_lost 一个事件（事件名新增、不改旧事件）。
-- 不改任何表结构和接口；事件只带原因码（revoked / parse / partial_clear），不带账号标识；前台只在开了 NBQ_LOGINSAFE_ON 的设备上记。
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('login_lost','登录','登录丢失（只在开了 NBQ_LOGINSAFE_ON 的设备上记；不带账号标识；主动退出不算）','reason(revoked/parse/partial_clear)','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;
insert into schema_migrations(version) values ('20261202_login_lost_event') on conflict do nothing;
