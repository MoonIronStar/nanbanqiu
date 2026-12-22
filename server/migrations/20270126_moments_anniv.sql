-- 游戏化 P4：周年时刻 + 时刻埋点登记。只加不改，可重复执行。
create or replace function nbq_scan_anniv(p_uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare r record; st jsonb; at timestamptz;
begin
  select created_at, date_part('year', age(now(), created_at))::int as years into r from users where id = p_uid;
  if coalesce(r.years, 0) < 1 then return; end if;
  if exists (select 1 from user_moments where user_id = p_uid and kind = 'anniv' and key = r.years::text) then return; end if;
  st := nbq_user_stats(p_uid); at := r.created_at + make_interval(years => r.years);
  -- 只认当年这一个；过了 14 天才第一次来的不补弹
  perform nbq_moment_put(p_uid, 'anniv', r.years::text, jsonb_build_object('n', r.years, 'games', st->'played', 'mates', st->'mates'), at, at < now() - interval '14 days');
end $$;
revoke execute on function nbq_scan_anniv(uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

create or replace function api_my_moments() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_uid();
begin
  if u is null or not exists (select 1 from users where id = u and status = 'active') then return '[]'::jsonb; end if;
  perform nbq_scan_play(u);
  perform nbq_scan_kind(u);
  perform nbq_scan_social(u);
  perform nbq_scan_anniv(u);
  update user_moments set seen_at = now() where user_id = u and seen_at is null and created_at < now() - interval '14 days';
  return coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.happened_at desc) from (
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is null)
    union all
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is not null order by happened_at desc limit 200)) x), '[]'::jsonb);
end $$;

insert into event_definitions (event, category, description, props, source, status, replaced_by) values
  ('moment_show','成长','时刻仪式卡 / 轻卡出现','kind, lv','client','active',null),
  ('moment_close','成长','关掉时刻','kind, ms','client','active',null),
  ('moment_share','成长','把「我的时刻」做成图片','action(make/save)','client','active',null)
on conflict (event) do nothing;

insert into schema_migrations(version) values ('20270126_moments_anniv') on conflict do nothing;
