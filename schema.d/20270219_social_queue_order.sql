
-- ============ 待审核队列排序（迁移 20270219_social_queue_order，内容与迁移文件一致） ============
-- 待审核队列先列球友、机器、后台的，再列批量导入的（#1988）：页面只取前 50 条，两百多条导入积压会把新提醒挡在后面看不到。
--   只换一个只读函数（只改排序），不改表、不改数据，可重复运行；权限沿用（create or replace 不动授权）。回退：重跑 20270161 里的同名函数。
create or replace function admin_social_queue(p_status text default 'pending', p_venue uuid default null, p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status not in ('pending','applied','rejected','duplicate','reverted') then perform nbq_err('invalid', 'status'); end if;
  return coalesce((select jsonb_agg(x.j order by x.bulk, x.created_at) from (
    select g.origin = 'import' as bulk, g.created_at, jsonb_build_object('id', g.id, 'origin', g.origin, 'target', g.target, 'op', g.op, 'status', g.status,
      'venue', jsonb_build_object('id', v.id, 'name', v.name, 'suburb', v.suburb),
      'session', (select jsonb_build_object('no', s.no, 'title', s.title, 'status', s.status, 'rev', s.rev, 'current', venue_session_json(s, v, true)) from venue_sessions s where g.target = 'session' and s.id = g.target_id),
      'stale', exists (select 1 from venue_sessions s where g.target = 'session' and g.op in ('update', 'flag') and s.id = g.target_id and g.base_rev is not null and s.rev <> g.base_rev),
      'changes', g.changes, 'evidence', g.evidence, 'confidence', g.confidence, 'base_rev', g.base_rev,
      'user', (select jsonb_build_object('id', u.id, 'nickname', u.nickname, 'suggested', (select count(*) from venue_suggestions o where o.user_id = u.id),
                 'applied', (select count(*) from venue_suggestions o where o.user_id = u.id and o.status = 'applied')) from users u where u.id = g.user_id),
      'reject_reason', g.reject_reason, 'reviewed_at', g.reviewed_at, 'created_at', g.created_at) as j
      from venue_suggestions g join venues v on v.id = g.venue_id
     where g.status = p_status and (p_venue is null or g.venue_id = p_venue) and g.payload->>'v' = '2'
     order by g.origin = 'import', g.created_at limit least(greatest(coalesce(p_limit, 50), 1), 200)) x), '[]'::jsonb);
end $$;

insert into schema_migrations(version) values ('20270219_social_queue_order') on conflict do nothing;
