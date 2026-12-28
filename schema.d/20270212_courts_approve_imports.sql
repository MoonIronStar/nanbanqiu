
-- ============ 公共球场批量审核通过（迁移 20270212_courts_approve_imports，数据迁移，正文见迁移文件） ============
insert into schema_migrations(version) values ('20270212_courts_approve_imports') on conflict do nothing;
