-- 游戏化 P0b（docs/design/美好时刻_游戏化方案.md §8.2）：成就数字和球友等级只在数据库算一处。
--   nbq_user_stats(uid) = 全部历史的场次 / 早晚场 / 场地 / 球场 / 固定搭子 / 连续周 / 好评人数 / 爽约，加现行 v3 等级（1–5，和前台 JOURNEY 同口径）；
--   api_my_stats()      = 只给本人：返回上面的结果，并把 users.level 写成当前值、user_level_log 记首次达到（回落不记不通知）。
--   只加不改，可重复执行，不改任何已有数据结构。

create or replace function nbq_user_stats(p_uid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with c as (
    select v.game_id, v.role, v.venue_id, v.starts_at, v.starts_at at time zone city_tz(ve.city) as wall, coalesce(ve.surfaces[1]::text, 'hard') as surface
    from v_counted_games v join venues ve on ve.id = v.venue_id where v.user_id = p_uid),
  co as (
    select p.user_id, count(*) as n from c join game_participants p on p.game_id = c.game_id and p.user_id <> p_uid and p.status = 'approved' group by p.user_id),
  wk as (select distinct date_trunc('week', wall)::date as w from c),
  now_wk as (select date_trunc('week', now() at time zone city_tz((select home_city from users where id = p_uid)))::date as w),
  -- 本周还没打不算中断：从本周或上周往前数连续的周
  top as (select case when exists (select 1 from wk, now_wk where wk.w = now_wk.w) then (select w from now_wk) else (select w - 7 from now_wk) end as w),
  streak as (select count(*) as n from (select wk.w, row_number() over (order by wk.w desc) as rn from wk, top where wk.w <= top.w) x, top where x.w = top.w - (x.rn::int - 1) * 7),
  ns as (select count(*) as n, count(*) filter (where starts_at > now() - interval '90 days') as recent from v_confirmed_noshow where user_id = p_uid),
  late as (select count(*) as n from game_participants p join games g on g.id = p.game_id
           where p.user_id = p_uid and p.status = 'left' and p.left_at > g.starts_at - interval '24 hours' and p.left_at <= g.starts_at),
  s as (
    select (select count(*) from c)::int as played,
           (select count(*) from c where role = 'host')::int as hosted,
           (select count(*) from c where extract(hour from wall) * 60 + extract(minute from wall) >= 19 * 60)::int as night,
           (select count(*) from c where extract(hour from wall) * 60 + extract(minute from wall) <= 8 * 60)::int as early,
           (select count(distinct surface) from c where surface <> 'synthetic')::int as surfaces,
           (select count(distinct venue_id) from c)::int as clubs,
           (select venue_id from c group by venue_id order by count(*) desc, max(starts_at) desc limit 1) as top_venue_id,
           coalesce((select max(n) from co), 0)::int as partner,
           (select count(*) from co)::int as mates,
           (select n from streak)::int as streak,
           (select count(distinct from_id) from impressions where to_id = p_uid)::int as kudos,
           (select n from ns)::int as noshow,
           (select recent from ns)::int as noshow_recent,
           (select n from late)::int as late,
           exists (select 1 from reports where target_type = 'user' and target_id = p_uid::text and status = 'actioned' and created_at > now() - interval '180 days') as reported),
  r as (
    select s.*,
           case when s.played = 0 then 1.0 else s.played::numeric / (s.played + s.noshow + 0.5 * s.late) end as att,
           (s.kudos + 1)::numeric / (greatest(s.mates, s.kudos) + 4) as rate
    from s),
  -- 逐级满足：第一个不达标的门槛之前的最高级
  lv as (
    select case
      when not (r.played >= 20) then 1
      when not (r.played >= 50 and r.att >= 0.90 and r.rate >= 0.30 and r.kudos >= 10) then 2
      when not (r.played >= 100 and r.att >= 0.95 and r.rate >= 0.40 and r.kudos >= 25) then 3
      when not (r.played >= 200 and r.att >= 0.98 and r.rate >= 0.50 and r.kudos >= 50 and not r.reported) then 4
      else 5 end as n
    from r)
  select (to_jsonb(r) - 'att' - 'rate' - 'reported')
         || jsonb_build_object('level', least(lv.n, case when r.noshow_recent >= 4 then 2 when r.noshow_recent >= 2 then 3 else 5 end))
  from r, lv
$$;
revoke execute on function nbq_user_stats(uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant execute on function nbq_user_stats(uuid) to nbq_service;

create or replace function api_my_stats() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_uid(); st jsonb; lv smallint;
begin
  if u is null or not exists (select 1 from users where id = u) then return null; end if;
  st := nbq_user_stats(u); lv := (st->>'level')::smallint;
  update users set level = lv where id = u and level is distinct from lv;
  if lv > 1 then insert into user_level_log (user_id, level) values (u, lv) on conflict do nothing; end if;
  return st;
end $$;
revoke execute on function api_my_stats() from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_my_stats() to nbq_user, nbq_service;

insert into schema_migrations(version) values ('20270122_user_stats') on conflict do nothing;
