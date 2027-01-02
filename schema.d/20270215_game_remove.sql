-- 本周球局单第 ① 步「移出」（Issue #2125）：发起人把已加入的球友移出某一场。只增不删，可重复运行。
--   · game_participants.removed_at：移出标记。gp_guard 凭它拦住所有「再次加入」（直接加入、申请，以及以后的清单加入）。
--   · 状态仍是 left（聊天可见范围、名额与退出同一口径）；change_ack 记 out = 这次退出不算本人临时退出。
--   · 撤回：前台藏起「移出」即可；标记和通知种类留着无害（要放某人回来：update game_participants set removed_at = null）。

alter table game_participants add column if not exists removed_at timestamptz;
alter type notif_kind add value if not exists 'removed';

create or replace function gp_guard() returns trigger language plpgsql as $$
declare g record; n int;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  if tg_op = 'UPDATE' and old.removed_at is not null and new.status in ('pending','approved') then
    raise exception 'removed_from_game' using errcode = 'P0001';
  end if;
  -- ① 状态路线：pending → approved / rejected / expired / withdrawn；approved → left；结束的申请可以重新申请（→ pending），
  --    直接加入 / 邀约成局可以从结束状态直接 → approved；其他一律拒绝（例如已撤回、已失效后发起人才点「通过」）
  if tg_op = 'UPDATE' and not (
       (old.status = 'pending'  and new.status in ('approved','rejected','expired','withdrawn'))
    or (old.status = 'approved' and new.status = 'left')
    or (old.status in ('withdrawn','left','rejected','expired') and new.status = 'pending')
    or (old.status in ('withdrawn','left','rejected','expired') and new.status = 'approved' and new.via in ('instant','invite'))) then
    raise exception 'bad_transition' using errcode = 'P0001', detail = old.status || ' → ' || new.status, hint = '状态已变，重新读取后再操作';
  end if;
  if new.status <> 'approved' then return new; end if;
  -- ② 变成 approved：先锁球局行，再在锁里数名额
  select id, capacity, coalesce(filled,0) as filled, status, starts_at into g from games where id = new.game_id for update;
  if g.status = 'cancelled' then
    if tg_op = 'UPDATE' and old.status = 'pending' then          -- 球局刚被取消：这条申请随球局结束（和取消时的处理一样）
      new.status := 'rejected'; new.decline_reason := 'pass'; new.decided_at := now(); return new;
    end if;
    raise exception 'game_closed' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and old.status = 'pending' and new.role = 'player' and now() >= application_deadline(old.created_at, g.starts_at) then
    raise exception 'application_expired' using errcode = 'P0001';
  end if;
  select count(*) into n from game_participants where game_id = new.game_id and status = 'approved' and user_id <> new.user_id;
  if n + g.filled + 1 > g.capacity then
    if tg_op = 'UPDATE' and old.status = 'pending' then          -- 发起人点通过时已经被别人占满：按「满员自动结束」处理
      new.status := 'rejected'; new.decline_reason := 'full_auto'; new.decided_at := now();
      insert into notifications(user_id, kind, game_id) values (new.user_id, 'full', new.game_id);
      return new;
    end if;
    raise exception 'game_full' using errcode = 'P0001';        -- 直接加入 / 邀约成局：整笔失败，前台提示「刚刚满了」
  end if;
  return new;
end $$;

create or replace function api_game_remove(p_game uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); g games;
begin
  select * into g from games where id = p_game;
  if not found then perform nbq_err('not_found'); end if;
  if g.host_id <> u then perform nbq_err('not_host'); end if;
  if g.status = 'cancelled' then perform nbq_err('game_closed'); end if;
  if g.starts_at + interval '30 minutes' <= now() then perform nbq_err('game_started'); end if;   -- 和退出同一条线，之后走「没来」反馈
  update game_participants set status = 'left', left_at = now(), removed_at = now(), change_ack = 'out'
   where game_id = p_game and user_id = p_user and role = 'player' and status = 'approved';
  if not found then perform nbq_err('state_changed'); end if;
  perform nbq_notify(p_user, 'removed', p_game, u);
  if g.visibility = 'public' and g.starts_at - now() > interval '1 hour' then   -- 「又有空位了」同 api_leave
    insert into notifications(user_id, kind, game_id, actor_id)
    select x.user_id, 'reopen', p_game, null from game_participants x
     where x.game_id = p_game and x.status = 'rejected' and x.decline_reason = 'full_auto'
       and not exists (select 1 from notifications n where n.user_id = x.user_id and n.kind = 'reopen' and n.game_id = p_game)
       and not nbq_nomeet_in_game(p_game, x.user_id);
  end if;
end $$;

revoke all on function api_game_remove(uuid, uuid) from public;
grant execute on function api_game_remove(uuid, uuid) to nbq_user;

insert into schema_migrations(version) values ('20270215_game_remove') on conflict do nothing;
