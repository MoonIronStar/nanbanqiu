-- 球友之间可以互相约球，不能私信（#110 PR-A2，SMG562 2026-11-10 拍板）。可重复执行；只加一个内部函数、替换 api_invite，不改表、不改数据。
--   · 约球时「一起打过」= 一起打过，或当面扫码加过球友（buddies）：对方设「一起打过的」也能约，也不占「每天 2 位新球友」。
--   · 照旧拦（顺序不变）：不再碰面（双向）、暂不接受邀约、少遇到、每天 3 个、婉拒 2 次、受限账号（can_act 只认真的一起打过）。
--   · 私信（api_thread_dm / api_message_send）和 nbq_played_together 不动。

create or replace function nbq_invite_known(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select nbq_played_together(a, b) or exists (select 1 from buddies where user_a = least(a, b) and user_b = greatest(a, b))
$$;
revoke execute on function nbq_invite_known(uuid, uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant execute on function nbq_invite_known(uuid, uuid) to nbq_service;

create or replace function api_invite(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid := (p->>'to_user')::uuid; u uuid; tu users; played boolean; v_id uuid; ic text;
        st timestamptz := (p->>'starts_at')::timestamptz; en timestamptz := (p->>'ends_at')::timestamptz;
begin
  u := nbq_gate('invite', t);
  if t = u then perform nbq_err('invite_self'); end if;
  select * into tu from users where id = t;
  if not found or tu.status in ('banned','deleted') then perform nbq_err('not_found'); end if;
  if nbq_i_blocked(u, t) then perform nbq_err('blocked'); end if;   -- 我设的不再碰面：我知道，照实说（前台显示「你已设不再碰面」）
  played := nbq_invite_known(u, t);   -- 一起打过，或当面扫码加过球友
  if tu.invite_from = 'none' or is_blocked(u, t) then perform nbq_err('invite_closed'); end if;   -- 对方设的：与「对方关闭邀约」相同（方案 §15.4）
  if tu.invite_from = 'played' and not played then perform nbq_err('invite_played_only'); end if;
  if exists (select 1 from player_prefs where user_id = t and target_id = u and pref = 'less') then perform nbq_err('invite_closed', 'less'); end if;
  if not played and (select count(distinct i.to_user) from invites i where i.from_user = u and i.created_at > now() - interval '24 hours'
                       and i.to_user <> t and not nbq_invite_known(u, i.to_user)) >= 2 then perform nbq_err('invite_new_limit'); end if;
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

insert into schema_migrations(version) values ('20270306_buddies_invite') on conflict do nothing;
