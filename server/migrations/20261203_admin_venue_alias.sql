-- 后台增删球场别名（ADR 0022 第 2 步后半；可重复执行，内容与 schema.sql 同名段落一致）。纯新增三个函数，不改表（ADR 0013）：
--   · 权限沿用 venue.review（运营 / 所有者）；限城市的管理员只能动自己城市的球场（nbq_admin_act 按目标球场的城市判断）；每次增删写操作日志。
--   · venue_aliases 表前台和后台角色都读不到（RLS + revoke），所以读也走 security definer 函数。
--   · 加别名：同球场里同一个叫法（按小写）已存在 → 改成 approved（把「待审核 / 被拒」的救回来），不重复。删：硬删，日志里留原文。
create or replace function admin_venue_alias_add(p_venue uuid, p_alias text, p_kind text default 'alias') returns uuid language plpgsql security definer set search_path = public as $$
declare a text := btrim(coalesce(p_alias, '')); new_id uuid;
begin
  if p_venue is null or char_length(a) not between 1 and 80 or p_kind is null or p_kind not in ('former', 'alias', 'zh') then perform nbq_err('invalid', 'alias'); end if;
  if not exists (select 1 from venues where id = p_venue) then perform nbq_err('not_found'); end if;
  perform nbq_admin_act('venue.review', p_venue::text, null, jsonb_build_object('action', 'alias_add', 'alias', a, 'kind', p_kind));
  insert into venue_aliases(venue_id, alias, kind, status, source) values (p_venue, a, p_kind, 'approved', 'admin')
  on conflict (venue_id, lower(btrim(alias))) do update set status = 'approved', kind = excluded.kind
  returning venue_aliases.id into new_id;
  return new_id;
end $$;

create or replace function admin_venue_alias_remove(p_alias uuid) returns void language plpgsql security definer set search_path = public as $$
declare r venue_aliases;
begin
  select * into r from venue_aliases where id = p_alias;
  if not found then perform nbq_err('not_found'); end if;
  perform nbq_admin_act('venue.review', r.venue_id::text, null, jsonb_build_object('action', 'alias_remove', 'alias', r.alias, 'kind', r.kind, 'status', r.status, 'source', r.source));
  delete from venue_aliases where id = p_alias;
end $$;

-- 搜球场并带出它的全部别名（含待审核 / 被拒的，后台要看见）。p_q 为空 = 列出有别名的球场；最多 30 个；限城市的管理员只看自己城市的。
create or replace function admin_list_venue_aliases(p_q text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a admin_users; p admin_perms; q text := lower(btrim(coalesce(p_q, '')));
begin
  select * into a from admin_users where id = nbq_admin_id();
  if not found or a.disabled then perform nbq_err('admin_session_expired'); end if;
  select * into p from admin_perms where action = 'venue.review';
  if not found or not (a.role = any(p.roles)) then perform nbq_err('admin_forbidden', 'venue.review'); end if;
  return coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('id', v.id, 'name', v.name, 'short_name', v.short_name, 'suburb', v.suburb,
      'aliases', coalesce((select jsonb_agg(jsonb_build_object('id', al.id, 'alias', al.alias, 'kind', al.kind, 'status', al.status, 'source', al.source) order by al.created_at, al.alias)
                             from venue_aliases al where al.venue_id = v.id), '[]'::jsonb)) as x
      from venues v
     where v.status = 'active' and (a.cities is null or v.city = any(a.cities))
       and ((q = '' and exists (select 1 from venue_aliases al where al.venue_id = v.id))
         or (q <> '' and (position(q in lower(v.name)) > 0 or position(q in lower(v.short_name)) > 0 or position(q in lower(coalesce(v.suburb, ''))) > 0
                          or exists (select 1 from venue_aliases al where al.venue_id = v.id and position(q in lower(al.alias)) > 0))))
     order by v.name limit 30) t), '[]'::jsonb);
end $$;

revoke execute on function admin_venue_alias_add(uuid, text, text), admin_venue_alias_remove(uuid), admin_list_venue_aliases(text) from public, nbq_user, nbq_viewer;
grant execute on function admin_venue_alias_add(uuid, text, text), admin_venue_alias_remove(uuid), admin_list_venue_aliases(text) to nbq_admin;

insert into schema_migrations(version) values ('20261203_admin_venue_alias') on conflict do nothing;
