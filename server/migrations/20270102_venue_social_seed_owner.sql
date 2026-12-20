-- 球场 social 采集数据导入（迁移 20270102_venue_social_seed_owner，ADR 0034，方案 §8 / §11 S2；tools/social_seed.mjs 生成，请勿手改）。可重复运行；只用 insert：
--   · 要所有者看过再跑的部分：这几家的网址是 .net.au 等，迁移检查按规则当成碰 Supabase 内部 schema，人工核对后执行
--   · 批次 E1–E11：球场 7 家、来源 7 条、活动 2 场、时间规则 2 条（数据在 server/seed/social/）
--   · 活动一律 draft：来源多是搜索缓存副本，后台按来源重新核对、补核对日后才上线（admin_social_verify）
--   · 球场档案（官网、平台、social 结论、核对日）不直接改 venues，每家一条 import 来源的待审核修改，后台审核通过才生效
--   · 按 venues.name + suburb 找球场；找不到的（比如正式库没这家）就跳过；只存俱乐部官方渠道，不存个人手机
-- 回退：delete from venue_suggestions where origin = 'import' and status = 'pending'；delete from venue_sessions where status = 'draft'（时间规则级联）；来源表同理。

insert into venue_sources(venue_id, url, kind, note)
select v.id, x.url, x.kind, x.note from (values
  ('Albert Reserve Tennis Centre (Tennis World)', 'Melbourne CBD', 'https://www.tennisworld.net.au/?p=54', 'club_site', 'Tennis World；其余是比赛'),
  ('St John The Baptist Tennis Club', 'Ferntree Gully', 'https://www.melbourneplaygrounds.com.au/st-john-the-baptist-tennis-club-ferntree-gully', 'other', '周四晚 social，灯费 $2；没写几点'),
  ('Taylors Lakes Tennis Club', 'Taylors Lakes', 'https://www.liveup.org.au/activities/taylors-lakes-tennis-club', 'other', null),
  ('Tennis World Melbourne Olympic Park (NTC)', 'Melbourne CBD', 'https://www.tennisworld.net.au/locations/melbourne/court-hire/', 'other', '散客只能订 24 小时内；室外 $35–46、室内 $53–64 / 小时'),
  ('National Tennis Centre (Tennis World)', 'Melbourne CBD', 'https://www.tennisworld.net.au/locations/melbourne/court-hire/', 'other', '和 v66 是同一处，名录重复'),
  ('Narre Warren Tennis Club', 'Narre Warren', 'https://www.melbourneplaygrounds.com.au/narre-warren-tennis-club', 'other', 'Casey Tennis Centre；周一到周四夜赛是比赛'),
  ('Frankston Centenary Tennis Club', 'Frankston', 'https://www.melbourneplaygrounds.com.au/frankston-east-tennis-club', 'other', null)
) as x(name, suburb, url, kind, note)
join venues v on v.name = x.name and v.suburb = x.suburb
on conflict (venue_id, url) where url is not null do nothing;

insert into venue_sessions(venue_id, title, title_zh, kind, access, visitors, audience, level_band, utr_min, utr_max, level_text, format,
  fee_member, fee_visitor, fee_note, first_free, trial_note, includes, how_to_join, join_url, organizer_name, status, source_id, confidence, note)
select v.id, x.title, x.title_zh, x.kind, x.access, x.visitors, x.audience::text[], x.level_band, x.utr_min::numeric, x.utr_max::numeric, x.level_text, x.format,
  x.fee_member::numeric, x.fee_visitor::numeric, x.fee_note, x.first_free::boolean, x.trial_note, x.includes::text[], x.how_to_join, x.join_url, x.organizer_name,
  'draft', (select s.id from venue_sources s where s.venue_id = v.id and s.url = x.src), x.confidence, x.note
from (values
  ('Albert Reserve Tennis Centre (Tennis World)', 'Melbourne CBD', 'Adult Social Play', '周日成人 social', 'social', 'booking', 'yes', '{all}', 'mixed', null, null, '初级到中级，单双打都行', null, null, null, '不用会员；会员用次卡，客人交散客费（金额没写）', 'false', null, '{}', '网上 Play Now 订', null, null, 'https://www.tennisworld.net.au/?p=54', 'medium', null),
  ('St John The Baptist Tennis Club', 'Ferntree Gully', 'Thursday night social', '周四晚 social', 'social', 'drop_in', 'yes', '{all}', 'unknown', null, null, null, null, null, null, '灯费每人 $2', 'false', null, '{lights}', '来试试，带朋友', null, null, 'https://www.melbourneplaygrounds.com.au/st-john-the-baptist-tennis-club-ferntree-gully', 'low', '没写几点')
) as x(name, suburb, title, title_zh, kind, access, visitors, audience, level_band, utr_min, utr_max, level_text, format, fee_member, fee_visitor, fee_note, first_free, trial_note, includes, how_to_join, join_url, organizer_name, src, confidence, note)
join venues v on v.name = x.name and v.suburb = x.suburb
where not exists (select 1 from venue_sessions e where e.venue_id = v.id and lower(e.title) = lower(x.title) and e.kind = x.kind and e.status <> 'ended');

insert into venue_session_times(session_id, repeat, dow, month_week, on_date, start_time, end_time, valid_from, valid_to, note)
select s.id, x.repeat, x.dow::smallint[], x.month_week::smallint[], x.on_date::date, x.start_time::time, x.end_time::time, x.valid_from::date, x.valid_to::date, x.note
from (values
  ('Albert Reserve Tennis Centre (Tennis World)', 'Melbourne CBD', 'Adult Social Play', 'social', 'weekly', '{7}', null, null, '13:00', '15:00', null, null, null),
  ('St John The Baptist Tennis Club', 'Ferntree Gully', 'Thursday night social', 'social', 'weekly', '{4}', null, null, null, null, null, null, '晚上')
) as x(name, suburb, title, kind, repeat, dow, month_week, on_date, start_time, end_time, valid_from, valid_to, note)
join venues v on v.name = x.name and v.suburb = x.suburb
join venue_sessions s on s.venue_id = v.id and lower(s.title) = lower(x.title) and s.kind = x.kind and s.status = 'draft'
where not exists (select 1 from venue_session_times t where t.session_id = s.id);

insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, confidence)
select v.id, null, '{"v":2}'::jsonb, 'import', 'venue', v.id, 'update', x.changes::jsonb, x.evidence::jsonb, x.confidence::numeric
from (values
  ('Albert Reserve Tennis Centre (Tennis World)', 'Melbourne CBD', '{"website_url":{"old":null,"new":"https://www.tennisworld.net.au"},"platform":{"old":null,"new":"own_site"},"social_state":{"old":null,"new":"has_open"},"social_checked_at":{"old":null,"new":"2026-12-20"}}', '{"kind":"club_site","batch":"E3","url":"https://www.tennisworld.net.au/?p=54","note":"Tennis World；其余是比赛"}', '0.7'),
  ('St John The Baptist Tennis Club', 'Ferntree Gully', '{"website_url":{"old":null,"new":"https://stjohnthebaptist.net.au/tennis/"},"platform":{"old":null,"new":"own_site"},"social_state":{"old":null,"new":"has_open"},"social_checked_at":{"old":null,"new":"2026-12-21"}}', '{"kind":"other","batch":"E6","url":"https://www.melbourneplaygrounds.com.au/st-john-the-baptist-tennis-club-ferntree-gully","note":"周四晚 social，灯费 $2；没写几点","address":"5 Brenock Park Dr, Ferntree Gully"}', '0.4'),
  ('Taylors Lakes Tennis Club', 'Taylors Lakes', '{"website_url":{"old":null,"new":"https://tltc.net.au"},"platform":{"old":null,"new":"own_site"},"social_state":{"old":null,"new":"none_listed"},"social_checked_at":{"old":null,"new":"2026-12-21"}}', '{"kind":"other","batch":"E7","url":"https://www.liveup.org.au/activities/taylors-lakes-tennis-club","address":"36 Lionheart Ave, Taylors Lakes"}', '0.7'),
  ('Tennis World Melbourne Olympic Park (NTC)', 'Melbourne CBD', '{"website_url":{"old":null,"new":"https://www.tennisworld.net.au/locations/melbourne/court-hire/"},"platform":{"old":null,"new":"other"},"social_state":{"old":null,"new":"none_listed"},"social_checked_at":{"old":null,"new":"2026-12-21"}}', '{"kind":"other","batch":"E8","url":"https://www.tennisworld.net.au/locations/melbourne/court-hire/","note":"散客只能订 24 小时内；室外 $35–46、室内 $53–64 / 小时"}', '0.7'),
  ('National Tennis Centre (Tennis World)', 'Melbourne CBD', '{"social_state":{"old":null,"new":"none_listed"},"social_checked_at":{"old":null,"new":"2026-12-21"}}', '{"kind":"other","batch":"E8","url":"https://www.tennisworld.net.au/locations/melbourne/court-hire/","note":"和 v66 是同一处，名录重复"}', '0.4'),
  ('Narre Warren Tennis Club', 'Narre Warren', '{"website_url":{"old":null,"new":"https://www.nwtc.net.au"},"platform":{"old":null,"new":"own_site"},"social_state":{"old":null,"new":"none_listed"},"social_checked_at":{"old":null,"new":"2026-12-21"}}', '{"kind":"other","batch":"E9","url":"https://www.melbourneplaygrounds.com.au/narre-warren-tennis-club","note":"Casey Tennis Centre；周一到周四夜赛是比赛","address":"Dempster Way, Narre Warren"}', '0.7'),
  ('Frankston Centenary Tennis Club', 'Frankston', '{"website_url":{"old":null,"new":"https://www.fctc.net.au"},"platform":{"old":null,"new":"own_site"},"social_state":{"old":null,"new":"none_listed"},"social_checked_at":{"old":null,"new":"2026-12-21"}}', '{"kind":"other","batch":"E10","url":"https://www.melbourneplaygrounds.com.au/frankston-east-tennis-club","address":"240N McClelland Dr, Frankston North"}', '0.7')
) as x(name, suburb, changes, evidence, confidence)
join venues v on v.name = x.name and v.suburb = x.suburb
where not exists (select 1 from venue_suggestions g where g.venue_id = v.id and g.origin = 'import' and g.target = 'venue' and g.status = 'pending');

insert into schema_migrations(version) values ('20270102_venue_social_seed_owner') on conflict do nothing;
