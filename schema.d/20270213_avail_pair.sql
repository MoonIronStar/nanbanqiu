
-- ============ 随缘匹配过滤 ③（迁移 20270213_avail_pair，内容与迁移文件一致） ============
-- 随缘匹配过滤 ③（Issue #1676，方案 §2 P5–P7、§4 距离、§5 排序、§10.4）：加一列、换函数，可重复执行。
--   ① 两人之间再加冷却：「这次算了」180 天 / 两次永久；连续两次没回 90 天；被婉拒 90 天。
--   ② 距离：没给位置用主 Club；两样都没有就不配（也不推现成局）。③ 「只和女生匹配」个人开关，默认关，只有已确认的女生能开。
--   撤销：重跑 20270206 的 peers / match / purge / avail_stats、20270209 的 state、20270211 的 barred / ok / hit / hit_ok；列留着无人读。

alter table users add column if not exists avail_women_only boolean not null default false;

-- 一个人的大致位置：这次给的经纬度，否则主 Club；都没有 = 空（距离比较即不成立）
create or replace function nbq_avail_point(u uuid, p_lat numeric, p_lng numeric) returns geography language sql stable security definer set search_path = public as $$
  select coalesce(case when p_lat is not null and p_lng is not null then st_makepoint(p_lng::float8, p_lat::float8)::geography end,
                  (select v.location from users x join venues v on v.id = x.main_club_id where x.id = u))
$$;

-- 任一方开着「只和女生匹配」时，两人都得是已确认的女生
create or replace function nbq_avail_women_fit(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select case when not (x.avail_women_only or y.avail_women_only) then true
              else coalesce(x.gender = 'f' and not x.gender_review and y.gender = 'f' and not y.gender_review, false) end
    from users x, users y where x.id = a and y.id = b
$$;

create or replace function api_avail_women(p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); c text;
begin
  if p_on is null then perform nbq_err('invalid', 'on'); end if;
  if p_on and not exists (select 1 from users where id = u and gender = 'f' and not gender_review) then perform nbq_err('forbidden'); end if;
  perform nbq_rate(u::text, 'avail');
  update users set avail_women_only = p_on where id = u;
  -- 当场按新条件重配：不合适的引荐结束，有合适的就配上
  for c in select distinct city from avail_slots where user_id = u and day >= city_today(city) order by city loop
    perform pg_advisory_xact_lock(hashtext('avail:' || c));
    perform nbq_avail_match(u, c);
  end loop;
  return jsonb_build_object('women_only', p_on);
end $$;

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
     -- 点过「这次算了」：第一次 180 天，第二次永久
     or (select count(*) >= 2 or coalesce(bool_or(i.ended_at > now() - interval '180 days'), false) from avail_intros i
          where ((i.user_a = a and i.user_b = b) or (i.user_a = b and i.user_b = a)) and i.ended_why = 'no')
     -- 最近两次引荐都有人一直没回（过期）：90 天。中间约成、点过算了、撤回都打断「连续」；改时间 / 撞局结束的不算数
     or (select count(*) = 2 and coalesce(bool_and(t.game_id is null and t.ended_at is null and (t.a_answer is null or t.b_answer is null)), false)
                and coalesce(max(t.starts_at) > now() - interval '90 days', false)
           from (select i.* from avail_intros i
                  where ((i.user_a = a and i.user_b = b) or (i.user_a = b and i.user_b = a))
                    and not nbq_avail_open(i) and coalesce(i.ended_why, '') not in ('changed', 'conflict')
                  order by i.starts_at desc, i.created_at desc limit 2) t)
     -- 发起人婉拒过对方的申请（水平不合 / 这次不了）、或邀约回了「这次不了」：90 天
     or exists (select 1 from game_participants p join games g on g.id = p.game_id join (values (a, b), (b, a)) d(f, t) on g.host_id = d.f and p.user_id = d.t
                 where p.status = 'rejected' and p.decline_reason in ('level', 'pass') and p.decided_at > now() - interval '90 days'
                   -- 取消球局会把待确认的自动写成 rejected/pass（games_cancel_cleanup），那不是婉拒
                   and not (g.status = 'cancelled' and p.decided_at >= coalesce(g.cancelled_at, p.decided_at) - interval '5 minutes'))
     or exists (select 1 from invites v join (values (a, b), (b, a)) d(f, t) on v.from_user = d.f and v.to_user = d.t
                 where v.status = 'declined' and v.decline_reason = 'pass' and v.responded_at > now() - interval '90 days')
$$;

create or replace function nbq_avail_ok(a uuid, b uuid, p_pact boolean default true) returns boolean language sql stable security definer set search_path = public as $$
  select a <> b
     and exists (select 1 from users x join users y on y.id = b
                  where x.id = a and abs(x.utr - y.utr) <= 1.5
                    and (not p_pact or (x.pact_accepted_at is not null and y.pact_accepted_at is not null))
                    and (y.pact_accepted_at is not null)
                    and x.invite_from <> 'none' and y.invite_from <> 'none'
                    and ((x.invite_from = 'all' and y.invite_from = 'all') or nbq_played_together(a, b)))
     and can_act(a, 'apply') is null and can_act(b, 'apply') is null
     and not nbq_avail_held(a) and not nbq_avail_held(b)
     and not nbq_avail_barred(a, b) and nbq_avail_women_fit(a, b)
$$;


create or replace function nbq_avail_hit_ok(p_user uuid, p_game uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from games g where g.id = p_game and not nbq_avail_held(g.host_id)
    and not exists (select 1 from (select g.host_id as m union select p.user_id from game_participants p where p.game_id = g.id and p.status in ('approved', 'pending')) x
                     where x.m <> p_user and (nbq_avail_barred(p_user, x.m) or not nbq_avail_women_fit(p_user, x.m))))
$$;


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
                and coalesce((select st_distance(v.location, nbq_avail_point(x.id, s.lat, s.lng)) from venues v where v.id = new.venue_id) <= 15000, false)
                and can_act(x.id, 'apply') is null and not nbq_nomeet_conflict(new.id, x.id)
                and nbq_avail_hit_ok(x.id, new.id)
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

create or replace function api_avail_peers(p_city text default 'melb', p_lat numeric default null, p_lng numeric default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare u uuid := nbq_me(); la numeric := p_lat; ln numeric := p_lng;
begin
  if not exists (select 1 from cities where key = p_city) then perform nbq_err('invalid', 'city'); end if;
  if nbq_avail_off() then return '[]'::jsonb; end if;
  perform nbq_rate(u::text, 'avail_peers');
  if la is null or ln is null then
    select lat, lng into la, ln from avail_slots where user_id = u and lat is not null order by created_at desc limit 1;
  end if;
  if la is null or ln is null then   -- 没有位置就用主 Club；两样都没有 → 判不了距离，什么都不给
    select round(st_y(v.location::geometry)::numeric, 2), round(st_x(v.location::geometry)::numeric, 2) into la, ln
      from users x join venues v on v.id = x.main_club_id where x.id = u;
  end if;
  la := round(la, 1); ln := round(ln, 1);
  return (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, part), '[]') from (
    select distinct w.day, w.part from avail_slots w
     where w.city = p_city and w.user_id <> u and w.day between city_today(p_city) and city_today(p_city) + 6
       and nbq_avail_time(p_city, w.day, w.part) > now() + interval '3 hours'
       and nbq_avail_ok(u, w.user_id, false)
       and st_distance(nbq_avail_point(u, la, ln), nbq_avail_point(w.user_id, w.lat, w.lng)) <= 15000
       and not nbq_avail_busy(w.user_id, p_city, w.day, w.part)) x);
end $$;

create or replace function nbq_avail_match(u uuid, p_city text) returns int language plpgsql security definer set search_path = public as $$
declare s avail_slots; o avail_slots; t timestamptz; mlat numeric; mlng numeric; v uuid;
begin
  if nbq_avail_off() then return 0; end if;
  update avail_intros i set ended_at = now(), ended_why = 'conflict'
   where i.city = p_city and nbq_avail_open(i) and not nbq_avail_ok(i.user_a, i.user_b);
  if exists (select 1 from avail_intros i where u in (i.user_a, i.user_b) and nbq_avail_open(i)) then return 0; end if;   -- 每人同时最多 1 条
  for s in select * from avail_slots w where w.user_id = u and w.city = p_city and w.day >= city_today(p_city) order by w.day, w.part loop
    t := nbq_avail_time(p_city, s.day, s.part);
    continue when t <= now() + interval '3 hours' or nbq_avail_busy(u, p_city, s.day, s.part);
    select w.* into o from avail_slots w
      join users me on me.id = u join users him on him.id = w.user_id
     where w.city = p_city and w.day = s.day and w.part = s.part and w.user_id <> u
       and nbq_avail_ok(u, w.user_id)
       and st_distance(nbq_avail_point(u, s.lat, s.lng), nbq_avail_point(w.user_id, w.lat, w.lng)) <= 15000
       and not nbq_avail_busy(w.user_id, p_city, s.day, s.part)
       and not exists (select 1 from avail_intros i where w.user_id in (i.user_a, i.user_b) and nbq_avail_open(i))
       -- 同一对：7 天内最多 1 次（「这次算了」、没回应的冷却在 nbq_avail_barred 里）
       and not exists (select 1 from avail_intros i where u in (i.user_a, i.user_b) and w.user_id in (i.user_a, i.user_b)
                        and i.created_at > now() - interval '7 days')
     order by (nbq_played_together(u, w.user_id)
                and exists (select 1 from player_prefs p where p.user_id = u and p.target_id = w.user_id and p.pref = 'more')) desc,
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
                            'notify', not coalesce((select avail_quiet from users where id = u), false),
                            'women_only', (select avail_women_only from users where id = u),
                            'women_can', (select coalesce(gender = 'f' and not gender_review, false) from users where id = u),
                            -- 留了时间但没位置也没主 Club：配不了，页面提示填常去的场地
                            'need_place', (select main_club_id is null from users where id = u)
                                          and exists (select 1 from avail_slots s where s.user_id = u and s.city = p_city and s.lat is null and nbq_avail_to(s.city, s.day, s.part) > now()));
end $$;

create or replace function nbq_avail_purge(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare n int; k int;
begin
  delete from avail_slots where day < (p_now - interval '14 days')::date; get diagnostics n = row_count;
  -- 两次「这次算了」= 永久不配
  delete from avail_intros i where i.starts_at < p_now - interval '12 months'
     and coalesce(i.ended_why, '') <> 'no';   -- 「这次算了」的记录要留着：第二次才算得出永久 get diagnostics k = row_count;
  return n + k;
end $$;

create or replace function avail_stats(p_from timestamptz, p_to timestamptz)
returns table(step text, n bigint, rate numeric) language sql stable security definer set search_path = public as $$
  with e as (select x.event, x.props, x.anon_id from events x where x.event in ('avail_nudge', 'avail_open', 'avail_save', 'avail_found') and x.occurred_at >= p_from and x.occurred_at < p_to),
  c as (select count(*) filter (where event = 'avail_nudge' and props->>'act' = 'shown') shown,
               count(*) filter (where event = 'avail_nudge' and props->>'act' = 'tap') tap,
               count(*) filter (where event = 'avail_nudge' and props->>'act' = 'dismiss') off,
               count(distinct anon_id) filter (where event = 'avail_open') openers,
               count(distinct anon_id) filter (where event = 'avail_save' and coalesce(props->>'n', '0') <> '0') savers,
               count(*) filter (where event = 'avail_found' and props->>'act' = 'shown') found_shown,
               count(*) filter (where event = 'avail_found' and props->>'act' = 'view') found_view from e),
  r as (select * from avail_intros where created_at >= p_from and created_at < p_to),
  i as (select count(*) intros,
               (select count(distinct x.id) from r cross join lateral (values (r.user_a), (r.user_b)) x(id)) introduced,
               count(*) filter (where a_answer is not null or b_answer is not null or ended_why = 'no') replied,
               count(*) filter (where game_id is not null) made,
               count(*) filter (where ended_why = 'no') declined,
               count(*) filter (where game_id is null and a_answer is null and b_answer is null and ended_at is null and starts_at - interval '2 hours' <= now()) silent from r),
  g as (select count(*) filter (where gm.status <> 'cancelled' and gm.starts_at <= now()) played,
               count(*) filter (where gm.status = 'cancelled') cancelled,
               count(*) filter (where gm.status = 'cancelled' or gm.starts_at <= now()) due
          from r join games gm on gm.id = r.game_id),
  p as (select (select count(distinct user_id) from avail_slots where day >= city_today(city)) holding,
               (select count(*) from users u where u.avail_quiet and u.status <> 'deleted') quiet)
  select s.step, s.n, case when s.base > 0 then round(s.n::numeric / s.base, 3) end
    from c, i, g, p, lateral (values
      (1, '提示条出现', c.shown, null::bigint), (2, '提示条点开', c.tap, c.shown), (3, '提示条关掉', c.off, c.shown),
      (4, '打开选时间的人', c.openers, null), (5, '保存了时间的人', c.savers, c.openers),
      (6, '现在还留着时间的人', p.holding, null),
      (7, '现成局弹层出现', c.found_shown, null), (8, '现成局点了看看', c.found_view, c.found_shown),
      (9, '发出引荐', i.intros, null), (10, '收到引荐的人', i.introduced, c.savers),
      (11, '有人回应的引荐', i.replied, i.intros), (12, '有人点了这次算了', i.declined, i.intros), (13, '没人回应就过期', i.silent, i.intros),
      (14, '两人都想打', i.made, i.intros),
      (15, '约好的局打成', g.played, g.due), (16, '约好的局取消', g.cancelled, g.due),
      (17, '现在关着推荐提醒的人', p.quiet, null),
      (18, '现在不进匹配池的人', (select count(*) from users u where u.status <> 'deleted' and nbq_avail_held(u.id)), null),
      (19, '开着只和女生匹配的人', (select count(*) from users u where u.avail_women_only and u.status <> 'deleted'), null)) s(k, step, n, base)
   order by s.k $$;

revoke all on function nbq_avail_point(uuid, numeric, numeric), nbq_avail_women_fit(uuid, uuid), api_avail_women(boolean) from public;
grant execute on function api_avail_women(boolean) to nbq_user;

insert into schema_migrations(version) values ('20270213_avail_pair') on conflict do nothing;
