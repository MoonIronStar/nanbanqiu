-- 越权请求进审计（#45，迁移 20270119_admin_denied）：admin_forbidden 时事务会回滚，记在原事务里会丢，
--   所以接口层在回滚之后另开一个事务调 admin_denied_note。同一管理员同一路由同一权限 1 分钟内只记一条（审计只追加、删不掉，挡刷屏）。
--   纯新增、可重复运行；不改表、不改数据。

create or replace function admin_denied_note(p_admin uuid, p_perm text, p_route text, p_ip inet default null) returns void
language plpgsql security definer set search_path = public as $$
declare d jsonb := jsonb_build_object('perm', left(coalesce(p_perm, ''), 60), 'route', left(coalesce(p_route, ''), 60));
begin
  if not exists (select 1 from admin_users where id = p_admin) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_admin::text || d::text, 0));   -- 查重和插入之间不让并发请求插队
  if exists (select 1 from admin_audit_log where admin_id = p_admin and action = 'denied' and detail = d and at > now() - interval '1 minute') then return; end if;
  insert into admin_audit_log(admin_id, action, detail, ip) values (p_admin, 'denied', d, p_ip);
end $$;

revoke execute on function admin_denied_note(uuid, text, text, inet) from public, anon, authenticated, nbq_user, nbq_service, nbq_admin, nbq_viewer;
grant execute on function admin_denied_note(uuid, text, text, inet) to nbq_admin_api;

insert into schema_migrations(version) values ('20270119_admin_denied') on conflict do nothing;
