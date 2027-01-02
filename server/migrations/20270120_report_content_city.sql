-- 场边举报按内容所在城市判断权限（#195，迁移 20270120_report_content_city）：原来按举报人城市，跨城举报时限城市的运营处理自己城市的内容会被整笔拒绝。
--   只替换 nbq_admin_act（其余逻辑一字不改），不改表、不改数据，可重复运行。

create or replace function nbq_admin_act(p_action text, p_target text default null, p_reason text default null, p_detail jsonb default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare a admin_users; p admin_perms; c text; uid uuid;
begin
  select * into a from admin_users where id = nbq_admin_id();
  if not found or a.disabled then perform nbq_err('admin_session_expired'); end if;
  select * into p from admin_perms where action = p_action;
  if not found or not (a.role = any(p.roles)) then perform nbq_err('admin_forbidden', p_action); end if;
  if a.cities is not null then
    if p_action in ('data.export','data.export_ids','rules.edit','admin.manage') then perform nbq_err('admin_forbidden', 'city'); end if;
    uid := case when p_target ~ '^[0-9a-f-]{36}$' then p_target::uuid end;
    c := case
      when p_action in ('user.status','user.ban','user.reset','user.gender','user.notify','phone.reveal') then (select home_city from users where id = uid)
      when p_action in ('report.handle','message.hide') and p_target ~ '^sb(post|photo):' then (select sp.city from sb_posts sp where sp.id::text = split_part(p_target, ':', 2))   -- 场边：按发布所在城市
      when p_action = 'message.hide' and p_target ~ '^sbreply:' then (select sp.city from sb_replies sr join sb_posts sp on sp.id = sr.post_id where sr.id::text = split_part(p_target, ':', 2))
      -- 场边内容的举报按内容发布所在城市（#195）；内容找不到、或别的举报，按举报人常用城市
      when p_action in ('report.handle','message.read') then (select coalesce(
          case r.target_type
            when 'sb_post' then (select sp.city from sb_posts sp where sp.id::text = r.target_id)
            when 'sb_reply' then (select sp.city from sb_replies sr join sb_posts sp on sp.id = sr.post_id where sr.id::text = r.target_id)
          end, u.home_city)
        from reports r join users u on u.id = r.reporter_id where r.id = uid)
      when p_action = 'message.hide' and p_target ~ '^[0-9]{1,18}$' then (select u.home_city from messages m join users u on u.id = m.sender_id where m.id = p_target::bigint)
      when p_action = 'venue.review' then (select v.city from venues v where v.id = uid)
      when p_action = 'risk.handle' and p_target ~ '^[0-9]{1,18}$' then (select u.home_city from risk_alerts x join users u on u.id = x.user_id where x.id = p_target::bigint)
      when p_action like 'city.%' then p_target
    end;
    if c is not null and not (c = any(a.cities)) then perform nbq_err('admin_forbidden', 'city'); end if;
  end if;
  if p.need_reason and char_length(btrim(coalesce(p_reason, ''))) < 4 then perform nbq_err('admin_reason_required', p_action); end if;
  insert into admin_audit_log(admin_id, action, target, detail, ip)
  values (a.id, p_action, p_target, coalesce(p_detail, '{}') || case when p_reason is null then '{}' else jsonb_build_object('reason', btrim(p_reason)) end,
          nullif(current_setting('nbq.admin_ip', true), '')::inet);
  return a.id;
end $$;

insert into schema_migrations(version) values ('20270120_report_content_city') on conflict do nothing;
