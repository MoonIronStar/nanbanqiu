-- 游戏化收尾（docs/design/美好时刻_游戏化方案.md §7）：① 徽章白名单加 five / first_kind / newbie_friend / first_pin；
--   ② 不预告的小惊喜：新年第一天打的一场、澳网正赛期间打的一场（墨尔本 / 悉尼按各自当地日期）。只加不改，可重复执行。
create or replace function api_badges_claim(p_codes text[]) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  if p_codes is null or coalesce(array_length(p_codes, 1), 0) > 20 then perform nbq_err('invalid', 'codes'); end if;
  insert into user_badges (user_id, code)
    select distinct u, c from unnest(p_codes) c
    where c = any (array['first','ten','fifty','hundred','host10','night','early','surface','explorer','streak','kudos','partner','five','first_kind','newbie_friend','first_pin'])
  on conflict (user_id, code) do nothing;
end $$;

-- 和足迹同口径：结束满 48 小时才算；第一次扫时两天前的静默记为已看。每种每年一次
create or replace function nbq_scan_surprise(p_uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare first_run boolean := not exists (select 1 from user_moments where user_id = p_uid and kind = 'init' and key = 'surprise');
        old timestamptz := now() - interval '2 days'; r record;
begin
  for r in
    with c as (
      select ve.short_name as venue, v.starts_at, (v.starts_at at time zone city_tz(ve.city))::date as d
      from v_counted_games v join venues ve on ve.id = v.venue_id join games g on g.id = v.game_id
      where v.user_id = p_uid and g.starts_at + make_interval(mins => g.duration_min) <= now() - interval '48 hours'),
    hit as (
      select 'newyear:' || extract(year from d)::int as key, venue, starts_at from c where extract(month from d) = 1 and extract(day from d) = 1 and d >= date '2027-01-01'
      union all
      -- 澳网正赛日期按年登记（官网公布后加一行）
      select 'ao:' || a.y, c.venue, c.starts_at from c join (values (2027, date '2027-01-17', date '2027-01-31')) a(y, d0, d1) on c.d between a.d0 and a.d1)
    select distinct on (key) key, venue, starts_at from hit order by key, starts_at
  loop
    perform nbq_moment_put(p_uid, 'surprise', r.key, jsonb_build_object('venue', r.venue), r.starts_at, first_run and r.starts_at < old);
  end loop;
  if first_run then perform nbq_moment_put(p_uid, 'init', 'surprise', '{}', now(), true); end if;
end $$;
revoke execute on function nbq_scan_surprise(uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

create or replace function api_my_moments() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_uid();
begin
  if u is null or not exists (select 1 from users where id = u and status = 'active') then return '[]'::jsonb; end if;
  perform nbq_scan_play(u);
  perform nbq_scan_kind(u);
  perform nbq_scan_social(u);
  perform nbq_scan_anniv(u);
  perform nbq_scan_surprise(u);
  update user_moments set seen_at = now() where user_id = u and seen_at is null and created_at < now() - interval '14 days';
  return coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.happened_at desc) from (
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is null)
    union all
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is not null order by happened_at desc limit 200)) x), '[]'::jsonb);
end $$;

insert into schema_migrations(version) values ('20270160_moments_extra') on conflict do nothing;
