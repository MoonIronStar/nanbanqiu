-- 打完球之后盘查 P0（docs/design/盘查_打完球之后，MDD1102 12-23「都按建议」）：
--   P0-3 开打 30 分钟后禁止退出（api_leave）· P0-5 没有可评的人不发「打完啦」（job_recap_notices）· P0-6 好印象统一 14 天（api_recap）。
--   只替换这三个函数，不动表、不改数据；可重复执行；权限沿用原函数。旧前台在新函数上照常可用。
create or replace function api_leave(p_game uuid) returns text language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); g games; p game_participants; nst part_status;
begin
  select * into g from games where id = p_game;
  if not found then perform nbq_err('not_found'); end if;
  select * into p from game_participants where game_id = p_game and user_id = u for update;
  if not found or p.status not in ('pending','approved') then perform nbq_err('not_in_game'); end if;
  if p.role = 'host' then perform nbq_err('host_cannot_leave'); end if;
  -- 开打 30 分钟后不能退出（和「开打后 30 分钟内还能直接加入」同一条线）：没到场的人先退出，就没法再反馈爽约。待确认的申请照常能撤。
  if p.status = 'approved' and g.status <> 'cancelled' and g.starts_at + interval '30 minutes' <= now() then perform nbq_err('game_started'); end if;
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
create or replace function api_recap(p_game uuid, p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); e timestamptz := nbq_played_in(p_game, u); k text; v jsonb; kinds impression_kind[];
begin
  -- 只留好印象的请求开放 14 天（和 api_kudos、球员卡入口同一口径）；带感受 / 多遇到 / 好了的仍是 7 天
  if e < now() - (case when p ? 'impressions' and p - 'impressions' = '{}'::jsonb then interval '14 days' else interval '7 days' end) then perform nbq_err('recap_closed'); end if;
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
create or replace function job_recap_notices(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); n int := 0;
begin
  -- 夜间不打扰按收提醒的人常用城市的当地时间（cities.quiet_start / quiet_end，默认 22:00–08:00）；到 8 点后发
  with c as (select c.user_id, c.game_id from v_counted_games c join games g on g.id = c.game_id join users u on u.id = c.user_id join cities ct on ct.key = u.home_city
              where not nbq_quiet((p_now at time zone ct.tz)::time, ct.quiet_start, ct.quiet_end)
                and g.starts_at + make_interval(mins => g.duration_min) + interval '1 hour' <= p_now
                and g.starts_at + make_interval(mins => g.duration_min) + interval '1 hour' > p_now - interval '24 hours'
                -- 没有可评的人（另一方是线下补位，或只剩屏蔽关系）就不发：点开只会是空卡
                and exists (select 1 from game_participants o where o.game_id = c.game_id and o.user_id <> c.user_id and o.status = 'approved' and not is_blocked(c.user_id, o.user_id))
                and not exists (select 1 from notifications x where x.user_id = c.user_id and x.kind = 'recap' and x.game_id = c.game_id)),
  x as (insert into notifications(user_id, kind, game_id, created_at) select user_id, 'recap', game_id, p_now from c returning 1)
  select count(*) into n from x;
  return nbq_job_log('recap_notices', n, t0);
end $$;

insert into schema_migrations(version) values ('20270131_after_game_p0') on conflict do nothing;
