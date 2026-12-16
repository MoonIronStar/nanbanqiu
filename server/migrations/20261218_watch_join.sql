-- 一月看球 #24（#1006，ADR 0028，第三批）：约看的加入 / 退出 / 移出 / 取消。可重复运行，纯新增（不改旧函数、不改表）。
--   · 加入 = 一个事务：锁父行 watch_post（同 api_sb_reply / gp_guard）→ 查开关、可见、没取消、场次没结束、没被移出、与在组成员无屏蔽 → 锁内数人 → upsert 成员 → 补「我要去」
--   · 已在组再点 = 成功（幂等，不占限频）；退出再加入 = 把 left_at 清空（可能已满）；被移出（removed）不能再加入
--   · 发起人不能退出，只能取消（watch_cannot_join）；取消 = cancelled_at 置位，成员行保留（组变只读、通知成员在 #25）
--   · 开关服务端拦：off_ao、off_ao_meet（加入 / 移出 / 取消；退出不拦，关了也要能走）
--   · 招呼（hello）只校验不落地：第一条组消息要等 #25 的聊天扩展；通知发起人也在 #25
-- 回退：纯新增，前台开关 off_ao_meet 熄灭即可；函数可 drop。
create or replace function watch_meet_gate() returns void language plpgsql stable security definer set search_path = public as $$
begin
  perform watch_gate();
  if exists (select 1 from app_switches where key = 'off_ao_meet' and is_on) then perform nbq_err('watch_off'); end if;
end $$;

-- 锁住约看帖的父行并读出要用的字段；不是约看帖 / 看不到 = not_found
create or replace function watch_meet_lock(p_post uuid, p_uid uuid) returns watch_post language plpgsql security definer set search_path = public as $$
declare w watch_post;
begin
  select * into w from watch_post where post_id = p_post and meet_at is not null for update;
  if not found or not sb_post_public(p_post, p_uid) then perform nbq_err('not_found'); end if;
  return w;
end $$;

create or replace function api_watch_join(p_post uuid, p_hello text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text; w watch_post; m watch_member; n int;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_meet_gate();
  if p_post is null or char_length(coalesce(p_hello, '')) > 60 then perform nbq_err('invalid'); end if;
  if p_hello ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  if p_hello ~ '(转票|出票|加价|收票|转让.{0,3}票|票.{0,3}转让)' then perform nbq_err('watch_ticket_trade'); end if;
  w := watch_meet_lock(p_post, u);
  select * into m from watch_member where post_id = p_post and user_id = u;
  if found and m.left_at is null then return jsonb_build_object('post', p_post, 'joined', true, 'members', (select count(*) from watch_member where post_id = p_post and left_at is null)); end if;
  if found and m.removed then perform nbq_err('watch_cannot_join'); end if;
  if w.cancelled_at is not null or watch_session_over(w.session_key) then perform nbq_err('watch_meet_closed'); end if;
  if exists (select 1 from watch_member x where x.post_id = p_post and x.left_at is null and is_blocked(u, x.user_id)) then perform nbq_err('watch_cannot_join'); end if;
  perform nbq_rate(u::text, 'watch_join');
  select count(*) into n from watch_member where post_id = p_post and left_at is null;
  if n >= least(coalesce(w.capacity, 30), 30) then perform nbq_err('watch_meet_full'); end if;
  insert into watch_member(post_id, user_id) values (p_post, u) on conflict (post_id, user_id) do update set left_at = null, joined_at = now();
  insert into watch_attend(user_id, event_id, session_key) values (u, w.event_id, w.session_key) on conflict do nothing;
  return jsonb_build_object('post', p_post, 'joined', true, 'members', n + 1);
end $$;

create or replace function api_watch_leave(p_post uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text; w watch_post;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_gate();
  if p_post is null then perform nbq_err('invalid'); end if;
  select * into w from watch_post where post_id = p_post and meet_at is not null for update;
  if not found then perform nbq_err('not_found'); end if;
  if exists (select 1 from watch_member where post_id = p_post and user_id = u and is_host) then perform nbq_err('watch_cannot_join'); end if;
  update watch_member set left_at = now() where post_id = p_post and user_id = u and left_at is null;
  return jsonb_build_object('post', p_post, 'joined', false);
end $$;

create or replace function api_watch_remove(p_post uuid, p_user uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text; w watch_post;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_meet_gate();
  if p_post is null or p_user is null then perform nbq_err('invalid'); end if;
  w := watch_meet_lock(p_post, u);
  if not exists (select 1 from sb_posts where id = p_post and user_id = u) then perform nbq_err('not_host'); end if;
  if p_user = u then perform nbq_err('watch_cannot_join'); end if;
  update watch_member set left_at = coalesce(left_at, now()), removed = true where post_id = p_post and user_id = p_user;
  if not found then perform nbq_err('not_found'); end if;
  return jsonb_build_object('post', p_post, 'removed', p_user);
end $$;

create or replace function api_watch_cancel(p_post uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text; w watch_post;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_meet_gate();
  if p_post is null then perform nbq_err('invalid'); end if;
  w := watch_meet_lock(p_post, u);
  if not exists (select 1 from sb_posts where id = p_post and user_id = u) then perform nbq_err('not_host'); end if;
  update watch_post set cancelled_at = coalesce(cancelled_at, now()) where post_id = p_post;
  return jsonb_build_object('post', p_post, 'cancelled', true);
end $$;

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('watch_join_day', 'watch_join', '1 day', 10, false, 'watch_join_limit', '看球：加入约看，每天 10 次（已在组再点不计）')
on conflict (rule) do nothing;

revoke execute on function watch_meet_gate(), watch_meet_lock(uuid, uuid), api_watch_join(uuid, text), api_watch_leave(uuid), api_watch_remove(uuid, uuid), api_watch_cancel(uuid) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_watch_join(uuid, text), api_watch_leave(uuid), api_watch_remove(uuid, uuid), api_watch_cancel(uuid) to nbq_user, nbq_service;
grant execute on function watch_meet_gate(), watch_meet_lock(uuid, uuid) to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20261218_watch_join') on conflict do nothing;
