-- 现场墙（ADR 0035）：看球帖可配图。可重复运行，只加不改表（两个函数整体替换，旧前台行为不变）。
--   · watch_post 加 wall / spot / onsite / taken_early；onsite 只存是 / 否，不存坐标
--   · api_watch_post：wall=true 带 1–3 张照片、文字可空；新号或没过审过照片 → 打码进审核队列；开关 off_ao_wall 拦写
--   · reports_sideline：墙帖被两个账号举报 → 整条隐藏
--   · off_ao_wall 默认开着（= 现场墙关闭），上线时所有者在后台关掉
-- 回退：开 off_ao_wall；旧函数体见 20261221_watch_meet_create.sql（列留着无害）。
alter table watch_post add column if not exists wall boolean not null default false;
alter table watch_post add column if not exists spot text check (spot in ('stand','grounds','tv','other'));
alter table watch_post add column if not exists onsite boolean;
alter table watch_post add column if not exists taken_early boolean;

-- 默认关着：正式上线那天由所有者在后台开关页关掉 off_ao_wall（重跑迁移不改他的选择）
insert into app_switches(key, is_on) values ('off_ao_wall', true) on conflict (key) do nothing;

create or replace function watch_wall_gate() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from app_switches where key in ('off_ao', 'off_ao_wall') and is_on) then perform nbq_err('watch_off'); end if;
end $$;

create or replace function api_watch_post(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_sb_gate(); b text; pk text; sk text; doc jsonb; pid uuid; pub timestamptz; m jsonb; opt jsonb; cap int; t uuid;
        wl boolean; ph jsonb; pj jsonb; i int := 0; sp text; near boolean; early boolean; hold boolean := false;
begin
  perform watch_gate(true);
  if jsonb_typeof(p) is distinct from 'object' then perform nbq_err('invalid'); end if;
  m := nullif(p -> 'meet', 'null'::jsonb);
  if jsonb_typeof(p -> 'text') is distinct from 'string' then perform nbq_err('invalid', 'text'); end if;
  b := btrim(p ->> 'text'); wl := coalesce(p -> 'wall', 'false') = 'true'; ph := coalesce(nullif(p -> 'photos', 'null'), '[]'); pk := nullif(p ->> 'player', ''); sk := nullif(p ->> 'session', '');
  if char_length(b) > 60 or (b = '' and not wl) then perform nbq_err('invalid', 'text'); end if;
  if jsonb_typeof(ph) <> 'array' or jsonb_array_length(ph) > 3 or (wl <> (jsonb_array_length(ph) > 0)) or (wl and m is not null) then perform nbq_err('invalid', 'photos'); end if;
  if wl then
    perform watch_wall_gate();
    for pj in select * from jsonb_array_elements(ph) loop
      if coalesce(pj ->> 'key', '') !~ ('^sb/' || u::text || '/[A-Za-z0-9_-]{8,64}\.(jpg|webp)$') then perform nbq_err('invalid', 'photos'); end if;
    end loop;
    if (select count(distinct e ->> 'key') from jsonb_array_elements(ph) e) <> jsonb_array_length(ph) then perform nbq_err('invalid', 'photos'); end if;
    sp := nullif(p ->> 'spot', '');
    if sp is not null and sp not in ('stand','grounds','tv','other') then perform nbq_err('invalid', 'spot'); end if;
    early := coalesce(p -> 'taken_early', 'false') = 'true';
    -- 「在现场」：坐标只在这里算一次（离墨尔本公园 900 米内），不落库
    if jsonb_typeof(p -> 'lat') = 'number' and jsonb_typeof(p -> 'lng') = 'number' then
      near := not early and (power(((p ->> 'lat')::float8 + 37.8215) * 111320, 2) + power(((p ->> 'lng')::float8 - 144.9785) * 87950, 2)) <= 900.0 * 900.0;
    end if;
    -- 先审后发：注册不满 24 小时，或还没有过任何一张过审照片
    hold := exists (select 1 from users where id = u and created_at > now() - interval '24 hours')
         or not exists (select 1 from sb_photos f join sb_posts q on q.id = f.post_id where q.user_id = u and q.deleted_at is null and f.review = 'ok' and f.reviewed_at is not null)
         or exists (select 1 from sb_photos f join sb_posts q on q.id = f.post_id where q.user_id = u and f.review = 'removed');   -- 默认 ok 不算过审：要后台看过；被下架过照片的回到先审
  end if;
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
  insert into sb_posts(user_id, city, body, forever, scene, photo_count) values (u, 'melb', b, true, 'ao27', jsonb_array_length(ph)) returning id, publish_at into pid, pub;
  for pj in select * from jsonb_array_elements(ph) loop
    insert into sb_photos(post_id, idx, storage_key, width, height, review, flagged_by)
    values (pid, i, pj ->> 'key', nullif(pj ->> 'w', '')::int, nullif(pj ->> 'h', '')::int, case when hold then 'blurred' else 'ok' end, case when hold then 'auto' end);
    i := i + 1;
  end loop;
  if m is not null then insert into threads(kind) values ('watch') returning id into t; end if;
  insert into watch_post(post_id, event_id, player_key, session_key, meet_at, meet_place, capacity, thread_id, wall, spot, onsite, taken_early)
    values (pid, 'ao27', pk, sk, (m ->> 'at')::time, m ->> 'place', cap, t, wl, sp, near, early);
  if m is not null then
    insert into watch_member(post_id, user_id, is_host) values (pid, u, true);
    insert into watch_attend(user_id, event_id, session_key) values (u, 'ao27', sk) on conflict do nothing;
  end if;
  return jsonb_build_object('id', pid, 'publish_at', pub, 'player', pk, 'session', sk, 'held', hold, 'onsite', coalesce(near, false));
end $$;

create or replace function reports_sideline() returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid; owner uuid;
begin
  if new.target_type not in ('sb_post','sb_reply') then return new; end if;
  if new.target_type = 'sb_post' then
    begin pid := new.target_id::uuid; exception when others then perform nbq_err('not_found', 'post'); end;
    select user_id into owner from sb_posts where id = pid and sb_post_readable(id, new.reporter_id);
  else
    begin select r.post_id, r.user_id into pid, owner from sb_replies r where r.id = new.target_id::bigint and r.status = 'visible' and r.deleted_at is null
                and sb_post_readable(r.post_id, new.reporter_id) and not is_blocked(new.reporter_id, r.user_id);
    exception when others then perform nbq_err('not_found', 'reply'); end;
  end if;
  if owner is null then perform nbq_err('not_found', replace(new.target_type, 'sb_', '')); end if;
  if owner = new.reporter_id then perform nbq_err('invalid', 'target'); end if;
  if new.target_type = 'sb_post' and new.reason = 'photo' then
    update sb_photos set review = 'blurred', flagged_by = 'report' where post_id = pid and review = 'ok' and reviewed_at is null;
  end if;
  -- 现场墙帖：两个不同账号举报 → 整条隐藏（后台可恢复，ADR 0035）
  if new.target_type = 'sb_post' and exists (select 1 from watch_post w where w.post_id = pid and w.wall)
     and exists (select 1 from reports r where r.target_type = 'sb_post' and r.target_id = new.target_id and r.reporter_id <> new.reporter_id and r.status = 'open') then
    update sb_posts set status = 'hidden', hidden_reason = '多人举报' where id = pid and status = 'visible';
  end if;
  return new;
end $$;

revoke execute on function watch_wall_gate(), reports_sideline() from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function watch_wall_gate() to nbq_user, nbq_service;
revoke execute on function api_watch_post(jsonb) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_watch_post(jsonb) to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20270117_watch_wall') on conflict do nothing;
