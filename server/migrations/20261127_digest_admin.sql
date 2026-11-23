-- 每日球局海报 PR 6：后台「每日海报」页的数据库部分（ADR 0018 拆分 6；可重复执行，内容与 schema.sql 同名段落一致）。纯新增：一条权限、两个函数；不改任何现有表、不动已有数据。
--   · digest.view：owner / operator 能看和下载海报（只读角色不能）；不需要理由，但「下载」会进操作日志
--   · admin_digest_list(p_days)：最近 N 天的每日快照（状态、文件名、每局当时 / 现在的空位）；限城市的管理员只看自己城市
--   · admin_digest_file(city, date, name)：返回这一天某张图在 R2 里的键（只认这一行 files 里登记过、且在 posters/ 下的），并记一条 digest.view 日志；接口层拿键去 R2 读图
insert into admin_perms(action, label, roles, need_reason) values
 ('digest.view', '每日海报：查看 / 下载', '{owner,operator}', false)
on conflict (action) do update set label = excluded.label, roles = excluded.roles, need_reason = excluded.need_reason;
create or replace function admin_digest_list(p_days int default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a admin_users; p admin_perms;
begin
  select * into a from admin_users where id = nbq_admin_id();
  if not found or a.disabled then perform nbq_err('admin_session_expired'); end if;
  select * into p from admin_perms where action = 'digest.view';
  if not found or not (a.role = any(p.roles)) then perform nbq_err('admin_forbidden', 'digest.view'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'city', d.city, 'for_date', d.for_date, 'status', d.status, 'error', d.error, 'rendered_at', d.rendered_at, 'mailed_at', d.mailed_at,
      'spots_total', coalesce((d.snapshot->>'spots_total')::int, 0),
      'files', (select coalesce(jsonb_agg(regexp_replace(f, '^.*/', '') order by o), '[]') from jsonb_array_elements_text(d.files) with ordinality t(f, o) where f ~ '(^|/)posters/'),
      'games', (select coalesce(jsonb_agg(jsonb_build_object('code', e->>'share_code', 'time', e->>'time', 'venue', e->>'venue', 'spots_then', (e->>'spots_left')::int,
          'spots_now', case when gm.id is null or gm.status <> 'open' or gm.visibility <> 'public' or gm.admin_hidden_at is not null then 0 else greatest(gm.capacity - n.c - gm.filled, 0) end) order by o), '[]')
        from jsonb_array_elements(d.snapshot->'games') with ordinality t(e, o)
        left join games gm on gm.share_code = e->>'share_code'
        left join lateral (select count(*)::int c from game_participants gp where gp.game_id = gm.id and gp.status = 'approved') n on true)
    ) order by d.for_date desc, d.city)
    from digests d where d.for_date >= (now() at time zone 'Australia/Melbourne')::date - least(greatest(coalesce(p_days, 30), 1), 90)
      and (a.cities is null or d.city = any(a.cities))), '[]'::jsonb);
end $$;
create or replace function admin_digest_file(p_city text, p_for date, p_name text) returns text language plpgsql security definer set search_path = public as $$
declare adm uuid; cs text[]; k text;
begin
  adm := nbq_admin_act('digest.view', 'digest:' || coalesce(p_city, '') || ':' || coalesce(p_for::text, '') || '/' || coalesce(left(p_name, 80), ''));
  select cities into cs from admin_users where id = adm;
  if cs is not null and not (p_city = any(cs)) then perform nbq_err('admin_forbidden', 'city'); end if;
  select f into k from digests d, jsonb_array_elements_text(d.files) f
   where d.city = p_city and d.for_date = p_for and f ~ '(^|/)posters/' and regexp_replace(f, '^.*/', '') = p_name limit 1;
  if k is null then perform nbq_err('not_found'); end if;
  return k;
end $$;
revoke execute on function admin_digest_list(int), admin_digest_file(text, date, text) from public, nbq_user, nbq_viewer;
grant execute on function admin_digest_list(int), admin_digest_file(text, date, text) to nbq_admin;

insert into schema_migrations(version) values ('20261127_digest_admin') on conflict do nothing;
