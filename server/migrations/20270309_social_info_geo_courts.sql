-- 20270309 俱乐部资料核对日补上坐标和场地数（#1988；总方案 §0.5「A 信息」：场地有来源和核对日、到期复核在跑）。可重复运行；不改已有数据。
--   20270304 起坐标、场地数也走审核，但没有核对日：导入时标成「已核对」的坐标有偏 1–2 公里的，也永远不会再提醒。
--   字段组多两个：geo（区中心估值不算有值，资料盘点另列「待核」）、courts。口径同 20270195：人在后台改或点「核对过」才记，180 天到期。
--   来源网址：通过候选时记候选的依据网址；后台直接改的没有网址。其余字段组照旧。
--   回退：重跑 20270195 里的四个函数和触发器；约束放宽着无害。
alter table venue_info_checks drop constraint if exists venue_info_checks_grp_check;
alter table venue_info_checks add constraint venue_info_checks_grp_check check (grp in ('website', 'phone', 'email', 'social', 'geo', 'courts'));

create or replace function social_info_value(v venues, p_grp text) returns text language sql immutable set search_path = public as $$
  select case p_grp when 'website' then v.website_url when 'phone' then v.contact_phone when 'email' then v.contact_email when 'social' then v.social_url
    when 'courts' then v.courts::text
    when 'geo' then case when v.geo_source in ('google', 'admin') then round(st_y(v.location::geometry)::numeric, 6) || ',' || round(st_x(v.location::geometry)::numeric, 6) end end $$;

create or replace function social_info_checked_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then return null; end if;
  insert into venue_info_checks(venue_id, grp, checked_at, source_url)
  select new.id, g, mel_today(), case when g not in ('geo', 'courts') then new.website_url
      -- 正在通过的那条候选：新值和刚写进去的一样
      else (select s.evidence->>'url' from venue_suggestions s where s.venue_id = new.id and s.op = 'update' and s.status in ('pending', 'applied')
               and case g when 'courts' then s.changes->'courts'->>'new' = new.courts::text
                     else round((s.changes->'geo'->'new'->>'lat')::numeric, 6) || ',' || round((s.changes->'geo'->'new'->>'lng')::numeric, 6) = social_info_value(new, 'geo') end
             order by s.created_at desc limit 1) end
    from unnest(array['website', 'phone', 'email', 'social', 'geo', 'courts']) g
   where social_info_value(new, g) is distinct from social_info_value(old, g)
  on conflict (venue_id, grp) do update set checked_at = excluded.checked_at, source_url = excluded.source_url;
  return null;
end $$;
drop trigger if exists social_info_checked on venues;
create trigger social_info_checked after update of website_url, contact_phone, contact_email, social_url, courts, location, geo_source on venues for each row execute function social_info_checked_trg();

create or replace function admin_social_info_due() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  return (with due as (
    select v.id, v.name, g.grp, social_info_value(v, g.grp) as value, c.checked_at
      from venues v cross join unnest(array['website', 'phone', 'email', 'social', 'geo', 'courts']) g(grp)
      left join venue_info_checks c on c.venue_id = v.id and c.grp = g.grp
     where social_info_value(v, g.grp) is not null and (c.checked_at is null or c.checked_at < mel_today() - 180)
       and exists (select 1 from venue_sessions s where s.venue_id = v.id and s.status <> 'ended')),
  z as (select id, name, jsonb_agg(jsonb_build_object('grp', grp, 'value', value, 'checked_at', checked_at) order by grp) as fields,
               min(coalesce(checked_at, date '2000-01-01')) as oldest from due group by id, name)
    select jsonb_build_object('total', (select count(*) from z),
      'items', coalesce((select jsonb_agg(jsonb_build_object('venue_id', id, 'name', name, 'fields', fields) order by oldest, name)
                           from (select * from z order by oldest, name limit 10) t), '[]'::jsonb)));
end $$;

create or replace function admin_social_info_check(p_venue uuid, p_grp text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v venues;
begin
  perform nbq_admin_act('venue.review', p_venue::text, null, jsonb_build_object('action', 'social_info_check', 'grp', p_grp));
  select * into v from venues where id = p_venue;
  if not found then perform nbq_err('not_found', 'venue'); end if;
  if social_info_value(v, p_grp) is null then perform nbq_err('invalid', 'grp'); end if;
  insert into venue_info_checks(venue_id, grp, checked_at, source_url) values (p_venue, p_grp, mel_today(), case when p_grp not in ('geo', 'courts') then v.website_url end)
  on conflict (venue_id, grp) do update set checked_at = excluded.checked_at,
    source_url = case when excluded.grp in ('geo', 'courts') then venue_info_checks.source_url else excluded.source_url end;   -- 坐标 / 场地数：再核一次，依据网址留着
  return jsonb_build_object('venue_id', p_venue, 'grp', p_grp);
end $$;

insert into schema_migrations(version) values ('20270309_social_info_geo_courts') on conflict do nothing;
