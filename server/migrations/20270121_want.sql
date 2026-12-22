-- 「想打」时间格 + 撮合（Issue #1676）第 2 步：两张新表、三个函数。只增不改，可重复执行，不动任何现有数据。
--   · 用户点几个时间（早 / 午 / 晚 × 7 天），不用发局；同城、同一时段、水平差 ≤1.5、（两人都给了位置时）相距 ≤15 公里的两人配成一对，各收一条提醒。
--   · 两人都点「我去」才生成一个私人单打局；只有一方点时，另一方看不到任何痕迹。
--   · 两张表前台角色没有任何直接权限，只能走下面的函数。位置只存到小数点后两位（约 1 公里）。
--   · 撤销：drop function api_want_state(text), api_want_set(jsonb, numeric, numeric, text), api_want_go(uuid); drop function nbq_want_cleanup() cascade;
--     drop table want_matches, want_slots;（已经生成的球局是普通私人局，保留）

create table if not exists want_slots (
  user_id    uuid not null references users(id) on delete cascade,
  city       text not null references cities(key),
  day        date not null,
  part       text not null check (part in ('am','pm','eve')),
  lat        numeric(5,2),
  lng        numeric(5,2),
  created_at timestamptz not null default now(),
  primary key (user_id, day, part)
);
create index if not exists want_slots_when on want_slots(city, day, part);

create table if not exists want_matches (
  id         uuid primary key default gen_random_uuid(),
  city       text not null references cities(key),
  day        date not null,
  part       text not null check (part in ('am','pm','eve')),
  starts_at  timestamptz not null,
  user_a     uuid not null references users(id) on delete cascade,
  user_b     uuid not null references users(id) on delete cascade,
  venue_id   uuid references venues(id) on delete set null,
  a_go_at    timestamptz,
  b_go_at    timestamptz,
  game_id    uuid references games(id) on delete set null,
  created_at timestamptz not null default now(),
  check (user_a <> user_b)
);
create unique index if not exists want_matches_pair on want_matches(day, part, least(user_a, user_b), greatest(user_a, user_b));
create index if not exists want_matches_a on want_matches(user_a, starts_at);
create index if not exists want_matches_b on want_matches(user_b, starts_at);

alter table want_slots enable row level security;
alter table want_matches enable row level security;
drop policy if exists svc_all on want_slots;   create policy svc_all on want_slots   to nbq_service using (true) with check (true);
drop policy if exists svc_all on want_matches; create policy svc_all on want_matches to nbq_service using (true) with check (true);
revoke all on want_slots, want_matches from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant all on want_slots, want_matches to nbq_service;

-- 时段对应的开打时间（当地）
create or replace function nbq_want_time(p_city text, p_day date, p_part text) returns timestamptz language sql stable security definer set search_path = public as $$
  select (p_day + case p_part when 'am' then time '09:00' when 'pm' then time '14:00' else time '19:00' end) at time zone city_tz(p_city)
$$;

-- 这两个人能不能配：账号都正常、同意过球友约定、没有互相屏蔽 / 不再碰面、都没对对方选过「少遇到」、水平差 ≤1.5
create or replace function nbq_want_ok(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select a <> b
     and exists (select 1 from users x join users y on y.id = b
                  where x.id = a and abs(x.utr - y.utr) <= 1.5 and x.pact_accepted_at is not null and y.pact_accepted_at is not null)
     and can_act(a, 'apply') is null and can_act(b, 'apply') is null
     and not is_blocked(a, b)
     and not exists (select 1 from player_prefs p where p.pref = 'less' and ((p.user_id = a and p.target_id = b) or (p.user_id = b and p.target_id = a)))
$$;

-- 给两人挑一个球场：离两人中点最近的在用球场（公共球场略优先）；都没给位置就用任一方的主 Club
create or replace function nbq_want_venue(p_city text, p_lat numeric, p_lng numeric, a uuid, b uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select v.id from venues v
   where v.city = p_city and v.status = 'active'
   order by case when p_lat is not null and p_lng is not null
                 then st_distance(v.location, st_makepoint(p_lng::float8, p_lat::float8)::geography) + case when v.venue_type = 'public' then 0 else 2000 end
                 else case when v.id = (select main_club_id from users where id = a) then 0
                           when v.id = (select main_club_id from users where id = b) then 1
                           when v.venue_type = 'public' then 2 else 3 end end, v.name
   limit 1
$$;

-- 读：七天三时段里「我点了」「别人也想打」，以及我眼前的配对。没登录只给「有没有人想打」。
create or replace function api_want_state(p_city text default 'melb') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_uid(); today date := city_today(p_city); days jsonb; ms jsonb := '[]'::jsonb;
begin
  if not exists (select 1 from cities where key = p_city) then perform nbq_err('invalid', 'city'); end if;
  if u is not null and not exists (select 1 from users where id = u) then u := null; end if;
  select jsonb_agg(jsonb_build_object('day', g.d, 'parts', (
      select jsonb_object_agg(p.part, jsonb_build_object(
        'mine', u is not null and exists (select 1 from want_slots s where s.user_id = u and s.city = p_city and s.day = g.d and s.part = p.part),
        'others', exists (select 1 from want_slots s where s.city = p_city and s.day = g.d and s.part = p.part
                            and (u is null or (s.user_id <> u and not is_blocked(u, s.user_id)))
                            and can_act(s.user_id, 'apply') is null),
        'open', nbq_want_time(p_city, g.d, p.part) > now()))
      from (values ('am'), ('pm'), ('eve')) p(part))) order by g.d)
    into days from (select today + i as d from generate_series(0, 6) i) g;
  if u is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'day', m.day, 'part', m.part, 'starts_at', m.starts_at,
        'venue_id', m.venue_id, 'venue_name', v.short_name, 'suburb', v.suburb,
        'mine_go', case when m.user_a = u then m.a_go_at is not null else m.b_go_at is not null end,
        'game_id', m.game_id,
        'other', jsonb_build_object('id', o.id, 'nickname', o.nickname, 'last_initial', o.last_initial, 'utr', o.utr,
                   'avatar_kind', o.avatar_kind, 'avatar_animal', o.avatar_animal, 'avatar_color', o.avatar_color, 'seal_roll', o.seal_roll, 'member_no', o.member_no)
      ) order by m.starts_at), '[]'::jsonb)
      into ms
      from want_matches m
      join users o on o.id = case when m.user_a = u then m.user_b else m.user_a end
      left join venues v on v.id = m.venue_id
     where u in (m.user_a, m.user_b) and m.city = p_city and m.starts_at > now()
       and (m.game_id is not null or nbq_want_ok(m.user_a, m.user_b));
  end if;
  return jsonb_build_object('days', days, 'matches', ms);
end $$;

-- 写：整组替换我在这个城市、接下来 7 天的时间，然后立刻配对。返回这次新配上的对数。
create or replace function api_want_set(p_slots jsonb, p_lat numeric default null, p_lng numeric default null, p_city text default 'melb') returns int
language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_gate('apply'); today date; s record; other uuid; o want_slots; v uuid; mlat numeric; mlng numeric; t timestamptz; made int := 0;
begin
  if not exists (select 1 from cities where key = p_city and status in ('beta','on')) then perform nbq_err('city_closed', p_city); end if;
  if jsonb_typeof(p_slots) is distinct from 'array' or jsonb_array_length(p_slots) > 22 then perform nbq_err('invalid', 'slots'); end if;
  if exists (select 1 from jsonb_array_elements(p_slots) e
              where jsonb_typeof(e) <> 'object' or coalesce(e->>'part', '') not in ('am','pm','eve') or coalesce(e->>'day', '') !~ '^\d{4}-\d{2}-\d{2}$') then
    perform nbq_err('invalid', 'slots'); end if;
  if p_lat is not null and (abs(p_lat) > 90 or p_lng is null or abs(p_lng) > 180) then perform nbq_err('invalid', 'location'); end if;
  if p_lat is null then p_lng := null; end if;
  today := city_today(p_city);

  -- 只换格子里看得见的 7 天；「下周同一时间」记在第 8 天（today + 7），格子保存时不动它，到了那一周自然出现在格子里
  delete from want_slots w where w.user_id = u and w.day between today and today + 6;
  insert into want_slots(user_id, city, day, part, lat, lng)
    select u, p_city, x.day, x.part, round(p_lat, 2), round(p_lng, 2)
      from (select distinct (e->>'day')::date as day, e->>'part' as part from jsonb_array_elements(p_slots) e) x
     where x.day between today and today + 7 and nbq_want_time(p_city, x.day, x.part) > now()
    on conflict do nothing;
  -- 取消掉的时间：还没成局的配对一起撤掉（对方那边安静地消失）
  delete from want_matches m where u in (m.user_a, m.user_b) and m.game_id is null and m.starts_at > now()
     and not exists (select 1 from want_slots w where w.user_id = u and w.city = m.city and w.day = m.day and w.part = m.part);

  for s in select w.* from want_slots w where w.user_id = u and w.city = p_city and w.day >= today order by w.day, w.part loop
    perform pg_advisory_xact_lock(hashtext('want:' || p_city || ':' || s.day || ':' || s.part));
    continue when exists (select 1 from want_matches m where u in (m.user_a, m.user_b) and m.city = p_city and m.day = s.day and m.part = s.part);
    select w.* into o from want_slots w
      join users me on me.id = u join users him on him.id = w.user_id
     where w.city = p_city and w.day = s.day and w.part = s.part and w.user_id <> u
       and nbq_want_ok(u, w.user_id)
       and (s.lat is null or w.lat is null or st_distance(st_makepoint(s.lng::float8, s.lat::float8)::geography, st_makepoint(w.lng::float8, w.lat::float8)::geography) <= 15000)
       and not exists (select 1 from want_matches m where w.user_id in (m.user_a, m.user_b) and m.city = p_city and m.day = s.day and m.part = s.part)
     order by abs(me.utr - him.utr), w.created_at
     limit 1;
    continue when not found;
    other := o.user_id;
    mlat := case when s.lat is null then o.lat when o.lat is null then s.lat else (s.lat + o.lat) / 2 end;
    mlng := case when s.lng is null then o.lng when o.lng is null then s.lng else (s.lng + o.lng) / 2 end;
    v := nbq_want_venue(p_city, mlat, mlng, u, other);
    continue when v is null;
    t := nbq_want_time(p_city, s.day, s.part);
    insert into want_matches(city, day, part, starts_at, user_a, user_b, venue_id) values (p_city, s.day, s.part, t, other, u, v) on conflict do nothing;
    continue when not found;
    perform nbq_notify(other, 'want_match', null, u);
    perform nbq_notify(u, 'want_match', null, other);
    made := made + 1;
  end loop;
  return made;
end $$;

-- 「我去」：只有一方点时返回 null（对方看不到）；两方都点了生成私人单打局并返回球局 id
create or replace function api_want_go(p_id uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); m want_matches; other uuid; g uuid; vn text; first_go uuid;
begin
  select * into m from want_matches where id = p_id for update;
  if not found or u not in (m.user_a, m.user_b) then perform nbq_err('not_found'); end if;
  if m.game_id is not null then return m.game_id; end if;
  other := case when u = m.user_a then m.user_b else m.user_a end;
  perform nbq_gate('accept', other);
  if m.starts_at <= now() or not nbq_want_ok(m.user_a, m.user_b) then perform nbq_err('state_changed'); end if;
  update want_matches set a_go_at = case when u = user_a then coalesce(a_go_at, now()) else a_go_at end,
                          b_go_at = case when u = user_b then coalesce(b_go_at, now()) else b_go_at end
   where id = p_id returning * into m;
  if m.a_go_at is null or m.b_go_at is null then return null; end if;
  select id, short_name into m.venue_id, vn from venues where id = m.venue_id and status = 'active';
  if m.venue_id is null then
    m.venue_id := nbq_want_venue(m.city, null, null, m.user_a, m.user_b);
    select short_name into vn from venues where id = m.venue_id;
  end if;
  if m.venue_id is null then perform nbq_err('state_changed'); end if;
  first_go := other;   -- 后点的是我，先点的是对方
  insert into games(share_code, host_id, venue_id, venue_name, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, join_mode, time_set_at, city)
  values (substr(md5(random()::text || clock_timestamp()::text), 1, 6), first_go, m.venue_id, vn, m.starts_at, 90, 'singles', 2, 1, 16.5, 'private', 'approve', now(), m.city)
  returning id into g;
  insert into game_participants(game_id, user_id, role, status, via, approved_at, decided_at) values (g, u, 'player', 'approved', 'invite', now(), now());
  update want_matches set game_id = g, venue_id = m.venue_id where id = p_id;
  perform nbq_notify(first_go, 'joined', g, u);
  return g;
end $$;

-- 账号注销：时间和没成局的配对一起删
create or replace function nbq_want_cleanup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from want_slots where user_id = new.id;
  delete from want_matches where new.id in (user_a, user_b) and game_id is null;
  return null;
end $$;
drop trigger if exists trg_want_cleanup on users;
create trigger trg_want_cleanup after update of status on users for each row when (new.status = 'deleted') execute function nbq_want_cleanup();

revoke all on function nbq_want_time(text, date, text), nbq_want_ok(uuid, uuid), nbq_want_venue(text, numeric, numeric, uuid, uuid), nbq_want_cleanup() from public;
revoke all on function api_want_state(text), api_want_set(jsonb, numeric, numeric, text), api_want_go(uuid) from public;
grant execute on function api_want_state(text) to nbq_user, nbq_service;
grant execute on function api_want_set(jsonb, numeric, numeric, text), api_want_go(uuid) to nbq_user;

insert into schema_migrations(version) values ('20270121_want') on conflict do nothing;
