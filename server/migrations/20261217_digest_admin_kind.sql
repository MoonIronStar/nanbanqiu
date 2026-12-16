-- 每周球局海报 PR 3（Issue #1485；可重复执行，内容与 schema.sql 同名段落一致）：后台「每日海报」页区分日 / 周。依赖 20261216_digest_week（digests.kind）。
--   · admin_digest_list：每行多返回 kind（day / week）；排序 for_date 倒序、同日 day 在 week 前
--   · 新函数 admin_digest_file_k(city, date, name, kind)：周一的日行和周行日期相同，必须按 kind 取；周版的操作日志 target 多一段 week:。老的 admin_digest_file 3 参函数原样保留（不删函数，下个发布再清）
create or replace function admin_digest_list(p_days int default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a admin_users; p admin_perms;
begin
  select * into a from admin_users where id = nbq_admin_id();
  if not found or a.disabled then perform nbq_err('admin_session_expired'); end if;
  select * into p from admin_perms where action = 'digest.view';
  if not found or not (a.role = any(p.roles)) then perform nbq_err('admin_forbidden', 'digest.view'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'kind', d.kind, 'city', d.city, 'for_date', d.for_date, 'status', d.status, 'error', d.error, 'rendered_at', d.rendered_at, 'mailed_at', d.mailed_at,
      'spots_total', coalesce((d.snapshot->>'spots_total')::int, 0),
      'files', (select coalesce(jsonb_agg(regexp_replace(f, '^.*/', '') order by o), '[]') from jsonb_array_elements_text(d.files) with ordinality t(f, o) where f ~ '(^|/)posters/'),
      'games', (select coalesce(jsonb_agg(jsonb_build_object('code', e->>'share_code', 'time', e->>'time', 'venue', e->>'venue', 'spots_then', (e->>'spots_left')::int,
          'spots_now', case when gm.id is null or gm.status <> 'open' or gm.visibility <> 'public' or gm.admin_hidden_at is not null then 0 else greatest(gm.capacity - n.c - gm.filled, 0) end) order by o), '[]')
        from jsonb_array_elements(d.snapshot->'games') with ordinality t(e, o)
        left join games gm on gm.share_code = e->>'share_code'
        left join lateral (select count(*)::int c from game_participants gp where gp.game_id = gm.id and gp.status = 'approved') n on true)
    ) order by d.for_date desc, d.kind, d.city)
    from digests d where d.for_date >= (now() at time zone 'Australia/Melbourne')::date - least(greatest(coalesce(p_days, 30), 1), 90)
      and (a.cities is null or d.city = any(a.cities))), '[]'::jsonb);
end $$;
create or replace function admin_digest_file_k(p_city text, p_for date, p_name text, p_kind text default 'day') returns text language plpgsql security definer set search_path = public as $$
declare adm uuid; cs text[]; k text;
begin
  if p_kind is null or p_kind not in ('day','week') then perform nbq_err('invalid', 'kind'); end if;
  adm := nbq_admin_act('digest.view', 'digest:' || coalesce(p_city, '') || ':' || case when p_kind = 'week' then 'week:' else '' end || coalesce(p_for::text, '') || '/' || coalesce(left(p_name, 80), ''));
  select cities into cs from admin_users where id = adm;
  if cs is not null and not (p_city = any(cs)) then perform nbq_err('admin_forbidden', 'city'); end if;
  select f into k from digests d, jsonb_array_elements_text(d.files) f
   where d.city = p_city and d.kind = p_kind and d.for_date = p_for and f ~ '(^|/)posters/' and regexp_replace(f, '^.*/', '') = p_name limit 1;
  if k is null then perform nbq_err('not_found'); end if;
  return k;
end $$;
revoke execute on function admin_digest_list(int), admin_digest_file_k(text, date, text, text) from public, nbq_user, nbq_viewer, nbq_service;
grant execute on function admin_digest_list(int), admin_digest_file_k(text, date, text, text) to nbq_admin;

insert into schema_migrations(version) values ('20261217_digest_admin_kind') on conflict do nothing;
