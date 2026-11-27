-- 球场别名表 + 两家球场改名（ADR 0022 第 2 步；可重复执行，内容与 schema.sql 同名段落一致）。纯新增 + 两条幂等 update（ADR 0013：不改现有字段形状）：
--   · venue_aliases：一个球场的多种叫法（曾用名 / 另一种写法 / 中文名）。raw 文本，不存归一化列（归一化在前台引擎里做，规则改了不用迁移）。
--     status：approved 才对外下发（/api/venues 只带 approved）；pending / rejected 留给第 4 步「建议别名」。source：seed 种子 · admin 后台 · suggested 用户建议。
--     同一球场里别名按「小写」唯一；前台角色读不到这张表（只能经 /api/venues 看到 approved 的）。
--   · 改名（所有者 11-26 / 11-27 定）：NTC 官方名 = National Tennis Centre (Tennis World)；Tennis World 那家显示名加「(NTC)」。
--     只在名字还是旧名时才改（已改过 / 后台手工改过的不动），可重复执行。
create table if not exists venue_aliases (
  id         uuid primary key default gen_random_uuid(),
  venue_id   uuid not null references venues(id) on delete cascade,
  alias      text not null check (char_length(btrim(alias)) between 1 and 80),
  kind       text not null default 'alias' check (kind in ('former', 'alias', 'zh')),
  status     text not null default 'approved' check (status in ('approved', 'pending', 'rejected')),
  source     text not null default 'admin' check (source in ('seed', 'admin', 'suggested')),
  created_at timestamptz not null default now()
);
create unique index if not exists venue_aliases_venue_alias_key on venue_aliases (venue_id, lower(btrim(alias)));
alter table venue_aliases enable row level security;
drop policy if exists svc_all on venue_aliases; create policy svc_all on venue_aliases to nbq_service using (true) with check (true);
revoke all on venue_aliases from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select on venue_aliases to nbq_service;

update venues set name = 'National Tennis Centre (Tennis World)'
  where short_name = 'NTC' and suburb = 'Melbourne CBD' and name = 'Melbourne Park Tennis Centre';
update venues set name = 'Tennis World Melbourne Olympic Park (NTC)'
  where short_name = 'Tennis World' and suburb = 'Melbourne CBD' and name = 'Tennis World Melbourne Olympic Park';

insert into venue_aliases (venue_id, alias, kind, status, source)
select v.id, a.alias, a.kind, 'approved', 'seed'
  from venues v
  join (values ('Melbourne Park Tennis Centre (NTC)', 'former'), ('Melbourne Park Tennis Centre', 'former'),
               ('National Tennis Centre', 'alias'), ('国家网球中心', 'zh')) as a(alias, kind) on true
 where v.short_name = 'NTC' and v.suburb = 'Melbourne CBD'
on conflict do nothing;

insert into schema_migrations(version) values ('20261202_venue_aliases') on conflict do nothing;
