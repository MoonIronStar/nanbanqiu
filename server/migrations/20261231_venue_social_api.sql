-- 球场 social 活动 · 接口函数（迁移 20261231_venue_social_api，ADR 0034，方案 docs/design/球场social数据方案.md §5–§7）。可重复运行；不改任何已有数据：
--   · 读（没登录也能看）：api_social_list 某城某几天有哪些活动、api_social_get 一场活动、api_venue_social 一个球场的 social 档案
--   · 写（登录）：api_venue_suggest 补充 / 纠错 / 新增 / 报不办了，一律进 venue_suggestions 队列，后台审核后才生效
--   · 后台：admin_social_queue 看队列、admin_social_review 通过 / 驳回 / 重复 / 撤回、admin_social_venue 看一个球场全部活动（含草稿）、
--     admin_social_verify 核对一场活动（上线 / 暂停 / 季节停 / 结束），权限沿用 venue.review（owner / operator）
--   · 导入（只给 nbq_service）：svc_social_import 把采集批次写成草稿；同名活动已上线的不覆盖，改成一条 import 来源的待审核修改
--   · 远程熄灭：off_social（读写都停）、off_social_write（只停写），报 403 social_off
-- 回退：off_social 熄灭即可；函数可 drop；频率规则和权限是新行，删掉不影响别的。

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('venue_suggest_day',  'venue_suggest', '24 hours', 5,  false, 'venue_suggest_limit', '球场 social：每人每天提 5 条补充 / 纠错'),
 ('venue_suggest_item', 'venue_suggest', '30 days',  3,  true,  'venue_suggest_limit', '球场 social：同一个球场或活动 30 天 3 条'),
 ('venue_flag_day',     'venue_flag',    '24 hours', 10, false, 'venue_flag_limit',    '球场 social：每人每天报 10 次「信息不对 / 不办了」')
on conflict (rule) do nothing;

-- 开关
create or replace function social_gate(p_write boolean default false) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from app_switches where key = 'off_social' and is_on) or (p_write and exists (select 1 from app_switches where key = 'off_social_write' and is_on)) then
    perform nbq_err('social_off');
  end if;
end $$;

-- 新鲜度：60 天内 fresh、120 天内 aging、更早 stale；没核对过为空
create or replace function social_fresh(p date) returns text language sql stable as $$
  select case when p is null then null when p >= mel_today() - 60 then 'fresh' when p >= mel_today() - 120 then 'aging' else 'stale' end $$;

-- 一场活动在 [p_from, p_to] 里哪几天有（最多 63 天）：先按时间规则展开，再套例外（cancel / moved 去掉原来那天，moved / extra 加上新的时间）
--   monthly 的第 N 个周几 = 日期在当月第 (日 - 1) / 7 + 1 周；最后一个 = 再加 7 天就到下个月
create or replace function venue_session_slots(p_session uuid, p_from date, p_to date)
returns table (on_date date, start_time time, end_time time, note text, change text)
language sql stable security definer set search_path = public as $$
  with d as (select g::date as d from generate_series(p_from::timestamp, least(p_to, p_from + 62)::timestamp, interval '1 day') g),
  base as (
    select d.d, t.start_time, t.end_time, t.note from d join venue_session_times t on t.session_id = p_session
     where (t.valid_from is null or d.d >= t.valid_from) and (t.valid_to is null or d.d <= t.valid_to)
       and case t.repeat
             when 'once' then t.on_date = d.d
             when 'weekly' then extract(isodow from d.d)::smallint = any(t.dow)
             else extract(isodow from d.d)::smallint = any(t.dow)
                  and (((extract(day from d.d)::int - 1) / 7 + 1)::smallint = any(t.month_week)
                       or ((-1)::smallint = any(t.month_week) and extract(month from d.d + 7) <> extract(month from d.d)))
           end)
  select x.* from (
    select b.d as on_date, b.start_time, b.end_time, b.note, null::text as change from base b
     where not exists (select 1 from venue_session_dates e where e.session_id = p_session and e.on_date = b.d and e.change in ('cancel', 'moved'))
    union all
    select e.on_date, e.start_time, e.end_time, e.note, e.change from venue_session_dates e
     where e.session_id = p_session and e.change in ('moved', 'extra') and e.on_date between p_from and least(p_to, p_from + 62)) x
  order by x.on_date, x.start_time nulls first $$;

-- 时间规则给前台 / 后台的样子（也是提交修改时 times 的格式）
create or replace function venue_session_times_json(p_session uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('repeat', t.repeat, 'dow', to_jsonb(t.dow), 'month_week', to_jsonb(t.month_week), 'on_date', t.on_date,
      'start', to_char(t.start_time, 'HH24:MI'), 'end', to_char(t.end_time, 'HH24:MI'), 'valid_from', t.valid_from, 'valid_to', t.valid_to, 'note', t.note)
      order by t.repeat, t.start_time nulls first, t.id), '[]'::jsonb)
    from venue_session_times t where t.session_id = p_session $$;

-- 球场的简要（活动卡上用）
--   plpgsql 不是 sql：sql 函数建的时候就校验函数体，测试用的 PGlite 没有 geometry 类型（同 schema 里别的取坐标函数）
create or replace function venue_social_brief(v venues) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object('id', v.id, 'name', v.name, 'short_name', v.short_name, 'suburb', v.suburb,
    'lat', round(st_y(v.location::geometry)::numeric, 6), 'lng', round(st_x(v.location::geometry)::numeric, 6));
end $$;

-- 一场活动给前台的样子（详情、球场页同一份）：p_admin = 后台看，多给备注、来源、把握、下次核对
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
      'source', (select jsonb_build_object('id', x.id, 'url', x.url, 'kind', x.kind) from venue_sources x where x.id = s.source_id), 'updated_at', s.updated_at);
  end if;
  return j;
end $$;

-- 球场的 social 档案（不含活动）
create or replace function venue_social_profile(v venues) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('social_state', v.social_state, 'social_checked_at', v.social_checked_at, 'fresh', social_fresh(v.social_checked_at),
    'website_url', v.website_url, 'platform', v.platform, 'social_url', v.social_url, 'contact_email', v.contact_email, 'contact_phone', v.contact_phone,
    'contact_form_url', v.contact_form_url, 'parking_note', v.parking_note, 'transport_note', v.transport_note) $$;

-- 球场结论跟着活动走：有上线、外人能去的活动 → has_open（只把「不知道 / 没写 / 没官网」改成 has_open，会员制等人工结论不动），核对日取最新
create or replace function venue_social_sync(p_venue uuid) returns void language plpgsql security definer set search_path = public as $$
declare vd date;
begin
  select max(verified_at) into vd from venue_sessions where venue_id = p_venue and status = 'active' and visitors in ('yes', 'trial');
  if vd is null then return; end if;
  update venues set social_state = case when social_state in ('unknown', 'none_listed', 'site_missing') then 'has_open' else social_state end,
                    social_checked_at = greatest(social_checked_at, vd)
   where id = p_venue;
end $$;

-- ===================== 读 =====================

-- 某城某几天有哪些活动：{city?, date?: 'YYYY-MM-DD'（默认当地今天）, days?: 1–14, lat?, lng?, km?: 1–60（默认 15）,
--   all?: true 也列外人不能去的（默认只列 visitors = yes / trial）, access?: [..], audience?: 'women' 等}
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
       and (everyone or s.visitors in ('yes', 'trial'))
       and (acc is null or s.access = any(acc))
       and (aud is null or aud = any(s.audience) or 'all' = any(s.audience))
       and (here is null or st_dwithin(here, v.location, km * 1000))
     limit 300) z;
  return jsonb_build_object('city', ct, 'from', d0, 'days', nd, 'items', coalesce(out, '[]'::jsonb));
end $$;

-- 一场活动（分享链接 /s/<no>）：上线、暂停、季节停的都能打开；草稿和已结束的 = 不存在
create or replace function api_social_get(p_no bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s venue_sessions; v venues;
begin
  perform social_gate();
  select * into s from venue_sessions where no = p_no and status in ('active', 'paused', 'seasonal_off');
  if not found then perform nbq_err('not_found'); end if;
  select * into v from venues where id = s.venue_id and status = 'active';
  if not found then perform nbq_err('not_found'); end if;
  return jsonb_build_object('session', venue_session_json(s, v), 'venue_social', venue_social_profile(v));
end $$;

-- 一个球场的 social 档案 + 对外的活动
create or replace function api_venue_social(p_venue uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v venues;
begin
  perform social_gate();
  select * into v from venues where id = p_venue and status = 'active';
  if not found then perform nbq_err('not_found'); end if;
  return venue_social_profile(v) || jsonb_build_object('venue', venue_social_brief(v),
    'sessions', (select coalesce(jsonb_agg(venue_session_json(s, v) order by case s.status when 'active' then 0 else 1 end, s.no), '[]'::jsonb)
                   from venue_sessions s where s.venue_id = v.id and s.status in ('active', 'paused', 'seasonal_off')));
end $$;

-- ===================== 写：补充 / 纠错 =====================

-- 一条 times 的检查（提交时只看形状；真正的规则在表约束上，审核生效时再挡一次）
create or replace function social_times_ok(t jsonb) returns boolean language plpgsql immutable as $$
declare e jsonb; k text;
begin
  if jsonb_typeof(t) <> 'array' or jsonb_array_length(t) not between 1 and 6 then return false; end if;
  for e in select * from jsonb_array_elements(t) loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'repeat', '') not in ('weekly', 'monthly', 'once') then return false; end if;
    for k in select jsonb_object_keys(e) loop
      if k not in ('repeat','dow','month_week','on_date','start','end','valid_from','valid_to','note') then return false; end if;
    end loop;
    if e ? 'dow' and jsonb_typeof(e->'dow') not in ('array', 'null') then return false; end if;
    if e ? 'month_week' and jsonb_typeof(e->'month_week') not in ('array', 'null') then return false; end if;
    if coalesce(e->>'start', '00:00') !~ '^[0-2][0-9]:[0-5][0-9]$' or coalesce(e->>'end', '00:00') !~ '^[0-2][0-9]:[0-5][0-9]$' then return false; end if;
    if coalesce(e->>'on_date', '2000-01-01') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(e->>'valid_from', '2000-01-01') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or coalesce(e->>'valid_to', '2000-01-01') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
    if char_length(coalesce(e->>'note', '')) > 40 then return false; end if;
  end loop;
  return true;
end $$;

-- 时间规则换成固定的样子（键齐全、按 repeat / 开始时间排），导入时和库里的比较才对得上
create or replace function social_times_norm(t jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('repeat', e->>'repeat', 'dow', coalesce(e->'dow', 'null'::jsonb), 'month_week', coalesce(e->'month_week', 'null'::jsonb),
      'on_date', e->'on_date', 'start', e->'start', 'end', e->'end', 'valid_from', e->'valid_from', 'valid_to', e->'valid_to', 'note', e->'note')
      order by e->>'repeat', e->>'start' nulls first), '[]'::jsonb)
    from jsonb_array_elements(t) e $$;

-- {venue_id, target: venue|session, op: update|create|close|flag, session_no?（改、停、报一场活动时）, changes?: {字段: 新值}, evidence?: {kind, url?, note?}}
--   venue：update / flag；session：create / update / close / flag。close / flag 不带 changes；create / update 必须带
--   changes 只收登记过的字段；网址字段必须 https；联系电话只收座机 / 官方号码（04 开头的手机号不收）；文字字段不许带链接
--   记成 {字段: {old, new}}（old = 提交时读到的值，撤回用），base_rev = 提交时活动的版本（审核时版本变了要人看）
create or replace function api_venue_suggest(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); tg text; op text; vv venues; s venue_sessions; ch jsonb; ev jsonb; k text; x jsonb; allowed text[]; outc jsonb := '{}'::jsonb;
        old jsonb; br int; tid uuid; nid uuid;
begin
  perform social_gate(true);
  if jsonb_typeof(p) is distinct from 'object' then perform nbq_err('invalid'); end if;
  if (select created_at from users where id = u) > now() - interval '24 hours' then perform nbq_err('venue_new_account'); end if;
  tg := coalesce(nullif(p->>'target', ''), 'venue'); op := coalesce(nullif(p->>'op', ''), 'update');
  if tg not in ('venue', 'session') then perform nbq_err('invalid', 'target'); end if;
  if (tg = 'venue' and op not in ('update', 'flag')) or (tg = 'session' and op not in ('create', 'update', 'close', 'flag')) then perform nbq_err('invalid', 'op'); end if;
  if coalesce(p->>'venue_id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then perform nbq_err('invalid', 'venue_id'); end if;
  select * into vv from venues where id = (p->>'venue_id')::uuid and status = 'active';
  if not found then perform nbq_err('not_found', 'venue'); end if;
  if tg = 'session' and op <> 'create' then
    if jsonb_typeof(p->'session_no') is distinct from 'number' then perform nbq_err('invalid', 'session_no'); end if;
    select * into s from venue_sessions where no = (p->>'session_no')::bigint and venue_id = vv.id and status in ('active', 'paused', 'seasonal_off');
    if not found then perform nbq_err('not_found', 'session'); end if;
    tid := s.id; br := s.rev; old := to_jsonb(s) || jsonb_build_object('times', venue_session_times_json(s.id));
  elsif tg = 'venue' then
    tid := vv.id; old := to_jsonb(vv);
  end if;
  ch := coalesce(p->'changes', '{}'::jsonb);
  if jsonb_typeof(ch) <> 'object' then perform nbq_err('invalid', 'changes'); end if;
  if op in ('create', 'update') and ch = '{}'::jsonb then perform nbq_err('invalid', 'changes'); end if;
  if op in ('close', 'flag') and ch <> '{}'::jsonb then perform nbq_err('invalid', 'changes'); end if;
  allowed := case tg when 'venue' then array['website_url','social_url','contact_email','contact_phone','contact_form_url','parking_note','transport_note','social_state']
    else array['title','title_zh','kind','access','visitors','audience','level_band','utr_min','utr_max','level_text','format','fee_member','fee_visitor','fee_note',
               'first_free','trial_note','includes','bring','how_to_join','join_url','organizer_name','organizer_url','times'] end;
  if op = 'create' and not (ch ? 'title' and ch ? 'kind' and ch ? 'times') then perform nbq_err('invalid', 'changes'); end if;
  for k, x in select * from jsonb_each(ch) loop
    if not k = any(allowed) then perform nbq_err('invalid', k); end if;
    if k = 'times' then
      if not social_times_ok(x) then perform nbq_err('invalid', 'times'); end if;
    elsif jsonb_typeof(x) = 'string' then
      if char_length(x #>> '{}') > 200 then perform nbq_err('invalid', k); end if;
      if k like '%_url' then
        if (x #>> '{}') !~ '^https://[^ ]+$' then perform nbq_err('invalid', k); end if;
      elsif k = 'contact_email' then null;
      elsif (x #>> '{}') ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link');
      end if;
      if k = 'contact_phone' and regexp_replace(x #>> '{}', '[^0-9+]', '', 'g') ~ '^(\+?61|0)4' then perform nbq_err('invalid', 'contact_phone'); end if;
    elsif jsonb_typeof(x) = 'array' then
      if k not in ('audience', 'includes') or jsonb_array_length(x) > 6
         or exists (select 1 from jsonb_array_elements(x) e where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') > 20) then perform nbq_err('invalid', k); end if;
    elsif jsonb_typeof(x) not in ('number', 'boolean', 'null') then perform nbq_err('invalid', k);
    end if;
    outc := outc || jsonb_build_object(k, jsonb_build_object('old', case when op = 'create' then null else old->k end, 'new', x));
  end loop;
  begin   -- 字段类型对不对（数字、布尔、数组）：套进表的行类型试一下
    if tg = 'venue' then perform jsonb_populate_record(null::venues, ch); else perform jsonb_populate_record(null::venue_sessions, ch - 'times'); end if;
  exception when others then perform nbq_err('invalid', 'changes'); end;
  ev := coalesce(p->'evidence', '{}'::jsonb);
  if jsonb_typeof(ev) <> 'object' then perform nbq_err('invalid', 'evidence'); end if;
  for k in select jsonb_object_keys(ev) loop
    if k not in ('kind', 'url', 'note') or jsonb_typeof(ev->k) <> 'string' then perform nbq_err('invalid', 'evidence'); end if;
  end loop;
  if coalesce(ev->>'kind', 'other') not in ('club_site','clubspark','facebook','instagram','council','pdf','phone','email','visit','other') then perform nbq_err('invalid', 'evidence'); end if;
  if ev ? 'url' and ((ev->>'url') !~ '^https://[^ ]+$' or char_length(ev->>'url') > 300) then perform nbq_err('invalid', 'evidence'); end if;
  if char_length(coalesce(ev->>'note', '')) > 120 then perform nbq_err('invalid', 'evidence'); end if;
  if coalesce(ev->>'note', '') ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  if op = 'flag' then perform nbq_rate(u::text, 'venue_flag'); else perform nbq_rate(u::text, 'venue_suggest', tg || ':' || coalesce(tid, vv.id)::text); end if;
  insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
  values (vv.id, u, jsonb_build_object('v', 2), 'user', tg, tid, op, outc, ev, br) returning id into nid;
  return jsonb_build_object('id', nid, 'status', 'pending');
end $$;

-- ===================== 生效（后台通过、导入草稿共用） =====================

-- 把一组时间规则整体换掉（times 格式同 venue_session_times_json）
create or replace function venue_session_times_set(p_session uuid, t jsonb) returns void language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  delete from venue_session_times where session_id = p_session;
  for e in select * from jsonb_array_elements(t) loop
    insert into venue_session_times(session_id, repeat, dow, month_week, on_date, start_time, end_time, valid_from, valid_to, note)
    values (p_session, e->>'repeat',
      case when jsonb_typeof(e->'dow') = 'array' then (select array_agg(y::smallint) from jsonb_array_elements_text(e->'dow') y) end,
      case when jsonb_typeof(e->'month_week') = 'array' then (select array_agg(y::smallint) from jsonb_array_elements_text(e->'month_week') y) end,
      nullif(e->>'on_date', '')::date, nullif(e->>'start', '')::time, nullif(e->>'end', '')::time,
      nullif(e->>'valid_from', '')::date, nullif(e->>'valid_to', '')::date, nullif(e->>'note', ''));
  end loop;
end $$;

-- 改一场活动的字段（ch = {字段: 新值}，可含 times）。新建的一律草稿，要后台核对才上线。返回 (活动 id, 新版本)
create or replace function venue_session_write(p_venue uuid, p_session uuid, ch jsonb, out sid uuid, out nrev int)
language plpgsql security definer set search_path = public as $$
declare s venue_sessions;
begin
  if p_session is null then
    s := jsonb_populate_record(null::venue_sessions, ch - 'times');
    insert into venue_sessions(venue_id, title, title_zh, kind, access, visitors, audience, level_band, utr_min, utr_max, level_text, format,
      fee_member, fee_visitor, fee_note, first_free, trial_note, includes, bring, how_to_join, join_url, organizer_name, organizer_url,
      status, source_id, field_sources, confidence, note)
    values (p_venue, s.title, s.title_zh, s.kind, coalesce(s.access, 'unknown'), coalesce(s.visitors, 'unknown'), coalesce(s.audience, '{all}'),
      coalesce(s.level_band, 'unknown'), s.utr_min, s.utr_max, s.level_text, s.format, s.fee_member, s.fee_visitor, s.fee_note, coalesce(s.first_free, false),
      s.trial_note, coalesce(s.includes, '{}'), s.bring, s.how_to_join, s.join_url, s.organizer_name, s.organizer_url,
      'draft', s.source_id, coalesce(s.field_sources, '{}'), coalesce(s.confidence, 'medium'), s.note)
    returning id, rev into sid, nrev;
  else
    select * into s from venue_sessions where id = p_session for update;
    if not found then perform nbq_err('not_found', 'session'); end if;
    s := jsonb_populate_record(s, ch - 'times');
    update venue_sessions set title = s.title, title_zh = s.title_zh, kind = s.kind, access = s.access, visitors = s.visitors, audience = s.audience,
        level_band = s.level_band, utr_min = s.utr_min, utr_max = s.utr_max, level_text = s.level_text, format = s.format, fee_member = s.fee_member,
        fee_visitor = s.fee_visitor, fee_note = s.fee_note, first_free = s.first_free, trial_note = s.trial_note, includes = s.includes, bring = s.bring,
        how_to_join = s.how_to_join, join_url = s.join_url, organizer_name = s.organizer_name, organizer_url = s.organizer_url,
        source_id = s.source_id, field_sources = s.field_sources, confidence = s.confidence, note = s.note,
        rev = rev + 1, updated_at = now()
     where id = p_session returning id, rev into sid, nrev;
  end if;
  if ch ? 'times' then perform venue_session_times_set(sid, ch->'times'); end if;
end $$;

-- 改球场的 social 档案字段（只这几列）
create or replace function venue_social_write(p_venue uuid, ch jsonb) returns void language plpgsql security definer set search_path = public as $$
declare v venues;
begin
  select * into v from venues where id = p_venue for update;
  if not found then perform nbq_err('not_found', 'venue'); end if;
  v := jsonb_populate_record(v, ch);
  update venues set website_url = v.website_url, platform = v.platform, platform_slug = v.platform_slug, social_url = v.social_url,
      contact_email = v.contact_email, contact_phone = v.contact_phone, contact_form_url = v.contact_form_url, parking_note = v.parking_note,
      transport_note = v.transport_note, social_state = v.social_state, social_checked_at = v.social_checked_at
   where id = p_venue;
end $$;

-- ===================== 后台 =====================

-- 队列：status = pending | applied | rejected | duplicate | reverted；venue 可选（只看一个球场）
create or replace function admin_social_queue(p_status text default 'pending', p_venue uuid default null, p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status not in ('pending','applied','rejected','duplicate','reverted') then perform nbq_err('invalid', 'status'); end if;
  return coalesce((select jsonb_agg(x.j order by x.created_at) from (
    select g.created_at, jsonb_build_object('id', g.id, 'origin', g.origin, 'target', g.target, 'op', g.op, 'status', g.status,
      'venue', jsonb_build_object('id', v.id, 'name', v.name, 'suburb', v.suburb),
      'session', (select jsonb_build_object('no', s.no, 'title', s.title, 'status', s.status, 'rev', s.rev) from venue_sessions s where g.target = 'session' and s.id = g.target_id),
      'stale', exists (select 1 from venue_sessions s where g.target = 'session' and g.op = 'update' and s.id = g.target_id and g.base_rev is not null and s.rev <> g.base_rev),
      'changes', g.changes, 'evidence', g.evidence, 'confidence', g.confidence, 'base_rev', g.base_rev,
      'user', (select jsonb_build_object('id', u.id, 'nickname', u.nickname, 'suggested', (select count(*) from venue_suggestions o where o.user_id = u.id),
                 'applied', (select count(*) from venue_suggestions o where o.user_id = u.id and o.status = 'applied')) from users u where u.id = g.user_id),
      'reject_reason', g.reject_reason, 'reviewed_at', g.reviewed_at, 'created_at', g.created_at) as j
      from venue_suggestions g join venues v on v.id = g.venue_id
     where g.status = p_status and (p_venue is null or g.venue_id = p_venue) and g.payload->>'v' = '2'
     order by g.created_at limit least(greatest(coalesce(p_limit, 50), 1), 200)) x), '[]'::jsonb);
end $$;

-- 处理一条：apply（可带 changes 覆盖，改的是新值；版本变了要带 force）/ reject（reason）/ duplicate / revert（只撤 update，且目标之后没再改过）
create or replace function admin_social_review(p_id uuid, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g venue_suggestions; adm uuid; s venue_sessions; ch jsonb; r record; nrev int; sid uuid; rs text;
begin
  if p_action not in ('apply', 'reject', 'duplicate', 'revert') then perform nbq_err('invalid', 'action'); end if;
  p := coalesce(p, '{}'::jsonb);
  select * into g from venue_suggestions where id = p_id for update;
  if not found or coalesce(g.payload->>'v', '') <> '2' then perform nbq_err('not_found'); end if;
  adm := nbq_admin_act('venue.review', g.venue_id::text, null, jsonb_build_object('action', 'social_' || p_action, 'suggestion', p_id));
  if p_action = 'revert' then
    if g.status <> 'applied' or g.op <> 'update' then perform nbq_err('state_changed'); end if;
    ch := (select jsonb_object_agg(key, value->'old') from jsonb_each(g.changes));
  else
    if g.status <> 'pending' then perform nbq_err('state_changed'); end if;
  end if;
  if p_action in ('reject', 'duplicate') then
    rs := case when p_action = 'duplicate' then 'dup' else coalesce(nullif(p->>'reason', ''), 'other') end;
    if rs not in ('wrong','dup','unclear','spam','other') then perform nbq_err('invalid', 'reason'); end if;
    update venue_suggestions set status = case when p_action = 'duplicate' then 'duplicate' else 'rejected' end, reject_reason = rs, reviewed_by = adm, reviewed_at = now()
     where id = p_id;
    return jsonb_build_object('id', p_id, 'status', case when p_action = 'duplicate' then 'duplicate' else 'rejected' end);
  end if;
  if p_action = 'apply' then
    ch := case when p ? 'changes' then p->'changes' else (select coalesce(jsonb_object_agg(key, value->'new'), '{}'::jsonb) from jsonb_each(g.changes)) end;
    if jsonb_typeof(ch) <> 'object' then perform nbq_err('invalid', 'changes'); end if;
    if ch ? 'times' and not social_times_ok(ch->'times') then perform nbq_err('invalid', 'times'); end if;
  end if;
  if g.target = 'session' and g.op <> 'create' then
    select * into s from venue_sessions where id = g.target_id for update;
    if not found then perform nbq_err('not_found', 'session'); end if;
    if p_action = 'apply' and g.op = 'update' and g.base_rev is not null and s.rev <> g.base_rev and not coalesce((p->>'force')::boolean, false) then perform nbq_err('venue_stale', s.rev::text); end if;
    if p_action = 'revert' and s.rev is distinct from g.applied_rev then perform nbq_err('venue_stale', s.rev::text); end if;
  end if;
  begin
    if g.target = 'venue' then
      if g.op = 'flag' then
        null;
      else
        perform venue_social_write(g.venue_id, ch);
      end if;
      sid := g.venue_id;
    elsif g.op = 'create' then
      select * into r from venue_session_write(g.venue_id, null, ch); sid := r.sid; nrev := r.nrev;
    elsif g.op = 'close' then
      update venue_sessions set status = 'ended', rev = rev + 1, updated_at = now() where id = g.target_id returning id, rev into sid, nrev;
    elsif g.op = 'flag' then
      update venue_sessions set next_check_at = least(coalesce(next_check_at, mel_today()), mel_today()), rev = rev + 1, updated_at = now()
       where id = g.target_id returning id, rev into sid, nrev;
    else
      select * into r from venue_session_write(g.venue_id, g.target_id, ch); sid := r.sid; nrev := r.nrev;
    end if;
  exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow
                 or numeric_value_out_of_range or unique_violation or foreign_key_violation then
    perform nbq_err('invalid', 'changes');
  end;
  perform venue_social_sync(g.venue_id);
  update venue_suggestions set status = case when p_action = 'revert' then 'reverted' else 'applied' end,
      reviewed_by = adm, reviewed_at = now(), applied_rev = coalesce(nrev, applied_rev),
      target_id = case when g.target = 'session' then coalesce(target_id, sid) else target_id end
   where id = p_id;
  return jsonb_build_object('id', p_id, 'status', case when p_action = 'revert' then 'reverted' else 'applied' end, 'rev', nrev,
    'session_no', (select no from venue_sessions where id = sid));
end $$;

-- 一个球场的全部活动（含草稿、已结束）+ 档案 + 来源，后台编辑和核对用
create or replace function admin_social_venue(p_venue uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v venues;
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  select * into v from venues where id = p_venue;
  if not found then perform nbq_err('not_found'); end if;
  return venue_social_profile(v) || jsonb_build_object('venue', venue_social_brief(v), 'platform_slug', v.platform_slug,
    'sessions', (select coalesce(jsonb_agg(venue_session_json(s, v, true) order by s.status = 'ended', s.no), '[]'::jsonb) from venue_sessions s where s.venue_id = v.id),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'url', x.url, 'kind', x.kind, 'watch', x.watch, 'last_seen_at', x.last_seen_at,
                   'fetch_status', x.fetch_status, 'note', x.note) order by x.created_at), '[]'::jsonb) from venue_sources x where x.venue_id = v.id),
    'pending', (select count(*) from venue_suggestions g where g.venue_id = v.id and g.status = 'pending' and g.payload->>'v' = '2'));
end $$;

-- 核对一场活动：改状态（draft / active / paused / seasonal_off / ended），记核对日（当地今天）和下次核对日（默认 90 天后），版本 +1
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
  update venue_sessions set status = p_status, verified_at = case when p_status = 'ended' then verified_at else today end,
      next_check_at = case when p_status = 'ended' then null else coalesce(p_next, today + 90) end, rev = rev + 1, updated_at = now()
   where id = s.id returning rev into nrev;
  perform venue_social_sync(s.venue_id);
  return jsonb_build_object('no', p_no, 'status', p_status, 'rev', nrev);
end $$;

-- ===================== 导入（采集批次 → 草稿） =====================

-- {venue_id, venue?: {website_url, platform, platform_slug, social_url, contact_email, contact_phone, contact_form_url, parking_note, transport_note,
--   social_state, social_checked_at}, sources?: [{url, kind, note?}], sessions?: [{title, kind, …同 changes, times: [...], source_url?}]}
--   球场字段只填空着的（已有的不覆盖；social_state 只改 unknown）；来源按网址去重；
--   活动按 (球场, 标题, 类型) 对：没有 → 新建草稿；还是草稿 → 整体更新；已上线 / 暂停 / 季节停 → 不动，改成一条 import 来源的待审核修改
--   可以重复跑：同一批再跑一遍，草稿结果一样、待审核修改不重复加（同一活动已有 import 待审核的先作废成 duplicate）
create or replace function svc_social_import(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare vid uuid; v venues; vj jsonb; e jsonb; sj jsonb; ch jsonb; s venue_sessions; src uuid; r record; k text;
        n_src int := 0; n_new int := 0; n_upd int := 0; n_sug int := 0; outc jsonb; old jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'venue_id', '') !~ '^[0-9a-f-]{36}$' then perform nbq_err('invalid', 'venue_id'); end if;
  vid := (p->>'venue_id')::uuid;
  select * into v from venues where id = vid for update;
  if not found then perform nbq_err('not_found', 'venue'); end if;
  vj := coalesce(p->'venue', '{}'::jsonb);
  if jsonb_typeof(vj) <> 'object' then perform nbq_err('invalid', 'venue'); end if;
  for k in select jsonb_object_keys(vj) loop
    if k not in ('website_url','platform','platform_slug','social_url','contact_email','contact_phone','contact_form_url','parking_note','transport_note','social_state','social_checked_at') then
      perform nbq_err('invalid', k);
    end if;
  end loop;
  if vj ? 'contact_phone' and regexp_replace(coalesce(vj->>'contact_phone', ''), '[^0-9+]', '', 'g') ~ '^(\+?61|0)4' then perform nbq_err('invalid', 'contact_phone'); end if;
  -- 只填空着的：把已有的非空值盖回去
  vj := vj || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(to_jsonb(v))
                where key in ('website_url','platform','platform_slug','social_url','contact_email','contact_phone','contact_form_url','parking_note','transport_note','social_checked_at')
                  and value <> 'null'::jsonb);
  if v.social_state <> 'unknown' then vj := vj || jsonb_build_object('social_state', v.social_state); end if;
  perform venue_social_write(vid, vj);
  for e in select * from jsonb_array_elements(coalesce(p->'sources', '[]'::jsonb)) loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'url', '') !~ '^https?://' then perform nbq_err('invalid', 'sources'); end if;
    insert into venue_sources(venue_id, url, kind, note) values (vid, e->>'url', coalesce(nullif(e->>'kind', ''), 'other'), nullif(e->>'note', ''))
    on conflict (venue_id, url) where url is not null do nothing;
    if found then n_src := n_src + 1; end if;
  end loop;
  for sj in select * from jsonb_array_elements(coalesce(p->'sessions', '[]'::jsonb)) loop
    if jsonb_typeof(sj) <> 'object' or coalesce(sj->>'title', '') = '' or coalesce(sj->>'kind', '') = '' then perform nbq_err('invalid', 'sessions'); end if;
    if sj ? 'times' and not social_times_ok(sj->'times') then perform nbq_err('invalid', 'times'); end if;
    src := (select x.id from venue_sources x where x.venue_id = vid and x.url = sj->>'source_url');
    ch := (sj - 'source_url') || case when src is null then '{}'::jsonb else jsonb_build_object('source_id', src) end;
    select * into s from venue_sessions where venue_id = vid and lower(title) = lower(sj->>'title') and kind = sj->>'kind' and status <> 'ended';
    if not found then
      select * into r from venue_session_write(vid, null, ch); n_new := n_new + 1;
    elsif s.status = 'draft' then
      select * into r from venue_session_write(vid, s.id, ch); n_upd := n_upd + 1;
    else
      old := to_jsonb(s) || jsonb_build_object('times', social_times_norm(venue_session_times_json(s.id))); outc := '{}'::jsonb;
      if ch ? 'times' then ch := jsonb_set(ch, '{times}', social_times_norm(ch->'times')); end if;
      for k in select jsonb_object_keys(ch - 'source_id') loop
        if (old->k) is distinct from (ch->k) then outc := outc || jsonb_build_object(k, jsonb_build_object('old', old->k, 'new', ch->k)); end if;
      end loop;
      if outc <> '{}'::jsonb then
        update venue_suggestions set status = 'duplicate', reject_reason = 'dup', reviewed_at = now()
         where target = 'session' and target_id = s.id and origin = 'import' and status = 'pending';
        insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
        values (vid, null, jsonb_build_object('v', 2), 'import', 'session', s.id, 'update', outc,
                jsonb_strip_nulls(jsonb_build_object('kind', 'other', 'url', sj->>'source_url')), s.rev);
        n_sug := n_sug + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('venue_id', vid, 'sources', n_src, 'created', n_new, 'updated', n_upd, 'suggested', n_sug);
end $$;

-- ===================== 权限 =====================
revoke execute on function social_gate(boolean), social_fresh(date), venue_session_slots(uuid, date, date), venue_session_times_json(uuid),
  venue_social_brief(venues), venue_session_json(venue_sessions, venues, boolean), venue_social_profile(venues), venue_social_sync(uuid),
  social_times_ok(jsonb), social_times_norm(jsonb), venue_session_times_set(uuid, jsonb), venue_session_write(uuid, uuid, jsonb), venue_social_write(uuid, jsonb)
  from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
grant execute on function social_gate(boolean), social_fresh(date), venue_session_slots(uuid, date, date), venue_session_times_json(uuid),
  venue_social_brief(venues), venue_session_json(venue_sessions, venues, boolean), venue_social_profile(venues), venue_social_sync(uuid),
  social_times_ok(jsonb), social_times_norm(jsonb), venue_session_times_set(uuid, jsonb), venue_session_write(uuid, uuid, jsonb), venue_social_write(uuid, jsonb) to nbq_service;
revoke execute on function api_social_list(jsonb), api_social_get(bigint), api_venue_social(uuid), api_venue_suggest(jsonb) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_social_list(jsonb), api_social_get(bigint), api_venue_social(uuid), api_venue_suggest(jsonb) to nbq_user, nbq_service;
revoke execute on function admin_social_queue(text, uuid, int), admin_social_venue(uuid), admin_social_review(uuid, text, jsonb), admin_social_verify(bigint, text, date)
  from public, anon, authenticated, nbq_user;
grant execute on function admin_social_queue(text, uuid, int), admin_social_venue(uuid) to nbq_admin, nbq_viewer;
grant execute on function admin_social_review(uuid, text, jsonb), admin_social_verify(bigint, text, date) to nbq_admin;
revoke execute on function svc_social_import(jsonb) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
grant execute on function svc_social_import(jsonb) to nbq_service;

insert into schema_migrations(version) values ('20261231_venue_social_api') on conflict do nothing;
