-- 俱乐部活动核对加版本号保护（#1621 第 2 条，迁移 20270180_social_verify_rev）：admin_social_verify 加 p_rev / p_force，照 admin_social_review 的做法。
--   原编号 20270124 排在 20270171_venue_social_gate 之前、补跑会把发布闸门盖掉，所以改到新编号，五参版本带上 20270171 的发布闸门和到期日错开。
--   新的五参版本都不带默认值，和旧三参不会撞（不歧义）；旧三参先留着给没更新的部署，下一版再删。纯新增，可重复运行。
--   回退：前端退回上一版仍调三参；五参留着无害。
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
  -- 发布闸门（20270171）：要有能回头查的来源（俱乐部 / 市政自己的网页，或电话 / 邮件 / 实地），时间规则里要写几点开始
  if p_status = 'active' and not social_source_ok(s.source_id) then perform nbq_err('invalid', 'source'); end if;
  if p_status = 'active' and not exists (select 1 from venue_session_times t where t.session_id = s.id and t.start_time is not null) then perform nbq_err('invalid', 'start'); end if;
  update venue_sessions set status = p_status, verified_at = case when p_status = 'ended' then verified_at else today end,
      next_check_at = case when p_status = 'ended' then null else coalesce(p_next, today + 75 + (s.no % 31)::int) end, rev = rev + 1, updated_at = now()
   where id = s.id returning rev into nrev;
  perform venue_social_sync(s.venue_id);
  return jsonb_build_object('no', p_no, 'status', p_status, 'rev', nrev);
end $$;

revoke execute on function admin_social_verify(bigint, text, date, int, boolean) from public, anon, authenticated, nbq_user, nbq_service, nbq_viewer;
grant execute on function admin_social_verify(bigint, text, date, int, boolean) to nbq_admin;

insert into schema_migrations(version) values ('20270180_social_verify_rev') on conflict do nothing;
