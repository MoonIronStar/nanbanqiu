-- Club Social 数据流水线（迁移 20270151_venue_social_pipeline，ADR 0036，方案 docs/design/ClubSocial_数据流水线.md）。可重复运行；纯新增列和函数，不改写任何已有数据：
--   · venue_sources 加 facts（从页面抽出的事实短行，不存正文）、fail_count、next_fetch_at
--   · 抓取（只给 nbq_service）：svc_social_watch_due 排期、svc_social_watch_report 上报；有变化只进审核队列、提早复核，不改对外的值
--   · 后台：admin_social_date 停一次 / 改时间 / 加场、admin_social_venue_set 改球场档案（走队列，可撤回）、admin_social_health 质量指标
--   · 换三个函数（只加不改）：api_social_list 超过 120 天没核对的不列；venue_session_json 后台多给电话和例外日期；admin_social_sessions 加 'due'（该复核了）
-- 回退：新列、新函数留着无害；三个被换的函数换回 20261231_venue_social_api / 20270101_venue_social_admin_list 里的定义。

alter table venue_sources add column if not exists facts         jsonb not null default '[]' check (jsonb_typeof(facts) = 'array');
alter table venue_sources add column if not exists fail_count    int not null default 0 check (fail_count >= 0);
alter table venue_sources add column if not exists next_fetch_at timestamptz;

-- 哪些来源要抓：能当网页读的类型、球场在用、还有没结束的活动（watch = true 的不论有没有活动都抓）
create or replace function social_watchable(x venue_sources) returns boolean language sql stable security definer set search_path = public as $$
  select x.url is not null and x.kind in ('club_site', 'clubspark', 'council', 'other')
     and exists (select 1 from venues v where v.id = x.venue_id and v.status = 'active')
     and (x.watch or exists (select 1 from venue_sessions s where s.venue_id = x.venue_id and s.status <> 'ended')) $$;

create or replace function svc_social_watch_due(p_limit int default 200) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'url', z.url, 'kind', z.kind, 'venue', z.name, 'hash', z.content_hash) order by z.next_fetch_at nulls first, z.id), '[]'::jsonb)
    from (select x.id, x.url, x.kind, x.content_hash, x.next_fetch_at, v.name from venue_sources x join venues v on v.id = x.venue_id
           where social_watchable(x) and (x.next_fetch_at is null or x.next_fetch_at <= now())
           order by x.next_fetch_at nulls first, x.id limit least(greatest(coalesce(p_limit, 200), 1), 500)) z $$;

-- 一条「页面有变化 / 打不开」提醒：同一个网址只留一条待审核的，内容换新的
create or replace function social_watch_flag(x venue_sources, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare ev jsonb := jsonb_build_object('kind', x.kind, 'url', x.url, 'note', left(p_note, 120));
begin
  update venue_suggestions set evidence = ev, created_at = created_at
   where venue_id = x.venue_id and origin = 'machine' and op = 'flag' and status = 'pending' and evidence->>'url' = x.url;
  if not found then
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (x.venue_id, null, jsonb_build_object('v', 2), 'machine', 'venue', x.venue_id, 'flag', '{}'::jsonb, ev);
  end if;
end $$;

-- 抓完一个来源：{id, status: ok|gone|blocked|error, hash?（事实清单的 sha256）, facts?: [短行], phone?（页面上的座机）}
create or replace function svc_social_watch_report(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare x venue_sources; st text; h text; f jsonb; ph text; dg text; changed boolean := false; n int;
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'id', '') !~ '^[0-9a-f-]{36}$' then perform nbq_err('invalid', 'id'); end if;
  st := coalesce(p->>'status', ''); h := p->>'hash'; f := coalesce(p->'facts', '[]'::jsonb);
  if st not in ('ok', 'gone', 'blocked', 'error') then perform nbq_err('invalid', 'status'); end if;
  if h is not null and h !~ '^[0-9a-f]{64}$' then perform nbq_err('invalid', 'hash'); end if;
  if jsonb_typeof(f) <> 'array' then perform nbq_err('invalid', 'facts'); end if;
  if jsonb_array_length(f) > 40 or exists (select 1 from jsonb_array_elements(f) e where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') > 120) then
    perform nbq_err('invalid', 'facts'); end if;
  select * into x from venue_sources where id = (p->>'id')::uuid for update;
  if not found then perform nbq_err('not_found'); end if;
  if st <> 'ok' then
    update venue_sources set fetch_status = st, fail_count = fail_count + 1, next_fetch_at = now() + interval '1 day' where id = x.id returning fail_count into n;
    if n = 3 and st <> 'error' then perform social_watch_flag(x, '连续 3 次打不开或不让抓，确认网址还在不在'); end if;
    return jsonb_build_object('changed', false);
  end if;
  -- 读得出事实才比：页面改版成抽不出东西时保留旧指纹，不当成「内容变了」
  if jsonb_array_length(f) > 0 and h is not null then
    changed := x.content_hash is not null and x.content_hash <> h;
    update venue_sources set content_hash = h, facts = f, last_change_at = case when changed then now() else last_change_at end where id = x.id;
  end if;
  update venue_sources set fetch_status = 'ok', fail_count = 0, last_seen_at = now(), next_fetch_at = now() + interval '6 days' where id = x.id;
  if changed then
    perform social_watch_flag(x, '页面有变化：' || (select string_agg(e, '；') from jsonb_array_elements_text(f) e));
    update venue_sessions set next_check_at = least(coalesce(next_check_at, mel_today()), mel_today())
     where venue_id = x.venue_id and status in ('active', 'paused', 'seasonal_off');
  end if;
  -- 座机补全：只收座机 / 1300 / 1800（手机号是个人信息，不存）；球场还没电话、这个号没提过才提一条，审核通过才写
  ph := btrim(coalesce(p->>'phone', ''));
  dg := regexp_replace(ph, '[^0-9+]', '', 'g');
  if ph ~ '^\+?[0-9 ()-]{6,20}$' and dg ~ '^((\+?61|0)[2378][0-9]{8}|1[38]00[0-9]{6})$'
     and exists (select 1 from venues v where v.id = x.venue_id and v.contact_phone is null)
     and not exists (select 1 from venue_suggestions g where g.venue_id = x.venue_id and regexp_replace(coalesce(g.changes->'contact_phone'->>'new', ''), '[^0-9+]', '', 'g') = dg) then
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (x.venue_id, null, jsonb_build_object('v', 2), 'machine', 'venue', x.venue_id, 'update',
            jsonb_build_object('contact_phone', jsonb_build_object('old', null, 'new', ph)),
            jsonb_build_object('kind', x.kind, 'url', x.url, 'note', '页面上读到的座机'));
  end if;
  return jsonb_build_object('changed', changed);
end $$;

-- 停一次 / 改时间 / 加场 / 撤掉（remove）：p = {start?, end?, note?}；只管今天起 180 天内
create or replace function admin_social_date(p_no bigint, p_date date, p_change text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s venue_sessions; adm uuid; nrev int; st text; en text; nt text;
begin
  p := coalesce(p, '{}'::jsonb); st := nullif(p->>'start', ''); en := nullif(p->>'end', ''); nt := nullif(p->>'note', '');
  if p_change is null or p_change not in ('cancel', 'moved', 'extra', 'remove') then perform nbq_err('invalid', 'change'); end if;
  if p_date is null or p_date < mel_today() or p_date > mel_today() + 180 then perform nbq_err('invalid', 'date'); end if;
  if coalesce(st, '00:00') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(en, '00:00') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then perform nbq_err('invalid', 'start'); end if;
  if p_change in ('moved', 'extra') and st is null then perform nbq_err('invalid', 'start'); end if;
  if char_length(coalesce(nt, '')) > 60 then perform nbq_err('invalid', 'note'); end if;
  select * into s from venue_sessions where no = p_no and status <> 'ended' for update;
  if not found then perform nbq_err('not_found'); end if;
  adm := nbq_admin_act('venue.review', s.venue_id::text, null, jsonb_build_object('action', 'social_date', 'session', p_no, 'date', p_date, 'change', p_change));
  if p_change = 'remove' then
    delete from venue_session_dates where session_id = s.id and on_date = p_date;
  else
    begin
      insert into venue_session_dates(session_id, on_date, change, start_time, end_time, note)
      values (s.id, p_date, p_change, case when p_change <> 'cancel' then st::time end, case when p_change <> 'cancel' then en::time end, nt)
      on conflict (session_id, on_date) do update set change = excluded.change, start_time = excluded.start_time, end_time = excluded.end_time, note = excluded.note;
    exception when check_violation then perform nbq_err('invalid', 'end'); end;
  end if;
  update venue_sessions set rev = rev + 1, updated_at = now() where id = s.id returning rev into nrev;
  return jsonb_build_object('no', p_no, 'rev', nrev);
end $$;

-- 后台直接改球场档案 = 提一条 admin 来源的修改并当场通过（有记录、能撤回）
create or replace function admin_social_venue_set(p_venue uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v venues; k text; val jsonb; outc jsonb := '{}'::jsonb; nid uuid; s text;
begin
  if jsonb_typeof(p) is distinct from 'object' or p = '{}'::jsonb then perform nbq_err('invalid', 'changes'); end if;
  select * into v from venues where id = p_venue;
  if not found then perform nbq_err('not_found', 'venue'); end if;
  for k, val in select * from jsonb_each(p) loop
    if k not in ('website_url', 'social_url', 'contact_email', 'contact_phone', 'contact_form_url', 'parking_note', 'transport_note', 'social_state')
       or jsonb_typeof(val) not in ('string', 'null') then perform nbq_err('invalid', k); end if;
    s := val #>> '{}';
    if k like '%_url' and s is not null and s !~ '^https://[^ ]+$' then perform nbq_err('invalid', k); end if;
    if k = 'contact_phone' and regexp_replace(coalesce(s, ''), '[^0-9+]', '', 'g') ~ '^(\+?61|0)4' then perform nbq_err('invalid', k); end if;
    outc := outc || jsonb_build_object(k, jsonb_build_object('old', to_jsonb(v)->k, 'new', val));
  end loop;
  insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
  values (p_venue, null, jsonb_build_object('v', 2), 'admin', 'venue', p_venue, 'update', outc, '{}'::jsonb) returning id into nid;
  return admin_social_review(nid, 'apply');
end $$;

-- 质量指标（后台卡片、每周作业摘要和告警同一份）
create or replace function social_health_data() returns jsonb language sql stable security definer set search_path = public as $$
  with s as (select * from venue_sessions), live as (select * from s where status in ('active', 'paused', 'seasonal_off')),
       g as (select * from venue_suggestions where status = 'pending' and payload->>'v' = '2'),
       src as (select x.* from venue_sources x where social_watchable(x))
  select jsonb_build_object(
    'sessions', (select jsonb_object_agg(k, (select count(*) from s where status = k)) from unnest(array['draft', 'active', 'paused', 'seasonal_off', 'ended']) k),
    'fresh', (select jsonb_object_agg(k, (select count(*) from s where status = 'active' and social_fresh(verified_at) = k)) from unnest(array['fresh', 'aging', 'stale']) k),
    'due', (select count(*) from live where next_check_at <= mel_today() + 14),
    'overdue', (select count(*) from live where next_check_at < mel_today() - 14),
    'pending', (select count(*) from g),
    'pending_oldest_days', coalesce((select floor(extract(epoch from now() - min(created_at)) / 86400)::int from g), 0),
    'sources', jsonb_build_object('watched', (select count(*) from src), 'failing', (select count(*) from src where fail_count >= 3),
      'no_facts', (select count(*) from src where fetch_status = 'ok' and facts = '[]'::jsonb),
      'last_seen', (select max(last_seen_at) from src)),
    'venues_without_phone', (select count(*) from venues v where v.contact_phone is null and exists (select 1 from s where s.venue_id = v.id and s.status = 'active')),
    'problems', jsonb_build_object(
      'active_without_times', (select count(*) from s where status = 'active' and not exists (select 1 from venue_session_times t where t.session_id = s.id)),
      'active_on_closed_venue', (select count(*) from s join venues v on v.id = s.venue_id where s.status = 'active' and v.status <> 'active'))) $$;

create or replace function admin_social_health() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  return social_health_data();
end $$;
create or replace function svc_social_health() returns jsonb language sql stable security definer set search_path = public as $$ select social_health_data() $$;

-- ===== 换掉的三个函数 =====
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
    select x.on_date, x.start_time, s.no, case when here is null then null else st_distance(here, v.location) end as m,
      jsonb_build_object('no', s.no, 'title', s.title, 'title_zh', s.title_zh, 'kind', s.kind, 'access', s.access, 'visitors', s.visitors,
        'audience', to_jsonb(s.audience), 'level_band', s.level_band, 'fee_member', s.fee_member, 'fee_visitor', s.fee_visitor, 'first_free', s.first_free,
        'verified_at', s.verified_at, 'fresh', social_fresh(s.verified_at), 'date', x.on_date, 'start', to_char(x.start_time, 'HH24:MI'),
        'end', to_char(x.end_time, 'HH24:MI'), 'change', x.change, 'venue', venue_social_brief(v),
        'km', case when here is null then null else round((st_distance(here, v.location) / 1000)::numeric, 1) end) as j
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

create or replace function venue_session_json(s venue_sessions, v venues, p_admin boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare today date := city_today(v.city); j jsonb;
begin
  j := jsonb_build_object('no', s.no, 'venue', venue_social_brief(v), 'title', s.title, 'title_zh', s.title_zh, 'kind', s.kind, 'access', s.access,
    'visitors', s.visitors, 'audience', to_jsonb(s.audience), 'level_band', s.level_band, 'utr_min', s.utr_min, 'utr_max', s.utr_max, 'level_text', s.level_text,
    'format', s.format, 'fee_member', s.fee_member, 'fee_visitor', s.fee_visitor, 'fee_note', s.fee_note, 'first_free', s.first_free, 'trial_note', s.trial_note,
    'includes', to_jsonb(s.includes), 'bring', s.bring, 'how_to_join', s.how_to_join, 'join_url', s.join_url,
    'organizer_name', s.organizer_name, 'organizer_url', s.organizer_url, 'status', s.status, 'verified_at', s.verified_at, 'fresh', social_fresh(s.verified_at),
    'rev', s.rev, 'times', venue_session_times_json(s.id));
  j := j || jsonb_build_object('next', (select coalesce(jsonb_agg(jsonb_build_object('date', x.on_date, 'start', to_char(x.start_time, 'HH24:MI'),
      'end', to_char(x.end_time, 'HH24:MI'), 'change', x.change) order by x.on_date, x.start_time nulls first), '[]'::jsonb)
    from (select * from venue_session_slots(s.id, today, today + 60) z order by z.on_date, z.start_time nulls first limit 4) x),
    'cancelled', (select coalesce(jsonb_agg(jsonb_build_object('date', e.on_date, 'note', e.note) order by e.on_date), '[]'::jsonb)
                    from venue_session_dates e where e.session_id = s.id and e.change = 'cancel' and e.on_date between today and today + 60));
  if p_admin then
    j := j || jsonb_build_object('id', s.id, 'confidence', s.confidence, 'note', s.note, 'next_check_at', s.next_check_at, 'field_sources', s.field_sources,
      'source', (select jsonb_build_object('id', x.id, 'url', x.url, 'kind', x.kind) from venue_sources x where x.id = s.source_id), 'updated_at', s.updated_at,
      'phone', v.contact_phone,
      'dates', (select coalesce(jsonb_agg(jsonb_build_object('date', e.on_date, 'change', e.change, 'start', to_char(e.start_time, 'HH24:MI'), 'note', e.note) order by e.on_date), '[]'::jsonb)
                  from venue_session_dates e where e.session_id = s.id and e.on_date >= today));
  end if;
  return j;
end $$;

create or replace function admin_social_sessions(p_status text default 'draft', p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare due boolean := p_status = 'due';
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status is null or p_status not in ('draft', 'active', 'paused', 'seasonal_off', 'ended', 'due') then perform nbq_err('invalid', 'status'); end if;
  if p_limit is null or p_limit not between 1 and 200 then perform nbq_err('invalid', 'limit'); end if;
  return jsonb_build_object('total', (select count(*) from venue_sessions s where case when due then s.status in ('active', 'paused', 'seasonal_off') and s.next_check_at <= mel_today() + 14 else s.status = p_status end),
    'items', coalesce((select jsonb_agg(x.j order by x.due_on, x.ord, x.vname, x.title) from (
      select venue_session_json(s, v, true) as j, case when due then s.next_check_at end as due_on,
             case s.confidence when 'high' then 0 when 'medium' then 1 else 2 end as ord, v.name as vname, s.title
        from venue_sessions s join venues v on v.id = s.venue_id
       where case when due then s.status in ('active', 'paused', 'seasonal_off') and s.next_check_at <= mel_today() + 14 else s.status = p_status end
       order by 2, 3, 4, 5
       limit p_limit) x), '[]'::jsonb));
end $$;

-- ===== 权限 =====
revoke execute on function social_watchable(venue_sources), social_watch_flag(venue_sources, text), social_health_data() from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
grant execute on function social_watchable(venue_sources), social_watch_flag(venue_sources, text), social_health_data() to nbq_service;
revoke execute on function svc_social_watch_due(int), svc_social_watch_report(jsonb), svc_social_health() from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
grant execute on function svc_social_watch_due(int), svc_social_watch_report(jsonb), svc_social_health() to nbq_service;
revoke execute on function admin_social_date(bigint, date, text, jsonb), admin_social_venue_set(uuid, jsonb), admin_social_health() from public, anon, authenticated, nbq_viewer, nbq_user;
grant execute on function admin_social_date(bigint, date, text, jsonb), admin_social_venue_set(uuid, jsonb) to nbq_admin;
grant execute on function admin_social_health() to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20270151_venue_social_pipeline') on conflict do nothing;
