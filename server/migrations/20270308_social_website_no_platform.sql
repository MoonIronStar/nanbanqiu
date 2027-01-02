-- 20270308 俱乐部官网候选：Tennis Australia / ClubSpark 平台页不拿来提官网（#1988）。可重复运行；只换一个函数，不改表、不改已有数据。
--   起因：球场的 social 页填了平台网址时，登记函数把它记成 club_site（20270193），官网候选取「站点根」就成了 https://play.tennis.com.au/，
--     人一点通过，这家的官网就变成平台首页。其余口径同 20270227；已经提过的这种候选不动，在待审核里驳回即可。
--   回退：重跑 20270227_social_website_candidates.sql。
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
              and x.url !~* '^https?://([^/?#]*\.)?(tennis\.com\.au|clubspark\.[a-z.]+)\.?(:[0-9]+)?([/?#]|$)'   -- 平台页：站点根是平台首页，不是这家的官网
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

insert into schema_migrations(version) values ('20270308_social_website_no_platform') on conflict do nothing;
