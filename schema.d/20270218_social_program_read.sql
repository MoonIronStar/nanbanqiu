-- 20270218 俱乐部活动：TA / ClubSpark 来源的第二种放行 = 程序读过原页（#1988，12-29 共同所有者决定）。
-- 和 20270217 的「人打开过原页」分开记：操作记录 social_read_source，写明是程序读的、平台条款风险已被接受；不冒充人工核对。
-- 同样只放行本事务这一笔，下次核对要重新声明。可重复运行；不改已有数据。
-- 回退：social_source_ok 换回 20270217 的定义；新函数留着无害。
create or replace function social_source_ok(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from venue_sources x where x.id = p
    and (case when x.url is null then x.kind in ('phone', 'email', 'visit')
         else social_url_official(x.url) and (x.url !~* '^https?://([^/?#]*[.@])?(tennis\.com\.au|clubspark\.[a-z.]+)\.?(:[0-9]*)?([/?#]|$)'
           -- 声明 = 本事务里写下的那条操作记录（at 默认 now() = 事务开始时间）；上一次的声明不算
           or exists (select 1 from admin_audit_log a where a.at = now() and a.action = 'venue.review'
                       and a.detail->>'action' in ('social_seen_source', 'social_read_source') and a.detail->>'source' = x.id::text)) end))
$$;

create or replace function admin_social_verify_read(p_no bigint, p_status text, p_next date, p_rev int, p_force boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_status = 'active' then
    perform nbq_admin_act('venue.review', s.venue_id::text, null, jsonb_build_object('action', 'social_read_source', 'session', p_no, 'source', x.id, 'url', x.url,
        'read_by', 'program', 'terms_risk', 'accepted'))
      from venue_sessions s join venue_sources x on x.id = s.source_id where s.no = p_no;
  end if;
  return admin_social_verify(p_no, p_status, p_next, p_rev, p_force);
end $$;
revoke execute on function admin_social_verify_read(bigint, text, date, int, boolean) from public, anon, authenticated, nbq_user, nbq_service, nbq_viewer;
grant execute on function admin_social_verify_read(bigint, text, date, int, boolean) to nbq_admin;

insert into schema_migrations(version) values ('20270218_social_program_read') on conflict do nothing;
