-- 20270217 俱乐部活动：Tennis Australia / ClubSpark 网址不能当发布依据（#1988）。平台拒绝自动访问、条款限制复制建库，
--   据搜索缓存起的草稿不能在后台一键「核对过，上线」。电话 / 邮件 / 实地来源和俱乐部 / 市政自己的网页照旧。
-- 只改 social_source_ok：social_url_official 不动（补来源、20270193 / 20270194 的登记和核对仍照旧收这类网址）。
-- 可重复运行；不改已有数据。已上线的活动不会被下掉，下次「核对」时要换一条别的来源。
-- 回退：social_source_ok 换回 20270171 的定义。
create or replace function social_source_ok(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from venue_sources x where x.id = p
    and (case when x.url is null then x.kind in ('phone', 'email', 'visit')
         else social_url_official(x.url) and x.url !~* '^https?://([^/?#]*[.@])?(tennis\.com\.au|clubspark\.[a-z.]+)\.?(:[0-9]*)?([/?#]|$)' end))
$$;

insert into schema_migrations(version) values ('20270217_social_source_no_ta') on conflict do nothing;
