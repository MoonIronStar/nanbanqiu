-- 不再碰面 N1a 第二次修订（复核 7939458270）：加入检查挪到「已申请」之后——本人已在局里（待确认 / 已加入）再点申请时照常报 already_applied，
--   和没设时一致（方案 §15.5）。20270115 测试库已跑、原文不改，另起本版本；只替换 nbq_join_checks，不改表、不改数据，可重复执行。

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
  select * into mine from game_participants where game_id = p_game and user_id = u;
  if found and mine.status in ('pending','approved') then perform nbq_err('already_applied'); end if;
  if nbq_nomeet_conflict(p_game, u) then perform nbq_err('game_full'); end if;   -- 不再碰面（方案 §15.4）：发起人、已加入或待确认的人里有 TA → 按普通「满员」；排在可见、已取消、已开打、已申请之后，和平常的报错一致（两人同一时刻申请时都还看不到对方的待确认，会都留下；发起人通过一个后另一个按满员结束，不会同场）
  if (select count(*) from game_participants where game_id = p_game and status = 'approved') + g.filled >= g.capacity then perform nbq_err('game_full'); end if;
  return g;
end $$;

insert into schema_migrations(version) values ('20270116_no_meet_join_order') on conflict do nothing;
