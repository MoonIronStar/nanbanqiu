-- 一月看球 #12（#1006，方案 §4.1）：关注 / 我要去 / 投票的写接口函数 + summary 读函数。可重复运行，只加函数和限频规则，不改表。
--   · 写目标状态（on / choice），不是「切换」，重试安全；键必须在已发布配置里（球员 / 场次 / 投票），否则 watch_bad_key
--   · 服务端也拦开关：app_switches 的 off_ao（整页）已开 → watch_off
--   · 我要去：只拦「开」已过去的场次（墨尔本日期 < 今天）→ watch_session_past；取消不拦，免得过去的票根撤不掉
--   · summary：没登录也能读（聚合数字：每场人数、每球员关注数、每个投票各选项票数）；登录后多一块 mine（只读自己的行）
--   · 热帖不在这里：随 #13 发帖读帖接口一起上
-- 回退：函数无人依赖，可 drop；前台由开关熄灭。
create or replace function watch_off() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from app_switches where key = 'off_ao' and is_on) then perform nbq_err('watch_off'); end if;
end $$;

-- 已发布配置里的某类键是否存在（没发布过 = 都不存在）
create or replace function watch_has_key(p_event text, p_sec text, p_field text, p_key text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select exists (select 1 from jsonb_array_elements(coalesce(c.doc -> p_sec, '[]'::jsonb)) e where e ->> p_field = p_key)
                     from watch_content c where c.event_id = p_event order by c.version desc limit 1), false) $$;

create or replace function api_watch_follow(p_player text, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if p_on is null or p_player is null or p_player !~ '^[a-z0-9_-]{1,40}$' then perform nbq_err('watch_bad_key'); end if;
  perform watch_off(); u := nbq_sb_gate();
  if not watch_has_key('ao27', 'players', 'key', p_player) then perform nbq_err('watch_bad_key'); end if;
  perform nbq_rate(u::text, 'watch_write');
  if p_on then insert into watch_follow(user_id, event_id, player_key) values (u, 'ao27', p_player) on conflict do nothing;
  else delete from watch_follow where user_id = u and event_id = 'ao27' and player_key = p_player; end if;
end $$;

create or replace function api_watch_attend(p_session text, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if p_on is null or p_session is null or p_session !~ '^\d{4}-\d{2}-\d{2}:[dn]$' then perform nbq_err('watch_bad_key'); end if;
  perform watch_off(); u := nbq_sb_gate();
  if not watch_has_key('ao27', 'sessions', 'key', p_session) then perform nbq_err('watch_bad_key'); end if;
  perform nbq_rate(u::text, 'watch_write');
  if p_on then
    if left(p_session, 10)::date < mel_today() then perform nbq_err('watch_session_past'); end if;
    insert into watch_attend(user_id, event_id, session_key) values (u, 'ao27', p_session) on conflict do nothing;
  else delete from watch_attend where user_id = u and event_id = 'ao27' and session_key = p_session; end if;
end $$;

create or replace function api_watch_vote(p_poll text, p_choice int) returns void language plpgsql security definer set search_path = public as $$
declare u uuid; n int;
begin
  if p_poll is null or p_poll !~ '^[a-z0-9_-]{1,40}$' or p_choice is null or p_choice < 0 then perform nbq_err('watch_bad_key'); end if;
  perform watch_off(); u := nbq_sb_gate();
  select jsonb_array_length(e -> 'options') into n
    from (select c.doc from watch_content c where c.event_id = 'ao27' order by c.version desc limit 1) d, jsonb_array_elements(coalesce(d.doc -> 'polls', '[]'::jsonb)) e
   where e ->> 'id' = p_poll;
  if n is null or p_choice >= n then perform nbq_err('watch_bad_key'); end if;
  perform nbq_rate(u::text, 'watch_vote');
  insert into watch_vote(user_id, event_id, poll_id, choice) values (u, 'ao27', p_poll, p_choice)
    on conflict (user_id, event_id, poll_id) do update set choice = excluded.choice, updated_at = now();
end $$;

create or replace function api_watch_summary() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_uid(); r jsonb;
begin
  perform watch_off();
  r := jsonb_build_object('event', 'ao27',
    'sessions', coalesce((select jsonb_object_agg(session_key, n) from (select session_key, count(*) n from watch_attend where event_id = 'ao27' group by 1) s), '{}'),
    'players',  coalesce((select jsonb_object_agg(player_key, n)  from (select player_key,  count(*) n from watch_follow where event_id = 'ao27' group by 1) s), '{}'),
    'polls',    coalesce((select jsonb_object_agg(poll_id, o) from (select poll_id, jsonb_object_agg(choice::text, n) o
                           from (select poll_id, choice, count(*) n from watch_vote where event_id = 'ao27' group by 1, 2) v group by 1) s), '{}'));
  if u is not null then
    r := r || jsonb_build_object('mine', jsonb_build_object(
      'follows', coalesce((select jsonb_agg(player_key order by player_key) from watch_follow where user_id = u and event_id = 'ao27'), '[]'),
      'attend',  coalesce((select jsonb_agg(session_key order by session_key) from watch_attend where user_id = u and event_id = 'ao27'), '[]'),
      'votes',   coalesce((select jsonb_object_agg(poll_id, choice) from watch_vote where user_id = u and event_id = 'ao27'), '{}')));
  end if;
  return r;
end $$;

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('watch_write_min', 'watch_write', '1 minute', 30, false, 'rate_limited', '看球：关注 / 我要去：每分钟 30 次'),
 ('watch_vote_min',  'watch_vote',  '1 minute', 10, false, 'rate_limited', '看球：投票 / 改票：每分钟 10 次')
on conflict (rule) do nothing;

revoke execute on function watch_off(), watch_has_key(text, text, text, text), api_watch_follow(text, boolean), api_watch_attend(text, boolean), api_watch_vote(text, int), api_watch_summary() from public, anon, authenticated, nbq_viewer;
grant execute on function api_watch_follow(text, boolean), api_watch_attend(text, boolean), api_watch_vote(text, int), api_watch_summary() to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20261216_watch_api') on conflict do nothing;
