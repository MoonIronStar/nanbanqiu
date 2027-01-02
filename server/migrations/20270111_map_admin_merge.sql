-- 后台一键修地图单条数据（所有者 12-22：「只是删一条数据，需要这么多步骤……不需要人工 approve，一定要做到自动化流程」）：
--   以前只有「待审核」的点能合并，已上线的重复点（如 20270110 的 Carlson）得写迁移、跑测试、等批准。现在后台直接点：
--   · admin_map_review 'merge'：已上线 / 已下线的点也能合并到附近已上线的点；感受、封面搬过去，以前并进它的点改指新目标；
--     来源编号（map_place_sources）留在被合并的点上，收集器重跑按编号认出它，不会再导入（同 20270110 的做法）；只有待审核的点合并才通知提交人
--   · admin_map_list：非待审核列表新的在前、上限 300；「附近」半径对已上线的点放宽到 500 米（重复导入常隔两三百米）
--   「下线」（hide，已上线 → 已下线）和「重新上线」（已下线 → verify）函数里本来就有，这次在后台加了按钮
-- 函数体同 20270106_map_import，只改上面几处。可重复执行。
-- 回退：按 20270106_map_import 重建这两个函数（已合并的点保持合并；要撤销某条在后台无法点，用 update map_places set status='verified', merged_into=null where id=…）。
create or replace function admin_map_list(p_layer text, p_status text default 'pending', p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status not in ('pending','verified','rejected','merged','hidden') then perform nbq_err('invalid', 'status'); end if;
  return coalesce((select jsonb_agg(x.j order by x.ord) from (
    select row_number() over (order by case when p_status = 'pending' then pl.created_at end, pl.created_at desc) as ord, jsonb_build_object('id', pl.id, 'no', pl.no, 'layer', pl.layer, 'kind', pl.kind, 'name', pl.name, 'suburb', pl.suburb, 'attrs', pl.attrs,
      'lat', round(st_y(pl.location::geometry)::numeric, 6), 'lng', round(st_x(pl.location::geometry)::numeric, 6), 'status', pl.status,
      'reject_reason', pl.reject_reason, 'created_at', pl.created_at, 'reviewed_at', pl.reviewed_at,
      'src', (select jsonb_build_object('source', min(s.source), 'refs', jsonb_agg(s.ref order by s.ref), 'tier', min(s.tier), 'reasons', (array_agg(to_jsonb(s.reasons)))[1])
                from map_place_sources s where s.place_id = pl.id having count(*) > 0),
      'by', (select jsonb_build_object('id', u.id, 'nickname', u.nickname, 'joined', u.created_at, 'status', u.status,
                 'places', (select count(*) from map_places z where z.submitted_by = u.id),
                 'rejected', (select count(*) from map_places z where z.submitted_by = u.id and z.status = 'rejected')) from users u where u.id = pl.submitted_by),
      'posts', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'user_id', s.user_id, 'body', s.body, 'photo_count', s.photo_count, 'status', s.status,
                 'hidden_reason', s.hidden_reason, 'at', s.created_at) order by s.created_at) from map_place_posts m join sb_posts s on s.id = m.post_id
                 where m.place_id = pl.id and s.deleted_at is null), '[]'::jsonb),
      'near', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'no', z.no, 'name', z.name, 'kind', z.kind, 'status', z.status, 'm', round(st_distance(z.location, pl.location))) order by st_distance(z.location, pl.location))
                 from map_places z where z.layer = pl.layer and z.id <> pl.id and z.status in ('verified','pending') and st_dwithin(z.location, pl.location, case when pl.status = 'pending' then greatest(l.dup_m, 150) else greatest(l.dup_m, 500) end)), '[]'::jsonb)) as j
    from map_places pl join map_layers l on l.key = pl.layer
   where pl.layer = p_layer and pl.status = p_status
   order by case when p_status = 'pending' then pl.created_at end, pl.created_at desc limit greatest(1, least(coalesce(p_limit, 50), 300))) x), '[]'::jsonb);
end $$;

-- 通过时可带 attrs：函数体同 20261231_map_name_60，只加 attrs
create or replace function admin_map_review(p_place uuid, p_action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare adm uuid; pl map_places; l map_layers; tg map_places; k text; nm text; first_post uuid; r text; a jsonb; ak text;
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
    a := case when p ? 'attrs' then p->'attrs' else pl.attrs end;   -- 审核时可改客观信息（导入的点多半只有片数，审核人确认免费 / 灯光）；取值仍由触发器按图层配置检查
    if jsonb_typeof(a) <> 'object' then perform nbq_err('invalid', 'attrs'); end if;
    for ak in select jsonb_object_keys(a) loop if jsonb_typeof(a->ak) <> 'string' or char_length(a->>ak) > 20 then perform nbq_err('invalid', 'attrs'); end if; end loop;
    update map_places set status = 'verified', kind = k, name = nm, attrs = a, reviewed_by = adm, reviewed_at = now(), reject_reason = null, updated_at = now() where id = pl.id;
    update sb_posts set status = 'visible', hidden_reason = null where id in (select post_id from map_place_posts where place_id = pl.id) and status = 'hidden' and hidden_reason = 'map_pending';
    if pl.status = 'pending' and pl.submitted_by is not null then
      insert into notifications(user_id, kind, sb_post_id) values (pl.submitted_by, 'map_ok', first_post);
    end if;
  elsif p_action = 'merge' then
    if pl.status not in ('pending','verified','hidden') then perform nbq_err('state_changed'); end if;   -- 已上线 / 已下线的重复点也能直接合并（12-22）
    begin select * into tg from map_places where id = (p->>'into')::uuid for update; exception when others then perform nbq_err('invalid', 'into'); end;
    if tg.id is null or tg.id = pl.id or tg.layer <> pl.layer or tg.status <> 'verified' then perform nbq_err('invalid', 'into'); end if;
    update map_place_posts set place_id = tg.id where place_id = pl.id;
    update sb_posts set status = 'visible', hidden_reason = null where id in (select post_id from map_place_posts where place_id = tg.id) and status = 'hidden' and hidden_reason = 'map_pending';
    update map_places set status = 'merged', merged_into = tg.id, cover_post_id = null, reviewed_by = adm, reviewed_at = now(), updated_at = now() where id = pl.id;
    update map_places set cover_post_id = pl.cover_post_id, updated_at = now() where id = tg.id and cover_post_id is null and pl.cover_post_id is not null;
    update map_places set merged_into = tg.id, updated_at = now() where status = 'merged' and merged_into = pl.id;   -- 以前并进它的点改指新目标，旧链接一步跳到位
    if pl.status = 'pending' and pl.submitted_by is not null then insert into notifications(user_id, kind, sb_post_id) values (pl.submitted_by, 'map_ok', first_post); end if;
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

insert into schema_migrations(version) values ('20270111_map_admin_merge') on conflict do nothing;
