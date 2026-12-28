-- 20270192 俱乐部活动抓取开关 + 按运行整批驳回（方案 §12.5 第 4 项）。可重复运行；不改表。
--   开关 off_social_watch 打开 = 排期返回空，这个库停抓（后台开关页拨；默认没有这一行 = 照常抓）。
--   上报走 svc_social_watch_report_run：这一次写进队列的待审提醒在 evidence.run 记下运行号，后台可按号整批驳回。
--     只撤待审的提醒；来源指纹和提早的复核日不回退（已通过的座机用单条「撤回」）。
--   回退：关掉开关；脚本找不到新函数会自动走旧的。要撤函数时单独执行 20270191 里的 svc_social_watch_due。
create or replace function svc_social_watch_off() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_switches where key = 'off_social_watch' and is_on) $$;

create or replace function svc_social_watch_due(p_limit int default 200) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'url', z.url, 'kind', z.kind, 'venue', z.name, 'hash', z.content_hash, 'had', z.facts <> '[]'::jsonb, 'retry', z.fail_count > 0) order by z.next_fetch_at nulls first, z.id), '[]'::jsonb)
    from (select x.id, x.url, x.kind, x.content_hash, x.facts, x.fail_count, x.next_fetch_at, v.name from venue_sources x join venues v on v.id = x.venue_id
           where not svc_social_watch_off() and social_watchable(x) and (x.next_fetch_at is null or x.next_fetch_at <= now())
           order by x.next_fetch_at nulls first, x.id limit least(greatest(coalesce(p_limit, 200), 1), 500)) z $$;

create or replace function svc_social_watch_report_run(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if coalesce(p->>'run', '') !~ '^[0-9A-Za-z:._-]{1,40}$' then perform nbq_err('invalid', 'run'); end if;
  r := svc_social_watch_report(p);
  -- xmin = 本事务新插或改过的行：只给这次上报碰到的提醒记号，旧的待审不动
  update venue_suggestions set evidence = evidence || jsonb_build_object('run', p->>'run')
   where origin = 'machine' and status = 'pending' and xmin = pg_current_xact_id()::xid
     and venue_id = (select venue_id from venue_sources where id = (p->>'id')::uuid);
  return r;
end $$;

create or replace function admin_social_reject_run(p_run text) returns jsonb language plpgsql security definer set search_path = public as $$
declare adm uuid; n int;
begin
  if coalesce(p_run, '') !~ '^[0-9A-Za-z:._-]{1,40}$' then perform nbq_err('invalid', 'run'); end if;
  adm := nbq_admin_act('venue.review', p_run, null, jsonb_build_object('action', 'social_reject_run'));
  update venue_suggestions set status = 'rejected', reject_reason = 'other', reviewed_by = adm, reviewed_at = now()
   where origin = 'machine' and status = 'pending' and evidence->>'run' = p_run;
  get diagnostics n = row_count;
  return jsonb_build_object('rejected', n);
end $$;

revoke execute on function svc_social_watch_off(), svc_social_watch_report_run(jsonb), admin_social_reject_run(text) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_watch_off(), svc_social_watch_report_run(jsonb) to nbq_service, nbq_collector;
grant execute on function admin_social_reject_run(text) to nbq_admin;

insert into schema_migrations(version) values ('20270192_venue_social_stop') on conflict do nothing;
