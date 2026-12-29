-- 游戏化 P2（方案 §6）：善意送达。只送正向的好印象；不署名；次日上午 9 点（本人城市时间）合并送到；有屏蔽关系的不计。
--   api_my_moments 增加「善意」一类；api_my_kindness = 「收下的好意」按印象聚合。只加不改，可重复执行。

-- 现在能送达的好印象：当地最近一个 09:00 之前「那一天 0 点」以前给出的
create or replace function nbq_kind_cutoff(p_uid uuid) returns timestamptz language sql stable security definer set search_path = public as $$
  select (date_trunc('day', (now() at time zone tz) - interval '9 hours')) at time zone tz
  from (select city_tz((select home_city from users where id = p_uid)) as tz) x
$$;
create or replace function nbq_kind_rows(p_uid uuid, p_before timestamptz) returns table(from_id uuid, kinds impression_kind[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.from_id, m.kinds, m.created_at from impressions m
  where m.to_id = p_uid and m.created_at < p_before
    and not exists (select 1 from blocks b where (b.blocker_id = p_uid and b.blocked_id = m.from_id) or (b.blocker_id = m.from_id and b.blocked_id = p_uid))
$$;
revoke execute on function nbq_kind_cutoff(uuid), nbq_kind_rows(uuid, timestamptz) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

create or replace function nbq_scan_kind(p_uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare first_run boolean := not exists (select 1 from user_moments where user_id = p_uid and kind = 'init' and key = 'kind');
        cut timestamptz := nbq_kind_cutoff(p_uid); n int; fresh int; prev timestamptz; r record; newly boolean := false;
begin
  select count(distinct from_id) into n from nbq_kind_rows(p_uid, cut);
  if first_run then
    -- 上线前已有的好评不逐条补弹：只做一张合集（只有人数，不带日期和场次）
    if n > 0 then
      perform nbq_moment_put(p_uid, 'recap', 'kind', jsonb_build_object('n', n), now(), false);
      perform nbq_moment_put(p_uid, 'kind_first', '', '{}', now(), true);
      foreach fresh in array array[3, 10, 30] loop if n >= fresh then perform nbq_moment_put(p_uid, 'kind_n', fresh::text, jsonb_build_object('n', fresh), now(), true); end if; end loop;
      for r in select k from nbq_kind_rows(p_uid, cut) x cross join unnest(x.kinds) k where k::text in ('kind', 'newbie') group by k having count(distinct x.from_id) >= 5 loop
        perform nbq_moment_put(p_uid, 'trait', r.k::text, '{}', now(), true);
      end loop;
    end if;
    perform nbq_moment_put(p_uid, 'init', 'kind', jsonb_build_object('at', cut), now(), true);
    return;
  end if;
  if n = 0 then return; end if;
  if not exists (select 1 from user_moments where user_id = p_uid and kind = 'kind_first') then
    perform nbq_moment_put(p_uid, 'kind_first', '', '{}', now(), false); newly := true;
  end if;
  -- 这一批：上次送达之后第一次给好评的球友
  select (data->>'at')::timestamptz into prev from user_moments where user_id = p_uid and kind = 'init' and key = 'kind';
  if cut > prev then
    select count(*) into fresh from (select from_id from nbq_kind_rows(p_uid, cut) group by from_id having min(created_at) >= prev) x;
    if fresh > 0 and not newly then
      perform nbq_moment_put(p_uid, 'kind_batch', to_char(cut, 'YYYYMMDD'), jsonb_build_object('n', fresh), now(), false);
    end if;
    update user_moments set data = jsonb_build_object('at', cut) where user_id = p_uid and kind = 'init' and key = 'kind';
  end if;
  foreach fresh in array array[3, 10, 30] loop
    if n >= fresh then perform nbq_moment_put(p_uid, 'kind_n', fresh::text, jsonb_build_object('n', fresh), now(), false); end if;
  end loop;
  for r in select k from nbq_kind_rows(p_uid, cut) x cross join unnest(x.kinds) k where k::text in ('kind', 'newbie') group by k having count(distinct x.from_id) >= 5 loop
    perform nbq_moment_put(p_uid, 'trait', r.k::text, '{}', now(), false);
  end loop;
end $$;
revoke execute on function nbq_scan_kind(uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

create or replace function api_my_moments() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_uid();
begin
  if u is null or not exists (select 1 from users where id = u and status = 'active') then return '[]'::jsonb; end if;
  perform nbq_scan_play(u);
  perform nbq_scan_kind(u);
  update user_moments set seen_at = now() where user_id = u and seen_at is null and created_at < now() - interval '14 days';
  return coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.happened_at desc) from (
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is null)
    union all
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is not null order by happened_at desc limit 200)) x), '[]'::jsonb);
end $$;

create or replace function api_my_kindness() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'people', (select count(distinct from_id) from nbq_kind_rows(nbq_uid(), nbq_kind_cutoff(nbq_uid()))),
    'kinds', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k) from (
      select k::text as k, count(distinct x.from_id) as n from nbq_kind_rows(nbq_uid(), nbq_kind_cutoff(nbq_uid())) x cross join unnest(x.kinds) k group by k) y), '[]'::jsonb))
$$;
revoke execute on function api_my_kindness() from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_my_kindness() to nbq_user, nbq_service;

insert into schema_migrations(version) values ('20270124_moments_kind') on conflict do nothing;
