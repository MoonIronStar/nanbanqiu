-- 每周球局海报 PR 1（Issue #1485；可重复执行，内容与 schema.sql 同名段落一致）。纯新增 + 同名函数换新版：不删表、不改已有行（旧行 kind 自动 = 'day'）。
--   · digests.kind：'day'（每日，原样）/ 'week'（自然周快照，for_date = 当地该周周一）；唯一键 (city, kind, for_date)
--   · digest_games_range(city, from, to_excl, now)：唯一口径（原 digest_games 的函数体抽出来，窗口 = 当地 [from 00:00, to_excl 00:00)）；digest_games 改成调它，日版结果不变
--   · digest_week_snapshot(city, date 可空)：冻结一份「当地所在周（周一到周日）还没开打」的快照；已有就原样返回。日期留空 = 本周；给日期 = 那天所在的周，只收本周和下周
--   · digest_snapshot 只认 kind='day' 的行；digest_get / digest_set_result 各加一个带 p_kind 的新签名（不设默认值，免得和老签名重载冲突），老签名改成转调 'day'，现有调用（出图 CI、发送程序）不用改；不删任何函数
--   · 权限不变：digest_games_range / digest_week_snapshot 只给 nbq_service；digest_get / digest_set_result 只给 nbq_digest
alter table digests add column if not exists kind text not null default 'day' check (kind in ('day','week'));
do $$ begin
  if exists (select 1 from pg_constraint where conrelid = 'digests'::regclass and conname = 'digests_city_for_date_key') then alter table digests drop constraint digests_city_for_date_key; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'digests'::regclass and conname = 'digests_city_kind_for_date_key') then alter table digests add constraint digests_city_kind_for_date_key unique (city, kind, for_date); end if;
end $$;

create or replace function digest_games_range(p_city text, p_from date, p_to date, p_now timestamptz default now()) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare tz text; d0 timestamptz; d1 timestamptz;
begin
  select c.tz into tz from cities c where c.key = p_city;
  if tz is null or p_from is null or p_to is null or p_to <= p_from then perform nbq_err('invalid', 'city_or_date'); end if;
  d0 := p_from::timestamp at time zone tz; d1 := p_to::timestamp at time zone tz;
  return coalesce((select jsonb_agg(x.j order by x.starts_at, x.vname, x.share_code) from (
    select g.starts_at, v.short_name as vname, g.share_code, jsonb_build_object(
        'share_code', g.share_code,
        'starts_at', g.starts_at,
        'time', to_char(g.starts_at at time zone tz, 'HH24:MI'),
        'duration_min', g.duration_min,
        'game_type', g.game_type,
        'utr_min', g.utr_min, 'utr_max', g.utr_max,
        'capacity', g.capacity,
        'spots_left', g.capacity - a.n - g.filled,
        'tags', to_jsonb(array_remove(g.tags, 'women')),
        'venue', v.short_name, 'suburb', v.suburb,
        'lat', round(st_y(v.location::geometry)::numeric, 5), 'lng', round(st_x(v.location::geometry)::numeric, 5)) as j
    from games g
    join venues v on v.id = g.venue_id
    join users u on u.id = g.host_id
    cross join lateral (select count(*) as n from game_participants p where p.game_id = g.id and p.status = 'approved') a
    where g.city = p_city and g.starts_at >= d0 and g.starts_at < d1 and g.starts_at > p_now
      and g.visibility = 'public' and g.status = 'open' and not (g.tags @> array['women'])
      and g.admin_hidden_at is null
      and u.status = 'active'
      and v.status = 'active' and v.merged_into is null
      and g.capacity - a.n - g.filled > 0) x), '[]'::jsonb);
end $$;
create or replace function digest_games(p_city text, p_for date, p_now timestamptz default now()) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if p_for is null then perform nbq_err('invalid', 'city_or_date'); end if;
  return digest_games_range(p_city, p_for, p_for + 1, p_now);
end $$;

create or replace function digest_snapshot(p_city text, p_for date) returns jsonb language plpgsql security definer set search_path = public as $$
declare tz text; today date; gs jsonb; row digests;
begin
  select c.tz into tz from cities c where c.key = p_city;
  if tz is null or p_for is null then perform nbq_err('invalid', 'city_or_date'); end if;
  today := (now() at time zone tz)::date;
  if p_for < today or p_for > today + 2 then perform nbq_err('invalid', 'date'); end if;
  select * into row from digests where city = p_city and kind = 'day' and for_date = p_for;
  if not found then
    gs := digest_games(p_city, p_for, now());
    insert into digests(city, kind, for_date, snapshot) values (p_city, 'day', p_for, jsonb_build_object(
      'city', p_city, 'for_date', p_for, 'taken_at', now(), 'tz', tz, 'games', gs,
      'game_count', jsonb_array_length(gs), 'spots_total', coalesce((select sum((e->>'spots_left')::int) from jsonb_array_elements(gs) e), 0)))
      on conflict (city, kind, for_date) do nothing;
    select * into row from digests where city = p_city and kind = 'day' and for_date = p_for;
  end if;
  return jsonb_build_object('id', row.id, 'kind', row.kind, 'city', row.city, 'for_date', row.for_date, 'status', row.status, 'files', row.files, 'error', row.error, 'snapshot', row.snapshot);
end $$;

create or replace function digest_week_snapshot(p_city text, p_for date default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare tz text; mon date; this_mon date; gs jsonb; row digests;
begin
  select c.tz into tz from cities c where c.key = p_city;
  if tz is null then perform nbq_err('invalid', 'city_or_date'); end if;
  this_mon := date_trunc('week', (now() at time zone tz))::date;   -- Postgres 的 week 从周一起算
  mon := date_trunc('week', coalesce(p_for, this_mon)::timestamp)::date;
  if mon < this_mon or mon > this_mon + 7 then perform nbq_err('invalid', 'date'); end if;
  select * into row from digests where city = p_city and kind = 'week' and for_date = mon;
  if not found then
    gs := digest_games_range(p_city, mon, mon + 7, now());
    insert into digests(city, kind, for_date, snapshot) values (p_city, 'week', mon, jsonb_build_object(
      'city', p_city, 'kind', 'week', 'for_date', mon, 'week_end', mon + 6, 'taken_at', now(), 'tz', tz, 'games', gs,
      'game_count', jsonb_array_length(gs), 'spots_total', coalesce((select sum((e->>'spots_left')::int) from jsonb_array_elements(gs) e), 0)))
      on conflict (city, kind, for_date) do nothing;
    select * into row from digests where city = p_city and kind = 'week' and for_date = mon;
  end if;
  return jsonb_build_object('id', row.id, 'kind', row.kind, 'city', row.city, 'for_date', row.for_date, 'status', row.status, 'files', row.files, 'error', row.error, 'snapshot', row.snapshot);
end $$;

create or replace function digest_get(p_city text, p_for date, p_kind text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare row digests;
begin
  if p_kind is null or p_kind not in ('day','week') then perform nbq_err('invalid', 'kind'); end if;
  if p_for is null then
    select * into row from digests where city = p_city and kind = p_kind and status in ('snapshot','failed') order by for_date limit 1;
  else
    select * into row from digests where city = p_city and kind = p_kind and for_date = p_for;
  end if;
  if not found then return null; end if;
  return jsonb_build_object('id', row.id, 'kind', row.kind, 'city', row.city, 'for_date', row.for_date, 'status', row.status, 'files', row.files, 'error', row.error, 'snapshot', row.snapshot);
end $$;

create or replace function digest_set_result(p_city text, p_for date, p_status text, p_files jsonb, p_error text, p_kind text) returns void language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if p_kind is null or p_kind not in ('day','week') then perform nbq_err('invalid', 'kind'); end if;
  if p_status is null or p_status not in ('rendered','mailed','failed') then perform nbq_err('invalid', 'status'); end if;
  if p_status in ('rendered','mailed') and not coalesce(jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) between 1 and 18
       and not exists (select 1 from jsonb_array_elements(p_files) e where jsonb_typeof(e) <> 'string' or e #>> '{}' !~ '^[A-Za-z0-9_][A-Za-z0-9/_.-]{0,199}$' or e #>> '{}' ~ '\.\.'), false) then perform nbq_err('invalid', 'files'); end if;
  if p_status = 'failed' and (p_error is null or p_error = '') then perform nbq_err('invalid', 'error'); end if;
  select status into cur from digests where city = p_city and kind = p_kind and for_date = p_for for update;
  if not found then perform nbq_err('not_found'); end if;
  if p_status = 'mailed' and cur = 'snapshot' then perform nbq_err('invalid', 'order'); end if;   -- 没出图不能记「已发邮件」
  update digests set status = p_status,
    files = case when p_status = 'failed' then files else p_files end,
    error = case when p_status = 'failed' then left(p_error, 200) else null end,
    rendered_at = case when p_status = 'rendered' then now() else rendered_at end,
    mailed_at = case when p_status = 'mailed' then now() else mailed_at end
  where city = p_city and kind = p_kind and for_date = p_for;
end $$;

-- 老签名留着（不删函数）：2 参 / 5 参调用 = 日行，原样兼容；新签名带 kind，不设默认值（设了会和老签名重载冲突）
create or replace function digest_get(p_city text, p_for date default null) returns jsonb language sql stable security definer set search_path = public as $$ select digest_get(p_city, p_for, 'day') $$;
create or replace function digest_set_result(p_city text, p_for date, p_status text, p_files jsonb default null, p_error text default null) returns void language sql security definer set search_path = public as $$ select digest_set_result(p_city, p_for, p_status, p_files, p_error, 'day') $$;

revoke execute on function digest_games_range(text, date, date, timestamptz), digest_week_snapshot(text, date), digest_get(text, date), digest_set_result(text, date, text, jsonb, text), digest_get(text, date, text), digest_set_result(text, date, text, jsonb, text, text)
  from public, anon, authenticated, nbq_user, nbq_admin, nbq_viewer, nbq_service, nbq_digest;
grant execute on function digest_games_range(text, date, date, timestamptz), digest_week_snapshot(text, date) to nbq_service;
grant execute on function digest_get(text, date), digest_set_result(text, date, text, jsonb, text), digest_get(text, date, text), digest_set_result(text, date, text, jsonb, text, text) to nbq_digest;

insert into schema_migrations(version) values ('20261216_digest_week') on conflict do nothing;
