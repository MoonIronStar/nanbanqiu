-- 20270224 Club Social 定期抓取也读 Tennis Australia / ClubSpark 页面（所有者 12-31「可以」；12-29 程序读过原页可放行，#2123）。
--   只换 social_watchable：kind 加 clubspark，网址排除里去掉 tennis.com.au / clubspark.*（Facebook / Instagram 照旧不抓）。
--   抓取仍守 robots.txt、每周一次、不换 UA；对方拦就记「不让抓」，不绕。停读不用迁移：仓库变量 NBQ_SOCIAL_DENY_HOSTS 写站名，
--   server/social/fetch.mjs 从下一次作业起不请求这些站。可重复运行；不改数据；权限沿用（create or replace 不动授权）。
--   回退：重跑 20270171_venue_social_gate.sql 里的同名函数。
create or replace function social_watchable(x venue_sources) returns boolean language sql stable security definer set search_path = public as $$
  select x.url is not null and x.kind in ('club_site', 'clubspark', 'council', 'other')
     and x.url !~* '^https?://([^/?#]*\.)?(facebook\.com|instagram\.com)\.?(:[0-9]+)?([/?#]|$)'
     and exists (select 1 from venues v where v.id = x.venue_id and v.status = 'active')
     and (x.watch or exists (select 1 from venue_sessions s where s.venue_id = x.venue_id and s.status <> 'ended')) $$;

insert into schema_migrations(version) values ('20270224_social_watch_ta') on conflict do nothing;
