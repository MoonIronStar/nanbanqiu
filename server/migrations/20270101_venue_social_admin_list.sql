-- 球场 social 活动 · 后台按状态列活动（迁移 20270101_venue_social_admin_list，ADR 0034，方案 §5.2）。可重复运行；只加一个函数：
--   · admin_social_sessions(status, limit)：草稿 / 上线 / 暂停 / 季节停 / 已结束的活动按状态列出来（含球场、时间规则、来源、把握、备注），
--     后台「活动待核对」用：导入的草稿逐条看来源核对，再用 admin_social_verify 上线。只读管理员也能看
-- 回退：drop function admin_social_sessions(text, int)。
create or replace function admin_social_sessions(p_status text default 'draft', p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status not in ('draft', 'active', 'paused', 'seasonal_off', 'ended') then perform nbq_err('invalid', 'status'); end if;
  if p_limit is null or p_limit not between 1 and 200 then perform nbq_err('invalid', 'limit'); end if;
  return jsonb_build_object('total', (select count(*) from venue_sessions where status = p_status),
    'items', coalesce((select jsonb_agg(x.j order by x.ord, x.vname, x.title) from (
      select venue_session_json(s, v, true) as j, case s.confidence when 'high' then 0 when 'medium' then 1 else 2 end as ord, v.name as vname, s.title
        from venue_sessions s join venues v on v.id = s.venue_id
       where s.status = p_status
       order by case s.confidence when 'high' then 0 when 'medium' then 1 else 2 end, v.name, s.title
       limit p_limit) x), '[]'::jsonb));
end $$;
revoke execute on function admin_social_sessions(text, int) from public, anon, authenticated, nbq_user;
grant execute on function admin_social_sessions(text, int) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20270101_venue_social_admin_list') on conflict do nothing;
