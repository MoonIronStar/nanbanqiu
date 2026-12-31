-- 20270223 俱乐部资料盘点（俱乐部模块执行计划 A1）。可重复运行；只加一个只读函数，不改任何数据。
--   范围：有未结束活动的球场（Club Social 涉及的俱乐部）。每家逐项给「有 / 缺 / 待核」：
--     坐标：google / admin = 有，区中心估值 = 待核；官网、联系方式：有值但没核对过或超过 180 天 = 待核（同 20270195 的口径）；
--     地址、场地数、场地类型、外来球友、订场方式：有值 = 有，空 = 缺（这几项没有核对日）。
--   每日检查（server/social/check.mjs）调它出报告，不算问题、不影响退出码。回退：drop function svc_club_audit()。
create or replace function svc_club_audit() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return (with v as (
    select v.id, v.name, v.geo_source, v.address, v.courts, v.surfaces, v.visitor, v.booking_url, v.booking_method,
           v.website_url, coalesce(v.contact_phone, v.contact_email, v.contact_form_url) as contact,
           (select max(c.checked_at) from venue_info_checks c where c.venue_id = v.id and c.grp = 'website') as web_checked,
           (select max(c.checked_at) from venue_info_checks c where c.venue_id = v.id and c.grp in ('phone', 'email')) as contact_checked,
           (select count(*) from venue_sessions s where s.venue_id = v.id and s.status <> 'ended') as sessions
      from venues v
     where exists (select 1 from venue_sessions s where s.venue_id = v.id and s.status <> 'ended')),
  f as (
    select id, name, sessions, jsonb_build_object(
      'geo', case when geo_source in ('google', 'admin') then 'ok' else 'check' end,
      'address', case when nullif(trim(address), '') is null then 'missing' else 'ok' end,
      'courts', case when courts is null then 'missing' else 'ok' end,
      'surfaces', case when cardinality(surfaces) = 0 then 'missing' else 'ok' end,
      'visitor', case when visitor is null then 'missing' else 'ok' end,
      'booking', case when booking_url is null and nullif(trim(booking_method), '') is null then 'missing' else 'ok' end,
      'website', case when website_url is null then 'missing' when web_checked is null or web_checked < mel_today() - 180 then 'check' else 'ok' end,
      'contact', case when contact is null then 'missing' when contact_checked is null or contact_checked < mel_today() - 180 then 'check' else 'ok' end) as fields
      from v)
  select jsonb_build_object(
    'clubs', (select count(*) from f),
    'summary', coalesce((select jsonb_object_agg(k, jsonb_build_object('ok', ok, 'check', ck, 'missing', ms))
                           from (select e.key as k, count(*) filter (where e.value = 'ok') as ok, count(*) filter (where e.value = 'check') as ck,
                                        count(*) filter (where e.value = 'missing') as ms
                                   from f cross join jsonb_each_text(f.fields) e group by e.key) z), '{}'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'sessions', sessions, 'fields', fields) order by name) from f), '[]'::jsonb)));
end $$;

revoke execute on function svc_club_audit() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_club_audit() to nbq_service, nbq_collector;

insert into schema_migrations(version) values ('20270223_club_audit') on conflict do nothing;
