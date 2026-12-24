-- 20270171 俱乐部活动：发布闸门（来源与开始时间）、后台补来源、区中心坐标不算距离、到期日错开、TA 平台不定期抓
-- 可重复运行；只改函数，不动已有数据（已上线的不受影响，到期复核时才要求来源）。
-- 回退：admin_social_verify / venue_social_brief / api_social_list / social_watchable 换回 20270151、20270141 里的定义；新函数留着无害。

-- 第三方汇总站和总会网站首页 / 短链不算来源（与 server/seed/social_seed.mjs 的 checkVerified 同口径）
create or replace function social_url_official(p text) returns boolean language sql immutable set search_path = public as $$
  select p ~* '^https?://[^/]+' and p !~* '^https?://([^/?#]*\.)?(melbourneplaygrounds\.com\.au|playsport\.com)\.?(:[0-9]+)?([/?#]|$)'
     and p !~* '^https?://(www\.)?tennis\.com\.au\.?(:[0-9]+)?(/[^/?#]*)?/?([?#].*)?$'
$$;
create or replace function social_source_ok(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from venue_sources x where x.id = p
    and (case when x.url is null then x.kind in ('phone', 'email', 'visit') else social_url_official(x.url) end))
$$;

create or replace function admin_social_source(p_no bigint, p_kind text, p_url text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s venue_sessions; u text := nullif(btrim(coalesce(p_url, '')), ''); sid uuid; nrev int;
begin
  if p_kind is null or p_kind not in ('club_site', 'clubspark', 'facebook', 'instagram', 'council', 'pdf', 'phone', 'email', 'visit') then perform nbq_err('invalid', 'kind'); end if;
  if u is null and p_kind not in ('phone', 'email', 'visit') then perform nbq_err('invalid', 'url'); end if;
  if u is not null and (char_length(u) > 500 or not social_url_official(u)) then perform nbq_err('invalid', 'url'); end if;
  select * into s from venue_sessions where no = p_no for update;
  if not found then perform nbq_err('not_found'); end if;
  perform nbq_admin_act('venue.review', s.venue_id::text, null, jsonb_build_object('action', 'social_source', 'session', p_no, 'kind', p_kind, 'url', u));
  if u is null then
    insert into venue_sources(venue_id, kind) values (s.venue_id, p_kind) returning id into sid;
  else
    insert into venue_sources(venue_id, url, kind) values (s.venue_id, u, p_kind)
      on conflict (venue_id, url) where url is not null do update set kind = excluded.kind returning id into sid;
  end if;
  update venue_sessions set source_id = sid, rev = rev + 1, updated_at = now() where id = s.id returning rev into nrev;
  return jsonb_build_object('no', p_no, 'rev', nrev);
end $$;

create or replace function admin_social_verify(p_no bigint, p_status text, p_next date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s venue_sessions; adm uuid; today date := mel_today(); nrev int;
begin
  if p_status not in ('draft', 'active', 'paused', 'seasonal_off', 'ended') then perform nbq_err('invalid', 'status'); end if;
  if p_next is not null and (p_next <= today or p_next > today + 366) then perform nbq_err('invalid', 'next'); end if;
  select * into s from venue_sessions where no = p_no for update;
  if not found then perform nbq_err('not_found'); end if;
  adm := nbq_admin_act('venue.review', s.venue_id::text, null, jsonb_build_object('action', 'social_verify', 'session', p_no, 'status', p_status));
  if p_status = 'active' and (s.access = 'unknown' or not exists (select 1 from venue_session_times t where t.session_id = s.id)) then perform nbq_err('invalid', 'access'); end if;
  -- 发布闸门：要有能回头查的来源（俱乐部 / 市政自己的网页，或电话 / 邮件 / 实地），时间规则里要写几点开始
  if p_status = 'active' and not social_source_ok(s.source_id) then perform nbq_err('invalid', 'source'); end if;
  if p_status = 'active' and not exists (select 1 from venue_session_times t where t.session_id = s.id and t.start_time is not null) then perform nbq_err('invalid', 'start'); end if;
  update venue_sessions set status = p_status, verified_at = case when p_status = 'ended' then verified_at else today end,
      next_check_at = case when p_status = 'ended' then null else coalesce(p_next, today + 75 + (s.no % 31)::int) end, rev = rev + 1, updated_at = now()
   where id = s.id returning rev into nrev;
  perform venue_social_sync(s.venue_id);
  return jsonb_build_object('no', p_no, 'status', p_status, 'rev', nrev);
end $$;

create or replace function venue_social_brief(v venues) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  -- 坐标只是区中心（suburb_centroid）时不给坐标：地图不打错点、不算假距离
  return jsonb_build_object('id', v.id, 'name', v.name, 'short_name', v.short_name, 'suburb', v.suburb,
    'lat', case when v.geo_source is distinct from 'suburb_centroid' then round(st_y(v.location::geometry)::numeric, 6) end,
    'lng', case when v.geo_source is distinct from 'suburb_centroid' then round(st_x(v.location::geometry)::numeric, 6) end,
    'surfaces', to_jsonb(v.surfaces), 'courts', v.courts, 'lights', v.lights);   -- 场地信息（#1776）；lights 默认 false = 不知道
end $$;

create or replace function api_social_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ct text; d0 date; nd int; lat float8; lng float8; km float8 := 15; here geography; acc text[]; aud text; everyone boolean; out jsonb;
begin
  perform social_gate();
  p := coalesce(p, '{}'::jsonb);
  if jsonb_typeof(p) <> 'object' then perform nbq_err('invalid'); end if;
  ct := coalesce(nullif(p->>'city', ''), 'melb');
  if not exists (select 1 from cities where key = ct) then perform nbq_err('not_found', 'city'); end if;
  if coalesce(p->>'date', '') !~ '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$' then perform nbq_err('invalid', 'date'); end if;
  begin d0 := coalesce(nullif(p->>'date', '')::date, city_today(ct)); exception when others then perform nbq_err('invalid', 'date'); end;
  if d0 < city_today(ct) - 1 or d0 > city_today(ct) + 60 then perform nbq_err('invalid', 'date'); end if;
  if p ? 'days' and (jsonb_typeof(p->'days') <> 'number' or (p->>'days') !~ '^[0-9]{1,2}$') then perform nbq_err('invalid', 'days'); end if;
  nd := coalesce((p->>'days')::int, 1);
  if nd not between 1 and 14 then perform nbq_err('invalid', 'days'); end if;
  if (p ? 'lat') <> (p ? 'lng') then perform nbq_err('invalid', 'location'); end if;
  if p ? 'lat' then
    if jsonb_typeof(p->'lat') <> 'number' or jsonb_typeof(p->'lng') <> 'number' then perform nbq_err('invalid', 'location'); end if;
    lat := (p->>'lat')::float8; lng := (p->>'lng')::float8;
    if lat not between -90 and 90 or lng not between -180 and 180 then perform nbq_err('invalid', 'location'); end if;
    here := st_setsrid(st_makepoint(lng, lat), 4326)::geography;
    if p ? 'km' then
      if jsonb_typeof(p->'km') <> 'number' then perform nbq_err('invalid', 'km'); end if;
      km := (p->>'km')::float8;
      if km not between 1 and 60 then perform nbq_err('invalid', 'km'); end if;
    end if;
  end if;
  if p ? 'access' then
    if jsonb_typeof(p->'access') <> 'array' then perform nbq_err('invalid', 'access'); end if;
    select array_agg(x) into acc from jsonb_array_elements_text(p->'access') x;
    if acc is null or not acc <@ array['drop_in','weekly_signup','season_team','booking','members','members_guest'] then perform nbq_err('invalid', 'access'); end if;
  end if;
  aud := nullif(p->>'audience', '');
  if aud is not null and aud not in ('all','women','men','seniors','juniors','beginners') then perform nbq_err('invalid', 'audience'); end if;
  if p ? 'all' and jsonb_typeof(p->'all') <> 'boolean' then perform nbq_err('invalid', 'all'); end if;
  everyone := coalesce((p->>'all')::boolean, false);
  select jsonb_agg(z.j order by z.on_date, z.start_time nulls last, z.m nulls last, z.no) into out from (
    select x.on_date, x.start_time, s.no, case when here is null or v.geo_source is not distinct from 'suburb_centroid' then null else st_distance(here, v.location) end as m,
      jsonb_build_object('no', s.no, 'title', s.title, 'title_zh', s.title_zh, 'kind', s.kind, 'access', s.access, 'visitors', s.visitors,
        'audience', to_jsonb(s.audience), 'level_band', s.level_band, 'fee_member', s.fee_member, 'fee_visitor', s.fee_visitor, 'first_free', s.first_free,
        'verified_at', s.verified_at, 'fresh', social_fresh(s.verified_at), 'date', x.on_date, 'start', to_char(x.start_time, 'HH24:MI'),
        'end', to_char(x.end_time, 'HH24:MI'), 'change', x.change, 'venue', venue_social_brief(v),
        'km', case when here is null or v.geo_source is not distinct from 'suburb_centroid' then null else round((st_distance(here, v.location) / 1000)::numeric, 1) end) as j
      from venue_sessions s join venues v on v.id = s.venue_id
      cross join lateral venue_session_slots(s.id, d0, d0 + nd - 1) x
     where s.status = 'active' and v.status = 'active' and coalesce(v.city, 'melb') = ct
       and s.verified_at >= mel_today() - 120   -- 超过 120 天没核对的不列（方案 §4.3；直接打开编号仍能看，带 stale 标记）
       and (everyone or s.visitors in ('yes', 'trial'))
       and (acc is null or s.access = any(acc))
       and (aud is null or aud = any(s.audience) or 'all' = any(s.audience))
       and (here is null or st_dwithin(here, v.location, km * 1000))
     limit 300) z;
  return jsonb_build_object('city', ct, 'from', d0, 'days', nd, 'items', coalesce(out, '[]'::jsonb));
end $$;

-- 定期抓取范围：Tennis Australia 平台（tennis.com.au / play.tennis.com.au / clubspark）拒绝自动访问、条款限制复制，不抓（server/social/fetch.mjs 同一口径）
create or replace function social_watchable(x venue_sources) returns boolean language sql stable security definer set search_path = public as $$
  select x.url is not null and x.kind in ('club_site', 'council', 'other')
     and x.url !~* '^https?://([^/?#]*\.)?(tennis\.com\.au|clubspark\.net|clubspark\.co\.uk|clubspark\.lta\.org\.uk|facebook\.com|instagram\.com)\.?(:[0-9]+)?([/?#]|$)'
     and exists (select 1 from venues v where v.id = x.venue_id and v.status = 'active')
     and (x.watch or exists (select 1 from venue_sessions s where s.venue_id = x.venue_id and s.status <> 'ended')) $$;

revoke execute on function social_url_official(text), social_source_ok(uuid), admin_social_source(bigint, text, text) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function social_url_official(text), social_source_ok(uuid) to nbq_service;
grant execute on function admin_social_source(bigint, text, text) to nbq_admin;

insert into schema_migrations(version) values ('20270171_venue_social_gate') on conflict do nothing;
