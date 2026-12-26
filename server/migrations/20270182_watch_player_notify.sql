-- 一起看澳网（澳网梳理 E4）：关注的球员有官方比赛 → 前一晚 19:00（墨尔本）推一次。可重复运行，纯新增，不改旧表旧函数。
--   · 谁来跑：通知发送程序每分钟调 job_watch_player_notify（只在发送程序变量 AO_PLAYER_PUSH=1 时；正式默认不开，见 notify-worker/wrangler.jsonc）
--   · 比赛来源：最新已发布的看球配置里状态是 set / moved 的比赛（matches[].a / .b 是球员键）；出场预测（slots）不推
--   · 只看今天和明天：明天的比赛 → 今天 19:00 推；今天的（比如 0 点自动发布才出现）→ 立刻排队，夜里由发送程序顺延到 8 点
--   · 一人一天一条：同一天几位关注的球员并进还没发出去的那一条；同一球员同一天只记一次（watch_player_notice 主键），重跑不重复
--   · 推送前再查（watch_player_notif）：取消关注了、比赛从配置里撤了 / 改到别的天、场次已结束、off_ao 开着 → 这位不算；一位都不剩就不推（收件箱照常保留）
create table if not exists watch_player_notice (
  user_id     uuid not null references users(id) on delete cascade,
  event_id    text not null check (event_id ~ '^[a-z][a-z0-9_-]{0,31}$'),
  player_key  text not null check (player_key ~ '^[a-z0-9_-]{1,40}$'),
  day         date not null,
  notif_id    bigint references notifications(id) on delete cascade,
  player_name text not null default '' check (char_length(player_name) <= 40),
  session_key text not null check (session_key ~ '^\d{4}-\d{2}-\d{2}:[dn]$'),
  court       text not null default '' check (char_length(court) <= 60),
  created_at  timestamptz not null default now(),
  primary key (user_id, event_id, player_key, day)
);
create index if not exists watch_player_notice_notif on watch_player_notice (notif_id);
alter table watch_player_notice enable row level security;
drop policy if exists svc_all on watch_player_notice; create policy svc_all on watch_player_notice to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_player_notice; create policy adm_read on watch_player_notice for select to nbq_admin using (true);
revoke all on watch_player_notice from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant all on watch_player_notice to nbq_service; grant select on watch_player_notice to nbq_admin;
-- 前台消息列表：只读自己的行（点开去哪个球员 / 场次）
grant select on watch_player_notice to nbq_user;
drop policy if exists own_read on watch_player_notice; create policy own_read on watch_player_notice for select to nbq_user using (user_id = nbq_uid());

-- 产生：返回这次新建了几条通知
create or replace function job_watch_player_notify(p_event text default 'ao27', p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare d jsonb; today date := (p_now at time zone 'Australia/Melbourne')::date; r record; cu uuid; cd date; nid bigint; made int := 0;
begin
  if exists (select 1 from app_switches where key = 'off_ao' and is_on) then return 0; end if;
  select c.doc into d from watch_content c where c.event_id = p_event order by c.version desc limit 1;
  if d is null or jsonb_typeof(d -> 'matches') is distinct from 'array' then return 0; end if;
  for r in
    with m as (
      select x ->> 'session' as session_key, left(x ->> 'session', 10)::date as day, left(coalesce(x ->> 'court', ''), 60) as court, coalesce(x ->> 'order', '') as ord, k.player
        from jsonb_array_elements(d -> 'matches') x
        cross join lateral (values (x ->> 'a'), (x ->> 'b')) k(player)
       where jsonb_typeof(x) = 'object' and x ->> 'status' in ('set', 'moved') and coalesce(x ->> 'session', '') ~ '^\d{4}-\d{2}-\d{2}:[dn]$'
         and k.player ~ '^[a-z0-9_-]{1,40}$'),
    firstm as (select distinct on (player, day) * from m where day between today and today + 1 and not watch_session_over(session_key, p_now)
                order by player, day, session_key, ord)   -- 同一天日夜场都有：记最早那场
    select f.user_id, firstm.*, left(coalesce((select y ->> 'name' from jsonb_array_elements(coalesce(d -> 'players', '[]')) y where y ->> 'key' = firstm.player limit 1), firstm.player), 40) as name
      from firstm join watch_follow f on f.event_id = p_event and f.player_key = firstm.player
     where not exists (select 1 from watch_player_notice w where w.user_id = f.user_id and w.event_id = p_event and w.player_key = firstm.player and w.day = firstm.day)
     order by f.user_id, firstm.day, firstm.session_key, firstm.ord
  loop
    if r.user_id is distinct from cu or r.day is distinct from cd then
      cu := r.user_id; cd := r.day; nid := null;
      select n.id into nid from watch_player_notice w join notifications n on n.id = w.notif_id
       where w.user_id = cu and w.event_id = p_event and w.day = cd and n.pushed_at is null order by n.id desc limit 1;
      if nid is null then
        insert into notifications(user_id, kind, send_after) values (cu, 'watch_player', greatest(p_now, ((cd - 1) + time '19:00') at time zone 'Australia/Melbourne')) returning id into nid;
        made := made + 1;
      end if;
    end if;
    insert into watch_player_notice(user_id, event_id, player_key, day, notif_id, player_name, session_key, court)
      values (cu, p_event, r.player, cd, nid, r.name, r.session_key, r.court) on conflict do nothing;
  end loop;
  return made;
end $$;

-- 推送前再查：还算数的球员（按场次、顺序），一位都不剩时带原因。发送程序（nbq_service）调
create or replace function watch_player_notif(p_notif bigint, p_now timestamptz default now()) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ok jsonb; any_row boolean;
begin
  select exists (select 1 from watch_player_notice where notif_id = p_notif) into any_row;
  if not any_row then return jsonb_build_object('players', '[]'::jsonb, 'stale', 'removed'); end if;
  if exists (select 1 from app_switches where key = 'off_ao' and is_on) then return jsonb_build_object('players', '[]'::jsonb, 'stale', 'off'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('key', w.player_key, 'name', w.player_name, 'session', w.session_key, 'court', w.court, 'day', w.day::text) order by w.session_key, w.created_at), '[]'::jsonb) into ok
    from watch_player_notice w
   where w.notif_id = p_notif
     and exists (select 1 from watch_follow f where f.user_id = w.user_id and f.event_id = w.event_id and f.player_key = w.player_key)
     and not watch_session_over(w.session_key, p_now)
     and exists (select 1 from jsonb_array_elements(coalesce((select c.doc -> 'matches' from watch_content c where c.event_id = w.event_id order by c.version desc limit 1), '[]')) x
                  where jsonb_typeof(x) = 'object' and x ->> 'status' in ('set', 'moved') and left(coalesce(x ->> 'session', ''), 10) = w.day::text and w.player_key in (x ->> 'a', x ->> 'b'));
  return jsonb_build_object('players', ok, 'stale', case when jsonb_array_length(ok) = 0 then 'not_playing' end);
end $$;

revoke execute on function job_watch_player_notify(text, timestamptz), watch_player_notif(bigint, timestamptz) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant execute on function job_watch_player_notify(text, timestamptz), watch_player_notif(bigint, timestamptz) to nbq_service;
insert into schema_migrations(version) values ('20270182_watch_player_notify') on conflict do nothing;
