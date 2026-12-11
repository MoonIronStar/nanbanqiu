-- 手帐首次打开带入的两处修正（#1271）。在 20261211_growth_open_v2 之后执行；只重定义 api_growth_open，可重复运行。
--   · 被记爽约的球友不进对手：口径同 v_counted_games，该球友这场也算打过才带名字
--   · 昵称里的分隔符换成空格：原样带入的话，之后编辑保存会被前台拆成两个人
-- 不回头改已经带入的记录（前台还没调 /api/growth/open）。
create or replace function api_growth_open() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); n int := 0;
begin
  perform 1 from users where id = u for update;   -- 和 api_growth_save 排同一个队
  insert into growth_opens (user_id) values (u) on conflict do nothing;
  if not found then return jsonb_build_object('first', false, 'added', 0); end if;
  insert into growth_logs (user_id, game_id, played_on, fmt, venue_id, place, opponents, dur_h, auto)
  select u, g.id, (g.starts_at at time zone 'Australia/Melbourne')::date, case when g.game_type = 'doubles' then 'double' else 'single' end,
         g.venue_id,
         -- 球场名：全名 → 简称 → 截到 30 字；约球的自填场地（venue_id 为空）用自填名，同样截到 30（和 #1260 前台口径一致）
         coalesce(nbq_growth_try(v.name, 30), nbq_growth_try(v.short_name, 30), btrim(left(nbq_growth_try(coalesce(v.name, g.venue_name), 200), 30))),
         -- 昵称最长 20 字，手帐里 ≤ 12。分隔符 / ／ 、 , ， 换成空格（前台 szNames 按它们拆名字）；原昵称先过校验再换（拿掉斜杠不能把网址放进来），换完再截 12
         array(select w.nm from (select btrim(left(nbq_growth_try(regexp_replace(nbq_growth_try(o.nickname, 20), '[/／、,，]+', ' ', 'g'), 20), 12)) as nm, x.created_at, x.user_id
                 from game_participants x join users o on o.id = x.user_id
                where x.game_id = g.id and x.user_id <> u and x.status = 'approved'
                  and o.status not in ('deleted', 'banned') and o.anonymized_at is null   -- 注销中 / 封禁 / 已匿名化都不带（同 public_profiles.gone）
                  and exists (select 1 from v_counted_games k where k.game_id = g.id and k.user_id = x.user_id)) w   -- 球友这场也算打过才带（被记爽约的不带）
               where w.nm is not null order by w.created_at, w.user_id limit 6),
         round(g.duration_min / 60.0, 1), true
    from v_counted_games c join games g on g.id = c.game_id left join venues v on v.id = g.venue_id   -- 左连接：自填场地的局也算打过
   where c.user_id = u
     and not exists (select 1 from growth_logs l where l.user_id = u and l.game_id = g.id)
     and not exists (select 1 from growth_skips s where s.user_id = u and s.game_id = g.id)
   order by g.starts_at desc
   limit greatest(0, least(200, 5000 - (select count(*)::int from growth_logs where user_id = u)));
  get diagnostics n = row_count;
  return jsonb_build_object('first', true, 'added', n);
end $$;
insert into schema_migrations(version) values ('20261211_growth_open_v3') on conflict do nothing;
