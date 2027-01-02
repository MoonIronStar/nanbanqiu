-- 球友偏好 S2（ADR 0031，docs/design/球友偏好方案.md §8.1）。可重复执行，内容与 schema.sql 同名段落一致；只加不删，旧前台照常可用。
--   · player_prefs 加 reason（少遇到的原因，只有本人看得到）、mute_dm（少遇到时是否静音 TA 的私信）；已有的少遇到回填 mute_dm = true（保持他们当时被告知的效果），只回填一次
--   · player_prefs(target_id) where pref = 'less' 部分索引：读局接口按看的人算 join_mode 时要查「谁对我设了少遇到」（S1 复核建议）
--   · nbq_set_pref 新签名带原因和是否静音；旧 4 参数签名 = 不带原因、少遇到即静音（旧前台行为不变）；私信静音时间段只在静音时开 / 关
--   · api_recap 的 prefs 值可传对象 {pref, reason, mute}（新前台；不传 mute = 不静音）；api_pref_set 加 4 参数重载
--   · nbq_chat_notify：只在私信、且设了静音时不提醒（球局群聊不受影响，与 schema 注释的规则一致），静音时记 less_effect(type=dm)
--   · 风险规则 less_marked 不计原因为「水平不太合」「打法不合」的标记
--   · api_game_create：多遇到提醒加总量上限（每人每天 1 条、7 天 3 条），每位候选人记 follow_notify（host_id, suppressed）
--   · server_events：服务端事件单独一张表（events 是客户端事件，写进去会把被动方算成活跃用户、污染日活 / 留存）；less_effect_counts 改读它
--     服务端事件记在设置的人 / 收到提醒的人名下，props 不放对方 id（less_effect 只有 type），不会出现在被标的人的数据里
--   · 后台读 player_prefs 不含 reason（原因只有本人看得到），server_events 后台不读明细；导出带原因 / 静音和本人的服务端事件；注销时删本人事件、清掉别人事件里的 host_id

alter table player_prefs add column if not exists reason text;
alter table player_prefs add column if not exists mute_dm boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'player_prefs_reason_check') then
    alter table player_prefs add constraint player_prefs_reason_check
      check (reason is null or (pref = 'less' and reason in ('level', 'style', 'reliability', 'uncomfortable')));
  end if;
  if not exists (select 1 from schema_migrations where version = '20261226_pref_v2') then
    update player_prefs set mute_dm = true where pref = 'less';   -- 只回填一次：以后新设的少遇到默认不静音
  end if;
end $$;
create index if not exists player_prefs_less_target on player_prefs(target_id) where pref = 'less';

create table if not exists server_events (
  id          bigserial primary key,
  occurred_at timestamptz not null default now(),
  event       text not null,                 -- event_definitions 里 source = 'server' 的事件
  user_id     uuid references users(id) on delete cascade,
  game_id     uuid,
  props       jsonb not null default '{}'
);
create index if not exists server_events_ev on server_events(event, occurred_at);
alter table server_events enable row level security;
drop policy if exists svc_all on server_events; create policy svc_all on server_events to nbq_service using (true) with check (true);
grant select, insert on server_events to nbq_service;
grant usage, select on sequence server_events_id_seq to nbq_service;

-- 接口层（被拦的直接加入 / 邀约）记服务端事件：只收已登记的服务端事件名
create or replace function nbq_server_event(p_event text, p_user uuid, p_props jsonb default '{}', p_game uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from event_definitions where event = p_event and source = 'server' and status = 'active') then perform nbq_err('invalid', 'event'); end if;
  insert into server_events(event, user_id, game_id, props) values (p_event, p_user, p_game, coalesce(p_props, '{}'));
end $$;
revoke execute on function nbq_server_event(text, uuid, jsonb, uuid) from public, nbq_user, nbq_viewer, nbq_admin;
grant execute on function nbq_server_event(text, uuid, jsonb, uuid) to nbq_service;

create or replace function less_effect_counts(p_from timestamptz, p_to timestamptz)
returns table(type text, n bigint, people bigint) language sql stable security definer set search_path = public as $$
  select props->>'type', count(*), count(distinct user_id) from server_events
  where event = 'less_effect' and occurred_at >= p_from and occurred_at < p_to group by 1
$$;

create or replace function nbq_set_pref(p_me uuid, p_target uuid, p_pref text, p_game uuid, p_reason text, p_mute boolean) returns void
language plpgsql security definer set search_path = public as $$
declare was text; was_mute boolean; now_mute boolean := p_pref = 'less' and coalesce(p_mute, false);
begin
  if p_pref is null or p_pref not in ('more','ok','less') then perform nbq_err('invalid', 'pref'); end if;
  if p_reason is not null and (p_pref <> 'less' or p_reason not in ('level', 'style', 'reliability', 'uncomfortable')) then perform nbq_err('invalid', 'reason'); end if;
  select pref, pref = 'less' and mute_dm into was, was_mute from player_prefs where user_id = p_me and target_id = p_target;
  if p_pref = 'ok' then delete from player_prefs where user_id = p_me and target_id = p_target;
  else insert into player_prefs(user_id, target_id, pref, game_id, reason, mute_dm, updated_at) values (p_me, p_target, p_pref, p_game, p_reason, now_mute, now())
       on conflict (user_id, target_id) do update set pref = excluded.pref, game_id = coalesce(excluded.game_id, player_prefs.game_id),
                                                      reason = excluded.reason, mute_dm = excluded.mute_dm, updated_at = now();
  end if;
  -- 私信静音的时间段：开始静音时开一段，不再静音（改随缘 / 多遇到 / 取消静音）时关上
  if now_mute and not coalesce(was_mute, false) then insert into player_pref_mutes(user_id, target_id, muted_from) values (p_me, p_target, now()); end if;
  if coalesce(was_mute, false) and not now_mute then update player_pref_mutes set muted_until = now() where user_id = p_me and target_id = p_target and muted_until is null; end if;
end $$;
create or replace function nbq_set_pref(p_me uuid, p_target uuid, p_pref text, p_game uuid) returns void language sql security definer set search_path = public as $$
  select nbq_set_pref(p_me, p_target, p_pref, p_game, null, true) $$;   -- 旧签名：不带原因，少遇到即静音（旧前台的效果不变）
revoke execute on function nbq_set_pref(uuid, uuid, text, uuid, text, boolean) from public, nbq_user, nbq_viewer, nbq_admin;
grant execute on function nbq_set_pref(uuid, uuid, text, uuid, text, boolean) to nbq_service;

create or replace function api_recap(p_game uuid, p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); e timestamptz := nbq_played_in(p_game, u); k text; v jsonb; kinds impression_kind[];
begin
  if e < now() - interval '7 days' then perform nbq_err('recap_closed'); end if;
  if p ? 'feel' then
    if p->>'feel' not in ('hard','ok','easy') then perform nbq_err('invalid', 'feel'); end if;
    insert into game_feel(game_id, user_id, feel, closed_at) values (p_game, u, p->>'feel', case when (p->>'done')::boolean then now() end)
    on conflict (game_id, user_id) do update set feel = excluded.feel, closed_at = coalesce(excluded.closed_at, game_feel.closed_at);
  end if;
  for k, v in select * from jsonb_each(coalesce(p->'prefs', '{}')) loop
    if k::uuid = u or not exists (select 1 from game_participants where game_id = p_game and user_id = k::uuid and status = 'approved') then perform nbq_err('invalid', 'prefs'); end if;
    if jsonb_typeof(v) = 'object' then perform nbq_set_pref(u, k::uuid, v->>'pref', p_game, v->>'reason', coalesce((v->>'mute')::boolean, false));
    else perform nbq_set_pref(u, k::uuid, v #>> '{}', p_game); end if;   -- 旧前台传字符串：少遇到照旧静音私信
  end loop;
  for k, v in select * from jsonb_each(coalesce(p->'impressions', '{}')) loop
    if k::uuid = u or not exists (select 1 from game_participants where game_id = p_game and user_id = k::uuid and status = 'approved') then perform nbq_err('invalid', 'impressions'); end if;
    kinds := array(select jsonb_array_elements_text(v))::impression_kind[];
    if cardinality(kinds) = 0 then delete from impressions where game_id = p_game and from_id = u and to_id = k::uuid;
    else insert into impressions(game_id, from_id, to_id, kinds) values (p_game, u, k::uuid, kinds)
         on conflict (game_id, from_id, to_id) do update set kinds = excluded.kinds; end if;
  end loop;
  if (p->>'done')::boolean and not (p ? 'feel') then
    insert into game_feel(game_id, user_id, closed_at) values (p_game, u, now()) on conflict (game_id, user_id) do update set closed_at = now();
  end if;
end $$;

create or replace function api_pref_set(p_target uuid, p_pref text, p_reason text, p_mute boolean) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  if p_target = u or not exists (select 1 from users where id = p_target) then perform nbq_err('invalid', 'target'); end if;
  perform nbq_set_pref(u, p_target, p_pref, null, p_reason, p_mute);
end $$;
revoke execute on function api_pref_set(uuid, text, text, boolean) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_pref_set(uuid, text, text, boolean) to nbq_user, nbq_service;

create or replace function nbq_chat_notify(p_thread uuid, p_sender uuid) returns void language plpgsql security definer set search_path = public as $$
declare th threads; r record;
begin
  select * into th from threads where id = p_thread;
  if not found then return; end if;
  for r in
    select case when th.user_a = p_sender then th.user_b else th.user_a end as uid where th.kind = 'dm'
    union
    select gp.user_id from game_participants gp where th.kind = 'game' and gp.game_id = th.game_id and gp.status = 'approved' and gp.user_id <> p_sender
    union
    select m.user_id from watch_post w join watch_member m on m.post_id = w.post_id
     where th.kind = 'watch' and w.thread_id = th.id and m.left_at is null and not m.removed and m.user_id <> p_sender
  loop
    continue when r.uid is null or is_blocked(p_sender, r.uid);
    if th.kind = 'dm' and exists (select 1 from player_prefs where user_id = r.uid and target_id = p_sender and pref = 'less' and mute_dm)
       and not exists (select 1 from games g
                         join game_participants a on a.game_id = g.id and a.user_id = p_sender and a.status = 'approved'
                         join game_participants b on b.game_id = g.id and b.user_id = r.uid and b.status = 'approved'
                        where now() between g.starts_at - interval '24 hours' and g.starts_at + make_interval(mins => g.duration_min) + interval '2 hours') then
      insert into server_events(event, user_id, props) values ('less_effect', r.uid, jsonb_build_object('type', 'dm'));   -- 记在设置的人名下，不带对方
      continue;
    end if;
    continue when exists (select 1 from notifications where user_id = r.uid and kind = 'chat' and thread_id = p_thread and read_at is null and created_at > now() - interval '5 minutes');
    insert into notifications(user_id, kind, actor_id, thread_id) values (r.uid, 'chat', p_sender, p_thread);
  end loop;
end $$;


create or replace function risk_values(p_now timestamptz default now()) returns table(user_id uuid, code text, value numeric)
language sql stable security definer set search_path = public as $$
  with w as (select r.code, p_now - make_interval(days => r.window_days) as t from risk_rules r where r.enabled),
  ev as (select e.user_id, e.kind, e.ref, e.at from risk_events e where e.at > p_now - interval '31 days' and e.at <= p_now),
  v as (
    select n.user_id, 'no_show' c, count(*)::numeric v from v_confirmed_noshow n, w where w.code = 'no_show' and n.starts_at > w.t and n.starts_at <= p_now group by 1
    union all
    select p.user_id, 'late_leave', count(*) from game_participants p join games g on g.id = p.game_id, w
     where w.code = 'late_leave' and p.status = 'left' and coalesce(p.change_ack, '') <> 'out' and p.left_at > w.t and p.left_at <= p_now
       and p.left_at - coalesce(p.approved_at, p.decided_at, p.created_at) > interval '10 minutes' and g.starts_at - p.left_at <= interval '24 hours' group by 1
    union all
    select g.host_id, 'host_late_cancel', count(*) from games g, w
     where w.code = 'host_late_cancel' and g.status = 'cancelled' and g.cancelled_at > w.t and g.cancelled_at <= p_now and g.starts_at - g.cancelled_at <= interval '24 hours'
       and exists (select 1 from game_participants x where x.game_id = g.id and x.role = 'player' and x.approved_at < g.cancelled_at) group by 1
    union all
    select r.target_id::uuid, 'reported', count(distinct r.reporter_id) from reports r, w
     where w.code = 'reported' and r.target_type = 'user' and r.created_at > w.t and r.created_at <= p_now group by 1
    union all
    select r.target_id::uuid, 'pact_violation', count(*) from reports r, w
     where w.code = 'pact_violation' and r.target_type = 'user' and r.reason = 'pact_violation' and r.status = 'actioned' and r.created_at > w.t and r.created_at <= p_now group by 1
    union all
    select b.blocked_id, 'blocked_by', count(distinct b.blocker_id) from blocks b, w where w.code = 'blocked_by' and b.created_at > w.t and b.created_at <= p_now group by 1
    union all
    select pp.target_id, 'less_marked', count(distinct pp.user_id) from player_prefs pp, w where w.code = 'less_marked' and pp.pref = 'less' and coalesce(pp.reason, '') not in ('level', 'style') and pp.updated_at > w.t and pp.updated_at <= p_now group by 1
    union all
    select x.from_user, 'invite_declined', max(x.n) from (select i.from_user, i.to_user, count(*) n from invites i, w
       where w.code = 'invite_declined' and i.status = 'declined' and i.responded_at > w.t and i.responded_at <= p_now group by 1, 2) x group by 1
    union all
    select p.user_id, 'declined_streak', count(*) from game_participants p, w
     where w.code = 'declined_streak' and p.role = 'player' and p.created_at > w.t and p.created_at <= p_now
       and exists (select 1 from game_participants y where y.user_id = p.user_id and y.status = 'rejected' and y.decline_reason in ('known','level','pass') and y.decided_at > w.t) group by 1
    union all
    select e.user_id, 'women_probe', count(*) from ev e, w where w.code = 'women_probe' and e.kind = 'women_probe' and e.at > w.t group by 1
    union all
    select gc.user_id, 'gender_flip', count(*) from gender_changes gc join users u on u.id = gc.user_id, w
     where w.code = 'gender_flip' and gc.from_g = 'm' and gc.to_g = 'f' and gc.created_at > w.t and gc.created_at <= p_now and gc.created_at - u.created_at <= interval '30 days' group by 1
    union all
    select m.sender_id, 'dm_burst', count(distinct m.thread_id) from messages m join threads t on t.id = m.thread_id and t.kind = 'dm' join users u on u.id = m.sender_id, w
     where w.code = 'dm_burst' and m.created_at > w.t and m.created_at <= p_now and u.created_at > p_now - interval '7 days' group by 1
    union all
    select e.user_id, 'link_spam', count(*) from ev e, w where w.code = 'link_spam' and e.kind = 'link_attempt' and e.at > w.t group by 1
    union all
    select u.id, 'same_device', count(*) from users u join users o on o.signup_device = u.signup_device, w
     where w.code = 'same_device' and u.created_at > w.t and o.created_at > w.t and o.created_at <= p_now and u.created_at <= p_now group by 1
    union all
    select u.id, 'same_ip', count(*) from users u join users o on o.signup_ip = u.signup_ip, w
     where w.code = 'same_ip' and u.created_at > w.t and o.created_at > w.t and o.created_at <= p_now and u.created_at <= p_now group by 1
    union all
    select e.user_id, 'contact_lure', count(distinct e.ref) from ev e, w where w.code = 'contact_lure' and e.kind = 'contact_lure' and e.at > w.t group by 1
    union all
    select e.user_id, 'apply_churn', count(*) from ev e, w where w.code = 'apply_churn' and e.kind = 'apply_withdraw' and e.at > w.t group by 1
    union all
    select e.user_id, 'rate_hit', count(*) from ev e, w where w.code = 'rate_hit' and e.kind = 'rate_hit' and e.at > w.t group by 1
    union all
    select e.user_id, 'buddy_ignored', count(distinct e.ref) from ev e, w where w.code = 'buddy_ignored' and e.kind = 'buddy_ignored' and e.at > w.t group by 1
  )
  select v.user_id, v.c, v.v from v join users u on u.id = v.user_id where u.status <> 'deleted'
$$;


create or replace function api_game_create(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_gate('create'); me users; g uuid; st timestamptz := (p->>'starts_at')::timestamptz; dur int := coalesce((p->>'duration_min')::int, 90);
        typ text := p->>'game_type'; lo numeric := (p->>'utr_min')::numeric; hi numeric := (p->>'utr_max')::numeric; fl int := coalesce((p->>'filled')::int, 0);
        tg text[] := coalesce(array(select jsonb_array_elements_text(p->'tags')), '{}'); jm text := coalesce(p->>'join_mode', 'approve');
begin
  select * into me from users where id = u;
  perform nbq_check_slot(st, coalesce((select city from venues where id = (p->>'venue_id')::uuid), 'melb'));   -- 球场所在城市的当地时段
  if typ is null or typ not in ('singles','doubles','rally') then perform nbq_err('invalid', 'game_type'); end if;
  if dur not in (60, 90, 120) then perform nbq_err('invalid', 'duration_min'); end if;
  if lo is null or hi is null or lo > hi or lo < 1 or hi > 16.5 then perform nbq_err('invalid', 'utr'); end if;
  if (p->>'venue_id') is null or not exists (select 1 from venues where id = (p->>'venue_id')::uuid and status = 'active') then perform nbq_err('invalid', 'venue_id'); end if;
  if fl not between 0 and 2 or (typ <> 'doubles' and fl <> 0) then perform nbq_err('invalid', 'filled'); end if;
  if char_length(coalesce(p->>'note', '')) > 60 then perform nbq_err('invalid', 'note'); end if;
  if 'women' = any(tg) and (me.gender is distinct from 'f' or me.gender_review) then perform nbq_err('women_only'); end if;
  if jm not in ('approve','instant') or (jm = 'instant' and st - now() > interval '2 hours') then perform nbq_err('invalid', 'join_mode'); end if;
  -- 频率（⑭）：进行中的球局最多 5 个；每天发 5 个
  if (select count(*) from games where host_id = u and status in ('open','full') and starts_at > now()) >= 5 then perform nbq_err('game_open_limit'); end if;
  perform nbq_rate(u::text, 'game_create');
  insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, note, created_device, visibility, filled, tags, join_mode, time_set_at)
  values (substr(md5(random()::text || clock_timestamp()::text), 1, 6), u, (p->>'venue_id')::uuid, st, dur, typ::game_type, case typ when 'doubles' then 4 else 2 end,
          lo, hi, nullif(p->>'note', ''), p->>'device', 'public', fl, tg, jm, now())
  returning id into g;
  -- 多遇到 TA 的人：TA 发了适合你的新局（水平相差 0.5 以内、女生局规则、未屏蔽、正常账号；同一人每 7 天最多 1 次）
  -- M1 总量上限（球友偏好 S2）：每人每天最多 1 条、7 天最多 3 条这类提醒；被上限挡下的也记 follow_notify（suppressed=true），不发通知
  with c as (select pp.user_id,
                    exists (select 1 from follow_notices n where n.user_id = pp.user_id and n.last_at > now() - interval '1 day')
                    or (select count(*) from follow_notices n where n.user_id = pp.user_id and n.last_at > now() - interval '7 days') >= 3 as capped
               from player_prefs pp join users x on x.id = pp.user_id
              where pp.target_id = u and pp.pref = 'more' and x.status = 'active' and x.utr between lo - 0.5 and hi + 0.5
                and (not 'women' = any(tg) or (x.gender = 'f' and not x.gender_review)) and not is_blocked(pp.user_id, u)
                and not exists (select 1 from follow_notices n where n.user_id = pp.user_id and n.target_id = u and n.last_at > now() - interval '7 days')),
       up as (insert into follow_notices(user_id, target_id, last_at) select user_id, u, now() from c where not capped
              on conflict (user_id, target_id) do update set last_at = excluded.last_at returning user_id),
       nt as (insert into notifications(user_id, kind, game_id, actor_id) select user_id, 'follow_game', g, u from up returning user_id)
  insert into server_events(event, user_id, game_id, props)
  select 'follow_notify', c.user_id, g, jsonb_build_object('host_id', u, 'suppressed', c.capped) from c;
  return g;
end $$;

-- 后台读权限（#1580 复核第 3、4 条）：少遇到的原因只有本人看得到，后台读 player_prefs 不含 reason；server_events 后台不读明细，只看 less_effect_counts 的汇总。
--   schema.sql 前面「后台看全部业务数据」的循环给每张表授整表读；这里放在最后收回，全新库、已有库、重跑 schema.sql 三处结果一致
revoke select on player_prefs from nbq_admin;
grant select (user_id, target_id, pref, game_id, updated_at, mute_dm) on player_prefs to nbq_admin;
revoke all on server_events from nbq_admin, nbq_viewer;
drop policy if exists adm_read on server_events;

-- 导出（方案 §9、§10.1 第 8 项）：我设的偏好带原因和是否静音；加上记在我名下的服务端事件
create or replace function api_export_me() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); out jsonb;
begin
  perform nbq_rate(u::text, 'export');
  select jsonb_build_object(
    'exported_at', now(),
    'about', '这是南伴球保存的你的个人信息（隐私政策第 6 条）。不含别人对你的私下评价和举报人身份；有疑问请写信给 privacy@nanbanqiu.app。',
    'profile', (select to_jsonb(x) - 'auth_id' - 'email_unsub_token' from users x where x.id = u),
    'clubs', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'since', c.created_at)), '[]') from user_clubs c join venues v on v.id = c.venue_id where c.user_id = u),
    'suburb_picks', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]') from user_suburb_picks s where s.user_id = u),
    'games_hosted', (select coalesce(jsonb_agg(jsonb_build_object('share_code', g.share_code, 'starts_at', g.starts_at, 'venue', v.name, 'type', g.game_type, 'status', g.status, 'note', g.note) order by g.starts_at), '[]')
                      from games g join venues v on v.id = g.venue_id where g.host_id = u),
    'games_joined', (select coalesce(jsonb_agg(jsonb_build_object('share_code', g.share_code, 'starts_at', g.starts_at, 'venue', v.name, 'status', p.status, 'message', p.message,
                       'applied_at', p.created_at, 'decided_at', p.decided_at, 'left_at', p.left_at, 'attendance', p.attendance) order by g.starts_at), '[]')
                      from game_participants p join games g on g.id = p.game_id join venues v on v.id = g.venue_id where p.user_id = u and p.role = 'player'),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('direction', case when i.from_user = u then 'sent' else 'received' end, 'other', o.nickname,
                       'starts_at', i.starts_at, 'status', i.status, 'note', i.note, 'created_at', i.created_at) order by i.created_at), '[]')
                 from invites i join users o on o.id = case when i.from_user = u then i.to_user else i.from_user end where u in (i.from_user, i.to_user)),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('thread', m.thread_id, 'from', case when m.sender_id = u then '我' else s.nickname end, 'body', m.body, 'at', m.created_at) order by m.created_at), '[]')
                  from messages m join users s on s.id = m.sender_id where thread_member(m.thread_id, u) and (m.sender_id = u or not m.hidden)),
    'my_preferences', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'pref', p.pref, 'reason', p.reason, 'mute_dm', p.mute_dm, 'updated_at', p.updated_at)), '[]') from player_prefs p join users o on o.id = p.target_id where p.user_id = u),
    'impressions_given', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'kinds', i.kinds, 'at', i.created_at)), '[]') from impressions i join users o on o.id = i.to_id where i.from_id = u),
    'impressions_received_count', (select count(*) from impressions i where i.to_id = u),
    'kudos_received_count', (select count(*) from kudos k where k.to_id = u),
    'noshow_against_me', (select coalesce(jsonb_agg(jsonb_build_object('game', g.share_code, 'starts_at', g.starts_at)), '[]') from v_confirmed_noshow n join games g on g.id = n.game_id where n.user_id = u),
    'appeals', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id'), '[]') from noshow_appeals a where a.user_id = u),
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('target_type', r.target_type, 'reason', r.reason, 'note', r.note, 'status', r.status, 'at', r.created_at)), '[]') from reports r where r.reporter_id = u),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'at', b.created_at)), '[]') from blocks b join users o on o.id = b.blocked_id where b.blocker_id = u),
    -- 球拍 / UTR / 球友（#71，11-10）：自己填的 UTR 主页编号和确认时间已在 profile 里（users 整行）；这里补改动历史、球拍、球友关系和申请
    --   球友申请：我发出的被「忽略」时导出里不显示被忽略（和界面一致，发起人永远不知道）：24 小时内算「等待中」，过期算「已失效」
    'utr_history', (select coalesce(jsonb_agg(jsonb_build_object('at', c.at, 'old_utr', c.old_utr, 'new_utr', c.new_utr, 'old_estimated', c.old_est, 'new_estimated', c.new_est) order by c.at), '[]') from utr_changes c where c.user_id = u),
    'rackets', (select coalesce(jsonb_agg(jsonb_build_object('slot', r.slot, 'brand', r.brand, 'series', r.series, 'added_at', r.created_at, 'updated_at', r.updated_at, 'brand_id', r.brand_id, 'series_id', r.series_id, 'other_text', r.other_text, 'other_brand_text', r.other_brand_text, 'nickname', r.nickname) order by r.slot), '[]') from user_rackets r where r.user_id = u),
    'catalogue_submissions', (select coalesce(jsonb_agg(jsonb_build_object('text', t.text, 'created_at', t.created_at) order by t.created_at), '[]') from catalogue_submissions t where t.user_id = u),
    'buddies', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'since', b.created_at) order by b.created_at), '[]') from buddies b join users o on o.id = case when b.user_a = u then b.user_b else b.user_a end where u in (b.user_a, b.user_b)),
    'buddy_requests', (select coalesce(jsonb_agg(jsonb_build_object('direction', case when r.from_user = u then 'sent' else 'received' end, 'player', o.nickname, 'source', r.source, 'created_at', r.created_at,
                         'status', case when r.from_user = u and r.status = 'ignored' then (case when r.expires_at > now() then 'pending' else 'expired' end) else r.status end,
                         'responded_at', case when r.from_user = u and r.status = 'ignored' then null else r.responded_at end) order by r.created_at), '[]')
                  from buddy_requests r join users o on o.id = case when r.from_user = u then r.to_user else r.from_user end where u in (r.from_user, r.to_user)),
    -- 场边（第七批 S2c，表在 ㉕）：自己的发布（含后台隐藏的、过了 24 小时在相册里的；删了的不含）、回复、点过的网球、不感兴趣、发起的话题、浏览数
    --   不含：后台隐藏原因、照片识别标签和审核结果（和前台一样拿不到）；别人给我的网球只有数量（在发布里）
    'sideline', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'publish_at', p.publish_at, 'city', p.city, 'body', p.body,
                   'topic', t.title, 'floor', p.floor, 'venue', v.name, 'tone', p.tone, 'replies_open', p.replies_open,
                   'photos', (select coalesce(jsonb_agg(ph.storage_key order by ph.idx), '[]') from sb_photos ph where ph.post_id = p.id),
                   'balls', p.balls, 'replies', p.replies, 'views', p.views, 'shares', p.shares) order by p.created_at), '[]')
                from sb_posts p left join sb_topics t on t.id = p.topic_id left join venues v on v.id = p.venue_id where p.user_id = u and p.deleted_at is null and p.scene is null),
      'replies', (select coalesce(jsonb_agg(jsonb_build_object('post', r.post_id, 'to', o.nickname, 'body', r.body, 'at', r.created_at) order by r.created_at), '[]')
                  from sb_replies r left join users o on o.id = r.to_user where r.user_id = u and r.deleted_at is null),
      'balls_given', (select coalesce(jsonb_agg(jsonb_build_object('post', b.post_id, 'at', b.created_at) order by b.created_at), '[]') from sb_balls b where b.user_id = u),
      'not_interested', (select coalesce(jsonb_agg(jsonb_build_object('post', h.post_id, 'reason', h.reason, 'at', h.created_at) order by h.created_at), '[]') from sb_hides h where h.user_id = u),
      'topics_started', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'at', t.created_at) order by t.created_at), '[]') from sb_topics t where t.created_by = u),
      'viewed_count', (select count(*) from sb_views w where w.viewer = u::text)),
    -- 一月看球（#1006 #21，方案 §4.5）：我的帖子（含球员 / 场次标签）、关注、我要去、投票；回复、网球仍在上面的 sideline 里
    'watch', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'publish_at', p.publish_at, 'text', p.body, 'event', w.event_id, 'player', w.player_key, 'session', w.session_key,
                   'balls', p.balls, 'replies', p.replies, 'views', p.views, 'shares', p.shares) order by p.created_at), '[]')
                from sb_posts p join watch_post w on w.post_id = p.id where p.user_id = u and p.deleted_at is null),
      'follows', (select coalesce(jsonb_agg(jsonb_build_object('event', f.event_id, 'player', f.player_key, 'at', f.created_at) order by f.created_at), '[]') from watch_follow f where f.user_id = u),
      'attends', (select coalesce(jsonb_agg(jsonb_build_object('event', a.event_id, 'session', a.session_key, 'at', a.created_at) order by a.created_at), '[]') from watch_attend a where a.user_id = u),
      'votes', (select coalesce(jsonb_agg(jsonb_build_object('event', v.event_id, 'poll', v.poll_id, 'choice', v.choice, 'at', v.updated_at) order by v.updated_at), '[]') from watch_vote v where v.user_id = u)),
    'account_status_history', (select coalesce(jsonb_agg(jsonb_build_object('from', l.from_status, 'to', l.to_status, 'reason', l.reason, 'at', l.created_at) order by l.created_at), '[]') from user_status_log l where l.user_id = u),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'at', n.created_at, 'read_at', n.read_at) order by n.created_at), '[]') from notifications n where n.user_id = u),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('platform', d.platform, 'push_on', d.push_endpoint is not null, 'last_active_at', d.last_active_at, 'created_at', d.created_at)), '[]') from user_devices d where d.user_id = u),
    'emails_sent', (select coalesce(jsonb_agg(jsonb_build_object('subject', e.subject, 'status', e.status, 'sent_at', e.sent_at)), '[]') from email_outbox e where e.user_id = u),
    'growth', nbq_growth_export(u),   -- 我的网球手帐（#992）
    'usage_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'screen', e.screen, 'at', e.occurred_at) order by e.occurred_at), '[]') from events e where e.user_id = u),
    -- 服务端事件（球友偏好 S2）：只有记在我名下的；不带别人的 id（follow_notify 的 host_id 去掉）
    'server_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'props', e.props - 'host_id', 'at', e.occurred_at) order by e.occurred_at), '[]') from server_events e where e.user_id = u)
  ) into out;
  return out;
end $$;

-- 注销 30 天后匿名化：加 server_events 两行（其余照抄 20261218_watch_privacy 的版本）
create or replace function job_anonymize_deleted(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); n int;
begin
  update users set phone_e164 = 'deleted:' || id, nickname = '已注销', last_initial = null, wechat_id = null, email = null, auth_id = null,
         avatar_kind = 'letter', avatar_animal = null, card_theme = 'court', gender = null, gender_review = false,
         signup_device = null, signup_ip = null, email_unsub_token = null, anonymized_at = p_now
   where status = 'deleted' and anonymized_at is null and status_since <= p_now - interval '30 days';
  get diagnostics n = row_count;
  delete from identity_links l using users u where u.id = l.user_id and u.anonymized_at = p_now;
  delete from user_devices d using users u where u.id = d.user_id and u.anonymized_at = p_now;
  delete from push_subscriptions s using users u where u.id = s.user_id and u.anonymized_at = p_now;
  delete from player_prefs p using users u where u.id = p.user_id and u.anonymized_at = p_now;
  delete from server_events e using users u where u.id = e.user_id and u.anonymized_at = p_now;   -- 球友偏好 S2：本人名下的服务端事件删掉，别人事件里指向本人的 host_id 清掉
  update server_events e set props = e.props - 'host_id' from users u where u.anonymized_at = p_now and e.event = 'follow_notify' and e.props->>'host_id' = u.id::text;
  delete from gender_changes g using users u where u.id = g.user_id and u.anonymized_at = p_now;
  delete from user_rackets r using users u where u.id = r.user_id and u.anonymized_at = p_now;
  delete from catalogue_submissions t using users u where u.id = t.user_id and u.anonymized_at = p_now;   -- 我的球拍（#60 A2）：注销即删，不保留
  delete from buddies b using users u where u.anonymized_at = p_now and u.id in (b.user_a, b.user_b);   -- 球友（#110）：注销即删，对方那边也随之消失
  delete from watch_follow w using users u where u.id = w.user_id and u.anonymized_at = p_now;   -- 一月看球（#21）：关注、我要去、投票随注销删除（帖子 / 回复随场边现有匿名化）
  delete from watch_attend w using users u where u.id = w.user_id and u.anonymized_at = p_now;
  delete from watch_vote w using users u where u.id = w.user_id and u.anonymized_at = p_now;
  perform nbq_growth_wipe(p_now);   -- 我的网球手帐（#992）：记录、笔记、体会
  delete from buddy_requests r using users u where u.anonymized_at = p_now and u.id in (r.from_user, r.to_user);
  update email_outbox e set to_email = 'deleted', status = case when e.status = 'queued' then 'skipped' else e.status end,
         skip_reason = case when e.status = 'queued' then 'email_bad' else e.skip_reason end
    from users u where u.id = e.user_id and u.anonymized_at = p_now;
  return nbq_job_log('anonymize_deleted', n, t0);
end $$;


insert into schema_migrations(version) values ('20261226_pref_v2') on conflict do nothing;
