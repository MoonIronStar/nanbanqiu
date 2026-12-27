-- 后台通行密钥（#46，迁移 20270122_admin_passkeys）：Touch ID / Face ID 作第二步验证；TOTP 和恢复码照旧可用。
--   · admin_passkeys：凭据编号、公钥（SPKI，base64url）、签名计数；注册 / 删除写审计
--   · admin_challenges：一次性挑战，5 分钟过期，用一次即删；库里只存 sha256
--   · 登录前要用的三个函数只给 nbq_admin_api；自己管理自己的通行密钥给两个后台角色（按 nbq_admin_id() 认人）
--   纯新增、可重复运行。

create table if not exists admin_passkeys (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references admin_users(id),
  cred_id     text not null unique,
  public_key  text not null,
  sign_count  bigint not null default 0,
  name        text not null,
  created_at  timestamptz not null default now(),
  last_used_at timestamptz
);
create table if not exists admin_challenges (
  challenge_hash text primary key,
  admin_id   uuid not null references admin_users(id),
  kind       text not null check (kind in ('reg','auth')),
  expires_at timestamptz not null
);
alter table admin_passkeys enable row level security;
alter table admin_challenges enable row level security;
revoke all on admin_passkeys, admin_challenges from public, anon, authenticated, nbq_user, nbq_service, nbq_admin, nbq_viewer, nbq_admin_api;

create or replace function admin_pk_challenge(p_admin uuid, p_kind text, p_hash text) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from admin_challenges where expires_at < now();
  insert into admin_challenges(challenge_hash, admin_id, kind, expires_at) values (p_hash, p_admin, p_kind, now() + interval '5 minutes');
end $$;
-- 用一次即删；过期、别人的、别的用途都算没有
create or replace function admin_pk_take(p_admin uuid, p_kind text, p_hash text) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from admin_challenges where challenge_hash = p_hash and admin_id = p_admin and kind = p_kind and expires_at > now();
  get diagnostics n = row_count; return n = 1;
end $$;
create or replace function admin_pk_keys(p_admin uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cred_id', cred_id, 'public_key', public_key, 'sign_count', sign_count) order by created_at), '[]') from admin_passkeys where admin_id = p_admin
$$;
-- 签名计数倒退 = 密钥可能被复制：拒绝。苹果设备的计数一直是 0，两边都是 0 时放行
create or replace function admin_pk_used(p_id uuid, p_count bigint) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update admin_passkeys set sign_count = p_count, last_used_at = now() where id = p_id and (p_count > sign_count or (p_count = 0 and sign_count = 0));
  get diagnostics n = row_count; return n = 1;
end $$;

-- 登录后自己管理
create or replace function admin_pk_list() returns table(id uuid, name text, cred_id text, created_at timestamptz, last_used_at timestamptz) language sql stable security definer set search_path = public as $$
  select id, name, cred_id, created_at, last_used_at from admin_passkeys where admin_id = nbq_admin_id() order by created_at
$$;
create or replace function admin_pk_add(p_cred text, p_key text, p_name text) returns uuid language plpgsql security definer set search_path = public as $$
declare a uuid := nbq_admin_id(); k uuid;
begin
  if a is null or not exists (select 1 from admin_users where id = a and not disabled) then perform nbq_err('admin_session_expired'); end if;
  if (select count(*) from admin_passkeys where admin_id = a) >= 10 then perform nbq_err('invalid', 'too_many'); end if;
  insert into admin_passkeys(admin_id, cred_id, public_key, name) values (a, p_cred, p_key, left(btrim(p_name), 40)) on conflict (cred_id) do nothing returning id into k;
  if k is null then perform nbq_err('invalid', 'exists'); end if;
  insert into admin_audit_log(admin_id, action, target, ip) values (a, 'passkey.add', k::text, nullif(current_setting('nbq.admin_ip', true), '')::inet);
  return k;
end $$;
create or replace function admin_pk_delete(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare a uuid := nbq_admin_id(); n int;
begin
  delete from admin_passkeys where id = p_id and admin_id = a;
  get diagnostics n = row_count;
  if n = 0 then perform nbq_err('not_found'); end if;
  insert into admin_audit_log(admin_id, action, target, ip) values (a, 'passkey.delete', p_id::text, nullif(current_setting('nbq.admin_ip', true), '')::inet);
end $$;

revoke execute on function admin_pk_challenge(uuid, text, text), admin_pk_take(uuid, text, text), admin_pk_keys(uuid), admin_pk_used(uuid, bigint),
  admin_pk_list(), admin_pk_add(text, text, text), admin_pk_delete(uuid) from public, anon, authenticated, nbq_user, nbq_service, nbq_admin, nbq_viewer;
grant execute on function admin_pk_challenge(uuid, text, text), admin_pk_take(uuid, text, text), admin_pk_keys(uuid), admin_pk_used(uuid, bigint) to nbq_admin_api;
grant execute on function admin_pk_challenge(uuid, text, text), admin_pk_take(uuid, text, text), admin_pk_list(), admin_pk_add(text, text, text), admin_pk_delete(uuid) to nbq_admin, nbq_viewer;

-- 通行密钥第一步里密码验证通过也留痕（否则拿这个接口试密码只有失败有记录）
create or replace function admin_pk_password_ok(p_admin uuid, p_ip inet default null) returns void language sql security definer set search_path = public as $$
  insert into admin_audit_log(admin_id, action, detail, ip) values (p_admin, 'login.password', '{}', p_ip)
$$;
revoke execute on function admin_pk_password_ok(uuid, inet) from public, anon, authenticated, nbq_user, nbq_service, nbq_admin, nbq_viewer;
grant execute on function admin_pk_password_ok(uuid, inet) to nbq_admin_api;

-- 停用账号时一并删通行密钥和挑战（函数体同原版，只加末尾两条删除）
create or replace function admin_update(p_admin uuid, p_role text, p_disable boolean, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare me uuid; t admin_users; owners int;
begin
  select * into t from admin_users where id = p_admin for update;
  if not found then perform nbq_err('not_found'); end if;
  me := nbq_admin_act('admin.manage', t.email, p_reason, jsonb_build_object('role', p_role, 'disable', p_disable, 'was', t.role));
  if p_admin = me and coalesce(p_disable, false) then perform nbq_err('admin_last_owner', 'self'); end if;
  select count(*) into owners from admin_users where role = 'owner' and not disabled and id <> p_admin;
  if t.role = 'owner' and (coalesce(p_disable, false) or coalesce(p_role, 'owner') <> 'owner') and owners = 0 then perform nbq_err('admin_last_owner'); end if;
  update admin_users set role = coalesce(p_role, role),
         disabled = coalesce(p_disable, disabled), disabled_at = case when p_disable then now() when p_disable is false then null else disabled_at end,
         disabled_reason = case when p_disable then btrim(p_reason) when p_disable is false then null else disabled_reason end where id = p_admin;
  if p_disable then update admin_sessions set revoked_at = now() where admin_id = p_admin and revoked_at is null; end if;
  if p_disable then   -- 停用即删通行密钥和未用的挑战：恢复账号后要重新绑定，丢失 / 被盗设备上的密钥不会跟着复活
    delete from admin_passkeys where admin_id = p_admin;
    delete from admin_challenges where admin_id = p_admin;
  end if;
end $$;

insert into schema_migrations(version) values ('20270122_admin_passkeys') on conflict do nothing;
