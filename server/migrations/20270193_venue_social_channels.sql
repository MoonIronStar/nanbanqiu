-- 20270193 俱乐部活动来源登记与保鲜通道（方案 §12.5 第 5 项、§12.6-2）。可重复运行；不改表。
--   · 有未结束活动的球场：官网 / social 页自动进 venue_sources（改网址、导入活动时），不用人另行登记。
--     汇总站和总会首页不收；平台 / 社交页照记，social_watchable 本来就不抓。
--   · admin_social_channels()：每场上线活动靠什么保鲜——auto 自动盯 / club 电话邮件实地确认 / manual 定期人工 / none 没有。
--   回退：drop trigger social_register_venue on venues; drop trigger social_register_session on venue_sessions; 多出的来源留着无害。
create or replace function social_register_sources(p_venue uuid) returns void language sql security definer set search_path = public as $$
  insert into venue_sources(venue_id, url, kind)
  select v.id, u.url, case when u.url ~* '^https?://([^/?#]*\.)?facebook\.com' then 'facebook'
                           when u.url ~* '^https?://([^/?#]*\.)?instagram\.com' then 'instagram'
                           when u.url ~* '^https?://([^/?#]*\.)?clubspark\.' then 'clubspark' else 'club_site' end
    from venues v cross join lateral (values (v.website_url), (v.social_url)) u(url)
   where v.id = p_venue and u.url is not null and char_length(u.url) <= 500 and social_url_official(u.url)
     and exists (select 1 from venue_sessions s where s.venue_id = v.id and s.status <> 'ended')
  on conflict (venue_id, url) where url is not null do nothing $$;

create or replace function social_register_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform social_register_sources(case when tg_table_name = 'venues' then new.id else (to_jsonb(new)->>'venue_id')::uuid end);
  return null;
end $$;
drop trigger if exists social_register_venue on venues;
create trigger social_register_venue after update of website_url, social_url on venues for each row
  when (old.website_url is distinct from new.website_url or old.social_url is distinct from new.social_url) execute function social_register_trg();
drop trigger if exists social_register_session on venue_sessions;
create trigger social_register_session after insert on venue_sessions for each row execute function social_register_trg();

create or replace function admin_social_channels() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  return (with c as (
    select s.no, case
        when exists (select 1 from venue_sources x where x.venue_id = s.venue_id and social_watchable(x) and x.facts <> '[]'::jsonb and x.fail_count < 3) then 'auto'
        when exists (select 1 from venue_sources x where x.id = s.source_id and x.kind in ('phone', 'email', 'visit')) then 'club'
        when s.next_check_at <= mel_today() + 120 then 'manual'
        else 'none' end as ch
      from venue_sessions s where s.status = 'active')
    select jsonb_build_object('auto', count(*) filter (where ch = 'auto'), 'club', count(*) filter (where ch = 'club'),
      'manual', count(*) filter (where ch = 'manual'), 'none', count(*) filter (where ch = 'none'),
      'none_nos', coalesce((select jsonb_agg(no order by no) from (select no from c where ch = 'none' order by no limit 20) z), '[]'::jsonb)) from c);
end $$;

revoke execute on function social_register_sources(uuid), social_register_trg(), admin_social_channels() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function social_register_sources(uuid) to nbq_service;
grant execute on function admin_social_channels() to nbq_admin, nbq_viewer;

-- 补登记现有球场
-- 这里不调上面的函数、直接写成只新增的语句：执行前备份检查看得懂 = 没有要改写的数据（调本批新建的函数会被当成可能改数据 → 整库备份）
insert into venue_sources(venue_id, url, kind)
select v.id, u.url, case when u.url ~* '^https?://([^/?#]*\.)?facebook\.com' then 'facebook'
                         when u.url ~* '^https?://([^/?#]*\.)?instagram\.com' then 'instagram'
                         when u.url ~* '^https?://([^/?#]*\.)?clubspark\.' then 'clubspark' else 'club_site' end
  from venues v cross join lateral (values (v.website_url), (v.social_url)) u(url)
 where u.url is not null and char_length(u.url) <= 500 and social_url_official(u.url)
   and exists (select 1 from venue_sessions s where s.venue_id = v.id and s.status <> 'ended')
on conflict (venue_id, url) where url is not null do nothing;

insert into schema_migrations(version) values ('20270193_venue_social_channels') on conflict do nothing;
