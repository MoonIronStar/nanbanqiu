-- 手帐首次打开带入的修正（#1254，PR #1258 两次独立复核后，12-11）。在 20261211_growth_open 之后执行；只重定义两个函数，可重复运行。
--   · api_growth_open：自填场地的球局也带（原来内连接场地表会整场漏掉）；注销中 / 封禁球友的名字不带
--   · api_growth_save：快速记并入时，改成「练习」不留对手、改填成搭档的不重复；venue_id 跟着地点名走
-- 为什么另起一个文件：初版已在测试库登记，改名或改内容会让两库的迁移记录对不上（db-parity）。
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
         -- 昵称最长 20 字，手帐里 ≤ 12：整个昵称先过校验再截（和前台 szMyGames 一样截 12）
         array(select w.nm from (select btrim(left(nbq_growth_try(o.nickname, 20), 12)) as nm, x.created_at, x.user_id
                 from game_participants x join users o on o.id = x.user_id
                where x.game_id = g.id and x.user_id <> u and x.status = 'approved'
                  and o.status not in ('deleted', 'banned') and o.anonymized_at is null) w   -- 注销中 / 封禁 / 已匿名化都不带（同 public_profiles.gone）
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

create or replace function api_growth_save(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); lid uuid; gid uuid; vid uuid; d date; k text; f text; lk text; v_fee numeric; dh numeric; e jsonb; nid uuid; i int := 0; keep uuid[] := '{}'; mg boolean := false;
begin
  if p is null or jsonb_typeof(p) <> 'object' then perform nbq_err('invalid', 'body'); end if;
  if coalesce(jsonb_typeof(p->'notes'), 'null') not in ('array', 'null') or jsonb_array_length(coalesce(p->'notes', '[]')) > 20 then perform nbq_err('invalid', 'notes'); end if;
  begin
    lid := nullif(p->>'id', '')::uuid; gid := nullif(p->>'game_id', '')::uuid; vid := nullif(p->>'venue_id', '')::uuid; d := (p->>'played_on')::date;
    v_fee := (p->>'fee')::numeric; dh := (p->>'dur_h')::numeric;
  exception when others then perform nbq_err('invalid', 'format'); end;
  k := coalesce(p->>'kind', 'play'); f := p->>'fmt'; lk := p->>'lesson_kind';
  if k not in ('play', 'lesson') then perform nbq_err('invalid', 'kind'); end if;
  if d is null or d < date '1990-01-01' or d > mel_today() + 1 then perform nbq_err('invalid', 'played_on'); end if;
  if f is not null and (k <> 'play' or f not in ('single', 'double', 'solo')) then perform nbq_err('invalid', 'fmt'); end if;
  if k = 'play' and (lk is not null or v_fee is not null or nullif(p->>'coach', '') is not null) then perform nbq_err('invalid', 'lesson'); end if;
  if lk is not null and lk not in ('private', 'group') then perform nbq_err('invalid', 'lesson_kind'); end if;
  if v_fee is not null and (v_fee < 0 or v_fee >= 100000) then perform nbq_err('invalid', 'fee'); end if;
  if dh is not null and (dh <= 0 or dh >= 12) then perform nbq_err('invalid', 'dur_h'); end if;
  if vid is not null and not exists (select 1 from venues where id = vid) then perform nbq_err('invalid', 'venue_id'); end if;
  perform 1 from users where id = u for update;   -- 同一人并发保存排队（限额、按 id 合并）
  -- 自动带入、本人还没动过的记录：不带 id 再按这场球写 = 并到那条上（不另建；没给的字段保留带入值），不回 game_dup（#1254）
  if lid is null and gid is not null and k = 'play' then
    select id into lid from growth_logs where user_id = u and game_id = gid and auto;
    mg := lid is not null;
  end if;
  if lid is not null then
    if not exists (select 1 from growth_logs where id = lid and user_id = u) then perform nbq_err('not_found', 'log'); end if;
    if gid is distinct from (select game_id from growth_logs where id = lid) then perform nbq_err('invalid', 'game_id'); end if;   -- 球局一经关联不改
  else
    if (select count(*) from growth_logs where user_id = u) >= 5000 then perform nbq_err('limit', 'logs'); end if;
    if gid is not null then
      if exists (select 1 from growth_logs where user_id = u and game_id = gid) then perform nbq_err('invalid', 'game_dup'); end if;
      if not exists (select 1 from games g where g.id = gid and g.status <> 'cancelled' and g.starts_at + make_interval(mins => g.duration_min) <= now()
          and (g.host_id = u or exists (select 1 from game_participants x where x.game_id = g.id and x.user_id = u and x.status = 'approved'))) then perform nbq_err('invalid', 'game_id'); end if;
    end if;
  end if;
  if lid is null then
    insert into growth_logs (user_id, game_id, played_on, kind, fmt, venue_id, place, partners, opponents, score, coach, lesson_kind, fee, dur_h)
      values (u, gid, d, k, f, vid, nbq_growth_tx(p->'place', 30, 'place'), nbq_growth_names(p->'partners', 3, 'partners'), nbq_growth_names(p->'opponents', 6, 'opponents'),
              nbq_growth_tx(p->'score', 30, 'score'), nbq_growth_tx(p->'coach', 20, 'coach'), lk, v_fee, dh) returning id into lid;
  else
    update growth_logs set played_on = d, kind = k, fmt = case when mg then coalesce(f, fmt) else f end, -- 场地号跟着地点名走：明确给了就用给的；没给时地点名没变（或并入时没给地点名）才保留原来的
      venue_id = case when vid is not null or (p ? 'venue_id' and not mg) then vid
                      when mg and nbq_growth_tx(p->'place', 30, 'place') is null then venue_id
                      when nbq_growth_tx(p->'place', 30, 'place') is not distinct from place then venue_id end,
      place = coalesce(nbq_growth_tx(p->'place', 30, 'place'), case when mg then place end), partners = nbq_growth_names(p->'partners', 3, 'partners'),
      -- 并入且没给对手：留带入的名字，但改成「练习」就不留、改填成搭档的不重复
      opponents = case when mg and f is distinct from 'solo' and coalesce(p->'opponents', '[]') in ('[]'::jsonb, 'null'::jsonb)
                       then array(select t.nm from unnest(opponents) with ordinality t(nm, n) where t.nm <> all (nbq_growth_names(p->'partners', 3, 'partners')) order by t.n)
                       else nbq_growth_names(p->'opponents', 6, 'opponents') end,
      score = nbq_growth_tx(p->'score', 30, 'score'), coach = nbq_growth_tx(p->'coach', 20, 'coach'),
      lesson_kind = lk, fee = v_fee, dur_h = case when mg then coalesce(dh, dur_h) else dh end, auto = false, updated_at = now() where id = lid;
  end if;
  -- 笔记按 id 合并：先挑出要保留的 id（必须是这条记录下的），删掉没出现的，再逐条改 / 建
  for e in select x from jsonb_array_elements(coalesce(p->'notes', '[]')) x loop
    if jsonb_typeof(e) <> 'object' then perform nbq_err('invalid', 'notes'); end if;
    begin nid := nullif(e->>'id', '')::uuid; exception when others then perform nbq_err('invalid', 'note_id'); end;
    if nid is not null then
      if not exists (select 1 from growth_notes where id = nid and log_id = lid) then perform nbq_err('invalid', 'note_id'); end if;
      keep := keep || nid;
    end if;
  end loop;
  delete from growth_notes where log_id = lid and not (id = any (keep));
  for e in select x from jsonb_array_elements(coalesce(p->'notes', '[]')) x loop
    i := i + 1; nid := nullif(e->>'id', '')::uuid;
    if coalesce(e->>'kind', '') not in ('good', 'fix', 'idea') then perform nbq_err('invalid', 'note_kind'); end if;
    if e->>'skill' is not null and e->>'skill' not in ('serve', 'forehand', 'backhand', 'volley', 'footwork', 'mental') then perform nbq_err('invalid', 'note_skill'); end if;
    if nbq_growth_tx(e->'body', 300, 'note_body') is null then perform nbq_err('invalid', 'note_body'); end if;
    if nid is null then
      insert into growth_notes (log_id, user_id, pos, kind, skill, body) values (lid, u, i, e->>'kind', e->>'skill', nbq_growth_tx(e->'body', 300, 'note_body'));
    else
      update growth_notes set pos = i, kind = e->>'kind', skill = e->>'skill', body = nbq_growth_tx(e->'body', 300, 'note_body'), updated_at = now() where id = nid;
    end if;
  end loop;
  return nbq_growth_one(lid);
end $$;
insert into schema_migrations(version) values ('20261211_growth_open_v2') on conflict do nothing;
