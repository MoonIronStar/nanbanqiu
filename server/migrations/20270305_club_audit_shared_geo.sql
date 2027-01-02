-- 20270305 俱乐部资料盘点：和别家球场坐标相同（10 米内）的也算「待核」（#1988 第 4 项）。可重复运行；只换一个只读函数，不改任何数据。
--   起因：初始名录按名字匹配坐标时丢了 North / East / United 这类词，28 对球场落在同一个点，标的却是「已核对」，East Camberwell、Coburg 等因此偏了 1–2 公里。
--   真在同一块地的（Kew 和 Victoria Park）也会列出来：盘点不算问题、不影响退出码，人看过即可。其余口径同 20270223。回退：重跑 20270223_club_audit.sql。
create or replace function svc_club_audit() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return (with v as (
    select v.id, v.name, v.geo_source, exists (select 1 from venues o where o.id <> v.id and o.status = 'active' and st_dwithin(o.location, v.location, 10)) as shared, v.address, v.courts, v.surfaces, v.visitor, v.booking_url, v.booking_method,
           v.website_url, coalesce(v.contact_phone, v.contact_email, v.contact_form_url) as contact,
           (select max(c.checked_at) from venue_info_checks c where c.venue_id = v.id and c.grp = 'website') as web_checked,
           (select max(c.checked_at) from venue_info_checks c where c.venue_id = v.id and c.grp in ('phone', 'email')) as contact_checked,
           (select count(*) from venue_sessions s where s.venue_id = v.id and s.status <> 'ended') as sessions
      from venues v
     where exists (select 1 from venue_sessions s where s.venue_id = v.id and s.status <> 'ended')),
  f as (
    select id, name, sessions, jsonb_build_object(
      'geo', case when geo_source in ('google', 'admin') and not shared then 'ok' else 'check' end,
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

insert into schema_migrations(version) values ('20270305_club_audit_shared_geo') on conflict do nothing;
