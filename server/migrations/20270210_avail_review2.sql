-- 「留个时间」（Issue #1676）第二轮复核：只换三个函数，不改表、不改数据，可重复执行。
--   ① 「有现成的局」：局里有不再碰面的人在待确认时也不提醒（提醒了也加不进去），改用加入检查同一个函数。
--   ② 推荐提醒每人每天 1 条：两个事务同时发会各发一条，加按人的事务锁（拿不到就不发，不排队）。
--   ③ 改时间 / 清时间结束了引荐后，对方当场重新撮合（和回答「算了」一致）。
--   撤销：重跑 20270205 的 nbq_avail_push、20270206 的 nbq_avail_hit 和 api_avail_set。

create or replace function nbq_avail_push(p_user uuid, p_kind notif_kind, p_game uuid, p_actor uuid, p_city text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if (select avail_quiet from users where id = p_user) then return false; end if;   -- 本人关了推荐提醒：页面里照样看得到
  if not pg_try_advisory_xact_lock(hashtext('avail_push:' || p_user)) then return false; end if;   -- 另一个事务正在给他发：当作今天已经提醒过（不等待，多人时不会死锁）
  if exists (select 1 from notifications n where n.user_id = p_user and n.kind in ('avail_hit', 'avail_intro')
              and (n.created_at at time zone city_tz(p_city))::date = city_today(p_city)) then return false; end if;
  perform nbq_notify(p_user, p_kind, p_game, p_actor);
  return true;
end $$;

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
                and coalesce((select st_distance(v.location, st_makepoint(s.lng::float8, s.lat::float8)::geography) from venues v where v.id = new.venue_id), 0) <= 15000
                and can_act(x.id, 'apply') is null and not is_blocked(x.id, new.host_id) and not nbq_nomeet_conflict(new.id, x.id)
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

create or replace function api_avail_set(p_slots jsonb, p_lat numeric default null, p_lng numeric default null, p_city text default 'melb') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_gate('apply'); today date; made int; others uuid[]; o uuid;
begin
  if not exists (select 1 from cities where key = p_city and status in ('beta','on')) then perform nbq_err('city_closed', p_city); end if;
  if jsonb_typeof(p_slots) is distinct from 'array' or jsonb_array_length(p_slots) > 35 then perform nbq_err('invalid', 'slots'); end if;
  if nbq_avail_off() and jsonb_array_length(p_slots) > 0 then perform nbq_err('avail_off'); end if;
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
  with ended as (
    update avail_intros i set ended_at = now(), ended_why = 'changed'
     where u in (i.user_a, i.user_b) and i.city = p_city and nbq_avail_open(i)
       and not exists (select 1 from avail_slots w where w.user_id = u and w.city = i.city and w.day = i.day and w.part = i.part)
    returning case when i.user_a = u then i.user_b else i.user_a end as other)
  select array_agg(other) into others from ended;
  made := nbq_avail_match(u, p_city);
  foreach o in array coalesce(others, '{}') loop perform nbq_avail_match(o, p_city); end loop;   -- 对方还留着时间：和回答「算了」一样当场再找
  return jsonb_build_object('matched', made);
end $$;

revoke all on function nbq_avail_push(uuid, notif_kind, uuid, uuid, text), nbq_avail_hit() from public;
revoke all on function api_avail_set(jsonb, numeric, numeric, text) from public;
grant execute on function api_avail_set(jsonb, numeric, numeric, text) to nbq_user;

insert into schema_migrations(version) values ('20270210_avail_review2') on conflict do nothing;
