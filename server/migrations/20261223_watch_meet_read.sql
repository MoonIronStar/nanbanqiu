-- 一月看球（#1006，ADR 0028，第三批）：读约看信息（帖子列表 / 详情用）。可重复运行，纯新增。
--   · 只返回看得到的约看帖（sb_post_public）；off_ao_meet 开着返回空
--   · 人数对所有人可见；成员名单只给登录用户，且过滤掉和我互相屏蔽的人（§4.5）；组线程号只给在组成员
create or replace function api_watch_meets(p_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_uid();
begin
  if exists (select 1 from app_switches where key = 'off_ao_meet' and is_on) then return '{}'::jsonb; end if;
  return coalesce((select jsonb_object_agg(w.post_id, jsonb_build_object(
      'at', to_char(w.meet_at, 'HH24:MI'), 'place', w.meet_place, 'capacity', w.capacity,
      'count', (select count(*) from watch_member m where m.post_id = w.post_id and m.left_at is null),
      'cancelled', w.cancelled_at is not null, 'closed', w.cancelled_at is not null or watch_session_over(w.session_key),
      'joined', exists (select 1 from watch_member m where m.post_id = w.post_id and m.user_id = u and m.left_at is null),
      'removed', exists (select 1 from watch_member m where m.post_id = w.post_id and m.user_id = u and m.removed),
      'thread', case when exists (select 1 from watch_member m where m.post_id = w.post_id and m.user_id = u and m.left_at is null) then w.thread_id end,
      'members', case when u is not null then coalesce((select jsonb_agg(m.user_id order by m.is_host desc, m.joined_at) from watch_member m
        where m.post_id = w.post_id and m.left_at is null and not is_blocked(u, m.user_id)), '[]'::jsonb) end))
    from watch_post w where w.post_id = any(p_ids) and w.meet_at is not null and sb_post_public(w.post_id, u)), '{}'::jsonb);
end $$;
revoke execute on function api_watch_meets(uuid[]) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_watch_meets(uuid[]) to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20261223_watch_meet_read') on conflict do nothing;
