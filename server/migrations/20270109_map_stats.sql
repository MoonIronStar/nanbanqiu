-- 后台「地图」统计页（网球墙 / 公共网球场；依赖 20270108_map_events 的前台事件）。可重复运行；纯新增 5 个只读统计函数，不改表、不改旧函数。
--   口径：人 = 登录用户 id，没登录用匿名设备（同 people_between）；事件按 props.layer 分层；内部账号（internal_users）一律排除，事件和点都排除；
--   时间 = [p_from, p_to)；漏斗每一步只算「上一步里也出现过」的人；只返回数字和公开的点名，不返回任何用户标识。
--   map_stat_kpis     一行数字：打开 / 点开点 / 标点 / 感受 / 分享 + 窗口内新增的点和感受（库表，不依赖埋点，埋点上线前也有数）
--   map_stat_funnel   打开地图 → 点开一个点 → 标了点或写了感受（成功）→ 标的点已通过审核
--   map_stat_hot_places  被点开最多的已验证的点（前 20）
--   map_stat_review   审核：窗口内提交的点的结果、处理中位用时、现在还在等的点和最久等了多久（库表）
--   map_stat_days     按墨尔本日期的每天走势
-- 回退：drop function map_stat_kpis(text, timestamptz, timestamptz), map_stat_funnel(…), map_stat_hot_places(…), map_stat_review(…), map_stat_days(…);
create or replace function map_stat_kpis(p_layer text, p_from timestamptz, p_to timestamptz)
returns table(opens bigint, open_people bigint, share_opens bigint, pin_opens bigint, pin_people bigint, place_start_people bigint,
              place_submits bigint, place_fails bigint, feel_submits bigint, feel_fails bigint, shares bigint, new_places bigint, new_feels bigint)
language sql stable security definer set search_path = public as $$
  with e as (select ev.event, ev.props, coalesce(ev.user_id::text, 'anon:' || ev.anon_id) as who
               from events ev
              where ev.event in ('map_open', 'map_pin_open', 'map_place_start', 'map_place_submit', 'map_feel_submit', 'map_share')
                and ev.occurred_at >= p_from and ev.occurred_at < p_to and ev.props->>'layer' = p_layer and not is_internal_user(ev.user_id))
  select count(*) filter (where event = 'map_open'),
         count(distinct who) filter (where event = 'map_open'),
         count(*) filter (where event = 'map_open' and props->>'via' = 'share'),
         count(*) filter (where event = 'map_pin_open'),
         count(distinct who) filter (where event = 'map_pin_open'),
         count(distinct who) filter (where event = 'map_place_start'),
         count(*) filter (where event = 'map_place_submit' and props->>'ok' = 'true'),
         count(*) filter (where event = 'map_place_submit' and props->>'ok' = 'false'),
         count(*) filter (where event = 'map_feel_submit' and props->>'ok' = 'true'),
         count(*) filter (where event = 'map_feel_submit' and props->>'ok' = 'false'),
         count(*) filter (where event = 'map_share'),
         (select count(*) from map_places pl where pl.layer = p_layer and pl.created_at >= p_from and pl.created_at < p_to and not is_internal_user(pl.submitted_by)),
         (select count(*) from map_place_posts m join map_places pl on pl.id = m.place_id join sb_posts s on s.id = m.post_id
           where pl.layer = p_layer and s.created_at >= p_from and s.created_at < p_to and s.deleted_at is null and not is_internal_user(s.user_id))
    from e
$$;

create or replace function map_stat_funnel(p_layer text, p_from timestamptz, p_to timestamptz)
returns table(step int, name text, people bigint) language sql stable security definer set search_path = public as $$
  with e as (select ev.event, ev.props, coalesce(ev.user_id::text, 'anon:' || ev.anon_id) as who
               from events ev
              where ev.event in ('map_open', 'map_pin_open', 'map_place_submit', 'map_feel_submit')
                and ev.occurred_at >= p_from and ev.occurred_at < p_to and ev.props->>'layer' = p_layer and not is_internal_user(ev.user_id)),
       a as (select distinct who from e where event = 'map_open'),
       b as (select distinct who from e where event = 'map_pin_open' and who in (select who from a)),
       c as (select distinct who from e where event in ('map_place_submit', 'map_feel_submit') and props->>'ok' = 'true' and who in (select who from b)),
       d as (select distinct pl.submitted_by::text as who from map_places pl
              where pl.layer = p_layer and pl.status = 'verified' and pl.created_at >= p_from and pl.created_at < p_to and pl.submitted_by::text in (select who from c))
  select 1, '打开地图', (select count(*) from a) union all
  select 2, '点开了一个点', (select count(*) from b) union all
  select 3, '标了点或写了感受', (select count(*) from c) union all
  select 4, '标的点通过了审核', (select count(*) from d)
$$;

create or replace function map_stat_hot_places(p_layer text, p_from timestamptz, p_to timestamptz)
returns table(place_no bigint, name text, suburb text, views bigint, people bigint, feels bigint)
language sql stable security definer set search_path = public as $$
  with v as (select (ev.props->>'place_no')::bigint as no, count(*) as views, count(distinct coalesce(ev.user_id::text, 'anon:' || ev.anon_id)) as people
               from events ev
              where ev.event = 'map_pin_open' and ev.occurred_at >= p_from and ev.occurred_at < p_to and ev.props->>'layer' = p_layer
                and ev.props->>'place_no' ~ '^[0-9]{1,9}$' and not is_internal_user(ev.user_id)
              group by 1)
  select pl.no, coalesce(pl.name, '（未命名）'), pl.suburb, v.views, v.people,
         (select count(*) from map_place_posts m join sb_posts s on s.id = m.post_id
           where m.place_id = pl.id and s.created_at >= p_from and s.created_at < p_to and s.deleted_at is null and not is_internal_user(s.user_id))
    from v join map_places pl on pl.no = v.no and pl.layer = p_layer and pl.status = 'verified'
   order by v.views desc, pl.no limit 20
$$;

create or replace function map_stat_review(p_layer text, p_from timestamptz, p_to timestamptz)
returns table(submitted bigint, verified bigint, rejected bigint, merged bigint, median_hours numeric, pending_now bigint, oldest_pending_hours numeric)
language sql stable security definer set search_path = public as $$
  select count(*) filter (where pl.created_at >= p_from and pl.created_at < p_to),
         count(*) filter (where pl.created_at >= p_from and pl.created_at < p_to and pl.status = 'verified'),
         count(*) filter (where pl.created_at >= p_from and pl.created_at < p_to and pl.status = 'rejected'),
         count(*) filter (where pl.created_at >= p_from and pl.created_at < p_to and pl.status = 'merged'),
         round((percentile_cont(0.5) within group (order by extract(epoch from pl.reviewed_at - pl.created_at) / 3600.0)
                filter (where pl.created_at >= p_from and pl.created_at < p_to and pl.reviewed_at is not null))::numeric, 1),
         count(*) filter (where pl.status = 'pending'),
         round((extract(epoch from now() - min(pl.created_at) filter (where pl.status = 'pending')) / 3600.0)::numeric, 1)
    from map_places pl where pl.layer = p_layer and not is_internal_user(pl.submitted_by)
$$;

create or replace function map_stat_days(p_layer text, p_from timestamptz, p_to timestamptz)
returns table(day date, opens bigint, people bigint, pin_opens bigint, submits bigint)
language sql stable security definer set search_path = public as $$
  select (ev.occurred_at at time zone 'Australia/Melbourne')::date as day,
         count(*) filter (where ev.event = 'map_open'),
         count(distinct coalesce(ev.user_id::text, 'anon:' || ev.anon_id)) filter (where ev.event = 'map_open'),
         count(*) filter (where ev.event = 'map_pin_open'),
         count(*) filter (where ev.event in ('map_place_submit', 'map_feel_submit') and ev.props->>'ok' = 'true')
    from events ev
   where ev.event in ('map_open', 'map_pin_open', 'map_place_submit', 'map_feel_submit') and ev.occurred_at >= p_from and ev.occurred_at < p_to
     and ev.props->>'layer' = p_layer and not is_internal_user(ev.user_id)
   group by 1 order by 1
$$;

revoke execute on function map_stat_kpis(text, timestamptz, timestamptz), map_stat_funnel(text, timestamptz, timestamptz), map_stat_hot_places(text, timestamptz, timestamptz),
  map_stat_review(text, timestamptz, timestamptz), map_stat_days(text, timestamptz, timestamptz) from public, nbq_user, nbq_service;
grant execute on function map_stat_kpis(text, timestamptz, timestamptz), map_stat_funnel(text, timestamptz, timestamptz), map_stat_hot_places(text, timestamptz, timestamptz),
  map_stat_review(text, timestamptz, timestamptz), map_stat_days(text, timestamptz, timestamptz) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20270109_map_stats') on conflict do nothing;
