-- 公共球场二期：5 处从 B 档（只写公共、费用留空）改成 A 档免费（所有者 12-24「标成免费」）。
--   Hobsons Bay 4 处：区政府网球需求评估终报附录 1「Public court hire / access … Free public access」（1–2 片公共场一栏）；
--   Greater Dandenong Fotheringham：区政府 Tennis Plan 2015 §3.7 公共场标牌写明「free to access」。
--   来源条目已在 council_sources.json 改成 A 档，以后收集器重跑也会带 fee=free，不会改回去。
-- 只动系统导入、没有提交人的点（待审核或已审核通过的都改；球友提交的不碰）；可重复运行。
-- 回退：update map_places set attrs = attrs - 'fee', updated_at = now() where id in (select place_id from map_place_sources where ref in (下面 5 组编号))；
--       update map_place_sources set tier = 'B', reasons = array_replace(reasons, 'council_free', 'council_public') where ref in (同上)。
with r(ref) as (values
  ('osm:way/1103976617'), ('osm:way/1103976618'),            -- Homestead Run Reserve
  ('osm:way/1512059842'), ('osm:way/1512059843'),            -- J.K Grant Reserve
  ('osm:way/487091246'), ('osm:way/487091247'),              -- H. D. Graham Reserve
  ('vicmap:foi/78121606'),                                   -- Bruce Comben Reserve
  ('vicmap:foi/62463137')                                    -- Fotheringham Reserve
), p as (
  select distinct s.place_id from map_place_sources s join r on r.ref = s.ref
)
update map_places pl set attrs = pl.attrs || '{"fee":"free"}'::jsonb, updated_at = now()
  from p where pl.id = p.place_id and pl.status in ('pending', 'verified') and pl.submitted_by is null and pl.attrs->>'fee' is distinct from 'free';

update map_place_sources s set tier = 'A', reasons = array_replace(s.reasons, 'council_public', 'council_free')
 where s.ref in ('osm:way/1103976617', 'osm:way/1103976618', 'osm:way/1512059842', 'osm:way/1512059843',
                 'osm:way/487091246', 'osm:way/487091247', 'vicmap:foi/78121606', 'vicmap:foi/62463137')
   and s.tier = 'B';

insert into schema_migrations(version) values ('20270162_courts_fee_free_5') on conflict do nothing;
