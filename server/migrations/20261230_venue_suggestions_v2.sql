-- 球场 social 活动 · 修改审核队列（迁移 20261230_venue_suggestions_v2，ADR 0034，方案 §4.1）。可重复运行；不改任何已有数据：
--   · 已建好但一直没有接口的 venue_suggestions 升级成统一的修改队列：球友补充 / 纠错、机器抽取、后台编辑、批量导入都进这里，审核后才生效
--   · 加列（来源、对象、操作、字段级改动、依据、把握、提交时读到的版本、审核人）；user_id 去掉非空（机器和导入没有提交人）；
--     status 加 duplicate / reverted 两个取值（只加不减）
--   · 收回前台直接读写这张表的授权：以后只经 api_venue_suggest()（20261231_venue_social_api）写；前台从没用过直接写（接口一直没开）
--   · 后台原有的「改状态」授权和策略不动
-- 回退：新列可空、有默认值，旧代码不受影响；要恢复前台直接写，重跑 schema.sql 里原来的 grant / policy 两句即可。

alter table venue_suggestions add column if not exists origin text not null default 'user' check (origin in ('user','machine','admin','import'));
alter table venue_suggestions add column if not exists target text not null default 'venue' check (target in ('venue','session','time','date'));
alter table venue_suggestions add column if not exists target_id uuid;
alter table venue_suggestions add column if not exists op text not null default 'update' check (op in ('create','update','close','flag'));
alter table venue_suggestions add column if not exists changes jsonb not null default '{}' check (jsonb_typeof(changes) = 'object');      -- {"字段":{"old":…,"new":…}}
alter table venue_suggestions add column if not exists evidence jsonb not null default '{}' check (jsonb_typeof(evidence) = 'object');    -- {"kind":"club_site","url":…,"note":…}
alter table venue_suggestions add column if not exists confidence numeric(3,2) check (confidence between 0 and 1);
alter table venue_suggestions add column if not exists base_rev int check (base_rev >= 1);
alter table venue_suggestions add column if not exists reviewed_by uuid references admin_users(id);
alter table venue_suggestions add column if not exists reviewed_at timestamptz;
alter table venue_suggestions add column if not exists reject_reason text check (reject_reason in ('wrong','dup','unclear','spam','other'));
alter table venue_suggestions add column if not exists applied_rev int check (applied_rev >= 1);   -- 生效后目标的版本号（回滚时核对）
alter table venue_suggestions alter column user_id drop not null;
alter table venue_suggestions drop constraint if exists venue_suggestions_status_check;
alter table venue_suggestions drop constraint if exists venue_suggestions_status_v2;
alter table venue_suggestions add constraint venue_suggestions_status_v2 check (status in ('pending','applied','rejected','duplicate','reverted'));
alter table venue_suggestions drop constraint if exists venue_suggestions_who_v2;
alter table venue_suggestions add constraint venue_suggestions_who_v2 check (origin <> 'user' or user_id is not null);   -- 球友提交必须有提交人
create index if not exists venue_suggestions_queue on venue_suggestions (status, created_at);
create index if not exists venue_suggestions_target on venue_suggestions (target, target_id);
create index if not exists venue_suggestions_by on venue_suggestions (user_id, created_at);

drop policy if exists vs_own on venue_suggestions;
revoke select, insert, update, delete on venue_suggestions from nbq_user;
grant all on venue_suggestions to nbq_service;
drop policy if exists svc_all on venue_suggestions; create policy svc_all on venue_suggestions to nbq_service using (true) with check (true);

insert into schema_migrations(version) values ('20261230_venue_suggestions_v2') on conflict do nothing;
