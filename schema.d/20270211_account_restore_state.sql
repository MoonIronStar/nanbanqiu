-- 恢复账号（#2051）：恢复到注销前的状态，不再一律写成 active。只换一个函数，不改表、不改数据，可重复执行。
--   注销前是暂停：没到期就接着原来的到期时间，已到期 = 正常；待核实 / 受限 / 封禁：照旧，解除仍只能走后台。
--   撤销：重跑 schema.sql 里原来的 api_account_restore。
create or replace function api_account_restore() returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); x users; st text; p user_status_log;
begin
  select * into x from users where id = u for update;
  if x.status <> 'deleted' then perform nbq_err('state_changed'); end if;
  if x.status_since < now() - interval '30 days' then perform nbq_err('restore_expired'); end if;
  select from_status into st from user_status_log where user_id = u and to_status = 'deleted' order by id desc limit 1;
  st := coalesce(st, 'active');
  if st <> 'active' then   -- 当初那次处理的原因和期限
    select * into p from user_status_log where user_id = u and to_status = st and (from_status is distinct from 'deleted' or by_admin is not null)   -- 不取以前「恢复」写的那行
     order by id desc limit 1;
    if st = 'suspended' and (p.until is null or p.until <= now()) then st := 'active'; end if;
  end if;
  update users set status = st, status_until = case when st = 'suspended' then p.until end,
         status_since = case when st = 'suspended' then p.until - make_interval(days => p.duration_days) when st = 'active' then now() else coalesce(p.created_at, now()) end,
         status_reason = case when st <> 'active' then p.reason_code end where id = u;
  insert into user_status_log(user_id, from_status, to_status, reason, reason_code, duration_days, until, notified)
  values (u, 'deleted', st, '本人恢复', 'other', case when st = 'suspended' then p.duration_days end, case when st = 'suspended' then p.until end, false);
end $$;
insert into schema_migrations(version) values ('20270211_account_restore_state') on conflict do nothing;
