-- 写个名字就加入第 ① 步（Issue #2181，所有者 2026-12-31 拍板）：库。可重复运行。
--   · game_names：没登录的人在某一场写下的名字。认人靠手机 cookie 里的随机码，库里只存它的 sha256；前台账号不能直接读写，只走 api_name_* 函数。
--   · 一个名字占一个 games.filled：加入 +1、退出 / 移出 -1，和名单同一个事务、先锁球局那一行；满员 / 重新开放 / 自动结束申请沿用 sync_game。
--   · games.filled 上限 2 → 3（双打三个位置都可以是写名字的人）；发起人改局会整个覆盖 filled，所以 games_capacity_guard 不许它小于在场的名字数。
--   · 链接密码沿用 host_boards 的码（nbq_board_host），不看 off_board；停用某位发起人的链接：update host_boards set active = false where host_id = …
--   · 撤回：前台收起入口即可，表和函数留着无害；filled 上限只放宽，旧前台照常能用。

create table if not exists game_names (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references games(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 12),
  key_hash   text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  joined_at  timestamptz not null default now(),
  left_at    timestamptz,     -- 自己退出
  removed_at timestamptz      -- 发起人移出：同一部手机不能再加入这一场（和 game_participants.removed_at 同一口径）
);
create unique index if not exists game_names_key_in  on game_names(game_id, key_hash)    where left_at is null and removed_at is null;
create unique index if not exists game_names_name_in on game_names(game_id, lower(name)) where left_at is null and removed_at is null;
create index if not exists game_names_key_idx on game_names(key_hash, joined_at);
alter table game_names enable row level security;
drop policy if exists svc_all on game_names; create policy svc_all on game_names to nbq_service using (true) with check (true);
revoke all on game_names from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select on game_names to nbq_service;

-- filled 上限 2 → 3（只放宽，已有数据都满足）
alter table games drop constraint if exists games_filled_check;
alter table games add constraint games_filled_check check (filled between 0 and 3);

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
  ('name_join_key_hour', 'name_join_key', '1 hour', 30, false, 'rate_limited', '写名字加入：同一部手机每小时最多 30 次'),
  ('name_join_ip_hour', 'name_join_ip', '1 hour', 120, false, 'rate_limited', '写名字加入：同一网络每小时最多 120 次（一群人可能连同一个 Wi-Fi）')
on conflict (rule) do nothing;

-- 这一场在场的名字数
create or replace function nbq_names_in(p_game uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from game_names where game_id = p_game and left_at is null and removed_at is null
$$;

-- 线下补位 / 改人数：不能少于已经加入的人；线下补位不能少于在场的写名字的人
create or replace function games_capacity_guard() returns trigger language plpgsql as $$
declare n int;
begin
  if new.filled is distinct from old.filled or new.capacity is distinct from old.capacity then
    select count(*) into n from game_participants where game_id = new.id and status = 'approved';
    if n + coalesce(new.filled,0) > new.capacity then raise exception 'game_full' using errcode = 'P0001', detail = '已加入 ' || n || ' 人'; end if;
    n := nbq_names_in(new.id);
    if coalesce(new.filled,0) < n then raise exception 'filled_below_names' using errcode = 'P0001', detail = n::text; end if;
  end if;
  return new;
end $$;

-- 空出一个位：filled - 1，并给因满员没进来的申请人发「又有空位了」（同 api_leave / api_game_remove）
create or replace function nbq_name_free(g games) returns void language plpgsql security definer set search_path = public as $$
begin
  update games set filled = greatest(filled - 1, 0) where id = g.id;
  if g.status <> 'cancelled' and g.visibility = 'public' and g.starts_at - now() > interval '1 hour' then
    insert into notifications(user_id, kind, game_id, actor_id)
    select x.user_id, 'reopen', g.id, null from game_participants x
     where x.game_id = g.id and x.status = 'rejected' and x.decline_reason = 'full_auto'
       and not exists (select 1 from notifications n where n.user_id = x.user_id and n.kind = 'reopen' and n.game_id = g.id)
       and not nbq_nomeet_in_game(g.id, x.user_id);
  end if;
end $$;

-- 加入。p_key = cookie 随机码的 sha256；p_name 不填 = 用这部手机上次写的名字。返回用上的名字；已经在场就原样返回，不占第二个位
create or replace function api_name_join(p_code text, p_game uuid, p_key text, p_name text default null, p_ip text default null) returns text
language plpgsql security definer set search_path = public as $$
declare h uuid := nbq_board_host(p_code); g games; nm text; why text;
begin
  if coalesce(p_key, '') !~ '^[0-9a-f]{64}$' then perform nbq_err('invalid', 'key'); end if;
  select * into g from games where id = p_game and host_id = h for update;
  if not found or g.visibility <> 'public' or 'women' = any(g.tags) then perform nbq_err('not_found'); end if;
  select name into nm from game_names where game_id = p_game and key_hash = p_key and left_at is null and removed_at is null;
  if found then return nm; end if;
  if g.status = 'cancelled' then perform nbq_err('game_closed'); end if;
  if g.starts_at <= now() then perform nbq_err('game_started'); end if;
  if exists (select 1 from game_names where game_id = p_game and key_hash = p_key and removed_at is not null) then perform nbq_err('removed_from_game'); end if;
  nm := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  if nm = '' then select name into nm from game_names where key_hash = p_key order by joined_at desc limit 1; end if;
  if nm is null or char_length(nm) not between 1 and 12 then perform nbq_err('invalid', 'name'); end if;
  why := nbq_nickname_problem(nm);
  if why is not null then perform nbq_err('nickname_not_allowed', why); end if;
  perform nbq_rate('name:' || p_key, 'name_join_key');
  if p_ip is not null then perform nbq_rate('ip:' || p_ip, 'name_join_ip'); end if;
  if (select count(*) from game_participants where game_id = p_game and status = 'approved') + g.filled >= g.capacity then perform nbq_err('game_full'); end if;
  if exists (select 1 from game_names where game_id = p_game and lower(name) = lower(nm) and left_at is null and removed_at is null)
     or exists (select 1 from game_participants p join users u on u.id = p.user_id where p.game_id = p_game and p.status = 'approved' and lower(u.nickname) = lower(nm)) then
    perform nbq_err('name_taken'); end if;
  insert into game_names(game_id, name, key_hash) values (p_game, nm, p_key);
  update games set filled = filled + 1 where id = p_game;
  return nm;
end $$;

-- 自己退出（开打后 30 分钟为止，和登录球友的退出同一条线）。已经不在场 = 什么都不做，返回 false
create or replace function api_name_leave(p_game uuid, p_key text) returns boolean language plpgsql security definer set search_path = public as $$
declare g games;
begin
  select * into g from games where id = p_game for update;
  if not found then perform nbq_err('not_found'); end if;
  if g.status <> 'cancelled' and g.starts_at + interval '30 minutes' <= now() then perform nbq_err('game_started'); end if;
  update game_names set left_at = now() where game_id = p_game and key_hash = p_key and left_at is null and removed_at is null;
  if not found then return false; end if;
  perform nbq_name_free(g);
  return true;
end $$;

-- 发起人移出一个写名字的人
create or replace function api_name_remove(p_game uuid, p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); g games;
begin
  select * into g from games where id = p_game for update;
  if not found then perform nbq_err('not_found'); end if;
  if g.host_id <> u then perform nbq_err('not_host'); end if;
  if g.status = 'cancelled' then perform nbq_err('game_closed'); end if;
  if g.starts_at + interval '30 minutes' <= now() then perform nbq_err('game_started'); end if;
  update game_names set removed_at = now() where id = p_id and game_id = p_game and left_at is null and removed_at is null;
  if not found then perform nbq_err('state_changed'); end if;
  perform nbq_name_free(g);
end $$;

revoke all on function nbq_names_in(uuid), nbq_name_free(games), api_name_join(text, uuid, text, text, text), api_name_leave(uuid, text), api_name_remove(uuid, uuid) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function nbq_names_in(uuid) to nbq_user, nbq_service, nbq_admin;   -- 触发器以改球局的人的身份运行
grant execute on function api_name_join(text, uuid, text, text, text), api_name_leave(uuid, text), api_name_remove(uuid, uuid) to nbq_user, nbq_service;

insert into schema_migrations(version) values ('20270225_game_names') on conflict do nothing;
