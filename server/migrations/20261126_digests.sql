-- 每日球局海报的数据库部分（ADR 0018 拆分 PR 1；可重复执行，内容与 schema.sql 同名段落一致）。纯新增：一张表、四个函数、一个只能调两个函数的登录角色；不改任何现有表、不动已有数据。
--   · digests：每城市每天一行冻结快照（unique(city, for_date)，重跑不重复、不覆盖）；快照 = 当天 9:00「明天还缺人的公开球局」，只含海报要用的字段（不含发起人昵称 / 头像 / 球局 id / 女生局）
--   · digest_games(city, date, now)：唯一口径（内部函数，只给 nbq_service；now 可传入，测试用）
--   · digest_snapshot(city, date)：发送程序 9:00 调；已有就原样返回，不重算
--   · digest_get / digest_set_result：出图 CI 用的两个函数（读快照 / 写出图结果）
--   · nbq_digest：出图 CI 专用登录角色，NOLOGIN NOINHERIT；只能执行上面两个函数，读不到任何表。开通登录和设密码由所有者手动做：alter role nbq_digest login password '<强密码>';
create table if not exists digests (
  id          bigserial primary key,
  city        text not null references cities(key),
  for_date    date not null,
  snapshot    jsonb not null,
  status      text not null default 'snapshot' check (status in ('snapshot','rendered','mailed','failed')),
  files       jsonb not null default '[]' check (jsonb_typeof(files) = 'array'),
  error       text check (char_length(error) <= 200),
  created_at  timestamptz not null default now(),
  rendered_at timestamptz,
  mailed_at   timestamptz,
  unique (city, for_date)
);
alter table digests enable row level security;
drop policy if exists svc_all on digests; create policy svc_all on digests to nbq_service using (true) with check (true);
revoke all on digests from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant all on digests to nbq_service;
grant usage, select on sequence digests_id_seq to nbq_service;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'nbq_digest') then create role nbq_digest nologin noinherit; end if;
  alter role nbq_digest noinherit;
end $$;
do $$ begin
  -- 别的角色一个都不能有（万一手动加过也收回）
  if pg_has_role('nbq_digest', 'nbq_service', 'member') then revoke nbq_service from nbq_digest; end if;
  if pg_has_role('nbq_digest', 'nbq_user', 'member') then revoke nbq_user from nbq_digest; end if;
  if pg_has_role('nbq_digest', 'nbq_admin', 'member') then revoke nbq_admin from nbq_digest; end if;
  if pg_has_role('nbq_digest', 'nbq_viewer', 'member') then revoke nbq_viewer from nbq_digest; end if;
end $$;
grant usage on schema public to nbq_digest;
revoke all on digests from nbq_digest;

-- 口径（逐条有 pg 测试）：城市当地「明天」[00:00, 24:00)（按 cities.tz，夏令时切换日也对）、公开、open、还有空位（容量 − 已确认 − 线下补位 > 0）、
--   不是女生局、没被后台隐藏、发起人账号正常（status = active）、球场 active 且没被合并、还没开打。排序：开打时间 → 球场名 → 分享码。
--   只给海报需要的字段；不给发起人昵称 / 头像、球局 id、女生标签
create or replace function digest_games(p_city text, p_for date, p_now timestamptz default now()) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare tz text; d0 timestamptz; d1 timestamptz;
begin
  select c.tz into tz from cities c where c.key = p_city;
  if tz is null or p_for is null then perform nbq_err('invalid', 'city_or_date'); end if;
  d0 := p_for::timestamp at time zone tz; d1 := (p_for + 1)::timestamp at time zone tz;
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

-- 9:00 冻结：今天（当地）到后天之内的日期才行；已有这一天的快照就原样返回（不重算、不覆盖）
create or replace function digest_snapshot(p_city text, p_for date) returns jsonb language plpgsql security definer set search_path = public as $$
declare tz text; today date; gs jsonb; row digests;
begin
  select c.tz into tz from cities c where c.key = p_city;
  if tz is null or p_for is null then perform nbq_err('invalid', 'city_or_date'); end if;
  today := (now() at time zone tz)::date;
  if p_for < today or p_for > today + 2 then perform nbq_err('invalid', 'date'); end if;
  select * into row from digests where city = p_city and for_date = p_for;
  if not found then
    gs := digest_games(p_city, p_for, now());
    insert into digests(city, for_date, snapshot) values (p_city, p_for, jsonb_build_object(
      'city', p_city, 'for_date', p_for, 'taken_at', now(), 'tz', tz, 'games', gs,
      'game_count', jsonb_array_length(gs), 'spots_total', coalesce((select sum((e->>'spots_left')::int) from jsonb_array_elements(gs) e), 0)))
      on conflict (city, for_date) do nothing;
    select * into row from digests where city = p_city and for_date = p_for;
  end if;
  return jsonb_build_object('id', row.id, 'city', row.city, 'for_date', row.for_date, 'status', row.status, 'files', row.files, 'error', row.error, 'snapshot', row.snapshot);
end $$;

-- 出图 CI 读：给日期 = 那一天；日期留空 = 最早一个还没出图（status = snapshot 或 failed）的；没有 → null
create or replace function digest_get(p_city text, p_for date default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare row digests;
begin
  if p_for is null then
    select * into row from digests where city = p_city and status in ('snapshot','failed') order by for_date limit 1;
  else
    select * into row from digests where city = p_city and for_date = p_for;
  end if;
  if not found then return null; end if;
  return jsonb_build_object('id', row.id, 'city', row.city, 'for_date', row.for_date, 'status', row.status, 'files', row.files, 'error', row.error, 'snapshot', row.snapshot);
end $$;

-- 出图 CI 写：只能把状态推进到 rendered / mailed / failed（不能退回 snapshot，也不能碰快照本身）；rendered / mailed 必须带 1–18 个存放键；failed 必须带错误码
create or replace function digest_set_result(p_city text, p_for date, p_status text, p_files jsonb default null, p_error text default null) returns void language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if p_status is null or p_status not in ('rendered','mailed','failed') then perform nbq_err('invalid', 'status'); end if;
  if p_status in ('rendered','mailed') and not coalesce(jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) between 1 and 18
       and not exists (select 1 from jsonb_array_elements(p_files) e where jsonb_typeof(e) <> 'string' or e #>> '{}' !~ '^[A-Za-z0-9_][A-Za-z0-9/_.-]{0,199}$' or e #>> '{}' ~ '\.\.'), false) then perform nbq_err('invalid', 'files'); end if;
  if p_status = 'failed' and (p_error is null or p_error = '') then perform nbq_err('invalid', 'error'); end if;
  select status into cur from digests where city = p_city and for_date = p_for for update;
  if not found then perform nbq_err('not_found'); end if;
  if p_status = 'mailed' and cur = 'snapshot' then perform nbq_err('invalid', 'order'); end if;   -- 没出图不能记「已发邮件」
  update digests set status = p_status,
    files = case when p_status = 'failed' then files else p_files end,
    error = case when p_status = 'failed' then left(p_error, 200) else null end,
    rendered_at = case when p_status = 'rendered' then now() else rendered_at end,
    mailed_at = case when p_status = 'mailed' then now() else mailed_at end
  where city = p_city and for_date = p_for;
end $$;

revoke execute on function digest_games(text, date, timestamptz), digest_snapshot(text, date), digest_get(text, date), digest_set_result(text, date, text, jsonb, text)
  from public, anon, authenticated, nbq_user, nbq_admin, nbq_viewer, nbq_service, nbq_digest;
grant execute on function digest_games(text, date, timestamptz), digest_snapshot(text, date) to nbq_service;
grant execute on function digest_get(text, date), digest_set_result(text, date, text, jsonb, text) to nbq_digest;

insert into schema_migrations(version) values ('20261126_digests') on conflict do nothing;
