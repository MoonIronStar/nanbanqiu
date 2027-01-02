-- 20270303 Club Social：来源深读（server/social/discover.mjs）读到、库里没有的场次 → 进后台待审核（origin machine、op create，#1988）。
--   · 通过后也只是草稿（venue_session_write 新建的一律 draft）；参加方式、价格留「不知道」，人补齐、核对过才能上线（venue_sessions 的约束照旧）
--   · 按 venues.name + suburb 认球场（同种子导入）；这家已有同一星期、同一开始时间的场次（任何状态，含已结束）→ 不提
--   · 同一家同一星期同一开始时间提过（待审 / 通过 / 驳回 / 重复）→ 不再提；off_social_watch 开着时不提
--   · 来源网址登记进 venue_sources，通过后的草稿就挂着它，抓取作业下一次会去读、逐场比对
-- ADR 0036 不变。可重复运行；纯新增。回退：drop function svc_social_discover_candidates(jsonb)；已放的按批次驳回。
create or replace function svc_social_discover_candidates(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare e jsonb; vid uuid; src uuid; k text; same text; n int := 0; known int := 0; bad int := 0;
begin
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') > 200 then perform nbq_err('invalid', 'items'); end if;
  if p->>'run' is not null and p->>'run' !~ '^[0-9A-Za-z:._-]{1,40}$' then perform nbq_err('invalid', 'run'); end if;
  if svc_social_watch_off() then return jsonb_build_object('proposed', 0, 'known', 0, 'bad', 0, 'off', true); end if;
  for e in select * from jsonb_array_elements(p->'items') loop
    select min(v.id::text)::uuid into vid from venues v where v.name = e->>'club' and v.suburb = e->>'suburb' and v.status = 'active' having count(*) = 1;
    if vid is null or coalesce(e->>'day', '') !~ '^[1-7]$' or coalesce(e->>'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(e->>'end', '23:59') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(e->>'url', '') !~ '^https?://[^ ]+$' or char_length(e->>'url') > 500 or not social_url_official(e->>'url') then bad := bad + 1; continue; end if;
    k := (e->>'day') || ' ' || (e->>'start');
    if exists (select 1 from venue_session_times t join venue_sessions s on s.id = t.session_id where s.venue_id = vid and t.repeat = 'weekly' and (e->>'day')::int = any(t.dow) and t.start_time = (e->>'start')::time)
       or exists (select 1 from venue_suggestions g where g.venue_id = vid and g.origin = 'machine' and g.op = 'create' and g.evidence->>'key' = k) then known := known + 1; continue; end if;
    select string_agg('#' || s.no || '（' || social_session_when(s.id) || '）', '、' order by s.no) into same
      from venue_sessions s where s.venue_id = vid and s.status <> 'ended' and exists (select 1 from venue_session_times t where t.session_id = s.id and t.repeat = 'weekly' and (e->>'day')::int = any(t.dow));
    insert into venue_sources(venue_id, url, kind) values (vid, e->>'url', case when social_url_gov(e->>'url') then 'council' when e->>'url' ~* '\.pdf([?#]|$)' then 'pdf' else 'club_site' end)
    on conflict (venue_id, url) where url is not null do nothing;
    select id into src from venue_sources where venue_id = vid and url = e->>'url';
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (vid, null, jsonb_build_object('v', 2), 'machine', 'session', null, 'create',
      jsonb_build_object('title', jsonb_build_object('old', null, 'new', 'Social Tennis ' || (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[(e->>'day')::int] || ' ' || (e->>'start')),
        'kind', jsonb_build_object('old', null, 'new', 'social'), 'source_id', jsonb_build_object('old', null, 'new', src),
        'times', jsonb_build_object('old', null, 'new', jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('repeat', 'weekly', 'dow', jsonb_build_array((e->>'day')::int), 'start', e->>'start', 'end', e->>'end'))))),
      jsonb_strip_nulls(jsonb_build_object('kind', (select x.kind from venue_sources x where x.id = src), 'url', e->>'url', 'key', k, 'run', p->>'run',
        'note', '俱乐部页面上有、库里没有；通过后是草稿，参加方式和价格要补。页面：' || left(coalesce(e->>'quote', ''), 160)
          || coalesce('。页面上还写着：' || nullif(left(e->>'why', 20), ''), '') || coalesce('。同一天库里已有 ' || left(same, 200) || '，先看是不是同一场', ''))));
    n := n + 1;
  end loop;
  return jsonb_build_object('proposed', n, 'known', known, 'bad', bad);
end $$;
revoke execute on function svc_social_discover_candidates(jsonb) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_discover_candidates(jsonb) to nbq_service, nbq_collector;

insert into schema_migrations(version) values ('20270303_social_discover_candidates') on conflict do nothing;
