-- 20270194 俱乐部资料检查（方案 §12.5 第 6 项）。可重复运行；只加一个函数。
--   抓俱乐部自己的网页时，座机 / 公共邮箱 / 社交链接和库里不一样就提一条建议进后台队列，审核通过才写（可撤回）。
--   只认 club_site 来源（汇总站、总会页不算）；手机号和个人邮箱不入库；同一个新值提过就不再提。
--   单独开关 off_social_club（打开 = 只停资料建议，场次照查）。回退：打开开关即可，函数留着无害。
create or replace function svc_social_club_report(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare x venue_sources; v venues; n int := 0; f record; run text := p->>'run';
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'id', '') !~ '^[0-9a-f-]{36}$' then perform nbq_err('invalid', 'id'); end if;
  if run is not null and run !~ '^[0-9A-Za-z:._-]{1,40}$' then perform nbq_err('invalid', 'run'); end if;
  select * into x from venue_sources where id = (p->>'id')::uuid;
  if not found then perform nbq_err('not_found'); end if;
  if x.kind <> 'club_site' or not social_url_official(x.url) or exists (select 1 from app_switches where key = 'off_social_club' and is_on) then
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

insert into schema_migrations(version) values ('20270194_venue_social_club') on conflict do nothing;
