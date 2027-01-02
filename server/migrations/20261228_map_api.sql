-- 地图图层 · 接口函数（迁移 20261228_map_api，ADR 0033，技术方案 §3）。可重复运行；纯新增：新函数、新限频规则、新后台权限、通知类型加两个值，
--   并重定义 api_export_me（只多一个 map 键，其余逐字不变）。
--   · 感受 = 场边帖（话题 = 图层的 topic_id，forever = true）；待审核点上的感受写成 hidden + hidden_reason = 'map_pending'（作者在「我发过的」照常看到，别人看不到），
--     通过时只放出 map_pending 的（被举报隐藏的不会被误放出来），驳回改成 map_rejected
--   · 远程熄灭：off_map（读写都停）、off_map_write（只停标记和写感受），app_switches 里有一行 is_on = true 才算关
--   · 照片可选（HAN 12-19）：新点和感受都是 0..photo_max 张
--   · notif_kind 加 map_ok / map_no：只加枚举值，本迁移里的函数体到运行时才用到（同一事务里新枚举值不能用，55P04）
-- 回退：开关 off_map 熄灭即可；函数可 drop，不动任何旧数据。

alter type notif_kind add value if not exists 'map_ok';   -- 你标记的点通过了（附 sb_post_id = 你写的那条感受；新前台点开去这个点，旧前台打开帖子）
alter type notif_kind add value if not exists 'map_no';   -- 你标记的点没通过（同上；帖子仍只你自己看得到）

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('map_place_day',  'map_place', '24 hours', 3,  false, 'map_place_limit', '地图：每人每天标 3 个新点'),
 ('map_place_week', 'map_place', '7 days',   10, false, 'map_place_limit', '地图：每人每周标 10 个新点'),
 ('map_feel_day',   'map_feel',  '24 hours', 10, false, 'map_feel_limit',  '地图：每人每天写 10 条感受')
on conflict (rule) do nothing;

insert into admin_perms(action, label, roles, need_reason) values
 ('map.review', '地图：审核用户标的点（通过 / 合并 / 驳回 / 下线）', '{owner,operator}', false)
on conflict (action) do nothing;   -- 新权限，没有旧行可改；用 do nothing 让正式库迁移按「能撤回」自动执行（12-19 口径）

create or replace function map_gate(p_write boolean default false) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from app_switches where key = 'off_map' and is_on) or (p_write and exists (select 1 from app_switches where key = 'off_map_write' and is_on)) then
    perform nbq_err('map_off');
  end if;
end $$;

-- 一个点给前台的样子（列表和详情同一份）：u = 看的人（可空）。封面只给看得到的帖；感受数 / 最近一条只算公开的
create or replace function map_place_json(pl map_places, u uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object('id', pl.id, 'no', pl.no, 'layer', pl.layer, 'kind', pl.kind, 'name', pl.name, 'suburb', pl.suburb,
    'lat', round(st_y(pl.location::geometry)::numeric, 6), 'lng', round(st_x(pl.location::geometry)::numeric, 6), 'attrs', pl.attrs, 'status', pl.status,
    'mine', coalesce(pl.submitted_by = u, false), 'created_at', pl.created_at,
    'reject_reason', case when pl.submitted_by = u then pl.reject_reason end,
    'cover', (select jsonb_build_object('post_id', s.id, 'user_id', s.user_id, 'photo_count', s.photo_count, 'public', sb_post_public(s.id, u))
                from sb_posts s where s.id = pl.cover_post_id and s.deleted_at is null and s.photo_count > 0 and (sb_post_public(s.id, u) or s.user_id = u)),
    'feels', (select count(*) from map_place_posts m where m.place_id = pl.id and sb_post_public(m.post_id, u)),
    'last', (select jsonb_build_object('body', s.body, 'at', s.publish_at) from map_place_posts m join sb_posts s on s.id = m.post_id
              where m.place_id = pl.id and sb_post_public(s.id, u) order by s.publish_at desc, s.id desc limit 1));
end
$$;

-- 写一条感受（新点的第一条 / 已验证点上的新一条）：检查同场边发帖（字数、链接、照片键、去重），话题楼层加一，挂到点上
create or replace function map_feel_insert(u uuid, l map_layers, p_place uuid, p_body text, p_photos jsonb, p_pending boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare b text := btrim(coalesce(p_body, '')); ph jsonb := coalesce(p_photos, '[]'::jsonb); x jsonb; fl int; pid uuid; i int := 0;
begin
  if char_length(b) < 1 or char_length(b) > sb_setting('post_max_len') then perform nbq_err('invalid', 'body'); end if;
  if b ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  if jsonb_typeof(ph) <> 'array' or jsonb_array_length(ph) > least(l.photo_max, 3) then perform nbq_err('invalid', 'photos'); end if;
  for x in select * from jsonb_array_elements(ph) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x->>'key', '') !~ ('^sb/' || u::text || '/[A-Za-z0-9_-]{8,64}\.(jpg|webp)$') then perform nbq_err('invalid', 'photos'); end if;
  end loop;
  if (select count(distinct e->>'key') from jsonb_array_elements(ph) e) <> jsonb_array_length(ph) then perform nbq_err('invalid', 'photos'); end if;
  perform nbq_rate(u::text, 'sb_post');
  update sb_topics set post_count = post_count + 1, sunk_at = null, updated_at = now() where id = l.topic_id returning post_count into fl;   -- 行锁：同时发也不会重号
  if fl is null then perform nbq_err('not_found', 'topic'); end if;
  insert into sb_posts(user_id, city, body, topic_id, floor, photo_count, forever, status, hidden_reason)
  values (u, l.city, b, l.topic_id, fl, jsonb_array_length(ph), true, case when p_pending then 'hidden' else 'visible' end, case when p_pending then 'map_pending' end)
  returning id into pid;
  for x in select * from jsonb_array_elements(ph) loop
    insert into sb_photos(post_id, idx, storage_key, width, height) values (pid, i, x->>'key', nullif(x->>'w', '')::int, nullif(x->>'h', '')::int);
    i := i + 1;
  end loop;
  insert into map_place_posts(post_id, place_id) values (pid, p_place);
  return pid;
end $$;

-- 读：整层（没登录也能看）。只给已验证的点 + 自己提交还在审核的
create or replace function api_map_list(p_layer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_uid(); l map_layers;
begin
  perform map_gate();
  select * into l from map_layers where key = p_layer;
  if not found then perform nbq_err('not_found', 'layer'); end if;
  return jsonb_build_object(
    'layer', jsonb_build_object('key', l.key, 'title', l.title, 'city', l.city, 'topic_id', l.topic_id, 'kinds', l.kinds, 'attrs', l.attrs,
                                'photo_max', l.photo_max, 'dup_m', l.dup_m, 'active', l.active),
    'places', coalesce((select jsonb_agg(map_place_json(pl, u) order by pl.no) from map_places pl
                         where pl.layer = l.key and (pl.status = 'verified' or (u is not null and pl.submitted_by = u and pl.status = 'pending'))), '[]'::jsonb));
end $$;

-- 读：一个点 + 一页感受的帖子 id（帖子内容由接口层按场边同一套行级权限取）。已合并的回 moved_to；下线 / 不存在 / 别人的待审核 = not_found
--   自己提交的待审核、被驳回的，自己看得到（含驳回原因）
create or replace function api_map_get(p_layer text, p_no bigint, p_ts timestamptz default null, p_id uuid default null, p_lim int default 20) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_uid(); pl map_places; n int := 0;
begin
  perform map_gate();
  select * into pl from map_places where no = p_no and layer = p_layer;
  if found and pl.status = 'merged' then
    while found and pl.status = 'merged' and n < 10 loop select * into pl from map_places where id = pl.merged_into; n := n + 1; end loop;
    if found and pl.status = 'verified' then return jsonb_build_object('moved_to', pl.no); end if;
    perform nbq_err('not_found');
  end if;
  if not found or not (pl.status = 'verified' or (u is not null and pl.submitted_by = u and pl.status in ('pending', 'rejected'))) then perform nbq_err('not_found'); end if;
  return jsonb_build_object('place', map_place_json(pl, u),
    'feel_ids', coalesce((select jsonb_agg(x.id) from (
        select s.id from map_place_posts m join sb_posts s on s.id = m.post_id
         where m.place_id = pl.id and s.deleted_at is null and (sb_post_public(s.id, u) or (u is not null and s.user_id = u))
           and (p_ts is null or (s.publish_at, s.id) < (p_ts, p_id))
         order by s.publish_at desc, s.id desc limit greatest(1, least(coalesce(p_lim, 20), 50)) + 1) x), '[]'::jsonb));
end $$;

-- 标点前查重：这个位置 dup_m 米内已验证的点 + 自己在审核的点，近的在前
create or replace function api_map_nearby(p_layer text, p_lat float8, p_lng float8) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_me(); l map_layers; loc geography;
begin
  perform map_gate();
  select * into l from map_layers where key = p_layer;
  if not found then perform nbq_err('not_found', 'layer'); end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then perform nbq_err('invalid', 'location'); end if;
  loc := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  return coalesce((select jsonb_agg(map_place_json(pl, u) || jsonb_build_object('m', round(st_distance(pl.location, loc))) order by st_distance(pl.location, loc))
    from (select * from map_places pl where pl.layer = l.key and st_dwithin(pl.location, loc, l.dup_m)
            and (pl.status = 'verified' or (pl.submitted_by = u and pl.status = 'pending')) order by pl.location <-> loc limit 10) pl), '[]'::jsonb);
end $$;

-- 写：标一个新点 + 第一条感受（照片可选）。新点先待审核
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
  if char_length(nm) > 30 then perform nbq_err('invalid', 'name'); end if;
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
  perform nbq_rate(u::text, 'map_place');
  select s.name into sub from suburbs s where st_dwithin(s.centroid, loc, 5000) order by s.centroid <-> loc limit 1;
  insert into map_places(layer, kind, name, location, suburb, city, attrs, submitted_by) values (l.key, k, nm, loc, sub, l.city, a, u) returning * into pl;
  pid := map_feel_insert(u, l, pl.id, p->>'body', p->'photos', true);
  update map_places set cover_post_id = pid where id = pl.id and exists (select 1 from sb_posts where id = pid and photo_count > 0);
  return jsonb_build_object('id', pl.id, 'no', pl.no, 'status', 'pending', 'suburb', sub, 'post_id', pid);
end $$;

-- 写：给已验证的点写感受（照片可选，不先审）。同一个人同一个点 30 天一条；点还没封面而这条带图 → 成为封面
create or replace function api_map_feel(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_sb_gate(); l map_layers; pl map_places; pid uuid; n bigint;
begin
  perform map_gate(true);
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'no') is distinct from 'number' then perform nbq_err('invalid', 'no'); end if;
  n := (p->>'no')::bigint;
  select * into pl from map_places where no = n for update;
  if not found or pl.status <> 'verified' then perform nbq_err('not_found'); end if;
  select * into l from map_layers where key = pl.layer;
  if not l.active then perform nbq_err('map_closed'); end if;
  if exists (select 1 from map_place_posts m join sb_posts s on s.id = m.post_id
              where m.place_id = pl.id and s.user_id = u and s.deleted_at is null and s.created_at > now() - interval '30 days') then
    perform nbq_err('map_feel_once');
  end if;
  perform nbq_rate(u::text, 'map_feel');
  pid := map_feel_insert(u, l, pl.id, p->>'body', p->'photos', false);
  update map_places set cover_post_id = pid, updated_at = now()
   where id = pl.id and exists (select 1 from sb_posts where id = pid and photo_count > 0)
     and (cover_post_id is null or not exists (select 1 from sb_posts s where s.id = map_places.cover_post_id and s.status = 'visible' and s.deleted_at is null and s.photo_count > 0));
  return jsonb_build_object('id', pid, 'no', pl.no);
end $$;

-- ---------- 后台：审核队列 + 审核（权限 map.review；只读角色只能看队列）----------
create or replace function admin_map_list(p_layer text, p_status text default 'pending', p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status not in ('pending','verified','rejected','merged','hidden') then perform nbq_err('invalid', 'status'); end if;
  return coalesce((select jsonb_agg(x.j order by x.created_at) from (
    select pl.created_at, jsonb_build_object('id', pl.id, 'no', pl.no, 'layer', pl.layer, 'kind', pl.kind, 'name', pl.name, 'suburb', pl.suburb,
      'lat', round(st_y(pl.location::geometry)::numeric, 6), 'lng', round(st_x(pl.location::geometry)::numeric, 6), 'status', pl.status,
      'reject_reason', pl.reject_reason, 'created_at', pl.created_at, 'reviewed_at', pl.reviewed_at,
      'by', (select jsonb_build_object('id', u.id, 'nickname', u.nickname, 'joined', u.created_at, 'status', u.status,
                 'places', (select count(*) from map_places z where z.submitted_by = u.id),
                 'rejected', (select count(*) from map_places z where z.submitted_by = u.id and z.status = 'rejected')) from users u where u.id = pl.submitted_by),
      'posts', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'user_id', s.user_id, 'body', s.body, 'photo_count', s.photo_count, 'status', s.status,
                 'hidden_reason', s.hidden_reason, 'at', s.created_at) order by s.created_at) from map_place_posts m join sb_posts s on s.id = m.post_id
                 where m.place_id = pl.id and s.deleted_at is null), '[]'::jsonb),
      'near', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'no', z.no, 'name', z.name, 'kind', z.kind, 'status', z.status, 'm', round(st_distance(z.location, pl.location))) order by st_distance(z.location, pl.location))
                 from map_places z where z.layer = pl.layer and z.id <> pl.id and z.status in ('verified','pending') and st_dwithin(z.location, pl.location, greatest(l.dup_m, 150))), '[]'::jsonb)) as j
    from map_places pl join map_layers l on l.key = pl.layer
   where pl.layer = p_layer and pl.status = p_status
   order by pl.created_at limit greatest(1, least(coalesce(p_limit, 50), 200))) x), '[]'::jsonb);
end $$;

--   verify：待审核 / 已下线 → 已验证（可顺手改名字、类型）；放出 map_pending 的感受；通知提交人
--   merge：并到同层已验证的另一个点（感受搬过去并放出）；通知提交人
--   reject：要原因；感受改 map_rejected（仍只作者看得到）；通知提交人
--   hide：已验证 → 下线（地图上不再出现；感受留在场边话题里）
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
    if char_length(nm) > 30 then perform nbq_err('invalid', 'name'); end if;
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

-- 后台看审核中的图：只认挂在地图点上的感受、没被拿掉的图；返回存储键给后台接口去取（不给前台）
create or replace function admin_map_photo_key(p_post uuid, p_idx int) returns text language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  return (select f.storage_key from sb_photos f join map_place_posts m on m.post_id = f.post_id where f.post_id = p_post and f.idx = p_idx and f.review <> 'removed');
end $$;

revoke execute on function map_gate(boolean), map_place_json(map_places, uuid), map_feel_insert(uuid, map_layers, uuid, text, jsonb, boolean) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
grant execute on function map_gate(boolean), map_place_json(map_places, uuid), map_feel_insert(uuid, map_layers, uuid, text, jsonb, boolean) to nbq_service;
revoke execute on function api_map_list(text), api_map_get(text, bigint, timestamptz, uuid, int), api_map_nearby(text, float8, float8), api_map_submit(jsonb), api_map_feel(jsonb) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_map_list(text), api_map_get(text, bigint, timestamptz, uuid, int), api_map_nearby(text, float8, float8), api_map_submit(jsonb), api_map_feel(jsonb) to nbq_user, nbq_service;
revoke execute on function admin_map_list(text, text, int), admin_map_review(uuid, text, jsonb), admin_map_photo_key(uuid, int) from public, anon, authenticated, nbq_user;
grant execute on function admin_map_list(text, text, int), admin_map_photo_key(uuid, int) to nbq_admin, nbq_viewer;
grant execute on function admin_map_review(uuid, text, jsonb) to nbq_admin;

-- 导出我的数据：多一个 map 键（我标记的点；我在点上写的感受已在 sideline.posts 里），其余逐字不变
create or replace function api_export_me() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); out jsonb;
begin
  perform nbq_rate(u::text, 'export');
  select jsonb_build_object(
    'exported_at', now(),
    'about', '这是南伴球保存的你的个人信息（隐私政策第 6 条）。不含别人对你的私下评价和举报人身份；有疑问请写信给 privacy@nanbanqiu.app。',
    'profile', (select to_jsonb(x) - 'auth_id' - 'email_unsub_token' from users x where x.id = u),
    'clubs', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'since', c.created_at)), '[]') from user_clubs c join venues v on v.id = c.venue_id where c.user_id = u),
    'suburb_picks', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]') from user_suburb_picks s where s.user_id = u),
    'games_hosted', (select coalesce(jsonb_agg(jsonb_build_object('share_code', g.share_code, 'starts_at', g.starts_at, 'venue', v.name, 'type', g.game_type, 'status', g.status, 'note', g.note) order by g.starts_at), '[]')
                      from games g join venues v on v.id = g.venue_id where g.host_id = u),
    'games_joined', (select coalesce(jsonb_agg(jsonb_build_object('share_code', g.share_code, 'starts_at', g.starts_at, 'venue', v.name, 'status', p.status, 'message', p.message,
                       'applied_at', p.created_at, 'decided_at', p.decided_at, 'left_at', p.left_at, 'attendance', p.attendance) order by g.starts_at), '[]')
                      from game_participants p join games g on g.id = p.game_id join venues v on v.id = g.venue_id where p.user_id = u and p.role = 'player'),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('direction', case when i.from_user = u then 'sent' else 'received' end, 'other', o.nickname,
                       'starts_at', i.starts_at, 'status', i.status, 'note', i.note, 'created_at', i.created_at) order by i.created_at), '[]')
                 from invites i join users o on o.id = case when i.from_user = u then i.to_user else i.from_user end where u in (i.from_user, i.to_user)),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('thread', m.thread_id, 'from', case when m.sender_id = u then '我' else s.nickname end, 'body', m.body, 'at', m.created_at) order by m.created_at), '[]')
                  from messages m join users s on s.id = m.sender_id where thread_member(m.thread_id, u) and (m.sender_id = u or not m.hidden)),
    'my_preferences', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'pref', p.pref, 'updated_at', p.updated_at)), '[]') from player_prefs p join users o on o.id = p.target_id where p.user_id = u),
    'impressions_given', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'kinds', i.kinds, 'at', i.created_at)), '[]') from impressions i join users o on o.id = i.to_id where i.from_id = u),
    'impressions_received_count', (select count(*) from impressions i where i.to_id = u),
    'kudos_received_count', (select count(*) from kudos k where k.to_id = u),
    'noshow_against_me', (select coalesce(jsonb_agg(jsonb_build_object('game', g.share_code, 'starts_at', g.starts_at)), '[]') from v_confirmed_noshow n join games g on g.id = n.game_id where n.user_id = u),
    'appeals', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id'), '[]') from noshow_appeals a where a.user_id = u),
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('target_type', r.target_type, 'reason', r.reason, 'note', r.note, 'status', r.status, 'at', r.created_at)), '[]') from reports r where r.reporter_id = u),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'at', b.created_at)), '[]') from blocks b join users o on o.id = b.blocked_id where b.blocker_id = u),
    -- 球拍 / UTR / 球友（#71，11-10）：自己填的 UTR 主页编号和确认时间已在 profile 里（users 整行）；这里补改动历史、球拍、球友关系和申请
    --   球友申请：我发出的被「忽略」时导出里不显示被忽略（和界面一致，发起人永远不知道）：24 小时内算「等待中」，过期算「已失效」
    'utr_history', (select coalesce(jsonb_agg(jsonb_build_object('at', c.at, 'old_utr', c.old_utr, 'new_utr', c.new_utr, 'old_estimated', c.old_est, 'new_estimated', c.new_est) order by c.at), '[]') from utr_changes c where c.user_id = u),
    'rackets', (select coalesce(jsonb_agg(jsonb_build_object('slot', r.slot, 'brand', r.brand, 'series', r.series, 'added_at', r.created_at, 'updated_at', r.updated_at, 'brand_id', r.brand_id, 'series_id', r.series_id, 'other_text', r.other_text, 'other_brand_text', r.other_brand_text, 'nickname', r.nickname) order by r.slot), '[]') from user_rackets r where r.user_id = u),
    'catalogue_submissions', (select coalesce(jsonb_agg(jsonb_build_object('text', t.text, 'created_at', t.created_at) order by t.created_at), '[]') from catalogue_submissions t where t.user_id = u),
    'buddies', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'since', b.created_at) order by b.created_at), '[]') from buddies b join users o on o.id = case when b.user_a = u then b.user_b else b.user_a end where u in (b.user_a, b.user_b)),
    'buddy_requests', (select coalesce(jsonb_agg(jsonb_build_object('direction', case when r.from_user = u then 'sent' else 'received' end, 'player', o.nickname, 'source', r.source, 'created_at', r.created_at,
                         'status', case when r.from_user = u and r.status = 'ignored' then (case when r.expires_at > now() then 'pending' else 'expired' end) else r.status end,
                         'responded_at', case when r.from_user = u and r.status = 'ignored' then null else r.responded_at end) order by r.created_at), '[]')
                  from buddy_requests r join users o on o.id = case when r.from_user = u then r.to_user else r.from_user end where u in (r.from_user, r.to_user)),
    -- 场边（第七批 S2c，表在 ㉕）：自己的发布（含后台隐藏的、过了 24 小时在相册里的；删了的不含）、回复、点过的网球、不感兴趣、发起的话题、浏览数
    --   不含：后台隐藏原因、照片识别标签和审核结果（和前台一样拿不到）；别人给我的网球只有数量（在发布里）
    'sideline', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'publish_at', p.publish_at, 'city', p.city, 'body', p.body,
                   'topic', t.title, 'floor', p.floor, 'venue', v.name, 'tone', p.tone, 'replies_open', p.replies_open,
                   'photos', (select coalesce(jsonb_agg(ph.storage_key order by ph.idx), '[]') from sb_photos ph where ph.post_id = p.id),
                   'balls', p.balls, 'replies', p.replies, 'views', p.views, 'shares', p.shares) order by p.created_at), '[]')
                from sb_posts p left join sb_topics t on t.id = p.topic_id left join venues v on v.id = p.venue_id where p.user_id = u and p.deleted_at is null and p.scene is null),
      'replies', (select coalesce(jsonb_agg(jsonb_build_object('post', r.post_id, 'to', o.nickname, 'body', r.body, 'at', r.created_at) order by r.created_at), '[]')
                  from sb_replies r left join users o on o.id = r.to_user where r.user_id = u and r.deleted_at is null),
      'balls_given', (select coalesce(jsonb_agg(jsonb_build_object('post', b.post_id, 'at', b.created_at) order by b.created_at), '[]') from sb_balls b where b.user_id = u),
      'not_interested', (select coalesce(jsonb_agg(jsonb_build_object('post', h.post_id, 'reason', h.reason, 'at', h.created_at) order by h.created_at), '[]') from sb_hides h where h.user_id = u),
      'topics_started', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'at', t.created_at) order by t.created_at), '[]') from sb_topics t where t.created_by = u),
      'viewed_count', (select count(*) from sb_views w where w.viewer = u::text)),
    -- 一月看球（#1006 #21，方案 §4.5）：我的帖子（含球员 / 场次标签）、关注、我要去、投票；回复、网球仍在上面的 sideline 里
    'watch', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'publish_at', p.publish_at, 'text', p.body, 'event', w.event_id, 'player', w.player_key, 'session', w.session_key,
                   'balls', p.balls, 'replies', p.replies, 'views', p.views, 'shares', p.shares) order by p.created_at), '[]')
                from sb_posts p join watch_post w on w.post_id = p.id where p.user_id = u and p.deleted_at is null),
      'follows', (select coalesce(jsonb_agg(jsonb_build_object('event', f.event_id, 'player', f.player_key, 'at', f.created_at) order by f.created_at), '[]') from watch_follow f where f.user_id = u),
      'attends', (select coalesce(jsonb_agg(jsonb_build_object('event', a.event_id, 'session', a.session_key, 'at', a.created_at) order by a.created_at), '[]') from watch_attend a where a.user_id = u),
      'votes', (select coalesce(jsonb_agg(jsonb_build_object('event', v.event_id, 'poll', v.poll_id, 'choice', v.choice, 'at', v.updated_at) order by v.updated_at), '[]') from watch_vote v where v.user_id = u)),
    -- 地图图层（ADR 0033）：我标记的点（位置、名字、状态）；我在点上写的感受已在上面 sideline 里
    'map', jsonb_build_object(
      'places', (select coalesce(jsonb_agg(jsonb_build_object('layer', pl.layer, 'no', pl.no, 'kind', pl.kind, 'name', pl.name, 'suburb', pl.suburb,
                   'lat', round(st_y(pl.location::geometry)::numeric, 6), 'lng', round(st_x(pl.location::geometry)::numeric, 6), 'status', pl.status, 'at', pl.created_at) order by pl.created_at), '[]')
                from map_places pl where pl.submitted_by = u)),
    'account_status_history', (select coalesce(jsonb_agg(jsonb_build_object('from', l.from_status, 'to', l.to_status, 'reason', l.reason, 'at', l.created_at) order by l.created_at), '[]') from user_status_log l where l.user_id = u),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'at', n.created_at, 'read_at', n.read_at) order by n.created_at), '[]') from notifications n where n.user_id = u),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('platform', d.platform, 'push_on', d.push_endpoint is not null, 'last_active_at', d.last_active_at, 'created_at', d.created_at)), '[]') from user_devices d where d.user_id = u),
    'emails_sent', (select coalesce(jsonb_agg(jsonb_build_object('subject', e.subject, 'status', e.status, 'sent_at', e.sent_at)), '[]') from email_outbox e where e.user_id = u),
    'growth', nbq_growth_export(u),   -- 我的网球手帐（#992）
    'usage_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'screen', e.screen, 'at', e.occurred_at) order by e.occurred_at), '[]') from events e where e.user_id = u)
  ) into out;
  return out;
end $$;

insert into schema_migrations(version) values ('20261228_map_api') on conflict do nothing;
