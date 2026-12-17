-- 一月看球（#1006，ADR 0028，第三批）：读约看信息（帖子列表 / 详情用）。可重复运行，纯新增。
--   · 只返回看得到的约看帖（sb_post_public）；off_ao / off_ao_meet 开着返回空
--   · 人数对所有人可见；成员（people）只给登录用户，且过滤掉和我互相屏蔽的人（§4.5）；组线程号和最新一句只给在组成员；p_people = 名单最多几个（列表 3，详情全部）
create or replace function api_watch_meets(p_ids uuid[], p_people int default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_uid();
begin
  if exists (select 1 from app_switches where key in ('off_ao', 'off_ao_meet') and is_on) then return '{}'::jsonb; end if;
  return coalesce((select jsonb_object_agg(w.post_id, jsonb_build_object(
      'at', to_char(w.meet_at, 'HH24:MI'), 'place', w.meet_place, 'capacity', w.capacity,
      'members', (select count(*) from watch_member m where m.post_id = w.post_id and m.left_at is null),
      'cancelled', w.cancelled_at is not null, 'closed', w.cancelled_at is not null or watch_session_over(w.session_key),
      'joined', me.in_group, 'removed', me.removed,
      'thread', case when me.in_group then w.thread_id end,
      'last', case when me.in_group then (select jsonb_build_object('body', x.body, 'at', x.created_at, 'sender', x.sender_id) from messages x
        where x.thread_id = w.thread_id and (not x.hidden or x.sender_id = u) order by x.id desc limit 1) end,
      'people', case when u is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', t.user_id, 'is_host', t.is_host) order by t.is_host desc, t.joined_at)
        from (select m.user_id, m.is_host, m.joined_at from watch_member m where m.post_id = w.post_id and m.left_at is null and not is_blocked(u, m.user_id)
          order by m.is_host desc, m.joined_at limit p_people) t), '[]'::jsonb) end))
    from watch_post w
    cross join lateral (select coalesce(bool_or(m.left_at is null), false) as in_group, coalesce(bool_or(m.removed), false) as removed
      from watch_member m where m.post_id = w.post_id and m.user_id = u) me
    where w.post_id = any(p_ids) and w.meet_at is not null and sb_post_public(w.post_id, u)), '{}'::jsonb);
end $$;
revoke execute on function api_watch_meets(uuid[], int) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_watch_meets(uuid[], int) to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20261223_watch_meet_read') on conflict do nothing;
