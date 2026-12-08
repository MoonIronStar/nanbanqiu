-- 我的网球手帐 P1a-2（#992，ADR 0025 D1/D2，12-09）：六项自评 + 球局「先不写」两张表与接口；可重复运行，纯新增。
--   · 自评一人一天一行，当天重复提交 = 覆盖当天那行；历史全留（蛛网图比「现在 vs 约半年前」）
--   · 「先不写」存库不存本机（换设备不能又冒出来）；球局归属校验同 api_growth_save
--   · 只 create or replace 小函数 api_growth_get / nbq_growth_export / nbq_growth_wipe，不动 api_export_me、job_anonymize_deleted
create table if not exists growth_assessments (
  user_id     uuid not null references users(id) on delete cascade,
  assessed_on date not null,
  serve       smallint check (serve between 1 and 5),
  forehand    smallint check (forehand between 1 and 5),
  backhand    smallint check (backhand between 1 and 5),
  volley      smallint check (volley between 1 and 5),
  footwork    smallint check (footwork between 1 and 5),
  mental      smallint check (mental between 1 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, assessed_on)
);
create table if not exists growth_skips (
  user_id    uuid not null references users(id) on delete cascade,
  game_id    uuid not null references games(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
alter table growth_assessments enable row level security; alter table growth_skips enable row level security;
drop policy if exists svc_all on growth_assessments; create policy svc_all on growth_assessments to nbq_service using (true) with check (true);
drop policy if exists own_read on growth_assessments; create policy own_read on growth_assessments for select to nbq_user using (user_id = nbq_uid());
drop policy if exists svc_all on growth_skips; create policy svc_all on growth_skips to nbq_service using (true) with check (true);
drop policy if exists own_read on growth_skips; create policy own_read on growth_skips for select to nbq_user using (user_id = nbq_uid());
revoke all on growth_assessments, growth_skips from public, anon, authenticated, nbq_user;
grant select on growth_assessments, growth_skips to nbq_user;
grant all on growth_assessments, growth_skips to nbq_service;

create or replace function nbq_growth_assess_of(p_user uuid) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(a) - 'user_id' order by a.assessed_on), '[]') from growth_assessments a where a.user_id = p_user $$;
create or replace function nbq_growth_skips_of(p_user uuid) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(s.game_id order by s.created_at), '[]') from growth_skips s where s.user_id = p_user $$;
create or replace function nbq_growth_export(p_user uuid) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('logs', (select coalesce(jsonb_agg(nbq_growth_one(l.id) order by l.played_on, l.created_at), '[]') from growth_logs l where l.user_id = p_user),
    'assessments', nbq_growth_assess_of(p_user), 'skips', nbq_growth_skips_of(p_user)) $$;
create or replace function nbq_growth_wipe(p_now timestamptz) returns void language sql set search_path = public as $$
  delete from growth_logs l using users u where u.id = l.user_id and u.anonymized_at = p_now;   -- 笔记、体会级联
  delete from growth_assessments a using users u where u.id = a.user_id and u.anonymized_at = p_now;
  delete from growth_skips s using users u where u.id = s.user_id and u.anonymized_at = p_now $$;

create or replace function api_growth_get() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  return jsonb_build_object('logs', (select coalesce(jsonb_agg(nbq_growth_one(l.id) order by l.played_on desc, l.created_at desc), '[]') from growth_logs l where l.user_id = u),
    'assess', nbq_growth_assess_of(u), 'skips', nbq_growth_skips_of(u));
end $$;

-- 自评：六项各 1–5 或空，至少一项；当天（墨尔本）一行，重复提交覆盖
create or replace function api_growth_assess(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); k text; v smallint[] := '{}'; x jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then perform nbq_err('invalid', 'body'); end if;
  foreach k in array array['serve', 'forehand', 'backhand', 'volley', 'footwork', 'mental'] loop
    x := p->k;
    if x is null or jsonb_typeof(x) = 'null' then v := v || null::smallint;
    elsif jsonb_typeof(x) = 'number' and (x #>> '{}') in ('1', '2', '3', '4', '5') then v := v || (x #>> '{}')::smallint;
    else perform nbq_err('invalid', k); end if;
  end loop;
  if (select count(*) from unnest(v) e where e is not null) = 0 then perform nbq_err('invalid', 'empty'); end if;
  insert into growth_assessments as a (user_id, assessed_on, serve, forehand, backhand, volley, footwork, mental)
    values (u, mel_today(), v[1], v[2], v[3], v[4], v[5], v[6])
    on conflict (user_id, assessed_on) do update set serve = excluded.serve, forehand = excluded.forehand, backhand = excluded.backhand,
      volley = excluded.volley, footwork = excluded.footwork, mental = excluded.mental, updated_at = now();
  return (select to_jsonb(a) - 'user_id' from growth_assessments a where a.user_id = u and a.assessed_on = mel_today());
end $$;

-- 先不写：只收自己发起 / 已通过参与、未取消且已结束的球局；重复点不报错
create or replace function api_growth_skip(p_game uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  if not exists (select 1 from games g where g.id = p_game and g.status <> 'cancelled' and g.starts_at + make_interval(mins => g.duration_min) <= now()
      and (g.host_id = u or exists (select 1 from game_participants x where x.game_id = g.id and x.user_id = u and x.status = 'approved'))) then perform nbq_err('invalid', 'game_id'); end if;
  insert into growth_skips (user_id, game_id) values (u, p_game) on conflict do nothing;
  return true;
end $$;
revoke execute on function nbq_growth_assess_of(uuid), nbq_growth_skips_of(uuid), api_growth_assess(jsonb), api_growth_skip(uuid) from public, anon, authenticated;
grant execute on function api_growth_assess(jsonb), api_growth_skip(uuid) to nbq_user;
grant execute on function nbq_growth_assess_of(uuid), nbq_growth_skips_of(uuid), api_growth_assess(jsonb), api_growth_skip(uuid) to nbq_service;
insert into schema_migrations(version) values ('20261209_growth_assess') on conflict do nothing;
