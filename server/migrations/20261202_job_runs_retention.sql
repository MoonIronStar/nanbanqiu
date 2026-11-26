-- 运行记录保存期限（#745；可重复执行）。只加一个函数并在每晚任务里调用，不改表结构（ADR 0013）：
--   · job_runs 原先从不清，正式库 11-26 实查 147,452 行（约 26MB，每天约 5 千行）；现在每晚删 30 天前的。回退 = 每晚任务里去掉这一行
--   · 注意：DELETE 只让空间可被复用、库文件不会立刻变小；要立刻缩小得另做 VACUUM FULL（会锁表），本迁移不做
--   · pg_cron 自带的 cron.job_run_details（正式库约 24MB）碰 cron 内部 schema，自动迁移守卫不放行，只写在 schema.sql 末尾的 pg_cron 登记里，正式库由所有者手动执行一次（见 owner_todos cron-history-cleanup）
create or replace function job_prune_runs(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare k int;
begin
  delete from job_runs where started_at < p_now - interval '30 days'; get diagnostics k = row_count;
  return k;
end $$;
revoke execute on function job_prune_runs(timestamptz) from public, nbq_user, nbq_viewer;
grant execute on function job_prune_runs(timestamptz) to nbq_service;

-- 每晚：在上一版的基础上加「清 30 天前的运行记录」
create or replace function job_nightly(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); d date := (select min((p_now at time zone tz)::date) from cities); n int := 0;
begin
  for i in 1..3 loop n := n + rollup_people(d - i); end loop;
  perform job_anonymize_deleted(p_now);
  perform job_retention(p_now);
  delete from rate_hits where at < p_now - interval '31 days';
  delete from risk_events where at < p_now - interval '90 days';
  update users set signup_ip = null where signup_ip is not null and created_at < p_now - interval '30 days';
  delete from area_demand where kind = 'city_waitlist' and (notified_at < p_now - interval '30 days' or created_at < p_now - interval '2 years');
  delete from idempotency_keys where created_at < p_now - interval '2 days';
  delete from login_handoffs where created_at < p_now - interval '2 days';
  delete from device_sessions where last_used_at < p_now - interval '180 days' or expires_at < p_now;
  perform racket_rollup(d - 1);   -- 我的球拍（#60 A5）：昨天结束时的持有人数快照
  perform job_prune_runs(p_now);   -- #745：任务运行记录只留 30 天
  return nbq_job_log('nightly', n, t0);
end $$;

insert into schema_migrations(version) values ('20261202_job_runs_retention') on conflict do nothing;
