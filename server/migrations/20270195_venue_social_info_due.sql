-- 20270195 俱乐部资料核对日与到期复核（方案 §12.5 第 7 项）。可重复运行；加一张表、一个触发器、两个函数。
--   字段组 website / phone / email / social：各记核对日和来源网址；没核对过或超过 180 天 = 该复核（只算有未结束活动的球场）。
--   记核对日只发生在人手上：后台改了这几个字段（通过建议 / 直接改），或点「核对过」。导入和抓取不算。
--   回退：drop trigger social_info_checked on venues；表和函数留着无害。
create table if not exists venue_info_checks (
  venue_id   uuid not null references venues(id) on delete cascade,
  grp        text not null check (grp in ('website', 'phone', 'email', 'social')),
  checked_at date not null,
  source_url text,
  primary key (venue_id, grp)
);
alter table venue_info_checks enable row level security;
drop policy if exists svc_all on venue_info_checks;
create policy svc_all on venue_info_checks to nbq_service using (true) with check (true);
revoke all on venue_info_checks from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant all on venue_info_checks to nbq_service;

create or replace function social_info_value(v venues, p_grp text) returns text language sql immutable set search_path = public as $$
  select case p_grp when 'website' then v.website_url when 'phone' then v.contact_phone when 'email' then v.contact_email when 'social' then v.social_url end $$;

create or replace function social_info_checked_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then return null; end if;
  insert into venue_info_checks(venue_id, grp, checked_at, source_url)
  select new.id, g, mel_today(), new.website_url from unnest(array['website', 'phone', 'email', 'social']) g
   where social_info_value(new, g) is distinct from social_info_value(old, g)
  on conflict (venue_id, grp) do update set checked_at = excluded.checked_at, source_url = excluded.source_url;
  return null;
end $$;
drop trigger if exists social_info_checked on venues;
create trigger social_info_checked after update of website_url, contact_phone, contact_email, social_url on venues for each row execute function social_info_checked_trg();

create or replace function admin_social_info_due() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  return (with due as (
    select v.id, v.name, g.grp, social_info_value(v, g.grp) as value, c.checked_at
      from venues v cross join unnest(array['website', 'phone', 'email', 'social']) g(grp)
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
  insert into venue_info_checks(venue_id, grp, checked_at, source_url) values (p_venue, p_grp, mel_today(), v.website_url)
  on conflict (venue_id, grp) do update set checked_at = excluded.checked_at, source_url = excluded.source_url;
  return jsonb_build_object('venue_id', p_venue, 'grp', p_grp);
end $$;

revoke execute on function social_info_value(venues, text), social_info_checked_trg(), admin_social_info_due(), admin_social_info_check(uuid, text) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function admin_social_info_due() to nbq_admin, nbq_viewer;
grant execute on function admin_social_info_check(uuid, text) to nbq_admin;

insert into schema_migrations(version) values ('20270195_venue_social_info_due') on conflict do nothing;
