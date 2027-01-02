-- 随缘匹配 · 人少时不「配来配去」（#2202 方案 v2 §5–§6，所有者 01-02）：加两列、加三个小函数、换四个函数，可重复执行。
--   ① 同一对：约成过或任一方「不太合适」永久不配；其余最多遇见两次、间隔 14 天（替换 7 天 / 180 天 / 两次永久 / 两次没回 90 天）。
--   ② 「这次先不了」分「时间不巧」（熄掉那一格）和「不太合适」；旧的 no 照收，按不太合适算。
--   ③ 本人：连续两次没回应先暂停，重新保存时间就恢复；每人每周最多两次引荐；回应截止前留不出 1 小时白天的不配；这周没遇到过的人优先。
--   撤销：重跑 20270213 的 nbq_avail_barred / nbq_avail_match / api_avail_state、20270202 的 api_avail_answer；列和小函数留着无人读。

alter table avail_intros add column if not exists a_why text check (a_why in ('time', 'nofit'));
alter table avail_intros add column if not exists b_why text check (b_why in ('time', 'nofit'));

-- 连续两次引荐都没回应（过期），而且那之后没再保存过时间 = 先不配给别人，免得别人白等
create or replace function nbq_avail_paused(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select count(*) = 2 and coalesce(bool_and(t.mine is null and t.ended_why is null and t.game_id is null), false)
    from (select i.*, case when i.user_a = u then i.a_answer else i.b_answer end mine from avail_intros i
           where u in (i.user_a, i.user_b) and not nbq_avail_open(i) and coalesce(i.ended_why, '') not in ('changed', 'conflict')
             and i.created_at > coalesce((select max(s.created_at) from avail_slots s where s.user_id = u), '-infinity'::timestamptz)
           order by i.created_at desc limit 2) t
$$;

-- 这 7 天里遇到过几次（改时间 / 撞局结束的不算）
create or replace function nbq_avail_week(u uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from avail_intros i where u in (i.user_a, i.user_b) and i.created_at > now() - interval '7 days'
     and coalesce(i.ended_why, '') not in ('changed', 'conflict')
$$;

-- 最早什么时候可以打扰人：白天（8–22 点）就是现在，夜里就是当地下一个 8 点
create or replace function nbq_avail_wake(p_city text) returns timestamptz language sql stable security definer set search_path = public as $$
  select case when extract(hour from now() at time zone city_tz(p_city)) between 8 and 21 then now()
              else ((city_today(p_city) + case when extract(hour from now() at time zone city_tz(p_city)) >= 22 then 1 else 0 end) + time '08:00') at time zone city_tz(p_city) end
$$;

create or replace function nbq_avail_barred(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select is_blocked(a, b)
     or exists (select 1 from player_prefs p where p.pref = 'less' and ((p.user_id = a and p.target_id = b) or (p.user_id = b and p.target_id = a)))
     -- 举报（驳回也算）：直接举报对方、举报对方的私信 / 群聊消息或场边帖子、回复
     or exists (select 1 from reports r join (values (a, b), (b, a)) d(f, t) on r.reporter_id = d.f
                 where (r.target_type = 'user' and r.target_id = d.t::text)
                    or (r.target_type = 'message' and exists (select 1 from messages m where m.sender_id = d.t and m.id::text = r.target_id))
                    or (r.target_type = 'sb_post' and exists (select 1 from sb_posts s where s.user_id = d.t and s.id::text = r.target_id))
                    or (r.target_type = 'sb_reply' and exists (select 1 from sb_replies s where s.user_id = d.t and s.id::text = r.target_id))
                    -- 球局群聊里点举报记的是这场局：局里的发起人和参加过的人都算（拿不准就不配）
                    or (r.target_type = 'game' and (exists (select 1 from games g where g.id::text = r.target_id and g.host_id = d.t)
                         or exists (select 1 from game_participants p where p.game_id::text = r.target_id and p.user_id = d.t and p.status in ('approved', 'left')))))
     -- 爽约反馈（没到「确认」也算）；申诉成立的那一次除外
     or exists (select 1 from noshow_reports n join (values (a, b), (b, a)) d(f, t) on n.reporter_id = d.f and n.target_id = d.t
                 where not exists (select 1 from noshow_appeals x where x.game_id = n.game_id and x.user_id = n.target_id and x.status = 'upheld'))
     or exists (select 1 from game_participants p join games g on g.id = p.game_id join (values (a, b), (b, a)) d(f, t) on g.host_id = d.f and p.user_id = d.t
                 where p.attendance = 'no_show'
                   and not exists (select 1 from noshow_appeals x where x.game_id = p.game_id and x.user_id = p.user_id and x.status = 'upheld'))
     -- 随缘只遇见一次（方案 v2 §6）：约成过、或任一方说过「不太合适」（旧版只有「这次算了」，按不太合适算）→ 永久不配
     --   只看已经结束的：正在进行的这一条本身不能把自己挡掉
     or exists (select 1 from avail_intros i where ((i.user_a = a and i.user_b = b) or (i.user_a = b and i.user_b = a)) and not nbq_avail_open(i)
                 and (i.game_id is not null or (i.ended_why = 'no' and 'time' is distinct from coalesce(i.a_why, i.b_why))))
     -- 其余（「时间不巧」、没回应、撤回）：同一对最多遇见两次，两次之间隔 14 天。改时间 / 撞局结束的不算
     or (select count(*) >= 2 or coalesce(bool_or(i.created_at > now() - interval '14 days'), false) from avail_intros i
          where ((i.user_a = a and i.user_b = b) or (i.user_a = b and i.user_b = a)) and not nbq_avail_open(i) and coalesce(i.ended_why, '') not in ('changed', 'conflict'))
     -- 发起人婉拒过对方的申请（水平不合 / 这次不了）、或邀约回了「这次不了」：90 天
     or exists (select 1 from game_participants p join games g on g.id = p.game_id join (values (a, b), (b, a)) d(f, t) on g.host_id = d.f and p.user_id = d.t
                 where p.status = 'rejected' and p.decline_reason in ('level', 'pass') and p.decided_at > now() - interval '90 days'
                   -- 取消球局会把待确认的自动写成 rejected/pass（games_cancel_cleanup），那不是婉拒
                   and not (g.status = 'cancelled' and p.decided_at >= coalesce(g.cancelled_at, p.decided_at) - interval '5 minutes'))
     or exists (select 1 from invites v join (values (a, b), (b, a)) d(f, t) on v.from_user = d.f and v.to_user = d.t
                 where v.status = 'declined' and v.decline_reason = 'pass' and v.responded_at > now() - interval '90 days')
$$;

create or replace function nbq_avail_match(u uuid, p_city text) returns int language plpgsql security definer set search_path = public as $$
declare s avail_slots; o avail_slots; t timestamptz; mlat numeric; mlng numeric; v uuid;
begin
  if nbq_avail_off() then return 0; end if;
  update avail_intros i set ended_at = now(), ended_why = 'conflict'
   where i.city = p_city and nbq_avail_open(i) and not nbq_avail_ok(i.user_a, i.user_b);
  if exists (select 1 from avail_intros i where u in (i.user_a, i.user_b) and nbq_avail_open(i)) then return 0; end if;   -- 每人同时最多 1 条
  if nbq_avail_paused(u) or nbq_avail_week(u) >= 2 then return 0; end if;   -- 连续两次没回应先暂停；每人每周最多两次小惊喜
  for s in select * from avail_slots w where w.user_id = u and w.city = p_city and w.day >= city_today(p_city) order by w.day, w.part loop
    t := nbq_avail_time(p_city, s.day, s.part);
    continue when t <= now() + interval '3 hours' or nbq_avail_busy(u, p_city, s.day, s.part)
                  or t - interval '2 hours' < nbq_avail_wake(p_city) + interval '1 hour';   -- 回应截止前要留出至少 1 小时白天（夜里的提醒 8 点才发）
    select w.* into o from avail_slots w
      join users me on me.id = u join users him on him.id = w.user_id
     where w.city = p_city and w.day = s.day and w.part = s.part and w.user_id <> u
       and nbq_avail_ok(u, w.user_id)
       and st_distance(nbq_avail_point(u, s.lat, s.lng), nbq_avail_point(w.user_id, w.lat, w.lng)) <= 15000
       and not nbq_avail_busy(w.user_id, p_city, s.day, s.part)
       and not exists (select 1 from avail_intros i where w.user_id in (i.user_a, i.user_b) and nbq_avail_open(i))
       -- 同一对的次数与间隔在 nbq_avail_barred 里；对方没暂停、这周还没遇到过两次
       and not nbq_avail_paused(w.user_id) and nbq_avail_week(w.user_id) < 2
     order by (nbq_played_together(u, w.user_id)
                and exists (select 1 from player_prefs p where p.user_id = u and p.target_id = w.user_id and p.pref = 'more')) desc,
              (nbq_avail_week(w.user_id) > 0),   -- 这周还没遇到过新朋友的人优先：偶遇分给更多人
              (abs(me.utr - him.utr) > 1.0),
              abs(me.utr - him.utr),
              st_distance(nbq_avail_point(u, s.lat, s.lng), nbq_avail_point(w.user_id, w.lat, w.lng)),
              (select count(*) from v_confirmed_noshow n where n.user_id = w.user_id and n.starts_at > now() - interval '90 days'),
              w.created_at
     limit 1;
    continue when not found;
    select avg(st_y(p.g::geometry))::numeric, avg(st_x(p.g::geometry))::numeric into mlat, mlng
      from (values (nbq_avail_point(u, s.lat, s.lng)), (nbq_avail_point(o.user_id, o.lat, o.lng))) p(g);
    v := nbq_avail_venue(p_city, mlat, mlng, o.user_id, u);
    continue when v is null;
    insert into avail_intros(city, day, part, starts_at, user_a, user_b, venue_id) values (p_city, s.day, s.part, t, o.user_id, u, v);
    perform nbq_avail_push(o.user_id, 'avail_intro', null, u, p_city);
    perform nbq_avail_push(u, 'avail_intro', null, o.user_id, p_city);
    return 1;
  end loop;
  return 0;
end $$;

create or replace function api_avail_answer(p_id uuid, p_answer text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); i avail_intros; other uuid; g uuid; host uuid; why text; guest uuid;
begin
  if p_answer is null or p_answer not in ('yes','no','time','nofit','withdraw') then perform nbq_err('invalid', 'answer'); end if;
  select * into i from avail_intros where id = p_id;
  if not found or u not in (i.user_a, i.user_b) then perform nbq_err('not_found'); end if;
  perform pg_advisory_xact_lock(hashtext('avail:' || i.city));
  select * into i from avail_intros where id = p_id for update;
  if i.game_id is not null then return jsonb_build_object('game_id', i.game_id); end if;
  if not nbq_avail_open(i) then return jsonb_build_object('gone', true); end if;
  other := case when u = i.user_a then i.user_b else i.user_a end;
  perform nbq_rate(u::text, 'avail');

  if p_answer <> 'yes' then
    why := case when p_answer = 'withdraw' then 'withdrawn' else 'no' end;
    -- 这次先不了分两种（方案 v2 §5）：时间不巧 = 这段其实不空，熄掉这一格；不太合适 = 这两人以后不再配（nbq_avail_barred）
    update avail_intros set ended_at = now(), ended_why = why,
           a_why = case when u = user_a and p_answer in ('time', 'nofit') then p_answer else a_why end,
           b_why = case when u = user_b and p_answer in ('time', 'nofit') then p_answer else b_why end
     where id = p_id;
    if p_answer = 'time' then delete from avail_slots where user_id = u and city = i.city and day = i.day and part = i.part; end if;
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
          and not exists (select 1 from game_participants p where p.game_id = g.id and p.user_id in (i.user_a, i.user_b) and p.status in ('left','rejected','withdrawn'))))
   order by (i.game_id is null) desc, i.starts_at limit 1;
  select jsonb_build_object('id', i.id, 'day', i.day, 'part', i.part, 'starts_at', i.starts_at) into gone
    from avail_intros i
   where u in (i.user_a, i.user_b) and i.city = p_city and i.game_id is null
     and (case when i.user_a = u then i.a_answer else i.b_answer end) = 'yes'
     and (i.ended_at is not null or i.starts_at - interval '2 hours' <= now())
     and coalesce(i.ended_at, i.starts_at - interval '2 hours') > now() - interval '48 hours'
   order by i.created_at desc limit 1;
  return jsonb_build_object('off', false, 'slots', slots, 'last', last, 'intro', intro, 'gone', gone,
                            'paused', nbq_avail_paused(u),   -- 连续两次没回应：灯变暗，点一下（重新保存）就恢复
                            'notify', not coalesce((select avail_quiet from users where id = u), false),
                            'women_only', (select avail_women_only from users where id = u),
                            'women_can', (select coalesce(gender = 'f' and not gender_review, false) from users where id = u),
                            -- 留了时间但没位置也没主 Club：配不了，页面提示填常去的场地
                            'need_place', (select main_club_id is null from users where id = u)
                                          and exists (select 1 from avail_slots s where s.user_id = u and s.city = p_city and s.lat is null and nbq_avail_to(s.city, s.day, s.part) > now()));
end $$;

revoke all on function nbq_avail_paused(uuid), nbq_avail_week(uuid), nbq_avail_wake(text) from public;

insert into schema_migrations(version) values ('20270301_avail_once') on conflict do nothing;
