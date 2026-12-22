-- 俱乐部活动核对加版本号保护（#1621 第 2 条，迁移 20270124_social_verify_rev）：admin_social_verify 加 p_rev / p_force，照 admin_social_review 的做法。
--   新的五参版本都不带默认值，和旧三参不会撞（不歧义）；旧三参先留着给没更新的部署，下一版再删。纯新增，可重复运行。
create or replace function admin_social_verify(p_no bigint, p_status text, p_next date, p_rev int, p_force boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s venue_sessions; adm uuid; today date := mel_today(); nrev int;
begin
  if p_status not in ('draft', 'active', 'paused', 'seasonal_off', 'ended') then perform nbq_err('invalid', 'status'); end if;
  if p_next is not null and (p_next <= today or p_next > today + 366) then perform nbq_err('invalid', 'next'); end if;
  select * into s from venue_sessions where no = p_no for update;
  if not found then perform nbq_err('not_found'); end if;
  -- 页面看到的版本和库里不一样 = 别人刚改过（#1621）。版本号传 null = 不查
  if p_rev is not null and s.rev <> p_rev and not coalesce(p_force, false) then perform nbq_err('venue_stale', s.rev::text); end if;
  adm := nbq_admin_act('venue.review', s.venue_id::text, null, jsonb_build_object('action', 'social_verify', 'session', p_no, 'status', p_status));
  if p_status = 'active' and (s.access = 'unknown' or not exists (select 1 from venue_session_times t where t.session_id = s.id)) then perform nbq_err('invalid', 'access'); end if;
  update venue_sessions set status = p_status, verified_at = case when p_status = 'ended' then verified_at else today end,
      next_check_at = case when p_status = 'ended' then null else coalesce(p_next, today + 90) end, rev = rev + 1, updated_at = now()
   where id = s.id returning rev into nrev;
  perform venue_social_sync(s.venue_id);
  return jsonb_build_object('no', p_no, 'status', p_status, 'rev', nrev);
end $$;

revoke execute on function admin_social_verify(bigint, text, date, int, boolean) from public, anon, authenticated, nbq_user, nbq_service, nbq_viewer;
grant execute on function admin_social_verify(bigint, text, date, int, boolean) to nbq_admin;

insert into schema_migrations(version) values ('20270124_social_verify_rev') on conflict do nothing;
