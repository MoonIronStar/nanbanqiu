-- 20270172 俱乐部活动：采集运行记账（心跳）、数据不变量、最小权限采集角色（ClubSocial_数据与运营方案 §4、§7）
-- 可重复运行；纯新增（一张表、两个函数、一个角色）。回退：不调用即可，留着无害。

create table if not exists collector_runs (
  id          bigint generated always as identity primary key,
  collector   text not null check (collector ~ '^[a-z_]{1,30}$'),
  finished_at timestamptz not null default now(),
  status      text not null check (status in ('ok', 'failed')),
  counts      jsonb not null default '{}' check (jsonb_typeof(counts) = 'object')
);
create index if not exists collector_runs_last on collector_runs (collector, finished_at desc);
alter table collector_runs enable row level security;
drop policy if exists svc_all on collector_runs;
create policy svc_all on collector_runs to nbq_service using (true) with check (true);
grant all on collector_runs to nbq_service;
-- 装上当天记一条占位：第一次定时运行之前不报「心跳超期」
insert into collector_runs(collector, status, counts) select 'social_watch', 'ok', '{"seed": true}' where not exists (select 1 from collector_runs where collector = 'social_watch');

create or replace function svc_collector_run(p jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'collector', '') !~ '^[a-z_]{1,30}$' then perform nbq_err('invalid', 'collector'); end if;
  if coalesce(p->>'status', '') not in ('ok', 'failed') then perform nbq_err('invalid', 'status'); end if;
  if jsonb_typeof(coalesce(p->'counts', '{}'::jsonb)) <> 'object' or length(coalesce(p->'counts', '{}'::jsonb)::text) > 2000 then perform nbq_err('invalid', 'counts'); end if;
  insert into collector_runs(collector, status, counts) values (p->>'collector', p->>'status', coalesce(p->'counts', '{}'::jsonb));
end $$;

-- 每天查一次：任何一项不为 0 就要人看。只返回数量和活动编号，不含个人信息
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
       where b.venue_id = a.venue_id and b.id < a.id and b.audience = a.audience and ta.dow = tb.dow and ta.start_time is not distinct from tb.start_time))
  select jsonb_build_object(
    'live', (select count(*) from live),
    'problems', coalesce((select jsonb_object_agg(k, nos) from (select k, jsonb_agg(distinct no) as nos from bad group by k) z), '{}'::jsonb),
    'watch_age_days', (select floor(extract(epoch from now() - max(finished_at)) / 86400)::int from collector_runs where collector = 'social_watch' and status = 'ok')));
end $$;

-- 正式库定期任务用的最小权限角色：只能调这几个函数，读不到任何表。登录账号和密码由所有者建（不进仓库）
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'nbq_collector') then create role nbq_collector nologin; end if;
end $$;
grant usage on schema public to nbq_collector;
revoke execute on function svc_collector_run(jsonb), svc_social_invariants() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_collector_run(jsonb), svc_social_invariants() to nbq_service, nbq_collector;
grant execute on function svc_social_watch_due(int), svc_social_watch_report(jsonb), svc_social_health() to nbq_collector;

insert into schema_migrations(version) values ('20270172_venue_social_monitor') on conflict do nothing;
