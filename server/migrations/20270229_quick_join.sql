-- 原路走短（Issue #2181，所有者 2027-01-01 定）：只有一个「加入」，直接进还是等发起人确认由服务器判断。只新增一个函数，不改表、不改数据、不动旧函数；可重复运行。
--   · api_enter：和发起人打过球（nbq_played_together，只认算数的场次）→ 直接进，不看水平；没打过 → 等发起人确认（api_apply，不带留言）。
--   · 照旧：满员、屏蔽、女生局、不再碰面、球友约定（nbq_join_checks），被移出（gp_guard），频率（nbq_rate）；「少遇到」和开打后一律要确认；
--     发起人开了「不用我确认」且水平合适的照旧直接进。这一场被发起人亲手婉拒过的，打过球也要再确认一次（不推翻发起人的决定）。
--   · p_known = false：不认「打过球」，其余不变（后台 off_quickjoin 打开时接口这样调，等于回到现状）。
--   · 回退：前台开关关掉即回到现状；函数留着无害，旧前端用的 api_join / api_apply 一字未动。
create or replace function api_enter(p_game uuid, p_eta int default null, p_known boolean default true) returns text language plpgsql security definer set search_path = public as $$
declare g games := nbq_join_checks(p_game, 'join'); u uuid := nbq_uid(); direct boolean;
begin
  direct := g.starts_at > now()
    and not exists (select 1 from player_prefs where user_id = g.host_id and target_id = u and pref = 'less')
    and ((g.join_mode = 'instant' and exists (select 1 from users where id = u and utr between g.utr_min and g.utr_max))
      or (p_known and nbq_played_together(u, g.host_id)
          and not exists (select 1 from game_participants where game_id = p_game and user_id = u and status = 'rejected' and decline_reason in ('known','level','pass'))));
  if direct is not true then return api_apply(p_game, null, p_eta); end if;
  perform nbq_rate(u::text, 'apply', p_game::text);   -- 频率：和申请、直接加入合计
  insert into game_participants(game_id, user_id, role, status, via, approved_at, decided_at, created_at)
  values (p_game, u, 'player', 'approved', 'instant', now(), now(), now())
  on conflict (game_id, user_id) do update set status = 'approved', via = 'instant', approved_at = now(), decided_at = now(), created_at = now(),
     left_at = null, expired_at = null, decline_reason = null, decline_note = null, message = null
   where game_participants.status in ('withdrawn','left','rejected','expired');
  perform nbq_notify(g.host_id, 'joined', p_game, u);
  return 'approved';
end $$;
revoke all on function api_enter(uuid, int, boolean) from public, anon, authenticated, nbq_viewer;
grant execute on function api_enter(uuid, int, boolean) to nbq_user;

insert into schema_migrations(version) values ('20270229_quick_join') on conflict do nothing;
