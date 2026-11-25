-- 女生局的「读」也要在数据库里拦（女生安全）。可重复运行；内容与 schema.sql 文末同名段落一致。
--   之前：写操作（发起 / 申请 / 加入）已在库里拦（women_only），但「读」只靠前台 womenOK 藏——
--         已登录的非女生（含没填性别的、待核实的）直接调 GET /api/games、/api/game，能拿到女生局的时间、球场、发起人和备注。
--   现在：女生局只给 ① 发起人 ② 已申请 / 已加入的人 ③ 性别 f、非待核实、账号不是 review / banned / deleted 的人看（口径同前台 womenOK）。
--   做法：新函数 game_readable = game_visible + 上面的女生局条件；api_game_cards 视图和 games 表的读策略 g_read 都改用它。
--   不动 game_visible：申请 / 加入里「不可见 → not_found」的顺序不变，男生直接对女生局 id 申请仍先报 women_only、仍记 women_probe 风险信号。
--   顺序：先在正式库跑本迁移，再合并前端（前台本来就藏女生局，旧前端不受影响；看不见的球局链接前台按「已结束或不公开」处理）。
create or replace function game_readable(p_game uuid, p_uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select game_visible(p_game, p_uid) and exists (select 1 from games g where g.id = p_game and (
           not ('women' = any(g.tags))
        or g.host_id = p_uid
        or exists (select 1 from game_participants p where p.game_id = g.id and p.user_id = p_uid)
        or exists (select 1 from users u where u.id = p_uid and u.gender = 'f' and not u.gender_review and u.status not in ('review','banned','deleted'))))
$$;
revoke execute on function game_readable(uuid, uuid) from public;
grant execute on function game_readable(uuid, uuid) to nbq_user, nbq_service, nbq_admin;
create or replace view api_game_cards as select * from game_cards where game_readable(id, nbq_uid());
grant select on api_game_cards to nbq_user;
drop policy if exists g_read on games;
create policy g_read on games for select to nbq_user using (game_readable(id, nbq_uid()));
create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now());
insert into schema_migrations(version) values ('20261130_women_read_gate') on conflict do nothing;
