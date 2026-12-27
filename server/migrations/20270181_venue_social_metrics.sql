-- Club Social 指标补两项（迁移 20270181_venue_social_metrics，方案 docs/design/ClubSocial_体验与数据质量优化方案.md §5.7 / §6）。
-- 可重复运行；只替换一个函数，只加返回字段：verified_45d = 上线里 45 天内核对过的场数；fixes = 最近 90 天球友提交的更正（总数、通过、驳回、处理时长中位数小时）。
-- 回退：换回 20270151_venue_social_pipeline 里的定义。
create or replace function social_health_data() returns jsonb language sql stable security definer set search_path = public as $$
  with s as (select * from venue_sessions), live as (select * from s where status in ('active', 'paused', 'seasonal_off')),
       g as (select * from venue_suggestions where status = 'pending' and payload->>'v' = '2'),
       src as (select x.* from venue_sources x where social_watchable(x)),
       u as (select * from venue_suggestions where origin = 'user' and payload->>'v' = '2' and created_at > now() - interval '90 days')
  select jsonb_build_object(
    'sessions', (select jsonb_object_agg(k, (select count(*) from s where status = k)) from unnest(array['draft', 'active', 'paused', 'seasonal_off', 'ended']) k),
    'fresh', (select jsonb_object_agg(k, (select count(*) from s where status = 'active' and social_fresh(verified_at) = k)) from unnest(array['fresh', 'aging', 'stale']) k),
    'verified_45d', (select count(*) from s where status = 'active' and verified_at >= mel_today() - 45),
    'fixes', jsonb_build_object('total', (select count(*) from u), 'applied', (select count(*) from u where status = 'applied'),
      'rejected', (select count(*) from u where status = 'rejected'),
      'median_hours', (select round((percentile_cont(0.5) within group (order by extract(epoch from reviewed_at - created_at) / 3600))::numeric, 1) from u where status in ('applied', 'rejected', 'duplicate') and reviewed_at is not null)),
    'due', (select count(*) from live where next_check_at <= mel_today() + 14),
    'overdue', (select count(*) from live where next_check_at < mel_today() - 14),
    'pending', (select count(*) from g),
    'pending_oldest_days', coalesce((select floor(extract(epoch from now() - min(created_at)) / 86400)::int from g), 0),
    'sources', jsonb_build_object('watched', (select count(*) from src), 'failing', (select count(*) from src where fail_count >= 3),
      'no_facts', (select count(*) from src where fetch_status = 'ok' and facts = '[]'::jsonb),
      'last_seen', (select max(last_seen_at) from src)),
    'venues_without_phone', (select count(*) from venues v where v.contact_phone is null and exists (select 1 from s where s.venue_id = v.id and s.status = 'active')),
    'problems', jsonb_build_object(
      'active_without_times', (select count(*) from s where status = 'active' and not exists (select 1 from venue_session_times t where t.session_id = s.id)),
      'active_on_closed_venue', (select count(*) from s join venues v on v.id = s.venue_id where s.status = 'active' and v.status <> 'active'))) $$;

insert into schema_migrations(version) values ('20270181_venue_social_metrics') on conflict do nothing;
