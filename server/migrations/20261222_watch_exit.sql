-- 一月看球（#1006，ADR 0028，第三批）：注销 / 封禁退组 + 组聊天 90 天清理。可重复运行，纯新增。
--   · 账号转 deleted / banned：自己发起、没取消的约看置为取消（组里发一条提示），并退出所有组释放名额（技术方案 §4.3）
--   · job_watch_chat_cleanup：场次过去 90 天后删组聊天消息（§4.5）；帖子已删、没人指向的 watch 线程按建立时间算
create or replace function watch_user_gone() returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in update watch_post w set cancelled_at = now() from watch_member m
    where m.post_id = w.post_id and m.user_id = new.id and m.is_host and m.left_at is null and w.cancelled_at is null returning w.post_id
  loop perform watch_meet_notice(r.post_id); end loop;
  update watch_member set left_at = now() where user_id = new.id and left_at is null;
  return null;
end $$;
revoke execute on function watch_user_gone() from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
drop trigger if exists trg_watch_user_gone on users;
create trigger trg_watch_user_gone after update of status on users for each row
  when (new.status in ('deleted', 'banned') and old.status is distinct from new.status)
  execute function watch_user_gone();

create or replace function job_watch_chat_cleanup(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); n int;
begin
  delete from messages x using threads t left join watch_post w on w.thread_id = t.id
   where x.thread_id = t.id and t.kind = 'watch'
     and coalesce(left(w.session_key, 10)::date, x.created_at::date) < (p_now at time zone 'Australia/Melbourne')::date - 90;
  get diagnostics n = row_count;
  return nbq_job_log('watch_chat_cleanup', n, t0);
end $$;
revoke execute on function job_watch_chat_cleanup(timestamptz) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant execute on function job_watch_chat_cleanup(timestamptz) to nbq_service;
--   定时登记（每天 16:40 UTC）：迁移里不能写动态 SQL，schema.sql 里登记；正式库在 Supabase 里补一次 select cron.schedule('nbq_watch_chat_cleanup','40 16 * * *','select job_watch_chat_cleanup()')，见 owner_todo watch-exit-migration。
insert into schema_migrations(version) values ('20261222_watch_exit') on conflict do nothing;
