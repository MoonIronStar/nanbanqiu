-- 一月看球（#1006，ADR 0028，第三批）：发起约看。可重复运行；不带 meet 的发帖行为不变。
--   · meet = {at:'HH:MM', place:固定碰头点名称, capacity:2|4|6|null}；必须带场次且场次没结束
--   · 时间 / 地点只认内容里的 meetTimes / places，内容没配时用定稿原型 v36 的固定值（见 watch_meet_options），不能手填
--   · 同一事务：建帖 → 建组线程 → 发起人入组 → 补「我要去」；开关 off_ao_meet 拦；限频每天 3 次
create or replace function watch_meet_options(doc jsonb, p_night boolean) returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'times', case when jsonb_typeof(doc -> 'meetTimes' -> k) = 'array' and doc -> 'meetTimes' -> k <> '[]'::jsonb then doc -> 'meetTimes' -> k
      when p_night then jsonb_build_array('17:00','17:45','18:30') else jsonb_build_array('09:45','10:45','11:15') end,
    'places', coalesce((select jsonb_agg(x -> 'label') from jsonb_array_elements(case when jsonb_typeof(doc -> 'places') = 'array' then doc -> 'places' else '[]' end) x where jsonb_typeof(x -> 'label') = 'string'),
      jsonb_build_array('Garden Square 入口', 'Birrarung Marr 入口', 'Grand Slam Oval')))
  from (select case when p_night then 'n' else 'd' end as k) s $$;

create or replace function api_watch_post(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_sb_gate(); b text; pk text; sk text; doc jsonb; pid uuid; pub timestamptz; m jsonb; opt jsonb; cap int; t uuid;
begin
  perform watch_gate(true);
  if jsonb_typeof(p) is distinct from 'object' then perform nbq_err('invalid'); end if;
  m := nullif(p -> 'meet', 'null'::jsonb);
  if jsonb_typeof(p -> 'text') is distinct from 'string' then perform nbq_err('invalid', 'text'); end if;
  b := btrim(p ->> 'text'); pk := nullif(p ->> 'player', ''); sk := nullif(p ->> 'session', '');
  if char_length(b) not between 1 and 60 then perform nbq_err('invalid', 'text'); end if;
  if b ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  if b ~ '(转票|出票|加价|收票|转让.{0,3}票|票.{0,3}转让)' then perform nbq_err('watch_ticket_trade'); end if;
  doc := watch_doc('ao27');
  if pk is not null and not exists (select 1 from jsonb_array_elements(coalesce(doc -> 'players', '[]')) x where x ->> 'key' = pk) then perform nbq_err('watch_bad_key', 'player'); end if;
  if sk is not null and not exists (select 1 from jsonb_array_elements(coalesce(doc -> 'sessions', '[]')) x where x ->> 'key' = sk) then perform nbq_err('watch_bad_key', 'session'); end if;
  if m is not null then
    perform watch_meet_gate();
    if jsonb_typeof(m) <> 'object' or sk is null then perform nbq_err('invalid', 'meet'); end if;
    opt := watch_meet_options(doc, right(sk, 1) = 'n');
    if jsonb_typeof(m -> 'at') is distinct from 'string' or not (opt -> 'times') ? (m ->> 'at') or m ->> 'at' !~ '^([01]\d|2[0-3]):[0-5]\d$' then perform nbq_err('invalid', 'meet_at'); end if;
    if jsonb_typeof(m -> 'place') is distinct from 'string' or not (opt -> 'places') ? (m ->> 'place') then perform nbq_err('invalid', 'meet_place'); end if;
    if coalesce(m -> 'capacity', 'null') not in ('null'::jsonb, '2', '4', '6') then perform nbq_err('invalid', 'capacity'); end if;
    cap := (m ->> 'capacity')::int;
    if watch_session_over(sk) then perform nbq_err('watch_meet_closed'); end if;
    perform nbq_rate(u::text, 'watch_meet');
  end if;
  perform nbq_rate(u::text, 'watch_post');
  insert into sb_posts(user_id, city, body, forever, scene) values (u, 'melb', b, true, 'ao27') returning id, publish_at into pid, pub;
  if m is not null then insert into threads(kind) values ('watch') returning id into t; end if;
  insert into watch_post(post_id, event_id, player_key, session_key, meet_at, meet_place, capacity, thread_id)
    values (pid, 'ao27', pk, sk, (m ->> 'at')::time, m ->> 'place', cap, t);
  if m is not null then
    insert into watch_member(post_id, user_id, is_host) values (pid, u, true);
    insert into watch_attend(user_id, event_id, session_key) values (u, 'ao27', sk) on conflict do nothing;
  end if;
  return jsonb_build_object('id', pid, 'publish_at', pub, 'player', pk, 'session', sk);
end $$;

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('watch_meet_day', 'watch_meet', '24 hours', 3, false, 'watch_meet_limit', '看球：发起约看每天 3 次')
on conflict (rule) do nothing;

revoke execute on function watch_meet_options(jsonb, boolean) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function watch_meet_options(jsonb, boolean) to nbq_service;
revoke execute on function api_watch_post(jsonb) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_watch_post(jsonb) to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20261221_watch_meet_create') on conflict do nothing;
