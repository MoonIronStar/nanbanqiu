-- 20270194 俱乐部资料检查（方案 §12.5 第 6 项）。可重复运行；不改表：加函数，并把记错的市政来源改回 council。
--   抓俱乐部自己的网页时，座机 / 公共邮箱 / 社交链接和库里不一样就提一条建议进后台队列，审核通过才写（可撤回）。
--   只认 club_site 来源（汇总站、总会页不算）；手机号和个人邮箱不入库；同一个新值提过就不再提。
--   单独开关 off_social_club（打开 = 只停资料建议，场次照查）。回退：打开开关即可，函数留着无害。
-- 市政 / 政府网页（*.gov.au）不是俱乐部官网：来源记 council，页面上的联系方式一概不提。
create or replace function social_url_gov(p text) returns boolean language sql immutable set search_path = public as $$
  select coalesce(p ~* '^https?://([^/?#]*\.)?gov\.au\.?(:[0-9]+)?([/?#]|$)', false) $$;

-- 覆盖 20270193 的登记函数（只多一条 council），并改正它补登记时记成 club_site 的市政网页
create or replace function social_register_sources(p_venue uuid) returns void language sql security definer set search_path = public as $$
  insert into venue_sources(venue_id, url, kind)
  select v.id, u.url, case when social_url_gov(u.url) then 'council'
                           when u.url ~* '^https?://([^/?#]*\.)?facebook\.com' then 'facebook'
                           when u.url ~* '^https?://([^/?#]*\.)?instagram\.com' then 'instagram'
                           when u.url ~* '^https?://([^/?#]*\.)?clubspark\.' then 'clubspark' else 'club_site' end
    from venues v cross join lateral (values (v.website_url), (v.social_url)) u(url)
   where v.id = p_venue and u.url is not null and char_length(u.url) <= 500 and social_url_official(u.url)
     and exists (select 1 from venue_sessions s where s.venue_id = v.id and s.status <> 'ended')
  on conflict (venue_id, url) where url is not null do nothing $$;
-- 条件和 social_url_gov 相同，直接写出来：调本批新建的函数会让执行前备份变成整库
update venue_sources set kind = 'council' where kind = 'club_site' and url ~* '^https?://([^/?#]*\.)?gov\.au\.?(:[0-9]+)?([/?#]|$)';

create or replace function svc_social_club_report(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare x venue_sources; v venues; n int := 0; f record; run text := p->>'run';
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'id', '') !~ '^[0-9a-f-]{36}$' then perform nbq_err('invalid', 'id'); end if;
  if run is not null and run !~ '^[0-9A-Za-z:._-]{1,40}$' then perform nbq_err('invalid', 'run'); end if;
  select * into x from venue_sources where id = (p->>'id')::uuid;
  if not found then perform nbq_err('not_found'); end if;
  if x.kind <> 'club_site' or not social_url_official(x.url) or social_url_gov(x.url) or exists (select 1 from app_switches where key = 'off_social_club' and is_on) then
    return jsonb_build_object('proposed', 0); end if;
  select * into v from venues where id = x.venue_id;
  for f in select k.field, k.cur, k.val, k.label from (values
      ('contact_email', v.contact_email, lower(btrim(p->>'email')), '页面上的公共邮箱和库里不一样'),
      ('social_url', v.social_url, btrim(p->>'social'), '页面上的社交链接和库里不一样'),
      ('contact_phone', v.contact_phone, btrim(p->>'phone'), '页面上的座机和库里不一样')) k(field, cur, val, label)
    where coalesce(k.val, '') <> '' and char_length(k.val) <= 300
      and case k.field
        when 'contact_email' then k.val ~ '^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' and split_part(k.val, '@', 1) ~ '^((info|admin|secretary|contact|hello|enquiries|enquiry|memberships?|president|treasurer|bookings?|office|club|coaching|tennis|committee)|[a-z0-9]*(tc|tennisclub))$'
             and lower(coalesce(k.cur, '')) <> k.val
        when 'social_url' then k.val ~ '^https://www\.(facebook|instagram)\.com/[^ <>]+$'
             and regexp_replace(lower(coalesce(k.cur, '')), '^https?://(www\.|m\.)?|/+$', '', 'g') <> regexp_replace(lower(k.val), '^https?://(www\.|m\.)?|/+$', '', 'g')
        -- 座机：库里空着的那种由 svc_social_watch_report 提，这里只管「变了」
        else k.cur is not null and k.val ~ '^\+?[0-9 ()-]{6,20}$' and regexp_replace(k.val, '[^0-9+]', '', 'g') ~ '^((\+?61|0)[2378][0-9]{8}|1[38]00[0-9]{6})$'
             and regexp_replace(regexp_replace(k.cur, '[^0-9]', '', 'g'), '^61', '0') <> regexp_replace(regexp_replace(k.val, '[^0-9]', '', 'g'), '^61', '0') end
  loop
    continue when exists (select 1 from venue_suggestions g where g.venue_id = v.id and lower(g.changes->f.field->>'new') = lower(f.val));
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (v.id, null, jsonb_build_object('v', 2), 'machine', 'venue', v.id, 'update',
            jsonb_build_object(f.field, jsonb_build_object('old', f.cur, 'new', f.val)),
            jsonb_strip_nulls(jsonb_build_object('kind', x.kind, 'url', x.url, 'note', f.label, 'run', run)));
    n := n + 1;
  end loop;
  return jsonb_build_object('proposed', n);
end $$;
revoke execute on function svc_social_club_report(jsonb) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_club_report(jsonb) to nbq_service, nbq_collector;
revoke execute on function social_url_gov(text) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function social_url_gov(text) to nbq_service;

insert into schema_migrations(version) values ('20270194_venue_social_club') on conflict do nothing;
