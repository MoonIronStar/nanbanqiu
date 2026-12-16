-- 一月看球 #25（#1006，ADR 0028，第三批）：搭子组聊天 + 通知。可重复运行；旧的 dm / game 行为不变（函数整段重写只为加 watch 分支）。
--   · 读：watch 线程 = 在组成员（left_at 空、没被移出）且 off_ao / off_ao_meet 没开。帖子被删 / 隐藏、约看取消后历史仍可读（只读）
--   · 发：另要求帖子可见、没取消、场次结束不超过 48 小时，否则 chat_closed
--   · 加入：第一次加入时建线程（一帖一线程，锁着父行所以不会建两条）→ 招呼写成组消息 → 通知发起人 watch_join（同人同帖未读只留一条）
--   · 取消 / 帖子被删或隐藏：在组里发一条「这个约看取消了」（走聊天推送，不新增通知种类）
--   · 发起约看（建帖时入组）不在本迁移：api_watch_post 仍拒绝 meet
-- 回退：开 off_ao_meet 即全部读不到、发不了；函数可换回 20261104_chat_notify / 20261218_watch_join 的版本，触发器可 drop。
create or replace function thread_member(p_thread uuid, p_uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from threads t where t.id = p_thread and (
    (t.kind = 'dm' and p_uid in (t.user_a, t.user_b)) or (t.kind = 'game' and (game_member(t.game_id, p_uid) or game_host(t.game_id, p_uid)))
    or (t.kind = 'watch' and not exists (select 1 from app_switches where key in ('off_ao', 'off_ao_meet') and is_on)
        and exists (select 1 from watch_post w join watch_member m on m.post_id = w.post_id
                     where w.thread_id = t.id and m.user_id = p_uid and m.left_at is null and not m.removed))))
$$;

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
    if exists (select 1 from player_prefs where user_id = r.uid and target_id = p_sender and pref = 'less')
       and not exists (select 1 from games g
                         join game_participants a on a.game_id = g.id and a.user_id = p_sender and a.status = 'approved'
                         join game_participants b on b.game_id = g.id and b.user_id = r.uid and b.status = 'approved'
                        where now() between g.starts_at - interval '24 hours' and g.starts_at + make_interval(mins => g.duration_min) + interval '2 hours') then
      continue;
    end if;
    continue when exists (select 1 from notifications where user_id = r.uid and kind = 'chat' and thread_id = p_thread and read_at is null and created_at > now() - interval '5 minutes');
    insert into notifications(user_id, kind, actor_id, thread_id) values (r.uid, 'chat', p_sender, p_thread);
  end loop;
end $$;

create or replace function api_message_send(p_thread uuid, p_body text) returns bigint language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); th threads; other uuid; m bigint;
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
  if other is not null and is_blocked(u, other) then perform nbq_err('blocked'); end if;
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(p_body) > 200 then perform nbq_err('invalid', 'body'); end if;
  if p_body ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  -- 频率（⑭）：注册 7 天内，主动和没一起打过球的人开始聊天每天 3 位；每分钟 10 条
  if other is not null and not exists (select 1 from messages where thread_id = p_thread)
     and (select created_at from users where id = u) > now() - interval '7 days' and not nbq_played_together(u, other) then
    perform nbq_rate(u::text, 'dm_new', other::text);
  end if;
  perform nbq_rate(u::text, 'message');
  insert into messages(thread_id, sender_id, body) values (p_thread, u, p_body) returning id into m;
  insert into thread_reads(thread_id, user_id, last_read_at) values (p_thread, u, now())
  on conflict (thread_id, user_id) do update set last_read_at = now();
  perform nbq_chat_notify(p_thread, u);   -- 推送给对方 / 同局队友 / 同组搭子
  return m;
end $$;

-- 组里发一条系统话（以发起人名义）：取消 / 帖子下架时用；没人加入过就没有线程，什么都不做
create or replace function watch_meet_notice(p_post uuid) returns void language plpgsql security definer set search_path = public as $$
declare t uuid; h uuid;
begin
  select w.thread_id, p.user_id into t, h from watch_post w join sb_posts p on p.id = w.post_id where w.post_id = p_post and w.meet_at is not null;
  if t is null or exists (select 1 from messages where thread_id = t and sender_id = h and body = '这个约看取消了') then return; end if;
  insert into messages(thread_id, sender_id, body) values (t, h, '这个约看取消了');
  perform nbq_chat_notify(t, h);
end $$;
revoke execute on function watch_meet_notice(uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

create or replace function watch_meet_hidden() returns trigger language plpgsql security definer set search_path = public as $$
begin perform watch_meet_notice(new.id); return null; end $$;
drop trigger if exists trg_watch_meet_hidden on sb_posts;
create trigger trg_watch_meet_hidden after update of status, deleted_at on sb_posts for each row
  when (new.scene = 'ao27' and old.status = 'visible' and old.deleted_at is null and (new.status <> 'visible' or new.deleted_at is not null))
  execute function watch_meet_hidden();
revoke execute on function watch_meet_hidden() from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

create or replace function api_watch_join(p_post uuid, p_hello text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text; w watch_post; m watch_member; n int; h uuid; t uuid;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_meet_gate();
  if p_post is null or char_length(coalesce(p_hello, '')) > 60 then perform nbq_err('invalid'); end if;
  if p_hello ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  if p_hello ~ '(转票|出票|加价|收票|转让.{0,3}票|票.{0,3}转让)' then perform nbq_err('watch_ticket_trade'); end if;
  w := watch_meet_lock(p_post, u);
  select * into m from watch_member where post_id = p_post and user_id = u;
  if found and m.left_at is null then return jsonb_build_object('post', p_post, 'joined', true, 'members', (select count(*) from watch_member where post_id = p_post and left_at is null)); end if;
  if found and m.removed then perform nbq_err('watch_cannot_join'); end if;
  if w.cancelled_at is not null or watch_session_over(w.session_key) then perform nbq_err('watch_meet_closed'); end if;
  if exists (select 1 from watch_member x where x.post_id = p_post and x.left_at is null and is_blocked(u, x.user_id)) then perform nbq_err('watch_cannot_join'); end if;
  perform nbq_rate(u::text, 'watch_join');
  select count(*) into n from watch_member where post_id = p_post and left_at is null;
  if n >= least(coalesce(w.capacity, 30), 30) then perform nbq_err('watch_meet_full'); end if;
  insert into watch_member(post_id, user_id) values (p_post, u) on conflict (post_id, user_id) do update set left_at = null, joined_at = now();
  insert into watch_attend(user_id, event_id, session_key) values (u, w.event_id, w.session_key) on conflict do nothing;
  t := w.thread_id;
  if t is null then insert into threads(kind) values ('watch') returning id into t; update watch_post set thread_id = t where post_id = p_post; end if;
  if btrim(coalesce(p_hello, '')) <> '' then insert into messages(thread_id, sender_id, body) values (t, u, btrim(p_hello)); end if;
  select user_id into h from sb_posts where id = p_post;
  insert into notifications(user_id, kind, actor_id, sb_post_id)
    select h, 'watch_join', u, p_post where h <> u and not exists (select 1 from notifications where user_id = h and kind = 'watch_join' and actor_id = u and sb_post_id = p_post and read_at is null);
  return jsonb_build_object('post', p_post, 'joined', true, 'members', n + 1);
end $$;

create or replace function api_watch_cancel(p_post uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); st text; w watch_post;
begin
  st := can_act(u, 'create'); if st is not null then perform nbq_err('account_' || st); end if;
  perform watch_meet_gate();
  if p_post is null then perform nbq_err('invalid'); end if;
  w := watch_meet_lock(p_post, u);
  if not exists (select 1 from sb_posts where id = p_post and user_id = u) then perform nbq_err('not_host'); end if;
  update watch_post set cancelled_at = now() where post_id = p_post and cancelled_at is null;
  if found then perform watch_meet_notice(p_post); end if;
  return jsonb_build_object('post', p_post, 'cancelled', true);
end $$;
insert into schema_migrations(version) values ('20261219_watch_chat') on conflict do nothing;
