-- 新增球场 Keysborough Tennis Club（12-13，用户在频道提供；名录 0080 的 v297，种子 venues_seed.sql 同步）。只加数据，可重复运行。
--   位置：Frederick Wachter Reserve, 194 Bloomfield Rd, Keysborough VIC 3173。坐标取 OpenStreetMap 球场 way 1313155133（中间一排的中间一片，
--         © OpenStreetMap contributors，ODbL），谷歌地图只用来定位，不存谷歌坐标（同 tools/venue_geo.json 口径）→ geo_source = 'admin'。
--   场地：俱乐部 Book a Court 页写 8 片 = 6 片人造草 + 2 片 en-tout-cas（红土类），其中 6 片有灯 → 主类型 synthetic，surfaces {synthetic,clay}。
--   区：Keysborough 3173 以前没有球场、suburbs 里没有这一行，先补（中心点同种子脚本：matthewproctor/australianpostcodes）。
--   已有同名 / 同简称的球场（比如后台已经手动加过）就什么都不做。
insert into suburbs(name, postcode, centroid, city, state)
select 'Keysborough', '3173', st_setsrid(st_makepoint(145.17070, -38.00427), 4326)::geography, 'melb', 'VIC'
where not exists (select 1 from suburbs where name = 'Keysborough');

insert into venues(name, short_name, suburb, postcode, location, surface, surfaces, courts, lights, indoor, venue_type, geo_source, status, city)
select 'Keysborough Tennis Club', 'Keysborough TC', 'Keysborough', '3173', st_setsrid(st_makepoint(145.174687, -37.989767), 4326)::geography,
       'synthetic', array['synthetic','clay']::text[], 8, true, false, 'club', 'admin', 'active', 'melb'
where exists (select 1 from suburbs where name = 'Keysborough' and postcode = '3173')
  and not exists (select 1 from venues where lower(name) = 'keysborough tennis club' or (short_name = 'Keysborough TC' and suburb = 'Keysborough'));

insert into schema_migrations(version) values ('20261213_venue_keysborough') on conflict do nothing;
