-- 「留个时间」（Issue #1676）第 6 步：上线前加固。只换函数、加限流规则和事件行，不改表、不改现有数据；可重复执行。
--   ① 「有人也想打」的查询位置粗到一位小数（约 10 公里）并限流：原来可换着位置反复试，摸出别人大概住处。
--   ② 开着的引荐两人已经不能配了（屏蔽 / 账号受限 / 改了邀约设置）→ 结束，不再占着「同时一条」的名额。
--   ③ 「有现成的局」：留过位置的人只提醒 15 公里内的局。
--   ④ 熄灭期间也能清空自己的时间表。
--   ⑤ 发送前作废：熄灭了、或本人关了推荐提醒，排着队的提醒不再推（server/notify）。
--   ⑥ 过期数据每晚清：时间表日期过去 14 天、引荐开打过去 12 个月（挂在每晚任务 job_nightly 上）。
--   ⑦ 后台漏斗按人能判断；现成局弹层埋点。约好了的邮件（本人打开了「申请结果」邮件时）在发送程序里。
--   撤销：重跑 20270202 / 20270205 里的同名函数和 schema.sql 里上一版 job_nightly（新增的限流规则、事件行留着无害）。

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values ('avail_peers_hour', 'avail_peers', '1 hour', 240, false, 'rate_limited', '留个时间：查「有人也想打」每小时最多 240 次')
on conflict (rule) do nothing;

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
  la := round(la, 1); ln := round(ln, 1);
  return (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, part), '[]') from (
    select distinct w.day, w.part from avail_slots w
     where w.city = p_city and w.user_id <> u and w.day between city_today(p_city) and city_today(p_city) + 6
       and nbq_avail_time(p_city, w.day, w.part) > now() + interval '3 hours'
       and nbq_avail_ok(u, w.user_id, false)
       and coalesce(nbq_avail_dist(la, ln, w.lat, w.lng), 0) <= 15000
       and not nbq_avail_busy(w.user_id, p_city, w.day, w.part)) x);
end $$;

-- 调用方已经拿了城市锁。开头先把这个城市里「两人已经不能配」的开着引荐结束掉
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

-- 写：同 20270202，只改一处——熄灭时清空（空数组）仍放行
create or replace function api_avail_set(p_slots jsonb, p_lat numeric default null, p_lng numeric default null, p_city text default 'melb') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_gate('apply'); today date; made int;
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
  update avail_intros i set ended_at = now(), ended_why = 'changed'
   where u in (i.user_a, i.user_b) and i.city = p_city and nbq_avail_open(i)
     and not exists (select 1 from avail_slots w where w.user_id = u and w.city = i.city and w.day = i.day and w.part = i.part);
  made := nbq_avail_match(u, p_city);
  return jsonb_build_object('matched', made);
end $$;

-- 发送前核对与推送文字。muted = 熄灭了或本人关了推荐提醒（引荐和「有现成的局」都不再推）；stale = 这对人眼前没有开着且本人没答过的引荐
create or replace function nbq_avail_notif(p_user uuid, p_actor uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('muted', nbq_avail_off() or coalesce((select avail_quiet from users where id = p_user), false))
      || coalesce((select jsonb_build_object('stale', false, 'day', i.day, 'part', i.part, 'utr', (select utr from users where id = p_actor))
                     from avail_intros i where p_user in (i.user_a, i.user_b) and p_actor in (i.user_a, i.user_b) and nbq_avail_open(i)
                      and (case when i.user_a = p_user then i.a_answer else i.b_answer end) is null order by i.created_at desc limit 1),
                  jsonb_build_object('stale', true))
$$;

-- 保存期限：单独一个清理函数，挂到每晚任务上（job_nightly 在上一版基础上只多一行）
create or replace function nbq_avail_purge(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare n int; k int;
begin
  delete from avail_slots where day < (p_now - interval '14 days')::date; get diagnostics n = row_count;
  delete from avail_intros where starts_at < p_now - interval '12 months'; get diagnostics k = row_count;
  return n + k;
end $$;
create or replace function job_nightly(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); d date := (select min((p_now at time zone tz)::date) from cities); n int := 0;
begin
  for i in 1..3 loop n := n + rollup_people(d - i); end loop;
  perform job_anonymize_deleted(p_now);
  perform job_retention(p_now);
  delete from rate_hits where at < p_now - interval '31 days';
  delete from risk_events where at < p_now - interval '90 days';
  update users set signup_ip = null where signup_ip is not null and created_at < p_now - interval '30 days';
  delete from area_demand where kind = 'city_waitlist' and (notified_at < p_now - interval '30 days' or created_at < p_now - interval '2 years');
  delete from idempotency_keys where created_at < p_now - interval '2 days';
  delete from login_handoffs where created_at < p_now - interval '2 days';
  delete from device_sessions where last_used_at < p_now - interval '180 days' or expires_at < p_now;
  perform racket_rollup(d - 1);   -- 我的球拍（#60 A5）：昨天结束时的持有人数快照
  perform nbq_avail_purge(p_now);
  return nbq_job_log('nightly', n, t0);
end $$;

-- 后台漏斗：按人 / 按引荐。只有次数和比例。比例分母见每行 base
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
      (17, '现在关着推荐提醒的人', p.quiet, null)) s(k, step, n, base)
   order by s.k $$;

insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('avail_found','留个时间','保存后「正好有一场」弹层：出现 / 点看看','act(shown/view)','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;

revoke all on function nbq_avail_match(uuid, text), nbq_avail_hit(), nbq_avail_notif(uuid, uuid) from public;
revoke all on function api_avail_peers(text, numeric, numeric), api_avail_set(jsonb, numeric, numeric, text) from public;
grant execute on function api_avail_peers(text, numeric, numeric), api_avail_set(jsonb, numeric, numeric, text) to nbq_user;
grant execute on function nbq_avail_notif(uuid, uuid) to nbq_service;
revoke all on function nbq_avail_purge(timestamptz) from public;
revoke execute on function avail_stats(timestamptz, timestamptz), job_nightly(timestamptz) from public, nbq_user;
grant execute on function avail_stats(timestamptz, timestamptz) to nbq_admin, nbq_viewer;
grant execute on function job_nightly(timestamptz), nbq_avail_purge(timestamptz) to nbq_service;

insert into schema_migrations(version) values ('20270206_avail_hardening') on conflict do nothing;
