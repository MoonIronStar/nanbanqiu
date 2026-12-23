-- 后台撤销合并、改已上线地点的信息（所有者 12-23「开新任务」，接 20270111：地图数据从头到尾都能在后台改，不用写迁移）：
--   · map_place_posts.moved_from：合并时记下感受原来在哪个点（多次合并只记最早的），撤销时按它搬回去。这列之前合并的点没有记录，撤销后感受留在目标点
--   · admin_map_review 'unmerge'：已合并 → 已上线、不再指向目标；感受搬回，封面跟着照片走；来源编号一直在它身上，收集器重跑不会再导入；不发通知
--   · admin_map_review 'edit'：已上线 / 已下线的点改名字（≤ 60 字）、类型、客观信息（费用 / 预约 / 灯光 / 片数 / 地面），检查同「通过」，状态不动
--   · admin_map_list：多给 into（合并到哪个点）和 moved（撤销时能搬回几条感受）
-- 函数体同 20270111_map_admin_merge，只改上面几处。可重复执行，纯新增。
-- 回退：按 20270111_map_admin_merge 重建两个函数（moved_from 列留着无害；要删先确认没人用：alter table map_place_posts drop column moved_from）。
alter table map_place_posts add column if not exists moved_from uuid references map_places(id) on delete set null;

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
      'into', (select jsonb_build_object('id', z.id, 'no', z.no, 'name', z.name, 'status', z.status) from map_places z where z.id = pl.merged_into),
      'moved', (select count(*) from map_place_posts m where m.moved_from = pl.id),
      'near', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'no', z.no, 'name', z.name, 'kind', z.kind, 'status', z.status, 'm', round(st_distance(z.location, pl.location))) order by st_distance(z.location, pl.location))
                 from map_places z where z.layer = pl.layer and z.id <> pl.id and z.status in ('verified','pending') and st_dwithin(z.location, pl.location, case when pl.status = 'pending' then greatest(l.dup_m, 150) else greatest(l.dup_m, 500) end)), '[]'::jsonb)) as j
    from map_places pl join map_layers l on l.key = pl.layer
   where pl.layer = p_layer and pl.status = p_status
   order by case when p_status = 'pending' then pl.created_at end, pl.created_at desc limit greatest(1, least(coalesce(p_limit, 50), 300))) x), '[]'::jsonb);
end $$;

-- 加 'unmerge'、'edit'；合并时记 moved_from
create or replace function admin_map_review(p_place uuid, p_action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare adm uuid; pl map_places; l map_layers; tg map_places; k text; nm text; first_post uuid; r text; a jsonb; ak text; back uuid[];
begin
  if p_action not in ('verify','merge','reject','hide','unmerge','edit') then perform nbq_err('invalid', 'action'); end if;
  p := coalesce(p, '{}'::jsonb);
  adm := nbq_admin_act('map.review', 'map:' || p_place, null, jsonb_build_object('action', p_action) || p);
  select * into pl from map_places where id = p_place for update;
  if not found then perform nbq_err('not_found'); end if;
  select * into l from map_layers where key = pl.layer;
  select m.post_id into first_post from map_place_posts m join sb_posts s on s.id = m.post_id where m.place_id = pl.id and s.user_id = pl.submitted_by order by s.created_at limit 1;
  if p_action in ('verify','edit') then
    if p_action = 'verify' and pl.status not in ('pending','hidden') then perform nbq_err('state_changed'); end if;
    if p_action = 'edit' and pl.status not in ('verified','hidden') then perform nbq_err('state_changed'); end if;   -- 待审核的点在「通过」时改
    k := coalesce(nullif(p->>'kind', ''), pl.kind);
    if not exists (select 1 from jsonb_array_elements(l.kinds) x where x->>'k' = k) then perform nbq_err('invalid', 'kind'); end if;
    nm := case when p ? 'name' then nullif(btrim(coalesce(p->>'name', '')), '') else pl.name end;
    if char_length(nm) > 60 then perform nbq_err('invalid', 'name'); end if;
    a := case when p ? 'attrs' then p->'attrs' else pl.attrs end;   -- 审核时可改客观信息（导入的点多半只有片数，审核人确认免费 / 灯光）；取值仍由触发器按图层配置检查
    if jsonb_typeof(a) <> 'object' then perform nbq_err('invalid', 'attrs'); end if;
    for ak in select jsonb_object_keys(a) loop if jsonb_typeof(a->ak) <> 'string' or char_length(a->>ak) > 20 then perform nbq_err('invalid', 'attrs'); end if; end loop;
    if p_action = 'edit' then   -- 改信息：只改名字 / 类型 / 客观信息，状态不动，立刻生效（操作日志由 nbq_admin_act 记）
      update map_places set kind = k, name = nm, attrs = a, updated_at = now() where id = pl.id;
      return map_place_json((select x from map_places x where x.id = pl.id), null);
    end if;
    update map_places set status = 'verified', kind = k, name = nm, attrs = a, reviewed_by = adm, reviewed_at = now(), reject_reason = null, updated_at = now() where id = pl.id;
    update sb_posts set status = 'visible', hidden_reason = null where id in (select post_id from map_place_posts where place_id = pl.id) and status = 'hidden' and hidden_reason = 'map_pending';
    if pl.status = 'pending' and pl.submitted_by is not null then
      insert into notifications(user_id, kind, sb_post_id) values (pl.submitted_by, 'map_ok', first_post);
    end if;
  elsif p_action = 'merge' then
    if pl.status not in ('pending','verified','hidden') then perform nbq_err('state_changed'); end if;   -- 已上线 / 已下线的重复点也能直接合并（12-22）
    begin select * into tg from map_places where id = (p->>'into')::uuid for update; exception when others then perform nbq_err('invalid', 'into'); end;
    if tg.id is null or tg.id = pl.id or tg.layer <> pl.layer or tg.status <> 'verified' then perform nbq_err('invalid', 'into'); end if;
    update map_place_posts set moved_from = coalesce(moved_from, place_id), place_id = tg.id where place_id = pl.id;   -- 记下感受原来在哪个点，撤销合并时搬回去
    update sb_posts set status = 'visible', hidden_reason = null where id in (select post_id from map_place_posts where place_id = tg.id) and status = 'hidden' and hidden_reason = 'map_pending';
    update map_places set status = 'merged', merged_into = tg.id, cover_post_id = null, reviewed_by = adm, reviewed_at = now(), updated_at = now() where id = pl.id;
    update map_places set cover_post_id = pl.cover_post_id, updated_at = now() where id = tg.id and cover_post_id is null and pl.cover_post_id is not null;
    update map_places set merged_into = tg.id, updated_at = now() where status = 'merged' and merged_into = pl.id;   -- 以前并进它的点改指新目标，旧链接一步跳到位
    if pl.status = 'pending' and pl.submitted_by is not null then insert into notifications(user_id, kind, sb_post_id) values (pl.submitted_by, 'map_ok', first_post); end if;
  elsif p_action = 'unmerge' then   -- 撤销合并（12-23）：恢复成独立的已上线点；来源编号一直留在它身上，收集器重跑照样认得出、不会再导入
    if pl.status <> 'merged' then perform nbq_err('state_changed'); end if;
    update map_place_posts set place_id = pl.id, moved_from = null where moved_from = pl.id;
    select array_agg(post_id) into back from map_place_posts where place_id = pl.id;
    update map_places set status = 'verified', merged_into = null, reviewed_by = adm, reviewed_at = now(), updated_at = now() where id = pl.id;
    -- 封面跟着照片走：用了搬回来那条照片当封面的点，改用它自己最新一条带图的感受；它自己也这样挑一张
    update map_places h set cover_post_id = (select m.post_id from map_place_posts m join sb_posts s on s.id = m.post_id
             where m.place_id = h.id and s.status = 'visible' and s.deleted_at is null and s.photo_count > 0 order by s.created_at desc limit 1), updated_at = now()
     where h.id = pl.id or (h.id <> pl.id and h.cover_post_id = any(coalesce(back, '{}')));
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

insert into schema_migrations(version) values ('20270130_map_admin_unmerge_edit') on conflict do nothing;
