-- 公共球场二期（方案 handoff/public-courts-collector/方案_二期.md §7）：map_import 查重也认球友提交、还在待审核的点。
--   12-22 Carlson 出现两个：球友提交的 Carlson 还在待审核，导入只比 100 米内「已通过」的点，就另建了一个。
--   改后：100 米内有已通过的点、或球友提交的待审核点 → 不新建，只把来源编号挂上去（后台审核球友那个点时能看到区政府证据）。
--   函数体同 20270106_map_import，只改查重那一行。可重复运行；不动已有数据。
create or replace function map_import(p_layer text, p_source text, p_label text, p_items jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare l map_layers; ct cities; run bigint; it jsonb; refs text[]; nm text; a jsonb; loc geography; sub text; pid uuid; pl map_places;
  n_new int := 0; n_upd int := 0; n_same int := 0; n_link int := 0; c jsonb;
begin
  select * into l from map_layers where key = p_layer;
  if not found then perform nbq_err('not_found', 'layer'); end if;
  select * into ct from cities where key = l.city;
  if jsonb_typeof(p_items) is distinct from 'array' then perform nbq_err('invalid', 'items'); end if;
  insert into map_import_runs(layer, source, label) values (p_layer, p_source, p_label)
    on conflict (layer, source, label) do update set updated_at = now() returning id into run;
  for it in select x from jsonb_array_elements(p_items) x loop
    refs := array(select jsonb_array_elements_text(it->'refs'));
    if coalesce(array_length(refs, 1), 0) = 0 or it->>'tier' not in ('A','B') then perform nbq_err('invalid', 'item'); end if;
    nm := nullif(btrim(coalesce(it->>'name', '')), '');
    if char_length(nm) > 60 then perform nbq_err('invalid', 'name'); end if;
    select coalesce(jsonb_object_agg(key, value #>> '{}'), '{}'::jsonb) into a from jsonb_each(coalesce(it->'attrs', '{}'::jsonb));   -- 值一律存成文字，和球友提交的一样
    loc := st_setsrid(st_makepoint((it->>'lng')::float8, (it->>'lat')::float8), 4326)::geography;
    if not st_dwithin(loc, ct.center, ct.radius_km * 1000) then perform nbq_err('map_out_of_city', it->>'name'); end if;
    select s.name into sub from suburbs s where st_dwithin(s.centroid, loc, 5000) order by s.centroid <-> loc limit 1;
    select s.place_id into pid from map_place_sources s where s.source = p_source and s.ref = any(refs) order by s.first_seen limit 1;
    if pid is not null then
      select * into pl from map_places where id = pid for update;
      if pl.status = 'pending' and pl.submitted_by is null and (pl.name is distinct from nm or pl.attrs <> a or not st_dwithin(pl.location, loc, 1)) then
        update map_places set name = nm, attrs = a, location = loc, suburb = sub, updated_at = now() where id = pid; n_upd := n_upd + 1;
      else n_same := n_same + 1; end if;
    else
      -- 12-23（二期）：球友提交、还在待审核的点也认（12-22 Carlson 两个就是没认它）；系统导入的待审核点按来源编号认，不在这里
      select z.id into pid from map_places z where z.layer = p_layer and (z.status = 'verified' or (z.status = 'pending' and z.submitted_by is not null)) and st_dwithin(z.location, loc, l.dup_m) order by z.location <-> loc limit 1;
      if pid is not null then n_link := n_link + 1;
      else
        insert into map_places(layer, kind, name, location, suburb, city, attrs) values (p_layer, (l.kinds->0)->>'k', nm, loc, sub, l.city, a) returning id into pid;
        n_new := n_new + 1;
      end if;
    end if;
    insert into map_place_sources(source, ref, place_id, run_id, tier, reasons)
      select p_source, r, pid, run, it->>'tier', array(select jsonb_array_elements_text(coalesce(it->'why', '[]'::jsonb))) from unnest(refs) r
      on conflict (source, ref) do update set run_id = excluded.run_id, tier = excluded.tier, reasons = excluded.reasons, last_seen = now();
  end loop;
  c := jsonb_build_object('new', n_new, 'updated', n_upd, 'same', n_same, 'linked', n_link);
  update map_import_runs set counts = c, updated_at = now() where id = run;
  return c || jsonb_build_object('run', run);
end $$;
revoke all on function map_import(text, text, text, jsonb) from public;

insert into schema_migrations(version) values ('20270150_map_import_pending_dup') on conflict do nothing;
