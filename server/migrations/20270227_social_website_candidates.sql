-- 20270227 俱乐部官网候选（俱乐部模块执行计划 A2）：库里官网空着、但俱乐部自己的网页读得到 → 提一条「官网」建议进后台待审核，人点通过才写（ADR 0036）。
--   取值：那个来源网址的站点根（https://主机/）；挂在共享建站平台上的（sites.google.com、wixsite 等）用来源网址原样，免得提成平台首页。
--   条件：球场 active、官网为空；来源是 club_site、官方网址（social_url_official）、不是政府站、上次读到了（fetch_status = ok、fail_count = 0）；
--   同一球场提过同一个值（不管通过还是驳回）不再提；off_social_club 开着时不提（同 20270194）。
--   抓取作业（server/social/watch.mjs）每次写库运行后调一次，试跑不调。可重复运行；不改现有数据；回退：drop function svc_social_website_candidates(text)。
create or replace function svc_social_website_candidates(p_run text default null) returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; c record;
begin
  if p_run is not null and p_run !~ '^[0-9A-Za-z:._-]{1,40}$' then perform nbq_err('invalid', 'run'); end if;
  if exists (select 1 from app_switches where key = 'off_social_club' and is_on) then return 0; end if;
  for c in select distinct on (v.id) v.id as venue_id, x.url,
                  case when x.url ~* '^https?://([^/?#]*\.)?(sites\.google\.com|wixsite\.com|weebly\.com|squarespace\.com|wordpress\.com|teamapp\.com|revolutionise\.com\.au|sportstg\.com)([:/?#]|$)'
                       then x.url else substring(x.url from '^(https?://[^/?#]+)') || '/' end as val
             from venues v join venue_sources x on x.venue_id = v.id
            where v.status = 'active' and v.website_url is null
              and x.kind = 'club_site' and x.url is not null and social_url_official(x.url) and not social_url_gov(x.url)
              and x.fetch_status = 'ok' and coalesce(x.fail_count, 0) = 0
            order by v.id, x.created_at, x.id
  loop
    continue when char_length(c.val) > 300 or c.val !~ '^https?://';
    continue when exists (select 1 from venue_suggestions g where g.venue_id = c.venue_id and lower(g.changes->'website_url'->>'new') = lower(c.val));
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (c.venue_id, null, jsonb_build_object('v', 2), 'machine', 'venue', c.venue_id, 'update',
            jsonb_build_object('website_url', jsonb_build_object('old', null, 'new', c.val)),
            jsonb_strip_nulls(jsonb_build_object('kind', 'club_site', 'url', c.url, 'note', '库里官网空着，俱乐部自己的网页读得到', 'run', p_run)));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function svc_social_website_candidates(text) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_website_candidates(text) to nbq_service, nbq_collector;

insert into schema_migrations(version) values ('20270227_social_website_candidates') on conflict do nothing;
