-- 我的网球手帐一期（#1254，ADR 0025 D11，12-10）：第一次打开时把打过的球局带进手帐。可重复运行；纯新增（一张表、一列），回退前台不受影响。
--   · growth_opens 记首次打开时间；api_growth_open 登记 + 带入在同一事务，每人只带一次，最多最近 200 场
--   · 「打过」沿用视图 v_counted_games；已经记过、点过「先不写」的不带
--   · growth_logs.auto = 服务器带入、本人还没保存过；任何一次保存都清掉。带 game_id 再写会并到这条上
--   · 删掉带 game_id 的记录 = 同时记「先不写」
--   · 不动 api_export_me、job_anonymize_deleted（只改它们调用的 nbq_growth_export / nbq_growth_wipe）
alter table growth_logs add column if not exists auto boolean not null default false;
create table if not exists growth_opens (
  user_id   uuid primary key references users(id) on delete cascade,
  opened_at timestamptz not null default now()
);
alter table growth_opens enable row level security;
drop policy if exists svc_all on growth_opens; create policy svc_all on growth_opens to nbq_service using (true) with check (true);
drop policy if exists own_read on growth_opens; create policy own_read on growth_opens for select to nbq_user using (user_id = nbq_uid());
revoke all on growth_opens from public, anon, authenticated, nbq_user, nbq_viewer;
grant select on growth_opens to nbq_user;
grant all on growth_opens to nbq_service;

-- 带入用：通得过手帐文字校验就返回清洗后的值，通不过返回 null（略过那一项，不让整次带入失败）
create or replace function nbq_growth_try(p text, p_max int) returns text language plpgsql immutable set search_path = public as $$
begin
  return nbq_growth_tx(to_jsonb(p), p_max, 'auto');
exception when raise_exception then return null;
end $$;

-- 第一次打开：登记 + 带入。{first: 这次是不是第一次, added: 这次带入几条}
create or replace function api_growth_open() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); n int := 0;
begin
  perform 1 from users where id = u for update;   -- 和 api_growth_save 排同一个队
  insert into growth_opens (user_id) values (u) on conflict do nothing;
  if not found then return jsonb_build_object('first', false, 'added', 0); end if;
  insert into growth_logs (user_id, game_id, played_on, fmt, venue_id, place, opponents, dur_h, auto)
  select u, g.id, (g.starts_at at time zone 'Australia/Melbourne')::date, case when g.game_type = 'doubles' then 'double' else 'single' end,
         g.venue_id, coalesce(nbq_growth_try(v.name, 30), nbq_growth_try(v.short_name, 30)),
         -- 昵称最长 20 字，手帐里 ≤ 12：整个昵称先过校验再截（和前台 szMyGames 一样截 12）
         array(select w.nm from (select btrim(left(nbq_growth_try(o.nickname, 20), 12)) as nm, x.created_at, x.user_id
                 from game_participants x join users o on o.id = x.user_id
                where x.game_id = g.id and x.user_id <> u and x.status = 'approved' and o.anonymized_at is null) w
               where w.nm is not null order by w.created_at, w.user_id limit 6),
         round(g.duration_min / 60.0, 1), true
    from v_counted_games c join games g on g.id = c.game_id join venues v on v.id = g.venue_id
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
    update growth_logs set played_on = d, kind = k, fmt = case when mg then coalesce(f, fmt) else f end, venue_id = case when mg then coalesce(vid, venue_id) else vid end,
      place = coalesce(nbq_growth_tx(p->'place', 30, 'place'), case when mg then place end), partners = nbq_growth_names(p->'partners', 3, 'partners'),
      opponents = case when mg and coalesce(p->'opponents', '[]') in ('[]'::jsonb, 'null'::jsonb) then opponents else nbq_growth_names(p->'opponents', 6, 'opponents') end,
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

create or replace function api_growth_del(p_id uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); gid uuid;
begin
  delete from growth_logs where id = p_id and user_id = u returning game_id into gid;   -- 笔记、体会级联
  if not found then perform nbq_err('not_found', 'log'); end if;
  if gid is not null then insert into growth_skips (user_id, game_id) values (u, gid) on conflict do nothing; end if;   -- 删掉的这场不再带回、不再提示补记
  return true;
end $$;

create or replace function api_growth_get() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  return jsonb_build_object('logs', (select coalesce(jsonb_agg(nbq_growth_one(l.id) order by l.played_on desc, l.created_at desc), '[]') from growth_logs l where l.user_id = u),
    'assess', nbq_growth_assess_of(u), 'skips', nbq_growth_skips_of(u), 'opened', exists (select 1 from growth_opens o where o.user_id = u));
end $$;
create or replace function nbq_growth_export(p_user uuid) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('logs', (select coalesce(jsonb_agg(nbq_growth_one(l.id) order by l.played_on, l.created_at), '[]') from growth_logs l where l.user_id = p_user),
    'assessments', nbq_growth_assess_of(p_user), 'skips', nbq_growth_skips_of(p_user), 'opened_at', (select o.opened_at from growth_opens o where o.user_id = p_user)) $$;
create or replace function nbq_growth_wipe(p_now timestamptz) returns void language sql set search_path = public as $$
  delete from growth_logs l using users u where u.id = l.user_id and u.anonymized_at = p_now;   -- 笔记、体会级联
  delete from growth_assessments a using users u where u.id = a.user_id and u.anonymized_at = p_now;
  delete from growth_skips s using users u where u.id = s.user_id and u.anonymized_at = p_now;
  delete from growth_opens o using users u where u.id = o.user_id and u.anonymized_at = p_now $$;
revoke execute on function nbq_growth_try(text, int), api_growth_open() from public, anon, authenticated, nbq_viewer;
grant execute on function api_growth_open() to nbq_user;
grant execute on function nbq_growth_try(text, int), api_growth_open() to nbq_service;
insert into schema_migrations(version) values ('20261211_growth_open') on conflict do nothing;
