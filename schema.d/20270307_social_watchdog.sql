-- 20270307 Club Social 告警补两项（方案 §12.3 审核、§12.4 失败告警，#1988）。可重复运行；只加一个只读函数和一条占位心跳，不改表、不改已有数据。
--   svc_social_watchdog()：
--     queue = 要先处理的待审：球友提交的，加上和已上线场次有关的机器 / 后台提醒（这家或这一场有上线活动）。n 条、最老几天。
--       为什么：原来的告警看全部待审，导入积压两百多条天天超期，每周那个「需要复核」Issue 被它占掉，真要紧的反而没人看到。
--     club = 俱乐部资料检查自己的心跳：几个俱乐部网页在查、上次成功是几天前、开关关没关（off_social_club 或整个停抓）。
--   回退：drop function svc_social_watchdog()；脚本找不到它就走原来的口径。
create or replace function svc_social_watchdog() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'queue', (select jsonb_build_object('n', count(*), 'oldest_days', coalesce(floor(extract(epoch from now() - min(g.created_at)) / 86400)::int, 0))
                from venue_suggestions g
               where g.status = 'pending' and g.payload->>'v' = '2'
                 and (g.origin = 'user' or (g.origin <> 'import' and exists (select 1 from venue_sessions s where s.status = 'active'
                        and case when g.target = 'session' then s.id = g.target_id else s.venue_id = g.venue_id end)))),
    'club', jsonb_build_object(
      'off', exists (select 1 from app_switches where key in ('off_social_club', 'off_social_watch') and is_on),
      'sources', (select count(*) from venue_sources x where x.kind = 'club_site' and social_watchable(x) and not social_url_gov(x.url)),
      'age_days', (select floor(extract(epoch from now() - max(finished_at)) / 86400)::int from collector_runs where collector = 'social_club' and status = 'ok'))) $$;

revoke execute on function svc_social_watchdog() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_watchdog() to nbq_service, nbq_collector;

-- 装上当天记一条占位：第一次读俱乐部网页之前不报超期（同 20270172）
insert into collector_runs(collector, status, counts) select 'social_club', 'ok', '{"seed": true}' where not exists (select 1 from collector_runs where collector = 'social_club');

insert into schema_migrations(version) values ('20270307_social_watchdog') on conflict do nothing;
