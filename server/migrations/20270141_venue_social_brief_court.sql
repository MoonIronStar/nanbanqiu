-- 活动卡的球场简要加场地材质 surfaces / 片数 courts / 灯光 lights（#1776，只加不改，ADR 0013 / 0034）。可重复运行，不改任何数据。
-- 回退：函数换回 20261231_venue_social_api 里的定义。
create or replace function venue_social_brief(v venues) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object('id', v.id, 'name', v.name, 'short_name', v.short_name, 'suburb', v.suburb,
    'lat', round(st_y(v.location::geometry)::numeric, 6), 'lng', round(st_x(v.location::geometry)::numeric, 6),
    'surfaces', to_jsonb(v.surfaces), 'courts', v.courts, 'lights', v.lights);   -- 场地信息（#1776）；lights 默认 false = 不知道
end $$;

insert into schema_migrations(version) values ('20270141_venue_social_brief_court') on conflict do nothing;
