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

insert into schema_migrations(version) values ('20261230_map_court') on conflict do nothing;
