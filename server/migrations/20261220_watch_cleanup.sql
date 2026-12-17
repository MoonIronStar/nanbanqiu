-- 一月看球 #1006（方案 §4.5，ADR 0028）：投票清理任务。到 2027-03-31（墨尔本）之后删澳网 2027 的投票（watch_vote），关注 / 我要去保留。
--   job_watch_cleanup(p_now)：可重复执行；只删 event_id='ao27' 且 p_now 已过 2027-03-31 墨尔本当天结束（= 2027-04-01 00:00 墨尔本）的投票；返回删除行数并记 job_runs 'watch_cleanup'。
--   定时登记（pg_cron，每天 16:25 UTC = 墨尔本凌晨）：迁移里不能写动态 SQL，所以 schema.sql 里登记（新库自动有）；正式库在 Supabase 里补一次 select cron.schedule('nbq_watch_cleanup','25 16 * * *','select job_watch_cleanup()')，见 owner_todos watch-api-migrations。
-- 回退：select cron.unschedule('nbq_watch_cleanup')；drop function job_watch_cleanup(timestamptz)。已删的投票不可恢复（按设计承诺本来就要删）。
create or replace function job_watch_cleanup(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); n int := 0;
begin
  if p_now >= timestamp '2027-04-01 00:00' at time zone 'Australia/Melbourne' then
    delete from watch_vote where event_id = 'ao27';
    get diagnostics n = row_count;
  end if;
  return nbq_job_log('watch_cleanup', n, t0);
end $$;
revoke execute on function job_watch_cleanup(timestamptz) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant execute on function job_watch_cleanup(timestamptz) to nbq_service;

insert into schema_migrations(version) values ('20261220_watch_cleanup') on conflict do nothing;
