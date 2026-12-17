-- 一月看球 #12（#1006，ADR 0028）：关注 / 我要去 / 投票的接口函数 + 首屏 summary。可重复运行，纯新增（不改旧函数、不改表）。
--   · 写接口一律「写目标状态」不是切换，重试安全；只走 api_watch_* security definer 函数，前台角色读自己的行靠 M2 的 own_read 策略
--   · 开关服务端也拦：off_ao（整页）、off_ao_social（发帖回复，#13 用）。开关行在 app_switches（off_* 只存已开的）
--   · 球员键 / 场次键 / 投票编号必须在最新已发布配置里（watch_bad_key）；场次结束后不能再改「我要去」（watch_session_past）；投票有 closes 就按它截止（watch_poll_closed）
--   · 场次结束时间（墨尔本）：日场 18:00，夜场次日 02:00（方案没给定值，先取保守常量，改它只改函数）
-- 回退：纯新增，前台开关 off_ao 熄灭即可；函数可 drop。
create or replace function watch_gate(p_social boolean default false) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from app_switches where key = 'off_ao' and is_on) or (p_social and exists (select 1 from app_switches where key = 'off_ao_social' and is_on)) then
    perform nbq_err('watch_off');
  end if;
end $$;

create or replace function watch_doc(p_event text) returns jsonb language sql stable security definer set search_path = public as $$
  select doc from watch_content where event_id = p_event order by version desc limit 1 $$;

create or replace function watch_session_over(p_session text, p_at timestamptz default now()) returns boolean language sql immutable set search_path = public as $$
  select p_at >= ((left(p_session, 10)::date + case when right(p_session, 1) = 'd' then interval '18 hours' else interval '1 day 2 hours' end)::timestamp at time zone 'Australia/Melbourne') $$;

create or replace function api_watch_follow(p_event text, p_player text, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_gate();
  if p_event is null or p_player is null or p_on is null or p_event !~ '^[a-z][a-z0-9_-]{0,31}$' then perform nbq_err('invalid'); end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(watch_doc(p_event) -> 'players', '[]')) x where x ->> 'key' = p_player) then perform nbq_err('watch_bad_key', 'player'); end if;
  perform nbq_rate(u::text, 'watch_follow');
  if p_on then insert into watch_follow(user_id, event_id, player_key) values (u, p_event, p_player) on conflict do nothing;
  else delete from watch_follow where user_id = u and event_id = p_event and player_key = p_player; end if;
  return jsonb_build_object('player', p_player, 'on', p_on, 'fans', (select count(*) from watch_follow where event_id = p_event and player_key = p_player));
end $$;

create or replace function api_watch_attend(p_event text, p_session text, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_gate();
  if p_event is null or p_session is null or p_on is null or p_event !~ '^[a-z][a-z0-9_-]{0,31}$' then perform nbq_err('invalid'); end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(watch_doc(p_event) -> 'sessions', '[]')) x where x ->> 'key' = p_session) then perform nbq_err('watch_bad_key', 'session'); end if;
  if watch_session_over(p_session) then perform nbq_err('watch_session_past'); end if;
  perform nbq_rate(u::text, 'watch_follow');
  if p_on then insert into watch_attend(user_id, event_id, session_key) values (u, p_event, p_session) on conflict do nothing;
  else delete from watch_attend where user_id = u and event_id = p_event and session_key = p_session; end if;
  return jsonb_build_object('session', p_session, 'on', p_on, 'going', (select count(*) from watch_attend where event_id = p_event and session_key = p_session));
end $$;

create or replace function api_watch_vote(p_event text, p_poll text, p_choice int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text; pl jsonb;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_gate();
  if p_event is null or p_poll is null or p_choice is null or p_event !~ '^[a-z][a-z0-9_-]{0,31}$' or p_choice not between 0 and 31 then perform nbq_err('invalid'); end if;
  select x into pl from jsonb_array_elements(coalesce(watch_doc(p_event) -> 'polls', '[]')) x where x ->> 'id' = p_poll;
  if pl is null then perform nbq_err('watch_bad_key', 'poll'); end if;
  if jsonb_typeof(pl -> 'options') = 'array' and p_choice >= jsonb_array_length(pl -> 'options') then perform nbq_err('invalid', 'choice'); end if;
  if pl ->> 'closes' is not null and now() >= (pl ->> 'closes')::timestamptz then perform nbq_err('watch_poll_closed'); end if;
  perform nbq_rate(u::text, 'watch_vote');
  insert into watch_vote(user_id, event_id, poll_id, choice) values (u, p_event, p_poll, p_choice)
    on conflict (user_id, event_id, poll_id) do update set choice = excluded.choice, updated_at = now();
  return jsonb_build_object('poll', p_poll, 'choice', p_choice);
end $$;

-- 首屏聚合（没登录也能读）：每场我要去人数、每球员关注数、每个投票各选项票数；登录后另带我的关注 / 场次 / 投票。热帖在 #13 发帖读帖落地后补（现在 hot = []）
create or replace function api_watch_summary(p_event text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_uid();
begin
  if p_event is null or p_event !~ '^[a-z][a-z0-9_-]{0,31}$' then perform nbq_err('invalid'); end if;
  perform watch_gate();
  return jsonb_build_object('event', p_event,
    'going', coalesce((select jsonb_object_agg(session_key, n) from (select session_key, count(*) n from watch_attend where event_id = p_event group by 1) t), '{}'),
    'fans',  coalesce((select jsonb_object_agg(player_key, n) from (select player_key, count(*) n from watch_follow where event_id = p_event group by 1) t), '{}'),
    'votes', coalesce((select jsonb_object_agg(poll_id, c) from (select poll_id, jsonb_object_agg(choice::text, n) c from (select poll_id, choice, count(*) n from watch_vote where event_id = p_event group by 1, 2) a group by 1) t), '{}'),
    'hot', '[]'::jsonb,
    'me', case when u is null then null else jsonb_build_object(
      'follows', coalesce((select jsonb_agg(player_key order by created_at) from watch_follow where user_id = u and event_id = p_event), '[]'),
      'attends', coalesce((select jsonb_agg(session_key order by session_key) from watch_attend where user_id = u and event_id = p_event), '[]'),
      'votes',   coalesce((select jsonb_object_agg(poll_id, choice) from watch_vote where user_id = u and event_id = p_event), '{}')) end);
end $$;

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('watch_follow_min', 'watch_follow', '1 minute', 30, false, 'watch_follow_limit', '看球：关注 / 我要去，每分钟 30 次（写目标状态，重试不占额外）'),
 ('watch_vote_min',   'watch_vote',   '1 minute', 10, false, 'watch_vote_limit',   '看球：投票 / 改票，每分钟 10 次')
on conflict (rule) do nothing;

revoke execute on function watch_gate(boolean), watch_doc(text), watch_session_over(text, timestamptz), api_watch_follow(text, text, boolean), api_watch_attend(text, text, boolean), api_watch_vote(text, text, int), api_watch_summary(text) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_watch_follow(text, text, boolean), api_watch_attend(text, text, boolean), api_watch_vote(text, text, int), api_watch_summary(text) to nbq_user, nbq_service;
grant execute on function watch_gate(boolean), watch_doc(text), watch_session_over(text, timestamptz) to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20261216_watch_api_state') on conflict do nothing;
