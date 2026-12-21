-- 只读：正式库已登记的定时任务（pg_cron）。用途：核对 nbq_watch_cleanup 等「迁移里不能写、只在 schema.sql 登记」的任务有没有补登记（#1491）。
-- 不含个人信息；cron.job_run_details 只取最近一次的状态，不取命令输出。
select j.jobname, j.schedule, j.active,
       (select d.status || ' @ ' || d.start_time::text from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) as last_run
from cron.job j
order by j.jobname;
