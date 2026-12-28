-- 不再碰面 N1b 修订（复核：被设的人还能看出来的三处）。20270117 测试库已跑、原文不改，另起本版本；只替换函数，不改表、不改数据，可重复执行。
--   · 加球友：被设的人发出的申请照常显示在「我发出的」里到过期，球友列表也不少人（只在设的人那边隐藏）；被设路径也有「30 天被忽略 2 次」上限。
--     收到的申请仍双向隐藏（否则被设的人能确认设的人以前发来的申请，变成球友）。
--   · 约：设之前的旧邀约，被设的人回改时间 → invite_ended（与接受一致），婉拒照常成功但不提醒设的人。

create or replace function api_buddies() returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select nbq_me() as u),
  b as (select case when x.user_a = me.u then x.user_b else x.user_a end as o, x.created_at from buddies x, me where me.u in (x.user_a, x.user_b))
  select jsonb_build_object(
    'buddies', coalesce((select jsonb_agg(jsonb_build_object('user_id', b.o, 'since', b.created_at) order by b.created_at desc)
                 from b join users ou on ou.id = b.o, me where ou.status not in ('banned','deleted') and not nbq_i_blocked(me.u, b.o)), '[]'),   -- 不再碰面：只在我设的人那边隐藏，被设的人的球友列表不少人
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'from_user', r.from_user, 'created_at', r.created_at, 'expires_at', r.expires_at) order by r.created_at desc)
                 from buddy_requests r join users ou on ou.id = r.from_user, me where r.to_user = me.u and r.status = 'pending' and r.expires_at > now()
                   and ou.status not in ('banned','deleted') and not is_blocked(me.u, r.from_user)), '[]'),
    'outgoing', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'to_user', r.to_user, 'created_at', r.created_at, 'expires_at', r.expires_at) order by r.created_at desc)
                 from buddy_requests r join users ou on ou.id = r.to_user, me where r.from_user = me.u and r.status in ('pending','ignored') and r.expires_at > now()
                   and ou.status not in ('banned','deleted') and not nbq_i_blocked(me.u, r.to_user)), '[]'))   -- 被设的人发出的照常显示到过期，和普通被忽略一样
  from me
$$;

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
    if (select count(*) from buddy_requests where from_user = u and to_user = p_to and status = 'ignored' and responded_at > now() - interval '30 days') >= 2
       or (select count(*) from buddy_requests where from_user = u and created_at > now() - interval '24 hours') >= 10 then perform nbq_err('buddy_limit'); end if;   -- 与普通路径同样的上限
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

create or replace function api_invite_counter(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); i invites; st timestamptz := (p->>'starts_at')::timestamptz; en timestamptz := (p->>'ends_at')::timestamptz;
        v uuid := (p->>'venue_id')::uuid; vn text := nullif(p->>'venue_name', '');
begin
  select * into i from invites where id = p_id for update;
  if not found or u not in (i.from_user, i.to_user) then perform nbq_err('not_found'); end if;
  if u <> i.to_user then perform nbq_err('forbidden'); end if;
  if i.status = 'counter' or (i.status = 'pending' and i.countered_at is not null) then perform nbq_err('counter_once'); end if;
  if i.status <> 'pending' or i.expires_at < now() or i.starts_at <= now() then perform nbq_err('invite_ended'); end if;
  if nbq_i_blocked(u, i.from_user) then perform nbq_err('blocked'); end if;
  if is_blocked(u, i.from_user) then perform nbq_err('invite_ended'); end if;   -- 不再碰面：对方设的 → 与接受时一样按已结束，不提醒对方
  perform nbq_gate('counter', i.from_user);
  if v is not null and (select city from venues where id = v) is distinct from i.city then perform nbq_err('invalid', 'venue_city'); end if;   -- 换时间不能换到别的城市
  perform nbq_check_invite_time(st, en, i.city);
  if v is null and vn is null then v := i.venue_id; vn := i.venue_name; end if;
  if st = i.starts_at and en = i.ends_at and v is not distinct from i.venue_id and vn is not distinct from i.venue_name then perform nbq_err('counter_same'); end if;
  update invites set status = 'counter', counter_starts_at = st, counter_ends_at = en, counter_venue_id = v, counter_venue_name = vn,
         countered_at = now(), expires_at = now() + interval '48 hours' where id = p_id and status = 'pending';
  perform nbq_notify(i.from_user, 'invite_counter', null, u, p_id);
end $$;

create or replace function api_invite_decline(p_id uuid, p_reason text default null, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); i invites; other uuid;
begin
  select * into i from invites where id = p_id for update;
  if not found or u not in (i.from_user, i.to_user) then perform nbq_err('not_found'); end if;
  if i.status not in ('pending','counter') then perform nbq_err('invite_ended'); end if;
  if (i.status = 'pending' and u <> i.to_user) or (i.status = 'counter' and u <> i.from_user) then perform nbq_err('forbidden'); end if;
  if p_reason is not null and p_reason not in ('week','rest','pass') then perform nbq_err('invalid', 'reason'); end if;
  if char_length(coalesce(p_note, '')) > 30 then perform nbq_err('invalid', 'note'); end if;
  update invites set status = 'declined', responded_at = now(), decline_reason = p_reason, decline_note = nullif(p_note, '') where id = p_id and status = i.status;
  other := case when u = i.from_user then i.to_user else i.from_user end;
  if not nbq_i_blocked(other, u) then perform nbq_notify(other, 'invite_declined', null, u, p_id); end if;   -- 不再碰面：对方设了我 → 照常婉拒成功，不提醒对方
end $$;

insert into schema_migrations(version) values ('20270118_no_meet_dm_fix') on conflict do nothing;
