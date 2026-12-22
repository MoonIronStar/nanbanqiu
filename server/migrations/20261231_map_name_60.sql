-- 地图点的名字上限 30 → 60 字（所有者 12-21：「经常输不完，翻倍」，网球墙和公共球场一起）。只放宽，可重复运行。
-- 单独一个迁移：20261230_map_court 已在测试库记过，改它不会再执行。
-- 回退：约束改回 between 1 and 30（先确认没有超过 30 字的名字），两个函数换回 20261229_map_rate_day / 20261228_map_api 的版本。
--   约束名是建表时自动起的 map_places_name_check；先删后加，可重复运行；只放宽，已有数据都满足
alter table map_places drop constraint if exists map_places_name_check;
alter table map_places add constraint map_places_name_check check (name is null or char_length(btrim(name)) between 1 and 60);
-- api_map_submit：函数体同 20261229_map_rate_day，只改名字上限
create or replace function api_map_submit(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_sb_gate(); l map_layers; ct cities; k text; nm text; lat float8; lng float8; loc geography; sub text; pl map_places; pid uuid; a jsonb; ak text;
begin
  perform map_gate(true);
  if jsonb_typeof(p) is distinct from 'object' then perform nbq_err('invalid'); end if;
  select * into l from map_layers where key = p->>'layer';
  if not found then perform nbq_err('not_found', 'layer'); end if;
  if not l.active then perform nbq_err('map_closed'); end if;
  if (select created_at from users where id = u) > now() - interval '24 hours' then perform nbq_err('map_new_account'); end if;
  k := p->>'kind';
  if k is null or not exists (select 1 from jsonb_array_elements(l.kinds) x where x->>'k' = k) then perform nbq_err('invalid', 'kind'); end if;
  if jsonb_typeof(coalesce(p->'name', 'null'::jsonb)) not in ('null', 'string') then perform nbq_err('invalid', 'name'); end if;
  nm := nullif(btrim(coalesce(p->>'name', '')), '');
  if char_length(nm) > 60 then perform nbq_err('invalid', 'name'); end if;
  if nm ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  a := coalesce(p->'attrs', '{}'::jsonb);   -- 只收本层 attrs 里登记过的键，值是 ≤ 20 字的文字（网球墙没有客观信息，必须为空）
  if jsonb_typeof(a) <> 'object' then perform nbq_err('invalid', 'attrs'); end if;
  for ak in select jsonb_object_keys(a) loop
    if not exists (select 1 from jsonb_array_elements(l.attrs) x where x->>'k' = ak) or jsonb_typeof(a->ak) <> 'string' or char_length(a->>ak) > 20 then perform nbq_err('invalid', 'attrs'); end if;
  end loop;
  if jsonb_typeof(p->'lat') is distinct from 'number' or jsonb_typeof(p->'lng') is distinct from 'number' then perform nbq_err('invalid', 'location'); end if;
  lat := (p->>'lat')::float8; lng := (p->>'lng')::float8;
  if lat not between -90 and 90 or lng not between -180 and 180 then perform nbq_err('invalid', 'location'); end if;
  loc := st_setsrid(st_makepoint(lng, lat), 4326)::geography;
  select * into ct from cities where key = l.city;
  if ct.status not in ('beta', 'on') then perform nbq_err('city_closed', l.city); end if;
  if not st_dwithin(loc, ct.center, ct.radius_km * 1000) then perform nbq_err('map_out_of_city'); end if;
  perform nbq_rate(u::text, 'map_place_v2');
  select s.name into sub from suburbs s where st_dwithin(s.centroid, loc, 5000) order by s.centroid <-> loc limit 1;
  insert into map_places(layer, kind, name, location, suburb, city, attrs, submitted_by) values (l.key, k, nm, loc, sub, l.city, a, u) returning * into pl;
  pid := map_feel_insert(u, l, pl.id, p->>'body', p->'photos', true);
  update map_places set cover_post_id = pid where id = pl.id and exists (select 1 from sb_posts where id = pid and photo_count > 0);
  return jsonb_build_object('id', pl.id, 'no', pl.no, 'status', 'pending', 'suburb', sub, 'post_id', pid);
end $$;

-- admin_map_review：函数体同 20261228_map_api，只改名字上限
create or replace function admin_map_review(p_place uuid, p_action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare adm uuid; pl map_places; l map_layers; tg map_places; k text; nm text; first_post uuid; r text;
begin
  if p_action not in ('verify','merge','reject','hide') then perform nbq_err('invalid', 'action'); end if;
  p := coalesce(p, '{}'::jsonb);
  adm := nbq_admin_act('map.review', 'map:' || p_place, null, jsonb_build_object('action', p_action) || p);
  select * into pl from map_places where id = p_place for update;
  if not found then perform nbq_err('not_found'); end if;
  select * into l from map_layers where key = pl.layer;
  select m.post_id into first_post from map_place_posts m join sb_posts s on s.id = m.post_id where m.place_id = pl.id and s.user_id = pl.submitted_by order by s.created_at limit 1;
  if p_action = 'verify' then
    if pl.status not in ('pending','hidden') then perform nbq_err('state_changed'); end if;
    k := coalesce(nullif(p->>'kind', ''), pl.kind);
    if not exists (select 1 from jsonb_array_elements(l.kinds) x where x->>'k' = k) then perform nbq_err('invalid', 'kind'); end if;
    nm := case when p ? 'name' then nullif(btrim(coalesce(p->>'name', '')), '') else pl.name end;
    if char_length(nm) > 60 then perform nbq_err('invalid', 'name'); end if;
    update map_places set status = 'verified', kind = k, name = nm, reviewed_by = adm, reviewed_at = now(), reject_reason = null, updated_at = now() where id = pl.id;
    update sb_posts set status = 'visible', hidden_reason = null where id in (select post_id from map_place_posts where place_id = pl.id) and status = 'hidden' and hidden_reason = 'map_pending';
    if pl.status = 'pending' and pl.submitted_by is not null then
      insert into notifications(user_id, kind, sb_post_id) values (pl.submitted_by, 'map_ok', first_post);
    end if;
  elsif p_action = 'merge' then
    if pl.status <> 'pending' then perform nbq_err('state_changed'); end if;
    begin select * into tg from map_places where id = (p->>'into')::uuid for update; exception when others then perform nbq_err('invalid', 'into'); end;
    if tg.id is null or tg.id = pl.id or tg.layer <> pl.layer or tg.status <> 'verified' then perform nbq_err('invalid', 'into'); end if;
    update map_place_posts set place_id = tg.id where place_id = pl.id;
    update sb_posts set status = 'visible', hidden_reason = null where id in (select post_id from map_place_posts where place_id = tg.id) and status = 'hidden' and hidden_reason = 'map_pending';
    update map_places set status = 'merged', merged_into = tg.id, cover_post_id = null, reviewed_by = adm, reviewed_at = now(), updated_at = now() where id = pl.id;
    update map_places set cover_post_id = pl.cover_post_id, updated_at = now() where id = tg.id and cover_post_id is null and pl.cover_post_id is not null;
    if pl.submitted_by is not null then insert into notifications(user_id, kind, sb_post_id) values (pl.submitted_by, 'map_ok', first_post); end if;
  elsif p_action = 'reject' then
    if pl.status <> 'pending' then perform nbq_err('state_changed'); end if;
    r := p->>'reason';
    if r is null or r not in ('dup','place','unplayable','private','photo','other') then perform nbq_err('invalid', 'reason'); end if;
    update map_places set status = 'rejected', reject_reason = r, reviewed_by = adm, reviewed_at = now(), updated_at = now() where id = pl.id;
    update sb_posts set hidden_reason = 'map_rejected' where id in (select post_id from map_place_posts where place_id = pl.id) and status = 'hidden' and hidden_reason = 'map_pending';
    if pl.submitted_by is not null then insert into notifications(user_id, kind, sb_post_id) values (pl.submitted_by, 'map_no', first_post); end if;
  else
    if pl.status <> 'verified' then perform nbq_err('state_changed'); end if;
    update map_places set status = 'hidden', reviewed_by = adm, reviewed_at = now(), updated_at = now() where id = pl.id;
  end if;
  return map_place_json((select x from map_places x where x.id = pl.id), null);
end $$;

insert into schema_migrations(version) values ('20261231_map_name_60') on conflict do nothing;
