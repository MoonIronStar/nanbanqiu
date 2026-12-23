-- 不再碰面 N1a 修订（复核意见三条，迁移 20270114_no_meet_games 测试库已跑过、原文不改，另起本版本）：以下为最终定义，整段可重复执行，覆盖 20270114 的同名函数 / 触发器。
-- 原说明：不再碰面 N1a（方案 docs/design/球友偏好方案.md §15.4，ADR 0031 补充 1）：局的双向不可见 + 加入 / 申请按满员结束。可重复执行。
--   · 原「屏蔽」（blocks 表，任一方设过都算）从「只看发起人」扩到「已加入的人」：公开局里只要发起人或已加入的人与我不再碰面，我就看不到（game_visible → game_readable → 行级权限、api_game_cards 都跟着变）。
--     我已发起 / 已报名的局不受影响（照常可见，由前台另行提醒）。
--   · 加入 / 申请：同样情况按普通「满员」处理（nbq_join_checks 不再报 blocked）；发起人点通过 / 直接加入 / 邀约成局时若已有不再碰面的人，按满员自动结束；
--     一方刚加入时，另一方还在等确认的申请按满员自动结束。对方只看到「这局已经满员」，看不出原因。
--   · 自己的参与行只有「待确认 / 已加入」时才无条件可见；被婉拒 / 满员结束 / 已退出的旧行也走不再碰面过滤，免得被按满员结束的人还看得到这局、收到「有空位了」（api_leave 同步排除）。
--   · 加入 / 申请检查放在原来 blocked 的位置（看不到的局前面已按 not_found 结束），并把对方的待确认也算上：两人先后申请同一场，后到的一方提交即「满员」，发起人看不到这条申请。
--   · 只替换函数、加两个触发器，不改表、不改数据。

create or replace function nbq_nomeet_in_game(p_game uuid, p_uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where blocker_id = p_uid or blocked_id = p_uid)
     and (exists (select 1 from games g where g.id = p_game and g.host_id <> p_uid and is_blocked(p_uid, g.host_id))
       or exists (select 1 from game_participants p where p.game_id = p_game and p.user_id <> p_uid and p.status = 'approved' and is_blocked(p_uid, p.user_id)))
$$;
revoke execute on function nbq_nomeet_in_game(uuid, uuid) from public, nbq_user;   -- 20270114 曾授给 nbq_user，这里收回
grant execute on function nbq_nomeet_in_game(uuid, uuid) to nbq_service, nbq_admin;   -- 只给 definer 函数和后台用，前台角色不直接调（可传任意 p_uid）
-- 申请 / 加入时多算一层：对方在这局的待确认申请（只用在加入检查里；可见性仍只看已加入，免得对方一申请这局就从我列表消失）
create or replace function nbq_nomeet_conflict(p_game uuid, p_uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select nbq_nomeet_in_game(p_game, p_uid)
      or (exists (select 1 from blocks where blocker_id = p_uid or blocked_id = p_uid)
          and exists (select 1 from game_participants p where p.game_id = p_game and p.user_id <> p_uid and p.status = 'pending' and is_blocked(p_uid, p.user_id)))
$$;
revoke execute on function nbq_nomeet_conflict(uuid, uuid) from public;
grant execute on function nbq_nomeet_conflict(uuid, uuid) to nbq_service, nbq_admin;

-- 球局：公开的（发起人和已加入的人里没有与我不再碰面的）+ 自己发起的局 + 自己待确认 / 已加入的局（其他状态的旧参与行同样过滤）
create or replace function game_visible(p_game uuid, p_uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from games g where g.id = p_game and (
           g.host_id = p_uid
        or exists (select 1 from game_participants p where p.game_id = g.id and p.user_id = p_uid
                     and (p.status in ('pending','approved') or not nbq_nomeet_in_game(g.id, p_uid)))
        or (g.visibility = 'public' and not nbq_nomeet_in_game(g.id, p_uid))))
$$;

create or replace function nbq_join_checks(p_game uuid, p_action text) returns games language plpgsql security definer set search_path = public as $$
declare g games; u uuid; me users; mine game_participants;
begin
  u := nbq_me();
  select * into g from games where id = p_game;
  if not found then perform nbq_err('not_found'); end if;
  u := nbq_gate(p_action, null, 'women' = any(g.tags));
  if not game_visible(p_game, u) or g.visibility <> 'public' then perform nbq_err('not_found'); end if;
  if g.status = 'cancelled' then perform nbq_err('game_closed'); end if;
  if g.starts_at + interval '30 minutes' <= now() then perform nbq_err('game_started'); end if;   -- 11-04：开打后 30 分钟内仍可申请 / 直接加入
  select * into me from users where id = u;
  if 'women' = any(g.tags) and (me.gender is distinct from 'f' or me.gender_review) then perform nbq_err('women_only'); end if;
  if nbq_nomeet_conflict(p_game, u) then perform nbq_err('game_full'); end if;   -- 不再碰面（方案 §15.4）：发起人、已加入或待确认的人里有 TA → 按普通「满员」；排在可见、已取消、已开打之后，和平常的报错一致
  select * into mine from game_participants where game_id = p_game and user_id = u;
  if found and mine.status in ('pending','approved') then perform nbq_err('already_applied'); end if;
  if (select count(*) from game_participants where game_id = p_game and status = 'approved') + g.filled >= g.capacity then perform nbq_err('game_full'); end if;
  return g;
end $$;

-- 成为已加入（通过 / 直接加入 / 邀约成局）时：局里已有不再碰面的人 → 申请按满员自动结束（同 gp_guard 的满员处理），直接加入 / 邀约成局整笔失败（game_full）
create or replace function gp_nomeet_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'approved' or new.role <> 'player' or (tg_op = 'UPDATE' and old.status = 'approved') then return new; end if;
  if not nbq_nomeet_in_game(new.game_id, new.user_id) then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'pending' then
    new.status := 'rejected'; new.decline_reason := 'full_auto'; new.decided_at := now();
    insert into notifications(user_id, kind, game_id) values (new.user_id, 'full', new.game_id);
    return new;
  end if;
  raise exception 'game_full' using errcode = 'P0001';
end $$;
drop trigger if exists trg_gp_nomeet on game_participants;
create trigger trg_gp_nomeet before insert or update of status on game_participants
for each row execute function gp_nomeet_guard();

-- 有人刚成为已加入：与 TA 不再碰面的人在这局里待确认的申请，按满员自动结束（跳过正被别的事务改动的行，同 sync_game；
--   被跳过的那条之后发起人点通过时会被 trg_gp_nomeet 拦成满员，两人仍不会同场）
create or replace function gp_nomeet_after() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'approved' or (tg_op = 'UPDATE' and old.status = 'approved') then return null; end if;
  if not exists (select 1 from blocks where blocker_id = new.user_id or blocked_id = new.user_id) then return null; end if;
  with c as (select user_id from game_participants where game_id = new.game_id and status = 'pending' and is_blocked(user_id, new.user_id) for update skip locked),
       r as (update game_participants p set status = 'rejected', decline_reason = 'full_auto', decided_at = now()
               from c where p.game_id = new.game_id and p.user_id = c.user_id and p.status = 'pending' returning p.user_id)
  insert into notifications(user_id, kind, game_id) select user_id, 'full', new.game_id from r;
  return null;
end $$;
drop trigger if exists trg_gp_nomeet_after on game_participants;
create trigger trg_gp_nomeet_after after insert or update of status on game_participants
for each row execute function gp_nomeet_after();

-- 退出后给按满员结束的人发「有空位了」：局里还有与他不再碰面的人就不发
create or replace function api_leave(p_game uuid) returns text language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); g games; p game_participants; nst part_status;
begin
  select * into g from games where id = p_game;
  if not found then perform nbq_err('not_found'); end if;
  select * into p from game_participants where game_id = p_game and user_id = u for update;
  if not found or p.status not in ('pending','approved') then perform nbq_err('not_in_game'); end if;
  if p.role = 'host' then perform nbq_err('host_cannot_leave'); end if;
  nst := case p.status when 'pending' then 'withdrawn'::part_status else 'left'::part_status end;
  update game_participants set status = nst, left_at = now() where game_id = p_game and user_id = u and status = p.status;
  if p.status = 'approved' then
    perform nbq_notify(g.host_id, 'player_left', p_game, u);
    if g.visibility = 'public' and g.status <> 'cancelled' and g.starts_at - now() > interval '1 hour' then
      insert into notifications(user_id, kind, game_id, actor_id)
      select x.user_id, 'reopen', p_game, null from game_participants x
       where x.game_id = p_game and x.status = 'rejected' and x.decline_reason = 'full_auto'
         and not exists (select 1 from notifications n where n.user_id = x.user_id and n.kind = 'reopen' and n.game_id = p_game)
         and not nbq_nomeet_in_game(p_game, x.user_id);   -- 不再碰面：局里还有 TA 的人不收「有空位了」
    end if;
  end if;
  return nst::text;
end $$;


insert into schema_migrations(version) values ('20270115_no_meet_fix') on conflict do nothing;
