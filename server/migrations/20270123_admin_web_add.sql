-- 网页新增管理员 + 首次登录强制改密码（#195，迁移 20270123_admin_web_add）：
--   · admin_users.must_change_pw：网页新增的账号先为 true；改过密码才能做别的事（接口层拦）
--   · admin_add_web：同 admin_add（权限 admin.manage、要理由、留痕）再打上标记
--   · admin_password_hash / admin_password_change：本人改自己的密码（旧密码在接口层核对）；改完撤销其它会话
--   纯新增列和函数、替换 admin_session_check（多回一个 must_change），可重复运行。
alter table admin_users add column if not exists must_change_pw boolean not null default false;

create or replace function admin_session_check(p_token_hash text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s admin_sessions; a admin_users;
begin
  select * into s from admin_sessions where token_hash = p_token_hash;
  if not found or s.revoked_at is not null or s.expires_at <= now() or s.last_seen_at <= now() - interval '1 hour' then perform nbq_err('admin_session_expired'); end if;
  select * into a from admin_users where id = s.admin_id;
  if a.disabled then perform nbq_err('admin_session_expired'); end if;
  update admin_sessions set last_seen_at = now() where id = s.id;
  return jsonb_build_object('id', a.id, 'role', a.role, 'name', a.name, 'cities', a.cities, 'must_change', a.must_change_pw, 'db_role', case when a.role = 'viewer' then 'nbq_viewer' else 'nbq_admin' end);
end $$;

create or replace function admin_add_web(p_email text, p_name text, p_role text, p_password_hash text, p_totp_secret text, p_recovery_hashes text[], p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  if exists (select 1 from admin_users where lower(email) = lower(p_email)) then perform nbq_err('invalid', 'exists'); end if;
  nid := admin_add(p_email, p_name, p_role, p_password_hash, p_totp_secret, p_recovery_hashes, p_reason);
  update admin_users set must_change_pw = true where id = nid;
  return nid;
end $$;
create or replace function admin_password_hash() returns text language sql stable security definer set search_path = public as $$
  select password_hash from admin_users where id = nbq_admin_id() and not disabled
$$;
create or replace function admin_password_change(p_hash text, p_keep_token_hash text) returns void language plpgsql security definer set search_path = public as $$
declare a uuid := nbq_admin_id();
begin
  update admin_users set password_hash = p_hash, must_change_pw = false, failed_logins = 0 where id = a and not disabled;
  if not found then perform nbq_err('admin_session_expired'); end if;
  update admin_sessions set revoked_at = now() where admin_id = a and revoked_at is null and token_hash <> p_keep_token_hash;
  insert into admin_audit_log(admin_id, action, ip) values (a, 'password.change', nullif(current_setting('nbq.admin_ip', true), '')::inet);
end $$;
-- 改密码时旧密码错：和登录失败一样计数；累计 5 次锁 15 分钟并撤销全部会话（偷到的会话不能无限猜旧密码）
create or replace function admin_password_fail() returns void language plpgsql security definer set search_path = public as $$
declare a uuid := nbq_admin_id(); n int;
begin
  update admin_users set failed_logins = failed_logins + 1,
         locked_until = case when failed_logins + 1 >= 5 then now() + interval '15 minutes' else locked_until end where id = a returning failed_logins into n;
  if not found then perform nbq_err('admin_session_expired'); end if;
  if n >= 5 then update admin_sessions set revoked_at = now() where admin_id = a and revoked_at is null; end if;
  insert into admin_audit_log(admin_id, action, ip) values (a, 'password.fail', nullif(current_setting('nbq.admin_ip', true), '')::inet);
end $$;
revoke execute on function admin_password_fail() from public, anon, authenticated, nbq_user, nbq_service, nbq_admin, nbq_viewer;
grant execute on function admin_password_fail() to nbq_admin, nbq_viewer;
revoke execute on function admin_add_web(text, text, text, text, text, text[], text), admin_password_hash(), admin_password_change(text, text) from public, anon, authenticated, nbq_user, nbq_service, nbq_admin, nbq_viewer;
grant execute on function admin_add_web(text, text, text, text, text, text[], text) to nbq_admin;
grant execute on function admin_password_hash(), admin_password_change(text, text) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20270123_admin_web_add') on conflict do nothing;
