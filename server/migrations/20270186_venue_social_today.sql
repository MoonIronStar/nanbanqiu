-- 20270186 俱乐部活动：库里算「今天该列几场」，给每日检查对照公开接口（ClubSocial_数据与运营方案 §9d「上线后探测」）
-- 口径和 api_social_list 的默认一样：上线、球场在用、120 天内核对过、外人能去（yes / trial）、今天有场次。
-- 可重复运行；纯新增一个只读函数，不改数据。回退：drop function svc_social_today(text);
create or replace function svc_social_today(p_city text default 'melb') returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('date', city_today(p_city), 'n', (select count(*)::int
      from venue_sessions s join venues v on v.id = s.venue_id
      cross join lateral venue_session_slots(s.id, city_today(p_city), city_today(p_city)) x
     where s.status = 'active' and v.status = 'active' and coalesce(v.city, 'melb') = p_city
       and s.verified_at >= mel_today() - 120 and s.visitors in ('yes', 'trial'))) $$;
revoke execute on function svc_social_today(text) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_today(text) to nbq_service, nbq_collector;

insert into schema_migrations(version) values ('20270186_venue_social_today') on conflict do nothing;
