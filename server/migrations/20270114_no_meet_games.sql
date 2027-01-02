-- 不再碰面 N1a（方案 docs/design/球友偏好方案.md §15.4，ADR 0031 补充 1）：局的双向不可见 + 加入 / 申请按满员结束。可重复执行。
--   · 原「屏蔽」（blocks 表，任一方设过都算）从「只看发起人」扩到「已加入的人」：公开局里只要发起人或已加入的人与我不再碰面，我就看不到（game_visible → game_readable → 行级权限、api_game_cards 都跟着变）。
--     我已发起 / 已报名的局不受影响（照常可见，由前台另行提醒）。
--   · 加入 / 申请：同样情况按普通「满员」处理（nbq_join_checks 不再报 blocked）；发起人点通过 / 直接加入 / 邀约成局时若已有不再碰面的人，按满员自动结束；
--     一方刚加入时，另一方还在等确认的申请按满员自动结束。对方只看到「这局已经满员」，看不出原因。
--   · 只替换函数、加两个触发器，不改表、不改数据。

create or replace function nbq_nomeet_in_game(p_game uuid, p_uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where blocker_id = p_uid or blocked_id = p_uid)
     and (exists (select 1 from games g where g.id = p_game and g.host_id <> p_uid and is_blocked(p_uid, g.host_id))
       or exists (select 1 from game_participants p where p.game_id = p_game and p.user_id <> p_uid and p.status = 'approved' and is_blocked(p_uid, p.user_id)))
$$;
revoke execute on function nbq_nomeet_in_game(uuid, uuid) from public;
grant execute on function nbq_nomeet_in_game(uuid, uuid) to nbq_user, nbq_service, nbq_admin;

-- 球局：公开的（发起人和已加入的人里没有与我不再碰面的）+ 自己发起 / 参加的局
create or replace function game_visible(p_game uuid, p_uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from games g where g.id = p_game and (
           g.host_id = p_uid
        or exists (select 1 from game_participants p where p.game_id = g.id and p.user_id = p_uid)
        or (g.visibility = 'public' and not nbq_nomeet_in_game(g.id, p_uid))))
$$;

create or replace function nbq_join_checks(p_game uuid, p_action text) returns games language plpgsql security definer set search_path = public as $$
declare g games; u uuid; me users; mine game_participants;
begin
  u := nbq_me();
  select * into g from games where id = p_game;
  if not found then perform nbq_err('not_found'); end if;
  u := nbq_gate(p_action, null, 'women' = any(g.tags));
  if not is_blocked(u, g.host_id) and nbq_nomeet_in_game(p_game, u) then perform nbq_err('game_full'); end if;   -- 不再碰面：已加入的人里有 TA → 按普通「满员」处理；发起人是 TA 时局本来就看不到，下面按 not_found（方案 §15.4）
  if not game_visible(p_game, u) or g.visibility <> 'public' then perform nbq_err('not_found'); end if;
  if g.status = 'cancelled' then perform nbq_err('game_closed'); end if;
  if g.starts_at + interval '30 minutes' <= now() then perform nbq_err('game_started'); end if;   -- 11-04：开打后 30 分钟内仍可申请 / 直接加入
  select * into me from users where id = u;
  if 'women' = any(g.tags) and (me.gender is distinct from 'f' or me.gender_review) then perform nbq_err('women_only'); end if;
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

-- 有人刚成为已加入：与 TA 不再碰面的人在这局里待确认的申请，按满员自动结束（跳过正被别的事务改动的行，同 sync_game）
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

insert into schema_migrations(version) values ('20270114_no_meet_games') on conflict do nothing;
