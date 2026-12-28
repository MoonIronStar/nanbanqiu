-- 不再碰面 N1b（方案 docs/design/球友偏好方案.md §15.4–15.5，ADR 0031 补充 1）：约、私信、加球友对「被设的人」不再报 blocked。可重复执行。
--   · 我设的：照常报 blocked（我自己知道，前台显示「你已设不再碰面」）；对方设的：落到普通状态——
--     约 → invite_closed（同「对方关闭邀约」），接受旧邀约 → invite_ended，打开私信照常，发的消息照常写入但只自己看得到（messages.hidden，与后台隐藏同一列）、不提醒对方，
--     加球友 → 返回「已发出」，记成已忽略、不提醒、不会互扫成球友。
--   · 两人之间设之前没回的邀约不动，到期照常过期（提前结束反而看得出来）；我这边的列表由前台 N2 隐藏。
--   · 只替换函数、加一个只读函数，不改表、不改数据。群聊里的折叠随前台 N2 做。

create or replace function nbq_i_blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where blocker_id = a and blocked_id = b)
$$;
revoke execute on function nbq_i_blocked(uuid, uuid) from public;
grant execute on function nbq_i_blocked(uuid, uuid) to nbq_service, nbq_admin;

create or replace function api_invite(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid := (p->>'to_user')::uuid; u uuid; tu users; played boolean; v_id uuid; ic text;
        st timestamptz := (p->>'starts_at')::timestamptz; en timestamptz := (p->>'ends_at')::timestamptz;
begin
  u := nbq_gate('invite', t);
  if t = u then perform nbq_err('invite_self'); end if;
  select * into tu from users where id = t;
  if not found or tu.status in ('banned','deleted') then perform nbq_err('not_found'); end if;
  if nbq_i_blocked(u, t) then perform nbq_err('blocked'); end if;   -- 我设的不再碰面：我知道，照实说（前台显示「你已设不再碰面」）
  played := nbq_played_together(u, t);
  if tu.invite_from = 'none' or is_blocked(u, t) then perform nbq_err('invite_closed'); end if;   -- 对方设的：与「对方关闭邀约」相同（方案 §15.4）
  if tu.invite_from = 'played' and not played then perform nbq_err('invite_played_only'); end if;
  if exists (select 1 from player_prefs where user_id = t and target_id = u and pref = 'less') then perform nbq_err('invite_closed', 'less'); end if;
  if not played and (select count(distinct i.to_user) from invites i where i.from_user = u and i.created_at > now() - interval '24 hours'
                       and i.to_user <> t and not nbq_played_together(u, i.to_user)) >= 2 then perform nbq_err('invite_new_limit'); end if;
  if (select count(*) from invites where from_user = u and created_at > now() - interval '24 hours') >= 3 then perform nbq_err('invite_daily_limit'); end if;
  if (select count(*) from invites where from_user = u and to_user = t and status = 'declined' and created_at > now() - interval '30 days') >= 2 then perform nbq_err('invite_declined_twice'); end if;
  if exists (select 1 from invites where from_user = u and to_user = t and status in ('pending','counter')) then perform nbq_err('invite_pending'); end if;
  ic := coalesce((select city from venues where id = (p->>'venue_id')::uuid), (select home_city from users where id = u), 'melb');
  perform nbq_check_invite_time(st, en, ic);
  if coalesce(p->>'game_type', 'singles') not in ('singles','rally') then perform nbq_err('invalid', 'game_type'); end if;
  if (p->>'venue_id') is null and coalesce(p->>'venue_name', '') = '' then perform nbq_err('invalid', 'venue'); end if;
  if char_length(coalesce(p->>'venue_name', '')) > 40 or char_length(coalesce(p->>'note', '')) > 30 then perform nbq_err('invalid', 'length'); end if;
  insert into invites(from_user, to_user, starts_at, ends_at, venue_id, venue_name, game_type, note, expires_at, city)
  values (u, t, st, en, (p->>'venue_id')::uuid, nullif(p->>'venue_name', ''), coalesce(p->>'game_type', 'singles'), nullif(p->>'note', ''), now() + interval '48 hours', ic)
  returning invites.id into v_id;
  perform nbq_notify(t, 'invite', null, u, v_id);
  return v_id;
end $$;

create or replace function api_invite_accept(p_id uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); i invites; other uuid; st timestamptz; en timestamptz; v uuid; vn text; g uuid;
begin
  select * into i from invites where id = p_id for update;
  if not found or u not in (i.from_user, i.to_user) then perform nbq_err('not_found'); end if;
  if i.status not in ('pending','counter') then perform nbq_err('invite_ended'); end if;
  if (i.status = 'pending' and u <> i.to_user) or (i.status = 'counter' and u <> i.from_user) then perform nbq_err('forbidden'); end if;
  st := case when i.status = 'counter' then i.counter_starts_at else i.starts_at end;
  en := case when i.status = 'counter' then i.counter_ends_at else i.ends_at end;
  v := case when i.status = 'counter' then i.counter_venue_id else i.venue_id end;
  vn := case when i.status = 'counter' then i.counter_venue_name else i.venue_name end;
  if i.expires_at < now() or st <= now() then perform nbq_err('invite_ended', 'expired'); end if;
  other := case when u = i.from_user then i.to_user else i.from_user end;
  perform nbq_gate('accept', other);
  if nbq_i_blocked(u, other) then perform nbq_err('blocked'); end if;
  if is_blocked(u, other) then perform nbq_err('invite_ended'); end if;   -- 对方设的：与邀约已结束相同
  insert into games(share_code, host_id, venue_id, venue_name, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, join_mode, time_set_at, city)
  values (substr(md5(random()::text || clock_timestamp()::text), 1, 6), i.from_user, v, vn, st, (extract(epoch from en - st) / 60)::int,
          i.game_type::game_type, 2, 1, 16.5, 'private', 'approve', now(), i.city)
  returning id into g;
  insert into game_participants(game_id, user_id, role, status, via, approved_at, decided_at) values (g, i.to_user, 'player', 'approved', 'invite', now(), now());
  update invites set status = 'accepted', game_id = g, responded_at = now() where id = p_id and status = i.status;
  if not found then perform nbq_err('state_changed'); end if;
  perform nbq_notify(other, 'invite_accepted', g, u, p_id);
  return g;
end $$;

create or replace function api_thread_dm(p_user uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); a uuid; b uuid; t uuid;
begin
  if p_user = u or not exists (select 1 from users where id = p_user and status not in ('banned','deleted')) then perform nbq_err('not_found'); end if;
  if nbq_i_blocked(u, p_user) then perform nbq_err('blocked'); end if;   -- 对方设的不拦：照常打开会话，发的消息对方收不到（见 api_message_send）
  a := least(u, p_user); b := greatest(u, p_user);
  select id into t from threads where kind = 'dm' and user_a = a and user_b = b;
  if t is null then insert into threads(kind, user_a, user_b) values ('dm', a, b) returning id into t; end if;
  return t;
end $$;

create or replace function api_message_send(p_thread uuid, p_body text) returns bigint language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); th threads; other uuid; m bigint; silent boolean := false;
begin
  select * into th from threads where id = p_thread;
  if found and th.kind = 'watch' then perform watch_meet_gate(); end if;
  if th.id is null or not thread_member(p_thread, u) then perform nbq_err('forbidden'); end if;
  other := case when th.kind = 'dm' then case when th.user_a = u then th.user_b else th.user_a end end;
  -- 球局群聊在开打 48 小时后关闭（只读）；约看组同理，另外取消或帖子不可见也关
  if th.kind = 'game' and (select starts_at from games where id = th.game_id) < now() - interval '48 hours' then perform nbq_err('chat_closed'); end if;
  if th.kind = 'watch' and exists (select 1 from watch_post w where w.thread_id = p_thread and (w.cancelled_at is not null or not sb_post_public(w.post_id, null)
       or watch_session_over(w.session_key, now() - interval '48 hours'))) then perform nbq_err('chat_closed'); end if;
  perform nbq_gate('chat', other);
  if other is not null and nbq_i_blocked(u, other) then perform nbq_err('blocked'); end if;
  silent := other is not null and is_blocked(u, other);   -- 对方设了不再碰面：照常写入、发送人自己看得到，对方看不到、不提醒（hidden 行只给发送人看）
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(p_body) > 200 then perform nbq_err('invalid', 'body'); end if;
  if p_body ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  -- 频率（⑭）：注册 7 天内，主动和没一起打过球的人开始聊天每天 3 位；每分钟 10 条
  if other is not null and not exists (select 1 from messages where thread_id = p_thread)
     and (select created_at from users where id = u) > now() - interval '7 days' and not nbq_played_together(u, other) then
    perform nbq_rate(u::text, 'dm_new', other::text);
  end if;
  perform nbq_rate(u::text, 'message');
  insert into messages(thread_id, sender_id, body, hidden) values (p_thread, u, p_body, silent) returning id into m;
  insert into thread_reads(thread_id, user_id, last_read_at) values (p_thread, u, now())
  on conflict (thread_id, user_id) do update set last_read_at = now();
  if not silent then perform nbq_chat_notify(p_thread, u); end if;   -- 推送给对方 / 同局队友 / 同组搭子
  return m;
end $$;

create or replace function api_buddy_request(p_to uuid, p_source text default 'qr') returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_buddy_gate(); tu users; r buddy_requests; src text := coalesce(p_source, 'qr');
begin
  if src not in ('qr','link','other') then perform nbq_err('invalid', 'source'); end if;
  if p_to = u then perform nbq_err('buddy_self'); end if;
  select * into tu from users where id = p_to;
  if not found or tu.status in ('banned','deleted') then perform nbq_err('not_found'); end if;
  if nbq_i_blocked(u, p_to) then perform nbq_err('blocked'); end if;
  if is_blocked(u, p_to) then   -- 对方设了不再碰面：看起来和「已发出、对方没理」一样，记成已忽略、不提醒、不会互扫成球友
    if exists (select 1 from buddies where user_a = least(u, p_to) and user_b = greatest(u, p_to)) then return jsonb_build_object('status', 'buddies'); end if;
    select * into r from buddy_requests where from_user = u and to_user = p_to and status in ('pending','ignored') and expires_at > now() order by created_at desc limit 1;
    if found then return jsonb_build_object('status', 'pending', 'id', r.id); end if;
    if (select count(*) from buddy_requests where from_user = u and created_at > now() - interval '24 hours') >= 10 then perform nbq_err('buddy_limit'); end if;
    insert into buddy_requests (from_user, to_user, source, status, responded_at) values (u, p_to, src, 'ignored', now()) returning * into r;
    return jsonb_build_object('status', 'pending', 'id', r.id);
  end if;
  perform 1 from users where id = least(u, p_to) for update; perform 1 from users where id = greatest(u, p_to) for update;   -- 同一对人并发扫码时排队（固定顺序上锁，不死锁）
  if exists (select 1 from buddies where user_a = least(u, p_to) and user_b = greatest(u, p_to)) then return jsonb_build_object('status', 'buddies'); end if;
  update buddy_requests set status = 'expired' where status = 'pending' and expires_at <= now() and from_user in (u, p_to) and to_user in (u, p_to);
  -- 对方已经扫过我、还在等我确认 → 互相扫了，直接成为球友
  select * into r from buddy_requests where from_user = p_to and to_user = u and status = 'pending' for update;
  if found then
    update buddy_requests set status = 'accepted', accepted_via = 'mutual', responded_at = now() where id = r.id;
    perform nbq_buddy_link(u, p_to); perform nbq_notify(p_to, 'buddy_accepted', null, u);
    return jsonb_build_object('status', 'buddies');
  end if;
  -- 24 小时内重复扫（包括已被忽略的）：返回原来那条，不重复提醒、不让发起人看出被忽略
  select * into r from buddy_requests where from_user = u and to_user = p_to and status in ('pending','ignored') and expires_at > now() order by created_at desc limit 1;
  if found then return jsonb_build_object('status', 'pending', 'id', r.id); end if;
  if (select count(*) from buddy_requests where from_user = u and to_user = p_to and status = 'ignored' and responded_at > now() - interval '30 days') >= 2
     or (select count(*) from buddy_requests where from_user = u and created_at > now() - interval '24 hours') >= 10 then perform nbq_err('buddy_limit'); end if;
  insert into buddy_requests (from_user, to_user, source) values (u, p_to, src) returning * into r;
  perform nbq_notify(p_to, 'buddy_request', null, u);
  return jsonb_build_object('status', 'pending', 'id', r.id);
end $$;

insert into schema_migrations(version) values ('20270117_no_meet_dm') on conflict do nothing;
