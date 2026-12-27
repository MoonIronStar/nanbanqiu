-- 「留个时间」（Issue #1676）复核修订：只换两个函数，不改表、不改数据，可重复执行。
--   ① 约成后对方退出 / 被移出：另一人首页不再写「碰上了 · 某某」（原来只看本人退没退）。
--   ② 引荐还开着、但两人已经不能配了（少遇到 / 改了邀约设置 / 账号受限）：排着队的提醒也作废，和首页看到的一致。
--   撤销：重跑 20270205 的 api_avail_state、20270206 的 nbq_avail_notif。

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
                            'notify', not coalesce((select avail_quiet from users where id = u), false));
end $$;

create or replace function nbq_avail_notif(p_user uuid, p_actor uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('muted', nbq_avail_off() or coalesce((select avail_quiet from users where id = p_user), false))
      || coalesce((select jsonb_build_object('stale', false, 'day', i.day, 'part', i.part, 'utr', (select utr from users where id = p_actor))
                     from avail_intros i where p_user in (i.user_a, i.user_b) and p_actor in (i.user_a, i.user_b) and nbq_avail_open(i) and nbq_avail_ok(i.user_a, i.user_b)
                      and (case when i.user_a = p_user then i.a_answer else i.b_answer end) is null order by i.created_at desc limit 1),
                  jsonb_build_object('stale', true))
$$;

revoke all on function api_avail_state(text), nbq_avail_notif(uuid, uuid) from public;
grant execute on function api_avail_state(text) to nbq_user;
grant execute on function nbq_avail_notif(uuid, uuid) to nbq_service;

insert into schema_migrations(version) values ('20270209_avail_review') on conflict do nothing;
