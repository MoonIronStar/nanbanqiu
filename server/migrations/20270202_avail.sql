-- 「留个时间」（Issue #1676，ADR 0036）第 2 步：两张新表和函数。只增不改，可重复执行，不动任何现有数据。
--   · 用户点几个时间（7 天 × 5 段），不用发局；同城、同一天同一段、水平差 ≤1.5、（两人都给了位置时）相距 ≤15 公里的两人，各收到一次引荐。
--   · 两人各自回答，都答「想打」才生成一个私人单打局；一方不答 / 答「算了」，对方看不出是谁、为什么，只看到「这次没约上」。
--   · 两张表前台角色没有任何直接权限，只能走下面的函数；接口永远不返回别人的时间表和经纬度（位置只存两位小数，约 1 公里）。
--   · 熄灭：后台开关 off_avail（is_on = true）→ 写入、撮合、发通知全部停。
--   · 撤销：drop trigger trg_avail_hit on games; drop trigger trg_avail_cleanup on users;
--     drop function api_avail_state(text), api_avail_peers(text, numeric, numeric), api_avail_set(jsonb, numeric, numeric, text), api_avail_answer(uuid, text), nbq_avail_notif(uuid, uuid);
--     drop table avail_intros, avail_slots;（已经生成的球局是普通私人局，保留）

-- part：0 清早 6–9 · 1 上午 9–12 · 2 下午 12–17 · 3 傍晚 17–19 · 4 晚上 19–22（球局城市当地时间）
create table if not exists avail_slots (
  user_id    uuid not null references users(id) on delete cascade,
  city       text not null references cities(key),
  day        date not null,
  part       smallint not null check (part between 0 and 4),
  lat        numeric(5,2),
  lng        numeric(5,2),
  created_at timestamptz not null default now(),
  primary key (user_id, day, part)
);
create index if not exists avail_slots_when on avail_slots(city, day, part);

create table if not exists avail_intros (
  id         uuid primary key default gen_random_uuid(),
  city       text not null references cities(key),
  day        date not null,
  part       smallint not null check (part between 0 and 4),
  starts_at  timestamptz not null,
  user_a     uuid not null references users(id) on delete cascade,   -- 先留时间的一方
  user_b     uuid not null references users(id) on delete cascade,
  venue_id   uuid references venues(id) on delete set null,          -- 两人中点附近的场（只是建议，场地两人定）
  a_answer   text check (a_answer in ('yes','no')),
  b_answer   text check (b_answer in ('yes','no')),
  a_at       timestamptz,
  b_at       timestamptz,
  game_id    uuid references games(id) on delete set null,
  ended_at   timestamptz,
  ended_why  text check (ended_why in ('no','withdrawn','changed','conflict')),   -- 只在库里，任何接口不返回
  created_at timestamptz not null default now(),
  check (user_a <> user_b)
);
create index if not exists avail_intros_a on avail_intros(user_a, starts_at);
create index if not exists avail_intros_b on avail_intros(user_b, starts_at);

alter table avail_slots enable row level security;
alter table avail_intros enable row level security;
drop policy if exists svc_all on avail_slots;  create policy svc_all on avail_slots  to nbq_service using (true) with check (true);
drop policy if exists svc_all on avail_intros; create policy svc_all on avail_intros to nbq_service using (true) with check (true);
revoke all on avail_slots, avail_intros from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant all on avail_slots, avail_intros to nbq_service;

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values ('avail_hour', 'avail', '1 hour', 60, false, 'rate_limited', '留个时间：保存和回答每小时最多 60 次')
on conflict (rule) do nothing;

create or replace function nbq_avail_off() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_switches where key = 'off_avail' and is_on) $$;

-- 时段的开打时刻 / 结束时刻（城市当地时间）
create or replace function nbq_avail_time(p_city text, p_day date, p_part int) returns timestamptz language sql stable security definer set search_path = public as $$
  select (p_day + (array[time '06:00', time '09:00', time '14:00', time '17:30', time '19:30'])[p_part + 1]) at time zone city_tz(p_city) $$;
create or replace function nbq_avail_from(p_city text, p_day date, p_part int) returns timestamptz language sql stable security definer set search_path = public as $$
  select (p_day + (array[time '06:00', time '09:00', time '12:00', time '17:00', time '19:00'])[p_part + 1]) at time zone city_tz(p_city) $$;
create or replace function nbq_avail_to(p_city text, p_day date, p_part int) returns timestamptz language sql stable security definer set search_path = public as $$
  select (p_day + (array[time '09:00', time '12:00', time '17:00', time '19:00', time '22:00'])[p_part + 1]) at time zone city_tz(p_city) $$;

-- 这个时段本人已经有局（发起或已加入、没取消）
create or replace function nbq_avail_busy(u uuid, p_city text, p_day date, p_part int) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from games g
     where g.status <> 'cancelled'
       and (g.host_id = u or exists (select 1 from game_participants p where p.game_id = g.id and p.user_id = u and p.status = 'approved'))
       and g.starts_at < nbq_avail_to(p_city, p_day, p_part)
       and g.starts_at + make_interval(mins => g.duration_min) > nbq_avail_from(p_city, p_day, p_part))
$$;

create or replace function nbq_avail_dist(a_lat numeric, a_lng numeric, b_lat numeric, b_lng numeric) returns float8 language sql stable set search_path = public as $$
  select case when a_lat is null or b_lat is null then null
         else st_distance(st_makepoint(a_lng::float8, a_lat::float8)::geography, st_makepoint(b_lng::float8, b_lat::float8)::geography) end $$;

-- 两人能不能引荐：账号正常、水平差 ≤1.5、都同意过球友约定、没有屏蔽 / 不再碰面、没对对方选过「少遇到」、各自的「谁能约我」放行
create or replace function nbq_avail_ok(a uuid, b uuid, p_pact boolean default true) returns boolean language sql stable security definer set search_path = public as $$
  select a <> b
     and exists (select 1 from users x join users y on y.id = b
                  where x.id = a and abs(x.utr - y.utr) <= 1.5
                    and (not p_pact or (x.pact_accepted_at is not null and y.pact_accepted_at is not null))
                    and (y.pact_accepted_at is not null)
                    and x.invite_from <> 'none' and y.invite_from <> 'none'
                    and ((x.invite_from = 'all' and y.invite_from = 'all') or nbq_played_together(a, b)))
     and can_act(a, 'apply') is null and can_act(b, 'apply') is null
     and not is_blocked(a, b)
     and not exists (select 1 from player_prefs p where p.pref = 'less' and ((p.user_id = a and p.target_id = b) or (p.user_id = b and p.target_id = a)))
$$;

-- 两人中点附近的在用球场（第 n 近的：1、2）；都没给位置就按先后两人的主 Club
create or replace function nbq_avail_venue(p_city text, p_lat numeric, p_lng numeric, a uuid, b uuid, n int default 1) returns uuid
language sql stable security definer set search_path = public as $$
  select v.id from venues v
   where v.city = p_city and v.status = 'active'
   order by case when p_lat is not null and p_lng is not null
                 then st_distance(v.location, st_makepoint(p_lng::float8, p_lat::float8)::geography) + case when v.venue_type = 'public' then 0 else 2000 end
                 else case when v.id = (select main_club_id from users where id = a) then 0
                           when v.id = (select main_club_id from users where id = b) then 1
                           when v.venue_type = 'public' then 2 else 3 end end, v.name, v.id
  offset greatest(n - 1, 0) limit 1
$$;

-- 推荐类通知（有现成的局 / 有人能打）每人每天最多 1 条；超了只是不提醒，页面里照样看得到
create or replace function nbq_avail_push(p_user uuid, p_kind notif_kind, p_game uuid, p_actor uuid, p_city text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from notifications n where n.user_id = p_user and n.kind in ('avail_hit', 'avail_intro')
              and (n.created_at at time zone city_tz(p_city))::date = city_today(p_city)) then return false; end if;
  perform nbq_notify(p_user, p_kind, p_game, p_actor);
  return true;
end $$;

-- 引荐还开着：没成局、没结束、离开打还有 2 小时以上
create or replace function nbq_avail_open(i avail_intros) returns boolean language sql stable set search_path = public as $$
  select i.game_id is null and i.ended_at is null and i.starts_at - interval '2 hours' > now() $$;

-- 给一个人配一位：按他自己留的时间从早到晚找。调用方已经拿了城市锁。返回配上的数量（0 / 1）
create or replace function nbq_avail_match(u uuid, p_city text) returns int language plpgsql security definer set search_path = public as $$
declare s avail_slots; o avail_slots; t timestamptz; mlat numeric; mlng numeric; v uuid;
begin
  if nbq_avail_off() then return 0; end if;
  if exists (select 1 from avail_intros i where u in (i.user_a, i.user_b) and nbq_avail_open(i)) then return 0; end if;   -- 每人同时最多 1 条
  for s in select * from avail_slots w where w.user_id = u and w.city = p_city and w.day >= city_today(p_city) order by w.day, w.part loop
    t := nbq_avail_time(p_city, s.day, s.part);
    continue when t <= now() + interval '3 hours' or nbq_avail_busy(u, p_city, s.day, s.part);
    select w.* into o from avail_slots w
      join users me on me.id = u join users him on him.id = w.user_id
     where w.city = p_city and w.day = s.day and w.part = s.part and w.user_id <> u
       and nbq_avail_ok(u, w.user_id)
       and coalesce(nbq_avail_dist(s.lat, s.lng, w.lat, w.lng), 0) <= 15000
       and not nbq_avail_busy(w.user_id, p_city, s.day, s.part)
       and not exists (select 1 from avail_intros i where w.user_id in (i.user_a, i.user_b) and nbq_avail_open(i))
       -- 同一对：7 天内最多 1 次；有人点过「这次算了」30 天内不再配
       and not exists (select 1 from avail_intros i where u in (i.user_a, i.user_b) and w.user_id in (i.user_a, i.user_b)
                        and (i.created_at > now() - interval '7 days' or (i.ended_why = 'no' and i.ended_at > now() - interval '30 days')))
     order by (nbq_played_together(u, w.user_id)
                and exists (select 1 from player_prefs p where p.user_id = u and p.target_id = w.user_id and p.pref = 'more')) desc,
              (abs(me.utr - him.utr) > 1.0),
              abs(me.utr - him.utr),
              nbq_avail_dist(s.lat, s.lng, w.lat, w.lng) nulls last,
              (select count(*) from v_confirmed_noshow n where n.user_id = w.user_id),
              w.created_at
     limit 1;
    continue when not found;
    mlat := case when s.lat is null then o.lat when o.lat is null then s.lat else (s.lat + o.lat) / 2 end;
    mlng := case when s.lng is null then o.lng when o.lng is null then s.lng else (s.lng + o.lng) / 2 end;
    v := nbq_avail_venue(p_city, mlat, mlng, o.user_id, u);
    continue when v is null;
    insert into avail_intros(city, day, part, starts_at, user_a, user_b, venue_id) values (p_city, s.day, s.part, t, o.user_id, u, v);
    perform nbq_avail_push(o.user_id, 'avail_intro', null, u, p_city);
    perform nbq_avail_push(u, 'avail_intro', null, o.user_id, p_city);
    return 1;
  end loop;
  return 0;
end $$;

-- 读：我留的时间、上一次没配上的时间、眼前的引荐、刚结束且我答过「想打」的引荐。别人的回答一律不返回
create or replace function api_avail_state(p_city text default 'melb') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_me(); today date := city_today(p_city); slots jsonb; last jsonb; intro jsonb; gone jsonb;
begin
  if not exists (select 1 from cities where key = p_city) then perform nbq_err('invalid', 'city'); end if;
  if nbq_avail_off() then return jsonb_build_object('off', true, 'slots', '[]'::jsonb, 'last', '[]'::jsonb, 'intro', null, 'gone', null); end if;
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, part), '[]') into slots
    from avail_slots where user_id = u and city = p_city and nbq_avail_to(city, day, part) - interval '1 hour' > now() and day <= today + 6;
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, part), '[]') into last
    from avail_slots s where user_id = u and city = p_city and nbq_avail_to(city, day, part) - interval '1 hour' <= now() and day >= today - 7
      and not exists (select 1 from avail_intros i where u in (i.user_a, i.user_b) and i.day = s.day and i.part = s.part and i.game_id is not null)
      and not nbq_avail_busy(u, s.city, s.day, s.part);
  select jsonb_build_object(
      'id', i.id, 'day', i.day, 'part', i.part, 'starts_at', i.starts_at, 'game_id', i.game_id,
      'mine', case when i.user_a = u then i.a_answer else i.b_answer end,
      'area', v.suburb,
      'courts', case when i.game_id is null then '[]'::jsonb else
         (select coalesce(jsonb_agg(c.name order by x.n), '[]') from generate_series(1, 2) x(n)
            join venues c on c.id = nbq_avail_venue(i.city,
                 (select round(avg(lat), 2) from avail_slots s where s.user_id in (i.user_a, i.user_b) and s.day = i.day and s.part = i.part),
                 (select round(avg(lng), 2) from avail_slots s where s.user_id in (i.user_a, i.user_b) and s.day = i.day and s.part = i.part),
                 i.user_a, i.user_b, x.n)) end,
      'other', jsonb_build_object('id', o.id, 'nickname', o.nickname, 'last_initial', o.last_initial, 'utr', o.utr,
                 'avatar_kind', o.avatar_kind, 'avatar_animal', o.avatar_animal, 'avatar_color', o.avatar_color, 'seal_roll', o.seal_roll, 'member_no', o.member_no))
    into intro
    from avail_intros i
    join users o on o.id = case when i.user_a = u then i.user_b else i.user_a end
    left join venues v on v.id = i.venue_id
    left join games g on g.id = i.game_id
   where u in (i.user_a, i.user_b) and i.city = p_city
     and ((nbq_avail_open(i) and nbq_avail_ok(i.user_a, i.user_b)) or (g.id is not null and g.status <> 'cancelled' and i.starts_at > now()
          and not exists (select 1 from game_participants p where p.game_id = g.id and p.user_id = u and p.status in ('left','rejected','withdrawn'))))
   order by (i.game_id is null) desc, i.starts_at limit 1;
  select jsonb_build_object('id', i.id, 'day', i.day, 'part', i.part, 'starts_at', i.starts_at) into gone
    from avail_intros i
   where u in (i.user_a, i.user_b) and i.city = p_city and i.game_id is null
     and (case when i.user_a = u then i.a_answer else i.b_answer end) = 'yes'
     and (i.ended_at is not null or i.starts_at - interval '2 hours' <= now())
     and coalesce(i.ended_at, i.starts_at - interval '2 hours') > now() - interval '48 hours'
   order by i.created_at desc limit 1;
  return jsonb_build_object('off', false, 'slots', slots, 'last', last, 'intro', intro, 'gone', gone);
end $$;

-- 哪些时间「有人也想打」（水平、距离过关的人；只给时间段，不给人数和是谁）。位置放在请求体里，不落库
create or replace function api_avail_peers(p_city text default 'melb', p_lat numeric default null, p_lng numeric default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_me(); la numeric := round(p_lat, 2); ln numeric := round(p_lng, 2);
begin
  if not exists (select 1 from cities where key = p_city) then perform nbq_err('invalid', 'city'); end if;
  if nbq_avail_off() then return '[]'::jsonb; end if;
  if la is null or ln is null then
    select lat, lng into la, ln from avail_slots where user_id = u and lat is not null order by created_at desc limit 1;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, part), '[]') from (
    select distinct w.day, w.part from avail_slots w
     where w.city = p_city and w.user_id <> u and w.day between city_today(p_city) and city_today(p_city) + 6
       and nbq_avail_time(p_city, w.day, w.part) > now() + interval '3 hours'
       and nbq_avail_ok(u, w.user_id, false)
       and coalesce(nbq_avail_dist(la, ln, w.lat, w.lng), 0) <= 15000
       and not nbq_avail_busy(w.user_id, p_city, w.day, w.part)) x);
end $$;

-- 写：整组替换我在这个城市接下来 7 天的时间，然后立刻撮合
create or replace function api_avail_set(p_slots jsonb, p_lat numeric default null, p_lng numeric default null, p_city text default 'melb') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_gate('apply'); today date; made int;
begin
  if nbq_avail_off() then perform nbq_err('avail_off'); end if;
  if not exists (select 1 from cities where key = p_city and status in ('beta','on')) then perform nbq_err('city_closed', p_city); end if;
  if jsonb_typeof(p_slots) is distinct from 'array' or jsonb_array_length(p_slots) > 35 then perform nbq_err('invalid', 'slots'); end if;
  if exists (select 1 from jsonb_array_elements(p_slots) e
              where jsonb_typeof(e) <> 'object' or coalesce(e->>'part', '') !~ '^[0-4]$' or coalesce(e->>'day', '') !~ '^\d{4}-\d{2}-\d{2}$') then
    perform nbq_err('invalid', 'slots'); end if;
  if p_lat is not null and (abs(p_lat) > 90 or p_lng is null or abs(p_lng) > 180) then perform nbq_err('invalid', 'location'); end if;
  if p_lat is null then p_lng := null; end if;
  -- 要匹配别人，得先同意球友约定（和申请 / 发局一样）；清空不需要
  if jsonb_array_length(p_slots) > 0 and (select pact_accepted_at from users where id = u) is null then perform nbq_err('pact_required'); end if;
  perform nbq_rate(u::text, 'avail');
  today := city_today(p_city);
  perform pg_advisory_xact_lock(hashtext('avail:' || p_city));

  delete from avail_slots w where w.user_id = u and (w.day < today - 14 or (w.city = p_city and w.day between today and today + 6 and nbq_avail_to(w.city, w.day, w.part) - interval '1 hour' > now()));
  insert into avail_slots(user_id, city, day, part, lat, lng)
    select u, p_city, x.day, x.part, round(p_lat, 2), round(p_lng, 2)
      from (select distinct (e->>'day')::date as day, (e->>'part')::smallint as part from jsonb_array_elements(p_slots) e) x
     where x.day between today and today + 6 and nbq_avail_to(p_city, x.day, x.part) - interval '1 hour' > now()
    on conflict (user_id, day, part) do update set city = excluded.city, lat = excluded.lat, lng = excluded.lng;
  -- 取消掉的时间：还没成局的引荐一起结束
  update avail_intros i set ended_at = now(), ended_why = 'changed'
   where u in (i.user_a, i.user_b) and i.city = p_city and nbq_avail_open(i)
     and not exists (select 1 from avail_slots w where w.user_id = u and w.city = i.city and w.day = i.day and w.part = i.part);
  made := nbq_avail_match(u, p_city);
  return jsonb_build_object('matched', made);
end $$;

-- 回答引荐：yes / no / withdraw。两人都 yes 才建局。引荐没了返回 {gone:true}（不抛错：结束状态要落库）
create or replace function api_avail_answer(p_id uuid, p_answer text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); i avail_intros; other uuid; g uuid; host uuid; why text; guest uuid;
begin
  if p_answer is null or p_answer not in ('yes','no','withdraw') then perform nbq_err('invalid', 'answer'); end if;
  select * into i from avail_intros where id = p_id;
  if not found or u not in (i.user_a, i.user_b) then perform nbq_err('not_found'); end if;
  perform pg_advisory_xact_lock(hashtext('avail:' || i.city));
  select * into i from avail_intros where id = p_id for update;
  if i.game_id is not null then return jsonb_build_object('game_id', i.game_id); end if;
  if not nbq_avail_open(i) then return jsonb_build_object('gone', true); end if;
  other := case when u = i.user_a then i.user_b else i.user_a end;
  perform nbq_rate(u::text, 'avail');

  if p_answer <> 'yes' then
    why := case when p_answer = 'no' then 'no' else 'withdrawn' end;
    update avail_intros set ended_at = now(), ended_why = why where id = p_id;
    perform nbq_avail_match(u, i.city);
    perform nbq_avail_match(other, i.city);
    return '{}'::jsonb;
  end if;

  if nbq_avail_off() then perform nbq_err('avail_off'); end if;
  perform nbq_gate('accept', other);
  if not nbq_avail_ok(i.user_a, i.user_b) or nbq_avail_busy(i.user_a, i.city, i.day, i.part) or nbq_avail_busy(i.user_b, i.city, i.day, i.part) then
    update avail_intros set ended_at = now(), ended_why = 'conflict' where id = p_id;
    return jsonb_build_object('gone', true);
  end if;
  update avail_intros set a_answer = case when u = user_a then 'yes' else a_answer end, a_at = case when u = user_a then coalesce(a_at, now()) else a_at end,
                          b_answer = case when u = user_b then 'yes' else b_answer end, b_at = case when u = user_b then coalesce(b_at, now()) else b_at end
   where id = p_id returning * into i;
  if i.a_answer is distinct from 'yes' or i.b_answer is distinct from 'yes' then return jsonb_build_object('game_id', null); end if;

  if i.venue_id is null or not exists (select 1 from venues where id = i.venue_id and status = 'active') then
    i.venue_id := nbq_avail_venue(i.city, null, null, i.user_a, i.user_b);
  end if;
  if i.venue_id is null then
    update avail_intros set ended_at = now(), ended_why = 'conflict' where id = p_id;
    return jsonb_build_object('gone', true);
  end if;
  host := other; guest := u;   -- 先答的一方当发起人
  insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, join_mode, time_set_at, city, note)
  values (substr(md5(random()::text || clock_timestamp()::text), 1, 6), host, i.venue_id, i.starts_at, 60, 'singles', 2, 1, 16.5, 'private', 'approve', now(), i.city, '场地两人商量着定')
  returning id into g;
  insert into game_participants(game_id, user_id, role, status, via, approved_at, decided_at) values (g, guest, 'player', 'approved', 'invite', now(), now());
  update avail_intros set game_id = g, venue_id = i.venue_id where id = p_id;
  perform nbq_notify(host, 'avail_game', g, guest);
  return jsonb_build_object('game_id', g);
end $$;

-- 发送前核对与推送文字：这对人眼前那条引荐。没有开着的、或本人已经答过 → stale
create or replace function nbq_avail_notif(p_user uuid, p_actor uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('stale', false, 'day', i.day, 'part', i.part, 'utr', (select utr from users where id = p_actor))
                     from avail_intros i where p_user in (i.user_a, i.user_b) and p_actor in (i.user_a, i.user_b) and nbq_avail_open(i)
                      and (case when i.user_a = p_user then i.a_answer else i.b_answer end) is null order by i.created_at desc limit 1),
                  jsonb_build_object('stale', true))
$$;

-- 新公开局 / 空出名额撞上别人留的时间 → 提醒那个人。出任何错都不能影响发局和退出
create or replace function nbq_avail_hit() returns trigger language plpgsql security definer set search_path = public as $$
declare tz text; d date; h time; pt int; r record;
begin
  begin
    if new.visibility <> 'public' or new.status <> 'open' or nbq_avail_off() or new.starts_at <= now() + interval '2 hours' then return null; end if;
    tz := city_tz(new.city); d := (new.starts_at at time zone tz)::date; h := (new.starts_at at time zone tz)::time;
    pt := case when h < time '06:00' or h >= time '22:00' then null when h < time '09:00' then 0 when h < time '12:00' then 1 when h < time '17:00' then 2 when h < time '19:00' then 3 else 4 end;
    if pt is null then return null; end if;
    for r in select s.user_id from avail_slots s join users x on x.id = s.user_id
              where s.city = new.city and s.day = d and s.part = pt and s.user_id <> new.host_id
                and x.utr between new.utr_min and new.utr_max
                and (not coalesce('women' = any(new.tags), false) or (x.gender = 'f' and not x.gender_review))
                and can_act(x.id, 'apply') is null and not is_blocked(x.id, new.host_id) and not nbq_nomeet_in_game(new.id, x.id)
                and not exists (select 1 from player_prefs p where p.pref = 'less' and ((p.user_id = x.id and p.target_id = new.host_id) or (p.user_id = new.host_id and p.target_id = x.id)))
                and not exists (select 1 from game_participants p where p.game_id = new.id and p.user_id = x.id)
                and not nbq_avail_busy(x.id, new.city, d, pt)
              order by s.created_at limit 20 loop
      perform nbq_avail_push(r.user_id, 'avail_hit', new.id, new.host_id, new.city);
    end loop;
  exception when others then
    raise warning 'avail_hit skipped: %', sqlstate;
  end;
  return null;
end $$;
drop trigger if exists trg_avail_hit on games;
create trigger trg_avail_hit after insert on games for each row execute function nbq_avail_hit();
drop trigger if exists trg_avail_hit_reopen on games;
create trigger trg_avail_hit_reopen after update of status on games for each row when (new.status = 'open' and old.status = 'full') execute function nbq_avail_hit();

-- 账号注销：时间和没成局的引荐一起删
create or replace function nbq_avail_cleanup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from avail_slots where user_id = new.id;
  delete from avail_intros where new.id in (user_a, user_b) and game_id is null;
  return null;
end $$;
drop trigger if exists trg_avail_cleanup on users;
create trigger trg_avail_cleanup after update of status on users for each row when (new.status = 'deleted') execute function nbq_avail_cleanup();

revoke all on function nbq_avail_off(), nbq_avail_time(text, date, int), nbq_avail_from(text, date, int), nbq_avail_to(text, date, int), nbq_avail_busy(uuid, text, date, int),
  nbq_avail_dist(numeric, numeric, numeric, numeric), nbq_avail_ok(uuid, uuid, boolean), nbq_avail_venue(text, numeric, numeric, uuid, uuid, int), nbq_avail_push(uuid, notif_kind, uuid, uuid, text),
  nbq_avail_open(avail_intros), nbq_avail_match(uuid, text), nbq_avail_notif(uuid, uuid), nbq_avail_hit(), nbq_avail_cleanup() from public;
revoke all on function api_avail_state(text), api_avail_peers(text, numeric, numeric), api_avail_set(jsonb, numeric, numeric, text), api_avail_answer(uuid, text) from public;
grant execute on function api_avail_state(text), api_avail_peers(text, numeric, numeric), api_avail_set(jsonb, numeric, numeric, text), api_avail_answer(uuid, text) to nbq_user;
grant execute on function nbq_avail_notif(uuid, uuid) to nbq_service;

insert into schema_migrations(version) values ('20270202_avail') on conflict do nothing;
