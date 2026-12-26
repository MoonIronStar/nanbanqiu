-- 游戏化 P3（方案 §5）：相遇与贡献时刻。成为球友、同一人第 3 / 10 场、标点通过、通过 5 个、你标的点有人写感受。
--   屏蔽过、设过「少遇到」的人不进任何庆祝面。只加不改，可重复执行。
create or replace function nbq_scan_social(p_uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare first_run boolean := not exists (select 1 from user_moments where user_id = p_uid and kind = 'init' and key = 'social');
        old timestamptz := now() - interval '2 days'; r record;
begin
  for r in
    with skip as (
      select blocked_id as id from blocks where blocker_id = p_uid
      union select blocker_id from blocks where blocked_id = p_uid
      union select target_id from player_prefs where user_id = p_uid and pref = 'less'),
    co as (
      select p.user_id as other, v.starts_at, ve.short_name as venue, row_number() over (partition by p.user_id order by v.starts_at, v.game_id) as n
      from v_counted_games v join game_participants p on p.game_id = v.game_id and p.user_id <> p_uid and p.status = 'approved'
      left join venues ve on ve.id = v.venue_id where v.user_id = p_uid),
    pins as (
      select id, layer, name, suburb, coalesce(reviewed_at, created_at) as at, row_number() over (order by coalesce(reviewed_at, created_at), id) as n
      from map_places where submitted_by = p_uid and status = 'verified')
    select 'partner' as kind, c.other::text || ':' || c.n as key, jsonb_build_object('n', c.n, 'name', u.nickname, 'venue', c.venue) as data, c.starts_at as at
      from co c join users u on u.id = c.other where c.n in (3, 10) and u.status = 'active' and c.other not in (select id from skip)
    union all select 'buddy', u.id::text, jsonb_build_object('name', u.nickname), b.created_at
      from buddies b join users u on u.id = case when b.user_a = p_uid then b.user_b else b.user_a end
      where p_uid in (b.user_a, b.user_b) and u.status = 'active' and u.id not in (select id from skip)
    union all select 'pin', id::text, jsonb_build_object('name', name, 'suburb', suburb, 'layer', layer), at from pins
    union all select 'mapper', '', '{}', at from pins where n = 5
    union all select 'pin_post', pl.id::text, jsonb_build_object('name', pl.name, 'suburb', pl.suburb, 'layer', pl.layer), min(s.publish_at)
      from pins pl join map_place_posts mp on mp.place_id = pl.id join sb_posts s on s.id = mp.post_id
      where s.user_id <> p_uid and s.status = 'visible' and s.deleted_at is null and s.publish_at <= now() and s.user_id not in (select id from skip)
      group by pl.id, pl.name, pl.suburb, pl.layer
  loop
    perform nbq_moment_put(p_uid, r.kind, r.key, r.data, r.at, first_run and r.at < old);
  end loop;
  if first_run then perform nbq_moment_put(p_uid, 'init', 'social', '{}', now(), true); end if;
end $$;
revoke execute on function nbq_scan_social(uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

create or replace function api_my_moments() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_uid();
begin
  if u is null or not exists (select 1 from users where id = u and status = 'active') then return '[]'::jsonb; end if;
  perform nbq_scan_play(u);
  perform nbq_scan_kind(u);
  perform nbq_scan_social(u);
  update user_moments set seen_at = now() where user_id = u and seen_at is null and created_at < now() - interval '14 days';
  return coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.happened_at desc) from (
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is null)
    union all
    (select * from user_moments where user_id = u and kind <> 'init' and seen_at is not null order by happened_at desc limit 200)) x), '[]'::jsonb);
end $$;

insert into schema_migrations(version) values ('20270125_moments_social') on conflict do nothing;
