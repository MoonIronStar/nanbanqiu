-- Club Social 球友纠错（迁移 20270161_venue_social_corrections，方案 docs/design/ClubSocial_体验与数据质量优化方案.md §5.5）。
-- 可重复运行；只替换函数，不改表、不改数据：
--   · api_venue_suggest 备注上限 300 字、拒个人手机号和邮箱、依据类型加 club_confirmed
--   · admin_social_review 支持改过再通过（flag 带改动即生效、可撤回）和「我已核对」；admin_social_queue 带回当前全部字段
--   · venue_session_json 多给 source_url；api_export_me 带上我提交过的更正；注销匿名化清掉备注
-- 回退：换回上一版函数定义（venue_session_json / admin_social_* 见 20270151 和 20261231_venue_social_api，api_export_me / job_anonymize_deleted 见 schema.sql 里上一版）。

create or replace function venue_session_json(s venue_sessions, v venues, p_admin boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare today date := city_today(v.city); j jsonb;
begin
  j := jsonb_build_object('no', s.no, 'venue', venue_social_brief(v), 'title', s.title, 'title_zh', s.title_zh, 'kind', s.kind, 'access', s.access,
    'visitors', s.visitors, 'audience', to_jsonb(s.audience), 'level_band', s.level_band, 'utr_min', s.utr_min, 'utr_max', s.utr_max, 'level_text', s.level_text,
    'format', s.format, 'fee_member', s.fee_member, 'fee_visitor', s.fee_visitor, 'fee_note', s.fee_note, 'first_free', s.first_free, 'trial_note', s.trial_note,
    'includes', to_jsonb(s.includes), 'bring', s.bring, 'how_to_join', s.how_to_join, 'join_url', s.join_url,
    'organizer_name', s.organizer_name, 'organizer_url', s.organizer_url, 'status', s.status, 'verified_at', s.verified_at, 'fresh', social_fresh(s.verified_at),
    'rev', s.rev, 'times', venue_session_times_json(s.id),
    'source_url', (select x.url from venue_sources x where x.id = s.source_id and x.url ~ '^https://'));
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
  if coalesce(ev->>'kind', 'other') not in ('club_site','clubspark','facebook','instagram','council','pdf','phone','email','visit','club_confirmed','other') then perform nbq_err('invalid', 'evidence'); end if;
  if ev ? 'url' and ((ev->>'url') !~ '^https://[^ ]+$' or char_length(ev->>'url') > 300) then perform nbq_err('invalid', 'evidence'); end if;
  if char_length(coalesce(ev->>'note', '')) > 300 then perform nbq_err('invalid', 'evidence'); end if;
  if coalesce(ev->>'note', '') ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  -- 备注里不收个人手机号、邮箱（澳洲 04 / +614，中国 1 开头 11 位）
  if regexp_replace(coalesce(ev->>'note', ''), '[ ().-]', '', 'g') ~ '((^|[^0-9])(\+?61|0)4[0-9]{8}|(^|[^0-9])1[3-9][0-9]{9}($|[^0-9]))' or coalesce(ev->>'note', '') ~* '[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]' then
    perform nbq_err('invalid', 'note_contact');
  end if;
  if op = 'flag' then perform nbq_rate(u::text, 'venue_flag'); else perform nbq_rate(u::text, 'venue_suggest', tg || ':' || coalesce(tid, vv.id)::text); end if;
  insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
  values (vv.id, u, jsonb_build_object('v', 2), 'user', tg, tid, op, outc, ev, br) returning id into nid;
  return jsonb_build_object('id', nid, 'status', 'pending');
end $$;

create or replace function admin_social_review(p_id uuid, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g venue_suggestions; adm uuid; s venue_sessions; ch jsonb; r record; nrev int; sid uuid; rs text; old jsonb; edited boolean;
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
  -- 审核时改过内容（flag 带 changes，或 update 覆盖了新值）：按实际写进去的字段重记旧值，撤回才撤得干净
  edited := p_action = 'apply' and p ? 'changes' and g.op in ('update', 'flag') and ch <> '{}'::jsonb;
  if g.target = 'session' and g.op <> 'create' then
    select * into s from venue_sessions where id = g.target_id for update;
    if not found then perform nbq_err('not_found', 'session'); end if;
    if p_action = 'apply' and (g.op = 'update' or edited) and g.base_rev is not null and s.rev <> g.base_rev and not coalesce((p->>'force')::boolean, false) then perform nbq_err('venue_stale', s.rev::text); end if;
    if p_action = 'revert' and s.rev is distinct from g.applied_rev then perform nbq_err('venue_stale', s.rev::text); end if;
  end if;
  if edited then
    old := case when g.target = 'venue' then (select to_jsonb(x) from venues x where x.id = g.venue_id)
                else to_jsonb(s) || jsonb_build_object('times', venue_session_times_json(s.id)) end;
    g.changes := (select jsonb_object_agg(k.key, jsonb_build_object('old', old->k.key, 'new', k.value)) from jsonb_each(ch) k);
    g.op := 'update';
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
  -- 审核人勾了「我已核对」：记今天核对、90 天后再看
  if p_action = 'apply' and g.target = 'session' and g.op <> 'close' and coalesce((p->>'verified')::boolean, false) then
    update venue_sessions set verified_at = mel_today(), next_check_at = mel_today() + 90 where id = sid;
  end if;
  perform venue_social_sync(g.venue_id);
  update venue_suggestions set status = case when p_action = 'revert' then 'reverted' else 'applied' end,
      reviewed_by = adm, reviewed_at = now(), applied_rev = coalesce(nrev, applied_rev), op = g.op, changes = g.changes,
      target_id = case when g.target = 'session' then coalesce(target_id, sid) else target_id end
   where id = p_id;
  return jsonb_build_object('id', p_id, 'status', case when p_action = 'revert' then 'reverted' else 'applied' end, 'rev', nrev,
    'session_no', (select no from venue_sessions where id = sid));
end $$;

create or replace function admin_social_queue(p_status text default 'pending', p_venue uuid default null, p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_status not in ('pending','applied','rejected','duplicate','reverted') then perform nbq_err('invalid', 'status'); end if;
  return coalesce((select jsonb_agg(x.j order by x.created_at) from (
    select g.created_at, jsonb_build_object('id', g.id, 'origin', g.origin, 'target', g.target, 'op', g.op, 'status', g.status,
      'venue', jsonb_build_object('id', v.id, 'name', v.name, 'suburb', v.suburb),
      'session', (select jsonb_build_object('no', s.no, 'title', s.title, 'status', s.status, 'rev', s.rev, 'current', venue_session_json(s, v, true)) from venue_sessions s where g.target = 'session' and s.id = g.target_id),
      'stale', exists (select 1 from venue_sessions s where g.target = 'session' and g.op in ('update', 'flag') and s.id = g.target_id and g.base_rev is not null and s.rev <> g.base_rev),
      'changes', g.changes, 'evidence', g.evidence, 'confidence', g.confidence, 'base_rev', g.base_rev,
      'user', (select jsonb_build_object('id', u.id, 'nickname', u.nickname, 'suggested', (select count(*) from venue_suggestions o where o.user_id = u.id),
                 'applied', (select count(*) from venue_suggestions o where o.user_id = u.id and o.status = 'applied')) from users u where u.id = g.user_id),
      'reject_reason', g.reject_reason, 'reviewed_at', g.reviewed_at, 'created_at', g.created_at) as j
      from venue_suggestions g join venues v on v.id = g.venue_id
     where g.status = p_status and (p_venue is null or g.venue_id = p_venue) and g.payload->>'v' = '2'
     order by g.created_at limit least(greatest(coalesce(p_limit, 50), 1), 200)) x), '[]'::jsonb);
end $$;

create or replace function api_export_me() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); out jsonb;
begin
  perform nbq_rate(u::text, 'export');
  select jsonb_build_object(
    'exported_at', now(),
    'about', '这是南伴球保存的你的个人信息（隐私政策第 6 条）。不含别人对你的私下评价和举报人身份；有疑问请写信给 privacy@nanbanqiu.app。',
    'profile', (select to_jsonb(x) - 'auth_id' - 'email_unsub_token' from users x where x.id = u),
    'clubs', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'since', c.created_at)), '[]') from user_clubs c join venues v on v.id = c.venue_id where c.user_id = u),
    'suburb_picks', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]') from user_suburb_picks s where s.user_id = u),
    'games_hosted', (select coalesce(jsonb_agg(jsonb_build_object('share_code', g.share_code, 'starts_at', g.starts_at, 'venue', v.name, 'type', g.game_type, 'status', g.status, 'note', g.note) order by g.starts_at), '[]')
                      from games g join venues v on v.id = g.venue_id where g.host_id = u),
    'games_joined', (select coalesce(jsonb_agg(jsonb_build_object('share_code', g.share_code, 'starts_at', g.starts_at, 'venue', v.name, 'status', p.status, 'message', p.message,
                       'applied_at', p.created_at, 'decided_at', p.decided_at, 'left_at', p.left_at, 'attendance', p.attendance) order by g.starts_at), '[]')
                      from game_participants p join games g on g.id = p.game_id join venues v on v.id = g.venue_id where p.user_id = u and p.role = 'player'),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('direction', case when i.from_user = u then 'sent' else 'received' end, 'other', o.nickname,
                       'starts_at', i.starts_at, 'status', i.status, 'note', i.note, 'created_at', i.created_at) order by i.created_at), '[]')
                 from invites i join users o on o.id = case when i.from_user = u then i.to_user else i.from_user end where u in (i.from_user, i.to_user)),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('thread', m.thread_id, 'from', case when m.sender_id = u then '我' else s.nickname end, 'body', m.body, 'at', m.created_at) order by m.created_at), '[]')
                  from messages m join users s on s.id = m.sender_id where thread_member(m.thread_id, u) and msg_visible(m.thread_id, u, m.created_at) and (m.sender_id = u or not m.hidden)),
    'my_preferences', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'pref', p.pref, 'reason', p.reason, 'mute_dm', p.mute_dm, 'updated_at', p.updated_at)), '[]') from player_prefs p join users o on o.id = p.target_id where p.user_id = u),
    'impressions_given', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'kinds', i.kinds, 'at', i.created_at)), '[]') from impressions i join users o on o.id = i.to_id where i.from_id = u),
    'impressions_received_count', (select count(*) from impressions i where i.to_id = u),
    'kudos_received_count', (select count(*) from kudos k where k.to_id = u),
    'noshow_against_me', (select coalesce(jsonb_agg(jsonb_build_object('game', g.share_code, 'starts_at', g.starts_at)), '[]') from v_confirmed_noshow n join games g on g.id = n.game_id where n.user_id = u),
    'appeals', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id'), '[]') from noshow_appeals a where a.user_id = u),
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('target_type', r.target_type, 'reason', r.reason, 'note', r.note, 'status', r.status, 'at', r.created_at)), '[]') from reports r where r.reporter_id = u),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'at', b.created_at)), '[]') from blocks b join users o on o.id = b.blocked_id where b.blocker_id = u),
    -- 球拍 / UTR / 球友（#71，11-10）：自己填的 UTR 主页编号和确认时间已在 profile 里（users 整行）；这里补改动历史、球拍、球友关系和申请
    --   球友申请：我发出的被「忽略」时导出里不显示被忽略（和界面一致，发起人永远不知道）：24 小时内算「等待中」，过期算「已失效」
    'utr_history', (select coalesce(jsonb_agg(jsonb_build_object('at', c.at, 'old_utr', c.old_utr, 'new_utr', c.new_utr, 'old_estimated', c.old_est, 'new_estimated', c.new_est) order by c.at), '[]') from utr_changes c where c.user_id = u),
    'rackets', (select coalesce(jsonb_agg(jsonb_build_object('slot', r.slot, 'brand', r.brand, 'series', r.series, 'added_at', r.created_at, 'updated_at', r.updated_at, 'brand_id', r.brand_id, 'series_id', r.series_id, 'other_text', r.other_text, 'other_brand_text', r.other_brand_text, 'nickname', r.nickname) order by r.slot), '[]') from user_rackets r where r.user_id = u),
    'catalogue_submissions', (select coalesce(jsonb_agg(jsonb_build_object('text', t.text, 'created_at', t.created_at) order by t.created_at), '[]') from catalogue_submissions t where t.user_id = u),
    'buddies', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'since', b.created_at) order by b.created_at), '[]') from buddies b join users o on o.id = case when b.user_a = u then b.user_b else b.user_a end where u in (b.user_a, b.user_b)),
    'buddy_requests', (select coalesce(jsonb_agg(jsonb_build_object('direction', case when r.from_user = u then 'sent' else 'received' end, 'player', o.nickname, 'source', r.source, 'created_at', r.created_at,
                         'status', case when r.from_user = u and r.status = 'ignored' then (case when r.expires_at > now() then 'pending' else 'expired' end) else r.status end,
                         'responded_at', case when r.from_user = u and r.status = 'ignored' then null else r.responded_at end) order by r.created_at), '[]')
                  from buddy_requests r join users o on o.id = case when r.from_user = u then r.to_user else r.from_user end where u in (r.from_user, r.to_user)),
    -- 场边（第七批 S2c，表在 ㉕）：自己的发布（含后台隐藏的、过了 24 小时在相册里的；删了的不含）、回复、点过的网球、不感兴趣、发起的话题、浏览数
    --   不含：后台隐藏原因、照片识别标签和审核结果（和前台一样拿不到）；别人给我的网球只有数量（在发布里）
    'venue_suggestions', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'target', g.target, 'op', g.op, 'changes', g.changes, 'note', g.evidence->>'note', 'status', g.status, 'at', g.created_at) order by g.created_at), '[]')
      from venue_suggestions g join venues v on v.id = g.venue_id where g.user_id = u),
    'sideline', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'publish_at', p.publish_at, 'city', p.city, 'body', p.body,
                   'topic', t.title, 'floor', p.floor, 'venue', v.name, 'tone', p.tone, 'replies_open', p.replies_open,
                   'photos', (select coalesce(jsonb_agg(ph.storage_key order by ph.idx), '[]') from sb_photos ph where ph.post_id = p.id),
                   'balls', p.balls, 'replies', p.replies, 'views', p.views, 'shares', p.shares) order by p.created_at), '[]')
                from sb_posts p left join sb_topics t on t.id = p.topic_id left join venues v on v.id = p.venue_id where p.user_id = u and p.deleted_at is null and p.scene is null),
      'replies', (select coalesce(jsonb_agg(jsonb_build_object('post', r.post_id, 'to', o.nickname, 'body', r.body, 'at', r.created_at) order by r.created_at), '[]')
                  from sb_replies r left join users o on o.id = r.to_user where r.user_id = u and r.deleted_at is null),
      'balls_given', (select coalesce(jsonb_agg(jsonb_build_object('post', b.post_id, 'at', b.created_at) order by b.created_at), '[]') from sb_balls b where b.user_id = u),
      'not_interested', (select coalesce(jsonb_agg(jsonb_build_object('post', h.post_id, 'reason', h.reason, 'at', h.created_at) order by h.created_at), '[]') from sb_hides h where h.user_id = u),
      'topics_started', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'at', t.created_at) order by t.created_at), '[]') from sb_topics t where t.created_by = u),
      'viewed_count', (select count(*) from sb_views w where w.viewer = u::text)),
    -- 一月看球（#1006 #21，方案 §4.5）：我的帖子（含球员 / 场次标签）、关注、我要去、投票；回复、网球仍在上面的 sideline 里
    'watch', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'publish_at', p.publish_at, 'text', p.body, 'event', w.event_id, 'player', w.player_key, 'session', w.session_key,
                   'balls', p.balls, 'replies', p.replies, 'views', p.views, 'shares', p.shares,
                   'wall', w.wall, 'spot', w.spot, 'onsite', w.onsite, 'taken_early', w.taken_early,   -- 现场墙（ADR 0035）
                   'photos', (select coalesce(jsonb_agg(ph.storage_key order by ph.idx), '[]') from sb_photos ph where ph.post_id = p.id)) order by p.created_at), '[]')
                from sb_posts p join watch_post w on w.post_id = p.id where p.user_id = u and p.deleted_at is null),
      'follows', (select coalesce(jsonb_agg(jsonb_build_object('event', f.event_id, 'player', f.player_key, 'at', f.created_at) order by f.created_at), '[]') from watch_follow f where f.user_id = u),
      'attends', (select coalesce(jsonb_agg(jsonb_build_object('event', a.event_id, 'session', a.session_key, 'at', a.created_at) order by a.created_at), '[]') from watch_attend a where a.user_id = u),
      'votes', (select coalesce(jsonb_agg(jsonb_build_object('event', v.event_id, 'poll', v.poll_id, 'choice', v.choice, 'at', v.updated_at) order by v.updated_at), '[]') from watch_vote v where v.user_id = u)),
    -- 地图图层（ADR 0033）：我标记的点（位置、名字、状态）；我在点上写的感受已在上面 sideline 里
    'map', jsonb_build_object(
      'places', (select coalesce(jsonb_agg(jsonb_build_object('layer', pl.layer, 'no', pl.no, 'kind', pl.kind, 'name', pl.name, 'suburb', pl.suburb,
                   'lat', round(st_y(pl.location::geometry)::numeric, 6), 'lng', round(st_x(pl.location::geometry)::numeric, 6), 'status', pl.status, 'at', pl.created_at) order by pl.created_at), '[]')
                from map_places pl where pl.submitted_by = u)),
    'account_status_history', (select coalesce(jsonb_agg(jsonb_build_object('from', l.from_status, 'to', l.to_status, 'reason', l.reason, 'at', l.created_at) order by l.created_at), '[]') from user_status_log l where l.user_id = u),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'at', n.created_at, 'read_at', n.read_at) order by n.created_at), '[]') from notifications n where n.user_id = u),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('platform', d.platform, 'push_on', d.push_endpoint is not null, 'last_active_at', d.last_active_at, 'created_at', d.created_at)), '[]') from user_devices d where d.user_id = u),
    'emails_sent', (select coalesce(jsonb_agg(jsonb_build_object('subject', e.subject, 'status', e.status, 'sent_at', e.sent_at)), '[]') from email_outbox e where e.user_id = u),
    'growth', nbq_growth_export(u),   -- 我的网球手帐（#992）
    'usage_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'screen', e.screen, 'at', e.occurred_at) order by e.occurred_at), '[]') from events e where e.user_id = u),
    -- 服务端事件（球友偏好 S2）：只有记在我名下的；不带别人的 id（follow_notify 的 host_id 去掉）
    'server_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'props', e.props - 'host_id', 'at', e.occurred_at) order by e.occurred_at), '[]') from server_events e where e.user_id = u)
  ) into out;
  return out;
end $$;

create or replace function job_anonymize_deleted(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); n int;
begin
  update users set phone_e164 = 'deleted:' || id, nickname = '已注销', last_initial = null, wechat_id = null, email = null, auth_id = null,
         avatar_kind = 'letter', avatar_animal = null, card_theme = 'court', gender = null, gender_review = false,
         signup_device = null, signup_ip = null, email_unsub_token = null, anonymized_at = p_now
   where status = 'deleted' and anonymized_at is null and status_since <= p_now - interval '30 days';
  get diagnostics n = row_count;
  delete from identity_links l using users u where u.id = l.user_id and u.anonymized_at = p_now;
  delete from user_devices d using users u where u.id = d.user_id and u.anonymized_at = p_now;
  delete from push_subscriptions s using users u where u.id = s.user_id and u.anonymized_at = p_now;
  delete from player_prefs p using users u where u.id = p.user_id and u.anonymized_at = p_now;
  delete from server_events e using users u where u.id = e.user_id and u.anonymized_at = p_now;   -- 球友偏好 S2：本人名下的服务端事件删掉，别人事件里指向本人的 host_id 清掉
  update server_events e set props = e.props - 'host_id' from users u where u.anonymized_at = p_now and e.event = 'follow_notify' and e.props->>'host_id' = u.id::text;
  delete from gender_changes g using users u where u.id = g.user_id and u.anonymized_at = p_now;
  delete from user_rackets r using users u where u.id = r.user_id and u.anonymized_at = p_now;
  delete from catalogue_submissions t using users u where u.id = t.user_id and u.anonymized_at = p_now;   -- 我的球拍（#60 A2）：注销即删，不保留
  delete from buddies b using users u where u.anonymized_at = p_now and u.id in (b.user_a, b.user_b);   -- 球友（#110）：注销即删，对方那边也随之消失
  delete from watch_follow w using users u where u.id = w.user_id and u.anonymized_at = p_now;   -- 一月看球（#21）：关注、我要去、投票随注销删除（帖子 / 回复随场边现有匿名化）
  delete from watch_attend w using users u where u.id = w.user_id and u.anonymized_at = p_now;
  delete from watch_vote w using users u where u.id = w.user_id and u.anonymized_at = p_now;
  update venue_suggestions g set evidence = evidence - 'note' from users u where u.id = g.user_id and u.anonymized_at = p_now;   -- 更正备注是用户写的话
  perform nbq_growth_wipe(p_now);   -- 我的网球手帐（#992）：记录、笔记、体会
  delete from buddy_requests r using users u where u.anonymized_at = p_now and u.id in (r.from_user, r.to_user);
  update email_outbox e set to_email = 'deleted', status = case when e.status = 'queued' then 'skipped' else e.status end,
         skip_reason = case when e.status = 'queued' then 'email_bad' else e.skip_reason end
    from users u where u.id = e.user_id and u.anonymized_at = p_now;
  return nbq_job_log('anonymize_deleted', n, t0);
end $$;

insert into schema_migrations(version) values ('20270161_venue_social_corrections') on conflict do nothing;
