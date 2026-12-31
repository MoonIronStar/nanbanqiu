-- 一个群一个链接，写个名字就算报上（Issue #2181 第 1 步，ADR 0041）。纯新增：只建新表、新函数，不碰 games / host_boards；可重复运行。
--   · 群 group_boards → 场次 group_games → 名单 group_signups；group_people = 这个群里的一个名字（没留手机号也行）；group_log 给群主看「你没管的这段时间」。
--   · 认人：手机里存一串随机码，库里只存它的 sha256；登录过的认 user_id。前台账号不能直接读写表，只走 api_gb_* 函数；写操作先锁群那一行，同群排队，不会超员。
--   · 撤回：后台开 off_board（接口按不存在），表和函数留着无害。
create table if not exists group_boards (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references users(id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9]{12}$'),
  active boolean not null default true,
  paused boolean not null default false,             -- 群主暂停报名
  host_seen_at timestamptz not null default now(),   -- 群主上次看完「你没管的这段时间」
  created_at timestamptz not null default now()
);
create index if not exists group_boards_host_idx on group_boards(host_id);
create table if not exists group_people (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references group_boards(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 12),
  name_key text not null,                            -- 去空格、转小写，查重名用
  key_hash text,                                     -- 群主代报、还没人认领 = 空
  user_id uuid references users(id) on delete set null,   -- 验证过手机号的才有；有了别人就认领不了
  created_at timestamptz not null default now(),
  unique (board_id, name_key), unique (board_id, key_hash), unique (board_id, user_id)
);
create table if not exists group_games (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references group_boards(id) on delete cascade,
  venue_id uuid not null references venues(id),
  starts_at timestamptz not null,
  duration_min int not null check (duration_min between 60 and 180),
  capacity int not null check (capacity between 2 and 30),
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists group_games_board_idx on group_games(board_id, starts_at);
create table if not exists group_signups (
  id bigint generated always as identity primary key,   -- 先来后到就按它排；退出后再报 = 删旧行、排到最后
  game_id uuid not null references group_games(id) on delete cascade,
  person_id uuid not null references group_people(id) on delete cascade,
  state text not null check (state in ('in','hold','wait','out')),   -- hold = 当天空出来的位，等本人点「我能来」，先占着
  by_host boolean not null default false,
  removed boolean not null default false,            -- 群主移出的：本人不能再报这一场，群主能恢复
  at timestamptz not null default now(),
  left_at timestamptz,
  unique (game_id, person_id)
);
create table if not exists group_log (
  id bigint generated always as identity primary key,
  board_id uuid not null references group_boards(id) on delete cascade,
  game_id uuid references group_games(id) on delete cascade,
  person_id uuid references group_people(id) on delete cascade,
  kind text not null check (kind in ('join','wait','leave','promote','hold','claim','rename')),   -- 只记不是群主做的
  at timestamptz not null default now()
);
create index if not exists group_log_board_idx on group_log(board_id, at);
-- 行级安全打开、不给任何策略 = 只有下面的函数能读写
alter table group_boards enable row level security;
alter table group_people enable row level security;
alter table group_games enable row level security;
alter table group_signups enable row level security;
alter table group_log enable row level security;
revoke all on group_boards from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
revoke all on group_people from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
revoke all on group_games from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
revoke all on group_signups from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
revoke all on group_log from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;

-- 链接码 → 群（锁住这一行，同一个群的写操作排队）。停用、群主注销 / 封禁 = 没有
create or replace function nbq_gb_lock(p_code text) returns group_boards language plpgsql security definer set search_path = public as $$
declare b group_boards;
begin
  select x.* into b from group_boards x join users u on u.id = x.host_id where x.code = p_code and x.active and u.status not in ('deleted','banned') for update of x;
  if not found then perform nbq_err('not_found'); end if;
  return b;
end $$;
-- 「我」在这个群里是哪个名字：登录过的先认账号，再认手机里的随机码
create or replace function nbq_gb_me(p_board uuid, p_key text) returns group_people language sql stable security definer set search_path = public as $$
  select * from group_people where board_id = p_board and (user_id = nbq_uid() or (p_key ~ '^[A-Za-z0-9_-]{22,64}$' and key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')))
   order by (user_id = nbq_uid()) desc nulls last limit 1
$$;
-- 名字：去头尾空格、中间连续空格算一个；1–12 个字；沿用昵称的检查（链接、联系方式、冒充官方）
create or replace function nbq_gb_name(p text) returns text language plpgsql immutable set search_path = public as $$
declare n text := regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g');
begin
  if char_length(n) not between 1 and 12 or regexp_replace(n, '\s', '', 'g') = '' then perform nbq_err('invalid', 'name'); end if;
  if nbq_nickname_problem(n) is not null then perform nbq_err('nickname_not_allowed', nbq_nickname_problem(n)); end if;
  return n;
end $$;
-- 有空位就按先后把候补补上；当天（球场当地日期）空出来的位先占着，等本人点「我能来」
create or replace function nbq_gb_fill(p_game uuid) returns void language plpgsql security definer set search_path = public as $$
declare g group_games; s group_signups; today boolean;
begin
  select * into g from group_games where id = p_game;
  if g.cancelled_at is not null or g.starts_at <= now() then return; end if;
  select (now() at time zone c.tz)::date = (g.starts_at at time zone c.tz)::date into today from venues v join cities c on c.key = v.city where v.id = g.venue_id;
  while (select count(*) from group_signups where game_id = p_game and state in ('in','hold')) < g.capacity loop
    select * into s from group_signups where game_id = p_game and state = 'wait' order by id limit 1;
    exit when not found;
    update group_signups set state = case when today then 'hold' else 'in' end where id = s.id;
    insert into group_log(board_id, game_id, person_id, kind) values (g.board_id, p_game, s.person_id, case when today then 'hold' else 'promote' end);
  end loop;
end $$;
-- 报名放进名单：有空位且没人排在前面 = 报上，否则候补
create or replace function nbq_gb_put(p_game uuid, p_person uuid, p_by_host boolean) returns text language plpgsql security definer set search_path = public as $$
declare g group_games; o group_signups; st text;
begin
  select * into g from group_games where id = p_game;
  select * into o from group_signups where game_id = p_game and person_id = p_person;
  if o.state <> 'out' then return o.state; end if;             -- 已经在名单里：原样返回，不会报成两个
  if o.removed and not p_by_host then perform nbq_err('removed_from_game'); end if;
  if (select count(*) from group_signups where game_id = p_game and state <> 'out') >= g.capacity + 30 then perform nbq_err('game_full'); end if;
  st := case when (select count(*) from group_signups where game_id = p_game and state in ('in','hold')) < g.capacity
              and not exists (select 1 from group_signups where game_id = p_game and state = 'wait') then 'in' else 'wait' end;
  delete from group_signups where id = o.id;
  insert into group_signups(game_id, person_id, state, by_host) values (p_game, p_person, st, p_by_host);
  if not p_by_host then insert into group_log(board_id, game_id, person_id, kind) values (g.board_id, p_game, p_person, case st when 'in' then 'join' else 'wait' end); end if;
  return st;
end $$;
-- 这个群里还能报名 / 退出的一场
create or replace function nbq_gb_game(p_board uuid, p_game uuid) returns group_games language plpgsql stable security definer set search_path = public as $$
declare g group_games;
begin
  select * into g from group_games where id = p_game and board_id = p_board;
  if not found then perform nbq_err('not_found'); end if;
  if g.cancelled_at is not null then perform nbq_err('game_closed'); end if;
  if g.starts_at <= now() then perform nbq_err('game_started'); end if;
  return g;
end $$;

-- 报名。认得这部手机就不用名字；名单里已有同名 → name_taken（detail = ask 前台问「是你吗」/ locked 留过手机号，认领不了）；p_claim = 点了「是我」
create or replace function api_gb_signup(p_code text, p_game uuid, p_key text, p_name text default null, p_claim boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare b group_boards := nbq_gb_lock(p_code); g group_games := nbq_gb_game(b.id, p_game); me group_people := nbq_gb_me(b.id, p_key); o group_people; n text; u uuid := nbq_uid();
begin
  if b.paused and b.host_id is distinct from u then perform nbq_err('join_not_allowed', 'paused'); end if;
  if me.id is null then
    if coalesce(p_key, '') !~ '^[A-Za-z0-9_-]{22,64}$' then perform nbq_err('invalid', 'key'); end if;
    n := nbq_gb_name(p_name);
    select * into o from group_people where board_id = b.id and name_key = lower(regexp_replace(n, '\s', '', 'g'));
    if o.id is not null then
      if o.user_id is not null then perform nbq_err('name_taken', 'locked'); end if;
      if not coalesce(p_claim, false) then perform nbq_err('name_taken', 'ask'); end if;
      update group_people set key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex') where id = o.id returning * into me;
      insert into group_log(board_id, game_id, person_id, kind) values (b.id, p_game, me.id, 'claim');
    else
      -- 防刷：一个群一小时最多冒出 40 个新名字（真实的群远到不了；到了群主还能暂停报名、换链接）
      if (select count(*) from group_people where board_id = b.id and created_at > now() - interval '1 hour') >= 40 then perform nbq_err('rate_limited', '3600'); end if;
      insert into group_people(board_id, name, name_key, key_hash) values (b.id, n, lower(regexp_replace(n, '\s', '', 'g')), encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) returning * into me;
    end if;
  end if;
  return nbq_gb_put(p_game, me.id, false);
end $$;

-- 自己这一行：leave 我来不了了 / undo 撤销刚才的报名（1 分钟内，不算退出）/ accept 我能来（当天补位）
create or replace function api_gb_self(p_code text, p_game uuid, p_key text, p_action text) returns text language plpgsql security definer set search_path = public as $$
declare b group_boards := nbq_gb_lock(p_code); g group_games := nbq_gb_game(b.id, p_game); me group_people := nbq_gb_me(b.id, p_key); s group_signups;
begin
  if p_action not in ('leave','undo','accept') then perform nbq_err('invalid', 'action'); end if;
  select * into s from group_signups where game_id = p_game and person_id = me.id and state <> 'out';
  if not found then perform nbq_err('not_in_game'); end if;
  if p_action = 'accept' then
    if s.state = 'hold' then
      update group_signups set state = 'in' where id = s.id;
      insert into group_log(board_id, game_id, person_id, kind) values (b.id, p_game, me.id, 'promote');
    end if;
    return (select state from group_signups where id = s.id);
  end if;
  if p_action = 'undo' and s.at > now() - interval '1 minute' and not s.by_host then
    delete from group_signups where id = s.id;
    delete from group_log where game_id = p_game and person_id = me.id and kind in ('join','wait') and at >= s.at;
  else
    update group_signups set state = 'out', left_at = now() where id = s.id;
    insert into group_log(board_id, game_id, person_id, kind) values (b.id, p_game, me.id, 'leave');
  end if;
  perform nbq_gb_fill(p_game);
  return 'out';
end $$;

revoke execute on function nbq_gb_lock(text) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
revoke execute on function nbq_gb_me(uuid, text) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
revoke execute on function nbq_gb_name(text) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
revoke execute on function nbq_gb_fill(uuid) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
revoke execute on function nbq_gb_put(uuid, uuid, boolean) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
revoke execute on function nbq_gb_game(uuid, uuid) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
revoke execute on function api_gb_signup(text, uuid, text, text, boolean) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_gb_signup(text, uuid, text, text, boolean) to nbq_user, nbq_service;
revoke execute on function api_gb_self(text, uuid, text, text) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_gb_self(text, uuid, text, text) to nbq_user, nbq_service;

insert into schema_migrations(version) values ('20270224_group_board') on conflict do nothing;
