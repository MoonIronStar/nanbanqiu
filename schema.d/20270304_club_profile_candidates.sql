-- 20270304 俱乐部资料候选（#1988 第 3 项）：坐标、场地数、座机 → 进后台待审核（origin machine），人点通过才写；ADR 0036 不变。
--   1. venue_social_write 多认两项：courts（1–40）、geo {lat, lng, source?}；别的写法、别的字段照旧。撤回 = 写回旧值（geo 旧值带原来的 geo_source）。
--   2. 候选在下面的清单里：坐标和片数来自 OpenStreetMap（© OpenStreetMap contributors，ODbL；2026-12-23 的数据），片数只取「俱乐部地块内画出的片数」；地址、片数另有市政 / 俱乐部页面对过的写在依据里。不存谷歌坐标。
--   3. Brighton Tennis Club 认错了俱乐部：采集时读的是南澳同名俱乐部（Torr Ave / Jetty Rd），给它没结束的活动各提一条「不办了」，不直接改。
--   按 venues.name + suburb 找球场，找不到就跳过；同一个值提过（不管结果）不再提；和现值一样不提。可重复运行。
--   回退：驳回批次 club-profile-20270102；函数换回 20261231 里的定义（先撤回已通过的坐标 / 场地数）。
create or replace function venue_social_write(p_venue uuid, ch jsonb) returns void language plpgsql security definer set search_path = public as $$
declare v venues; g jsonb := ch->'geo'; la float8; ln float8;
begin
  select * into v from venues where id = p_venue for update;
  if not found then perform nbq_err('not_found', 'venue'); end if;
  if ch ? 'geo' then
    if jsonb_typeof(g) is distinct from 'object' or jsonb_typeof(g->'lat') is distinct from 'number' or jsonb_typeof(g->'lng') is distinct from 'number'
       or coalesce(g->>'source', 'admin') not in ('admin', 'google', 'suburb_centroid') then perform nbq_err('invalid', 'geo'); end if;
    la := (g->>'lat')::float8; ln := (g->>'lng')::float8;
    if la not between -44 and -10 or ln not between 112 and 154 then perform nbq_err('invalid', 'geo'); end if;   -- 同 admin_venue_geo：只收澳大利亚境内
  end if;
  v := jsonb_populate_record(v, ch);
  if ch ? 'courts' and v.courts not between 1 and 40 then perform nbq_err('invalid', 'courts'); end if;
  update venues set website_url = v.website_url, platform = v.platform, platform_slug = v.platform_slug, social_url = v.social_url,
      contact_email = v.contact_email, contact_phone = v.contact_phone, contact_form_url = v.contact_form_url, parking_note = v.parking_note,
      transport_note = v.transport_note, social_state = v.social_state, social_checked_at = v.social_checked_at, courts = v.courts
   where id = p_venue;
  if ch ? 'geo' then
    update venues set location = st_setsrid(st_makepoint(ln, la), 4326)::geography, geo_source = coalesce(g->>'source', 'admin') where id = p_venue;
  end if;
end $$;

-- 空库（没有球场）整段跳过
do $$ begin
if not exists (select 1 from venues) then return; end if;
insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
select v.id, null, jsonb_build_object('v', 2), 'machine', 'venue', v.id, 'update',
       jsonb_build_object(x.field, jsonb_build_object('old', o.val, 'new', x.val)),
       jsonb_build_object('kind', 'other', 'url', x.url, 'note', x.note || '（核对日 2027-01-02）', 'run', 'club-profile-20270102')
  from (values
  -- 坐标
  ('Altona Meadows Tennis Club', 'Altona Meadows', 'geo', '-37.863624 144.779072', 'https://www.openstreetmap.org/way/504478592', '地图上叫 Laverton Park Tennis Club（官网 lptc.org.au 同一家），2 Merton Street；名字要不要改请一并看'),
  ('Diggers Rest Tennis Club', 'Diggers Rest', 'geo', '-37.619926 144.707208', 'https://www.openstreetmap.org/way/528956207', 'Diggers Rest Recreation Reserve 里的 4 片场；市政府目录写 48 Plumpton Road'),
  ('Mornington Tennis Club', 'Mornington', 'geo', '-38.236342 145.054061', 'https://www.openstreetmap.org/way/28483951', 'Civic Reserve 里的网球场；市政府目录写 350 Dunns Road'),
  ('Yamala Park Tennis Club', 'Frankston South', 'geo', '-38.165803 145.104464', 'https://www.openstreetmap.org/way/872147456', '地图上同名俱乐部的 4 片场；俱乐部页面写 1 Bowes Street'),
  ('Crib Point Tennis Club', 'Crib Point', 'geo', '-38.360063 145.205245', 'https://www.openstreetmap.org/way/143518069', '把握较低：Crib Point Recreation Reserve 里的网球场地块，没标俱乐部名；市政府目录写 1 Colin Parade，通过前看一眼地图'),
  ('Coburg Tennis Club', 'Coburg', 'geo', '-37.740963 144.954117', 'https://www.openstreetmap.org/way/18954222', '现有坐标附近没有球场，差约 1.6 公里；俱乐部页面写 Bellevue / Victoria 街口，地图上在 Bush Reserve'),
  ('East Camberwell Tennis Club', 'Camberwell', 'geo', '-37.831271 145.071487', 'https://www.openstreetmap.org/way/307805938', '现有坐标落在约 1.2 公里外的另一家（地图上叫 Camberwell Tennis Club）；俱乐部页面写 2A Spencer Road，Riversdale Park'),
  ('North Kew Tennis Club', 'Kew', 'geo', '-37.791237 145.039631', 'https://www.openstreetmap.org/way/506204946', '现有坐标差约 1.5 公里；俱乐部页面写 177-179 Willsmere Road，和地图上的会所一致'),
  ('East Croydon Kilsyth Tennis Club', 'Croydon', 'geo', '-37.792117 145.303371', 'https://www.openstreetmap.org/node/12054106420', '现有坐标差约 2 公里；市政府目录写 119-131 Hull Road（Sabato Street 路口），和地图上一致'),
  -- 场地数：俱乐部 / 市政府写明的
  ('Altona Meadows Tennis Club', 'Altona Meadows', 'courts', '6', 'https://www.melbourneplaygrounds.com.au/laverton-park-tennis-club-altona-meadows', '第三方目录写硬地 4 片、人工草 2 片，地图上也是 6 片'),
  ('Diggers Rest Tennis Club', 'Diggers Rest', 'courts', '4', 'https://play.tennis.com.au/diggersresttennisclub', '俱乐部页面写 4 片，地图上也是 4 片'),
  ('Mornington Tennis Club', 'Mornington', 'courts', '12', 'https://play.tennis.com.au/MorningtonTennisCentre/Contact/OurFacilities', '俱乐部设施页写 12 片红土；地图上只画了 4 片'),
  ('Yamala Park Tennis Club', 'Frankston South', 'courts', '4', 'https://play.tennis.com.au/YamalaParkTennisClub', '俱乐部页面写 4 片，地图上也是 4 片'),
  ('Crib Point Tennis Club', 'Crib Point', 'courts', '4', 'https://www.mornpen.vic.gov.au/Services/Communities/Community-Directory/Crib-Point-Tennis-Club-Inc', '市政府目录写 4 片'),
  ('Coburg Tennis Club', 'Coburg', 'courts', '6', 'https://play.tennis.com.au/CoburgTennisClub', '俱乐部页面写 6 片（另有 1 片儿童场不算），地图上也是 6 片'),
  ('East Camberwell Tennis Club', 'Camberwell', 'courts', '8', 'https://www.tennis.com.au/ectc/', '俱乐部页面写 8 片（6 片红土、2 片人造草），地图上也是 8 片'),
  -- 场地数：只有地图
  ('Banyule Tennis Club', 'Heidelberg', 'courts', '6', 'https://www.openstreetmap.org/way/138525173', null),
  ('Beaconsfield Tennis Club', 'Beaconsfield', 'courts', '4', 'https://www.openstreetmap.org/way/1460030201', null),
  ('Bundoora Tennis Club', 'Bundoora', 'courts', '8', 'https://www.openstreetmap.org/way/485522416', null),
  ('Carlton Gardens Tennis Club', 'Carlton', 'courts', '4', 'https://www.openstreetmap.org/way/33005160', null),
  ('Clarinda Tennis Club', 'Clarinda', 'courts', '6', 'https://www.openstreetmap.org/way/461131574', null),
  ('Eaglemont Tennis Club', 'Eaglemont', 'courts', '10', 'https://www.openstreetmap.org/way/47345623', null),
  ('Elsternwick Park Tennis Centre', 'Brighton', 'courts', '8', 'https://www.openstreetmap.org/way/46109250', null),
  ('Eltham Tennis Club', 'Eltham', 'courts', '10', 'https://www.openstreetmap.org/way/48157286', null),
  ('Fitzroy Tennis Club', 'Fitzroy', 'courts', '6', 'https://www.openstreetmap.org/way/24489878', null),
  ('Hawksburn Tennis Club', 'South Yarra', 'courts', '3', 'https://www.openstreetmap.org/way/1525684528', null),
  ('Kew Tennis Club', 'Kew', 'courts', '6', 'https://www.openstreetmap.org/way/28222646', null),
  ('Knox City Tennis Club', 'Wantirna', 'courts', '8', 'https://www.openstreetmap.org/way/33433308', null),
  ('North Balwyn Tennis Club', 'Balwyn North', 'courts', '8', 'https://www.openstreetmap.org/way/306526046', null),
  ('North Box Hill Tennis Club', 'Box Hill North', 'courts', '6', 'https://www.openstreetmap.org/way/338312846', null),
  ('Patterson Lakes Tennis Club', 'Patterson Lakes', 'courts', '3', 'https://www.openstreetmap.org/way/345411902', null),
  ('Yarraville Tennis Club', 'Yarraville', 'courts', '8', 'https://www.openstreetmap.org/way/481169084', null),
  -- 座机（手机号、个人邮箱不收）
  ('Beaconsfield Tennis Club', 'Beaconsfield', 'contact_phone', '03 8820 5853', 'https://www.openstreetmap.org/way/1460030201', '地图上登记的座机，打之前先对一下俱乐部官网'),
  ('Bundoora Tennis Club', 'Bundoora', 'contact_phone', '03 9467 6769', 'https://www.openstreetmap.org/way/485522416', '地图上登记的座机，打之前先对一下俱乐部官网')
  ) r(club, suburb, field, val, url, why)
  cross join lateral (select r.club, r.suburb, r.field, r.url, case r.field when 'courts' then to_jsonb(r.val::int) when 'contact_phone' then to_jsonb(r.val)
      else jsonb_build_object('lat', split_part(r.val, ' ', 1)::numeric, 'lng', split_part(r.val, ' ', 2)::numeric) end as val,
      coalesce(r.why, '地图上这家俱乐部的地块里画了 ' || r.val || ' 片，可能没画全') as note) x
  join venues v on v.name = x.club and v.suburb = x.suburb and v.status = 'active'
  cross join lateral (select case x.field
      when 'geo' then jsonb_build_object('lat', round(st_y(v.location::geometry)::numeric, 6), 'lng', round(st_x(v.location::geometry)::numeric, 6), 'source', v.geo_source)
      else to_jsonb(v)->x.field end as val) o
 where case when x.field = 'geo' then st_distance(v.location, st_setsrid(st_makepoint((x.val->>'lng')::float8, (x.val->>'lat')::float8), 4326)::geography) > 30
            else coalesce(o.val, 'null') = 'null' end   -- 场地数、电话只填空着的；坐标差 30 米以上才提
   and not exists (select 1 from venue_suggestions g where g.venue_id = v.id and g.changes->x.field->'new' = x.val);

insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
select v.id, null, jsonb_build_object('v', 2), 'machine', 'session', s.id, 'close', '{}'::jsonb,
       jsonb_build_object('kind', 'other', 'url', 'https://play.tennis.com.au/brightontennisclub', 'run', 'club-profile-20270102',
         'note', '认错了俱乐部：这个页面是南澳的 Brighton Tennis Club（Torr Ave / Jetty Rd 路口），不是墨尔本的。建议结束这场，并驳回同一球场导入的官网等资料（核对日 2027-01-02）'), s.rev
  from venue_sessions s join venues v on v.id = s.venue_id left join venue_sources x on x.id = s.source_id
 where v.name = 'Brighton Tennis Club' and v.suburb = 'Brighton' and s.status <> 'ended' and (x.url is null or x.url ~* '/brightontennisclub(/|$)')
   and not exists (select 1 from venue_suggestions g where g.target_id = s.id and g.op = 'close');
end $$;

insert into schema_migrations(version) values ('20270304_club_profile_candidates') on conflict do nothing;
