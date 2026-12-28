-- 公共球场：区政府确认、系统导入、还在待审核的点批量审核通过（共同所有者 MDD1102 12-29「批量通过，不要人工操作」）。
--   只动：球场层、系统导入（没有提交人）、状态待审核、来源批次是区政府那几批（label 以 council 开头）的点；
--   100 米内已有通过审核的球场的不动（留给后台处理重复）。球友提交的、已驳回 / 已合并的不动；不发通知。
--   可重复运行（第二次没有待审核的可改）。会触发整库备份（map_places 上有触发器），放不下时工作流会停、不执行。
-- 回退：update map_places set status = 'pending', reviewed_at = null, updated_at = now() where id in
--   (select s.place_id from map_place_sources s join map_import_runs r on r.id = s.run_id where r.layer = 'court' and r.label like 'council %')
--   and submitted_by is null and reviewed_by is null and status = 'verified';
update map_places pl set status = 'verified', reviewed_at = now(), updated_at = now()
 where pl.layer = 'court' and pl.status = 'pending' and pl.submitted_by is null
   and exists (select 1 from map_place_sources s join map_import_runs r on r.id = s.run_id
                where s.place_id = pl.id and r.layer = 'court' and r.label like 'council %')
   and not exists (select 1 from map_places o
                    where o.layer = 'court' and o.status = 'verified' and o.id <> pl.id and st_dwithin(o.location, pl.location, 100));

insert into schema_migrations(version) values ('20270212_courts_approve_imports') on conflict do nothing;
