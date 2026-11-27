-- 内部账号标记（#717 P2 步 2-1，方案 #732；可重复执行，内容与 schema.sql 同名段落一致）。纯新增，不改任何现有对象（ADR 0013）：
--   · internal_users：谁是「内部账号」（所有者 / 共同所有者 / 专用测试号）。单独成表而不是给 users 加列：不改 users 的形状，前台角色天然读不到，回退 = 不再引用即可。
--     不存备注 / 手机号；账号清单只在库里，不进仓库 / Issue。后续统计 / 推送 / 球局可见性排除都读 is_internal_user（2-3、2-4、2-8）。
--   · internal.mark：只有 owner 角色能标记 / 取消，必须填理由，留痕；admin_list_internal 只给 owner 看（昵称 + 编号 + 标记时间，不含手机号）
create table if not exists internal_users (
  user_id   uuid primary key references users(id) on delete cascade,
  marked_at timestamptz not null default now(),
  marked_by uuid references admin_users(id)
);
alter table internal_users enable row level security;
drop policy if exists svc_all on internal_users; create policy svc_all on internal_users to nbq_service using (true) with check (true);
revoke all on internal_users from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select on internal_users to nbq_service;

insert into admin_perms(action, label, roles, need_reason) values
 ('internal.mark', '内部账号：标记 / 取消 / 查看清单', '{owner}', true)
on conflict (action) do update set label = excluded.label, roles = excluded.roles, need_reason = excluded.need_reason;

create or replace function is_internal_user(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from internal_users where user_id = p_user) $$;

create or replace function admin_mark_internal(p_user uuid, p_on boolean, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare adm uuid;
begin
  if p_user is null or p_on is null then perform nbq_err('invalid', 'internal'); end if;
  adm := nbq_admin_act('internal.mark', p_user::text, p_reason, jsonb_build_object('on', p_on));
  if not exists (select 1 from users where id = p_user) then perform nbq_err('not_found'); end if;
  if p_on then insert into internal_users(user_id, marked_by) values (p_user, adm) on conflict (user_id) do nothing;
  else delete from internal_users where user_id = p_user; end if;
end $$;

create or replace function admin_list_internal() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a admin_users; p admin_perms;
begin
  select * into a from admin_users where id = nbq_admin_id();
  if not found or a.disabled then perform nbq_err('admin_session_expired'); end if;
  select * into p from admin_perms where action = 'internal.mark';
  if not found or not (a.role = any(p.roles)) then perform nbq_err('admin_forbidden', 'internal.mark'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', i.user_id, 'nickname', u.nickname, 'member_no', u.member_no, 'marked_at', i.marked_at) order by i.marked_at, u.member_no)
    from internal_users i join users u on u.id = i.user_id), '[]'::jsonb);
end $$;

revoke execute on function is_internal_user(uuid), admin_mark_internal(uuid, boolean, text), admin_list_internal() from public, nbq_user, nbq_viewer;
grant execute on function is_internal_user(uuid) to nbq_admin, nbq_service;
grant execute on function admin_mark_internal(uuid, boolean, text), admin_list_internal() to nbq_admin;

insert into schema_migrations(version) values ('20261201_internal_users') on conflict do nothing;
