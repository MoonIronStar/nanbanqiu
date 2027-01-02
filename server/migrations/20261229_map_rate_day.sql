-- 地图限频改成「每人每天 10 个新点 / 10 条感受，按墨尔本自然日算（0 点清零）」（HAN 12-20）。可重复运行；只新增规则行、替换三个函数，不改不删旧数据。
--   原因：20261228 的规则是滚动 24 小时（每天 3 个）+ 每周 10 个。晚上标满 3 个，第二天白天离第一条还不到 24 小时，仍报「明天再来」；
--         而且感受同时算场边发帖次数（每小时 5 条），连着标第 6 个就会被场边的限制挡住。
--   · 新规则用新的组名 map_place_v2 / map_feel_v2（day_reset = 墨尔本自然日）；旧组 map_place / map_feel 的三行规则不再有函数用到，留着不动（改写数据要人工批准）
--   · 时间窗写 25 小时：nbq_rate 取 greatest(now() - win, 今天 0 点)，夏令时结束那天有 25 小时，窗口必须盖住整天才能一直从 0 点算起
--   · map_feel_insert 不再记场边发帖次数（sb_post）：地图有自己的每天上限，场边的每小时 5 条会让「每天 10 个」做不到
-- 回退：重跑 20261228_map_api.sql（三个函数换回旧组名、重新计场边次数）；新规则行留着无害。

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note, day_reset) values
 ('map_place_mday', 'map_place_v2', '25 hours', 10, false, 'map_place_limit', '地图：每人每天标 10 个新点（墨尔本自然日，0 点清零）', true),
 ('map_feel_mday',  'map_feel_v2',  '25 hours', 10, false, 'map_feel_limit',  '地图：每人每天写 10 条感受（墨尔本自然日，0 点清零）', true)
on conflict (rule) do nothing;

-- 写一条感受（新点的第一条 / 已验证点上的新一条）：检查同场边发帖（字数、链接、照片键、去重），话题楼层加一，挂到点上。次数由调用方按地图规则计，不记场边发帖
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

-- 写：标一个新点 + 第一条感受（照片可选）。新点先待审核；每天 10 个（map_place_v2）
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
  perform nbq_rate(u::text, 'map_place_v2');
  select s.name into sub from suburbs s where st_dwithin(s.centroid, loc, 5000) order by s.centroid <-> loc limit 1;
  insert into map_places(layer, kind, name, location, suburb, city, attrs, submitted_by) values (l.key, k, nm, loc, sub, l.city, a, u) returning * into pl;
  pid := map_feel_insert(u, l, pl.id, p->>'body', p->'photos', true);
  update map_places set cover_post_id = pid where id = pl.id and exists (select 1 from sb_posts where id = pid and photo_count > 0);
  return jsonb_build_object('id', pl.id, 'no', pl.no, 'status', 'pending', 'suburb', sub, 'post_id', pid);
end $$;

-- 写：给已验证的点写感受（照片可选，不先审）。同一个人同一个点 30 天一条；每天 10 条（map_feel_v2）；点还没封面而这条带图 → 成为封面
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
  perform nbq_rate(u::text, 'map_feel_v2');
  pid := map_feel_insert(u, l, pl.id, p->>'body', p->'photos', false);
  update map_places set cover_post_id = pid, updated_at = now()
   where id = pl.id and exists (select 1 from sb_posts where id = pid and photo_count > 0)
     and (cover_post_id is null or not exists (select 1 from sb_posts s where s.id = map_places.cover_post_id and s.status = 'visible' and s.deleted_at is null and s.photo_count > 0));
  return jsonb_build_object('id', pid, 'no', pl.no);
end $$;

insert into schema_migrations(version) values ('20261229_map_rate_day') on conflict do nothing;
