-- 墨尔本公共网球场地图（ADR 0033 第二层，方案 handoff/public-courts/方案_v2_定稿.md）：只加配置，不加表、不改接口函数。可重复运行，纯新增。
--   · 图层 court：只有一种类型「公共球场」（所有者 12-21：不分公园 / 学校 / 社区）；客观信息 5 项（费用、预约、灯光、几片、地面），都可不填
--   · attrs 每项带取值表：o = 允许的值，n = 整数范围；由下面的触发器按图层配置检查（网球墙 attrs 为空，不受影响）
--   · 场边常驻话题 courts 先不上线（active = false、suggest = false），和 walls 一样由后台场边配置打开
-- 回退：删触发器 map_places_attrs_chk 和函数 map_attrs_ok；delete from map_layers where key = 'court'（先确认 map_places 里没有这一层的点）；删话题行 courts。
insert into sb_topics(id, title, kind, intro, ask, starters, photo_tags, suggest, active, sort, city) values
 ('courts', '墨尔本公共网球场', 'evergreen', '球友标出来的公共网球场', '这个球场打起来怎么样？', '{人多不多：,网怎么样：,最适合来的时间是}', '{}', false, false, 6, 'melb')
on conflict (id) do nothing;
insert into sb_config_versions(config, note)
select sb_config_export(), '加场边常驻话题 #墨尔本公共网球场（公共球场地图，先不上线）'
 where exists (select 1 from sb_config_versions)
   and (select config from sb_config_versions order by version desc limit 1) is distinct from sb_config_export();

insert into map_layers(key, city, title, topic_id, kinds, attrs, photo_max, dup_m) values
 ('court', 'melb', '墨尔本公共网球场', 'courts', '[{"k":"court","t":"公共球场"}]',
  '[{"k":"fee","t":"费用","o":["free","paid"]},{"k":"book","t":"预约","o":["walkin","book"]},{"k":"light","t":"灯光","o":["yes","no"]},{"k":"courts","t":"几片","n":[1,20]},{"k":"surface","t":"地面","o":["hard","syn","clay"]}]',
  1, 100)
on conflict (key) do nothing;

-- attrs 的值按图层配置检查：有 o 的必须是其中之一，有 n 的必须是范围内的整数；没登记的键由接口函数挡（api_map_submit）
create or replace function map_attrs_ok(p_layer text, a jsonb) returns boolean language plpgsql stable security definer set search_path = public as $$
declare d jsonb; k text; v text;
begin
  for k, v in select key, value #>> '{}' from jsonb_each(coalesce(a, '{}'::jsonb)) loop
    select x into d from map_layers l, jsonb_array_elements(l.attrs) x where l.key = p_layer and x->>'k' = k;
    if d is null then return false; end if;
    if d ? 'o' and not (d->'o' ? v) then return false; end if;
    if d ? 'n' and (v !~ '^[0-9]{1,3}$' or v::int < (d->'n'->>0)::int or v::int > (d->'n'->>1)::int) then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function map_attrs_ok(text, jsonb) from public;

create or replace function map_places_attrs_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not map_attrs_ok(new.layer, new.attrs) then perform nbq_err('invalid', 'attrs'); end if;
  return new;
end $$;
revoke all on function map_places_attrs_trg() from public;
drop trigger if exists map_places_attrs_chk on map_places;
create trigger map_places_attrs_chk before insert or update of attrs, layer on map_places for each row execute function map_places_attrs_trg();

-- 后台审核列表多给 attrs（审核时看提交人填的费用 / 预约 / 灯光 / 片数 / 地面）：函数体同 20261228_map_api，只加一个键
create or replace function admin_map_list(p_layer text, p_status text default 'pending', p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status not in ('pending','verified','rejected','merged','hidden') then perform nbq_err('invalid', 'status'); end if;
  return coalesce((select jsonb_agg(x.j order by x.created_at) from (
    select pl.created_at, jsonb_build_object('id', pl.id, 'no', pl.no, 'layer', pl.layer, 'kind', pl.kind, 'name', pl.name, 'suburb', pl.suburb, 'attrs', pl.attrs,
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

insert into schema_migrations(version) values ('20261230_map_court') on conflict do nothing;
