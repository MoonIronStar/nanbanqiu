-- 公共球场 Carlson Reserve 重复（所有者 12-22「删掉没有照片的批量导入的最新的那个」）：
--   20270109 导入的 Carlson（OSM way/47654402，系统导入、没有提交人、没有感受帖）和球友提交、带照片的那个都审核通过了，地图上出现两个。
--   做法：把导入的那个标成「已合并」到球友那个（map_places 的 merged 状态）——地图上不再显示，旧分享链接会跳到球友那个；
--   来源编号仍挂在这个已合并的点上，以后收集器重跑也不会再导入一个新的（map_import 按来源编号认点）。
-- 可重复运行；只在 300 米内找得到另一个通过审核、有提交人或有带照片感受的公共球场时才动，找不到就什么都不做。
-- 回退：update map_places set status = 'verified', merged_into = null, updated_at = now() where id in (select place_id from map_place_sources where source = 'osm' and ref = 'osm:way/47654402') and status = 'merged';
with dup as (
  select pl.id, pl.location from map_places pl
   where pl.layer = 'court' and pl.status = 'verified' and pl.submitted_by is null
     and exists (select 1 from map_place_sources s where s.place_id = pl.id and s.source = 'osm' and s.ref = 'osm:way/47654402')
     and not exists (select 1 from map_place_posts m where m.place_id = pl.id)
), pick as (
  select d.id as dup_id,
         (select o.id from map_places o
           where o.layer = 'court' and o.status = 'verified' and o.id <> d.id and st_dwithin(o.location, d.location, 300)
             and (o.submitted_by is not null or exists (select 1 from map_place_posts m join sb_posts p on p.id = m.post_id where m.place_id = o.id and p.photo_count > 0))
           order by o.location <-> d.location limit 1) as keep_id
    from dup d
)
update map_places pl set status = 'merged', merged_into = k.keep_id, updated_at = now()
  from pick k where pl.id = k.dup_id and k.keep_id is not null;

insert into schema_migrations(version) values ('20270110_courts_carlson_dup') on conflict do nothing;
