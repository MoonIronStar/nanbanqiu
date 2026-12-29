
-- ============ Club Social 重复场次规则（迁移 20270211_social_dup_rule，内容与迁移文件一致） ============
-- 20270211 Club Social 每日检查：同球场同时段同人群，但水平和参加方式都写明且都不同的，不再算重复（#2013）
-- 只替换一个只读函数，不改表、不改数据，可重复运行；权限沿用（create or replace 不动授权）。回退：重跑 20270172 里的同名函数。

create or replace function svc_social_invariants() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return (
  with live as (select s.*, v.location, v.geo_source, coalesce(v.city, 'melb') as city from venue_sessions s join venues v on v.id = s.venue_id where s.status = 'active'),
  bad as (
    select 'no_source' as k, no from live s where not exists (select 1 from venue_sources x where x.id = s.source_id)
    union all select 'no_start', no from live s where not exists (select 1 from venue_session_times t where t.session_id = s.id and t.start_time is not null)
    union all select 'stale', no from live where verified_at is null or verified_at < mel_today() - 120
    union all select 'outside_city', no from live where city = 'melb' and not (st_y(location::geometry) between -38.6 and -37.4 and st_x(location::geometry) between 144.3 and 145.9)
    union all select 'duplicate', a.no from live a where exists (select 1 from live b join venue_session_times tb on tb.session_id = b.id join venue_session_times ta on ta.session_id = a.id
       where b.venue_id = a.venue_id and b.id < a.id and b.audience = a.audience and ta.dow = tb.dow and ta.start_time is not distinct from tb.start_time
         -- 水平和参加方式两样都写明且都不同 = 两个组（例：中高级要预约 / 所有水平直接来，#2013）；有一样没写清或相同仍算重复
         and not (a.level_band <> b.level_band and 'unknown' not in (a.level_band, b.level_band) and a.access <> b.access)))
  select jsonb_build_object(
    'live', (select count(*) from live),
    'problems', coalesce((select jsonb_object_agg(k, nos) from (select k, jsonb_agg(distinct no) as nos from bad group by k) z), '{}'::jsonb),
    'watch_age_days', (select floor(extract(epoch from now() - max(finished_at)) / 86400)::int from collector_runs where collector = 'social_watch' and status = 'ok')));
end $$;

insert into schema_migrations(version) values ('20270211_social_dup_rule') on conflict do nothing;
