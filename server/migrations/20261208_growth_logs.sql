-- 我的网球手帐 P1a-1（#992，ADR 0025 D1/D2，12-08）：记录 + 笔记 + 体会三张表与接口函数；可重复运行，纯新增，不改已有表。
--   · 前台只读自己的行（RLS）；写入只走 api_growth_*（security definer），校验 / 限额都在函数里，detail 指出哪项
--   · 笔记按 id 合并保存（带 id 的改、不带的新建、没出现的删），不整组重建——体会挂在笔记下，重建会被级联删掉
--   · 导出 api_export_me 加 growth；注销匿名化时删（job_anonymize_deleted 调 nbq_growth_wipe，P1a-2 只需改这两个小函数）
create table if not exists growth_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  game_id     uuid references games(id) on delete set null,
  played_on   date not null,
  kind        text not null default 'play' check (kind in ('play', 'lesson')),
  fmt         text check (fmt in ('single', 'double', 'solo')),
  venue_id    uuid references venues(id) on delete set null,
  place       text check (char_length(place) between 1 and 30),
  partners    text[] not null default '{}' check (cardinality(partners) <= 3),
  opponents   text[] not null default '{}' check (cardinality(opponents) <= 6),
  score       text check (char_length(score) between 1 and 30),
  coach       text check (char_length(coach) between 1 and 20),
  lesson_kind text check (lesson_kind in ('private', 'group')),
  fee         numeric(7,2) check (fee >= 0 and fee < 100000),
  dur_h       numeric(3,1) check (dur_h > 0 and dur_h < 12),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, game_id),
  check (kind = 'lesson' or (coach is null and lesson_kind is null and fee is null)),
  check (kind = 'play' or fmt is null)
);
create index if not exists growth_logs_user on growth_logs (user_id, played_on desc, created_at desc);
create table if not exists growth_notes (
  id         uuid primary key default gen_random_uuid(),
  log_id     uuid not null references growth_logs(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  pos        smallint not null,
  kind       text not null check (kind in ('good', 'fix', 'idea')),
  skill      text check (skill in ('serve', 'forehand', 'backhand', 'volley', 'footwork', 'mental')),
  body       text not null check (char_length(body) between 1 and 300),
  asked_on   date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists growth_notes_log on growth_notes (log_id, pos);
create index if not exists growth_notes_fix on growth_notes (user_id) where kind = 'fix';
create table if not exists growth_insights (
  id         uuid primary key default gen_random_uuid(),
  note_id    uuid not null references growth_notes(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  said_on    date not null,
  body       text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists growth_insights_note on growth_insights (note_id);
alter table growth_logs enable row level security; alter table growth_notes enable row level security; alter table growth_insights enable row level security;
drop policy if exists svc_all on growth_logs; create policy svc_all on growth_logs to nbq_service using (true) with check (true);
drop policy if exists own_read on growth_logs; create policy own_read on growth_logs for select to nbq_user using (user_id = nbq_uid());
drop policy if exists svc_all on growth_notes; create policy svc_all on growth_notes to nbq_service using (true) with check (true);
drop policy if exists own_read on growth_notes; create policy own_read on growth_notes for select to nbq_user using (user_id = nbq_uid());
drop policy if exists svc_all on growth_insights; create policy svc_all on growth_insights to nbq_service using (true) with check (true);
drop policy if exists own_read on growth_insights; create policy own_read on growth_insights for select to nbq_user using (user_id = nbq_uid());
revoke all on growth_logs, growth_notes, growth_insights from public, anon, authenticated, nbq_user;
grant select on growth_logs, growth_notes, growth_insights to nbq_user;
grant all on growth_logs, growth_notes, growth_insights to nbq_service;

-- 当地今天（墨尔本 / 悉尼同时区）
create or replace function nbq_growth_today() returns date language sql stable set search_path = public as $$ select (now() at time zone 'Australia/Melbourne')::date $$;
-- 文字字段：清洗（同球拍）→ 空 = null；超长、链接、@、连续 6 位以上数字 → invalid(字段名)
create or replace function nbq_growth_tx(p jsonb, p_max int, p_field text) returns text language plpgsql immutable set search_path = public as $$
declare s text;
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  if jsonb_typeof(p) <> 'string' then perform nbq_err('invalid', p_field); end if;
  s := nbq_racket_text(p #>> '{}');
  if s is not null and (char_length(s) > p_max or nbq_racket_bad(s)) then perform nbq_err('invalid', p_field); end if;
  return s;
end $$;
-- 昵称数组：每个清洗后 1–12 字，最多 p_n 个
create or replace function nbq_growth_names(p jsonb, p_n int, p_field text) returns text[] language plpgsql immutable set search_path = public as $$
declare out text[] := '{}'; e jsonb; s text;
begin
  if p is null or jsonb_typeof(p) = 'null' then return out; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > p_n then perform nbq_err('invalid', p_field); end if;
  for e in select x from jsonb_array_elements(p) x loop
    s := nbq_growth_tx(e, 12, p_field); if s is null then perform nbq_err('invalid', p_field); end if; out := out || s;
  end loop;
  return out;
end $$;
-- 一条记录的完整形状（含笔记、体会），读 / 写 / 导出共用
create or replace function nbq_growth_one(p_id uuid) returns jsonb language sql stable set search_path = public as $$
  select to_jsonb(l) - 'user_id' || jsonb_build_object('notes', (select coalesce(jsonb_agg(to_jsonb(n) - 'user_id' - 'log_id'
      || jsonb_build_object('insights', (select coalesce(jsonb_agg(to_jsonb(i) - 'user_id' - 'note_id' order by i.said_on, i.created_at), '[]') from growth_insights i where i.note_id = n.id))
    order by n.pos), '[]') from growth_notes n where n.log_id = l.id))
  from growth_logs l where l.id = p_id $$;
create or replace function nbq_growth_export(p_user uuid) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('logs', (select coalesce(jsonb_agg(nbq_growth_one(l.id) order by l.played_on, l.created_at), '[]') from growth_logs l where l.user_id = p_user)) $$;
create or replace function nbq_growth_wipe(p_now timestamptz) returns void language sql set search_path = public as $$
  delete from growth_logs l using users u where u.id = l.user_id and u.anonymized_at = p_now $$;   -- 笔记、体会级联

create or replace function api_growth_get() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  return jsonb_build_object('logs', (select coalesce(jsonb_agg(nbq_growth_one(l.id) order by l.played_on desc, l.created_at desc), '[]') from growth_logs l where l.user_id = u));
end $$;

-- 新建 / 更新一条记录（带 id = 更新）；返回保存后的这条（nbq_growth_one）
create or replace function api_growth_save(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); lid uuid; gid uuid; vid uuid; d date; k text; f text; lk text; v_fee numeric; dh numeric; e jsonb; nid uuid; i int := 0; keep uuid[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'object' then perform nbq_err('invalid', 'body'); end if;
  if coalesce(jsonb_typeof(p->'notes'), 'null') not in ('array', 'null') or jsonb_array_length(coalesce(p->'notes', '[]')) > 20 then perform nbq_err('invalid', 'notes'); end if;
  begin
    lid := nullif(p->>'id', '')::uuid; gid := nullif(p->>'game_id', '')::uuid; vid := nullif(p->>'venue_id', '')::uuid; d := (p->>'played_on')::date;
    v_fee := (p->>'fee')::numeric; dh := (p->>'dur_h')::numeric;
  exception when others then perform nbq_err('invalid', 'format'); end;
  k := coalesce(p->>'kind', 'play'); f := p->>'fmt'; lk := p->>'lesson_kind';
  if k not in ('play', 'lesson') then perform nbq_err('invalid', 'kind'); end if;
  if d is null or d < date '1990-01-01' or d > nbq_growth_today() + 1 then perform nbq_err('invalid', 'played_on'); end if;
  if f is not null and (k <> 'play' or f not in ('single', 'double', 'solo')) then perform nbq_err('invalid', 'fmt'); end if;
  if k = 'play' and (lk is not null or v_fee is not null or nullif(p->>'coach', '') is not null) then perform nbq_err('invalid', 'lesson'); end if;
  if lk is not null and lk not in ('private', 'group') then perform nbq_err('invalid', 'lesson_kind'); end if;
  if v_fee is not null and (v_fee < 0 or v_fee >= 100000) then perform nbq_err('invalid', 'fee'); end if;
  if dh is not null and (dh <= 0 or dh >= 12) then perform nbq_err('invalid', 'dur_h'); end if;
  if vid is not null and not exists (select 1 from venues where id = vid) then perform nbq_err('invalid', 'venue_id'); end if;
  perform 1 from users where id = u for update;   -- 同一人并发保存排队（限额、按 id 合并）
  if lid is not null then
    if not exists (select 1 from growth_logs where id = lid and user_id = u) then perform nbq_err('not_found', 'log'); end if;
    if gid is distinct from (select game_id from growth_logs where id = lid) then perform nbq_err('invalid', 'game_id'); end if;   -- 球局一经关联不改
  else
    if (select count(*) from growth_logs where user_id = u) >= 5000 then perform nbq_err('limit', 'logs'); end if;
    if gid is not null then
      if exists (select 1 from growth_logs where user_id = u and game_id = gid) then perform nbq_err('invalid', 'game_dup'); end if;
      if not exists (select 1 from games g where g.id = gid and g.status <> 'cancelled' and g.starts_at + make_interval(mins => g.duration_min) <= now()
          and (g.host_id = u or exists (select 1 from game_participants x where x.game_id = g.id and x.user_id = u and x.status = 'approved'))) then perform nbq_err('invalid', 'game_id'); end if;
    end if;
  end if;
  if lid is null then
    insert into growth_logs (user_id, game_id, played_on, kind, fmt, venue_id, place, partners, opponents, score, coach, lesson_kind, fee, dur_h)
      values (u, gid, d, k, f, vid, nbq_growth_tx(p->'place', 30, 'place'), nbq_growth_names(p->'partners', 3, 'partners'), nbq_growth_names(p->'opponents', 6, 'opponents'),
              nbq_growth_tx(p->'score', 30, 'score'), nbq_growth_tx(p->'coach', 20, 'coach'), lk, v_fee, dh) returning id into lid;
  else
    update growth_logs set played_on = d, kind = k, fmt = f, venue_id = vid, place = nbq_growth_tx(p->'place', 30, 'place'), partners = nbq_growth_names(p->'partners', 3, 'partners'),
      opponents = nbq_growth_names(p->'opponents', 6, 'opponents'), score = nbq_growth_tx(p->'score', 30, 'score'), coach = nbq_growth_tx(p->'coach', 20, 'coach'),
      lesson_kind = lk, fee = v_fee, dur_h = dh, updated_at = now() where id = lid;
  end if;
  -- 笔记按 id 合并：先挑出要保留的 id（必须是这条记录下的），删掉没出现的，再逐条改 / 建
  for e in select x from jsonb_array_elements(coalesce(p->'notes', '[]')) x loop
    if jsonb_typeof(e) <> 'object' then perform nbq_err('invalid', 'notes'); end if;
    begin nid := nullif(e->>'id', '')::uuid; exception when others then perform nbq_err('invalid', 'note_id'); end;
    if nid is not null then
      if not exists (select 1 from growth_notes where id = nid and log_id = lid) then perform nbq_err('invalid', 'note_id'); end if;
      keep := keep || nid;
    end if;
  end loop;
  delete from growth_notes where log_id = lid and not (id = any (keep));
  for e in select x from jsonb_array_elements(coalesce(p->'notes', '[]')) x loop
    i := i + 1; nid := nullif(e->>'id', '')::uuid;
    if coalesce(e->>'kind', '') not in ('good', 'fix', 'idea') then perform nbq_err('invalid', 'note_kind'); end if;
    if e->>'skill' is not null and e->>'skill' not in ('serve', 'forehand', 'backhand', 'volley', 'footwork', 'mental') then perform nbq_err('invalid', 'note_skill'); end if;
    if nbq_growth_tx(e->'body', 300, 'note_body') is null then perform nbq_err('invalid', 'note_body'); end if;
    if nid is null then
      insert into growth_notes (log_id, user_id, pos, kind, skill, body) values (lid, u, i, e->>'kind', e->>'skill', nbq_growth_tx(e->'body', 300, 'note_body'));
    else
      update growth_notes set pos = i, kind = e->>'kind', skill = e->>'skill', body = nbq_growth_tx(e->'body', 300, 'note_body'), updated_at = now() where id = nid;
    end if;
  end loop;
  return nbq_growth_one(lid);
end $$;

create or replace function api_growth_del(p_id uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  delete from growth_logs where id = p_id and user_id = u;   -- 笔记、体会级联
  if not found then perform nbq_err('not_found', 'log'); end if;
  return true;
end $$;

-- 回访：给一条「想改进」加一条体会，同时记 asked_on；返回这条笔记的全部体会
create or replace function api_growth_insight(p_note uuid, p_body text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); b text := nbq_growth_tx(to_jsonb(p_body), 300, 'body');
begin
  if not exists (select 1 from growth_notes where id = p_note and user_id = u and kind = 'fix') then perform nbq_err('not_found', 'note'); end if;
  if b is null then perform nbq_err('invalid', 'body'); end if;
  perform 1 from growth_notes where id = p_note for update;
  if (select count(*) from growth_insights where note_id = p_note) >= 20 then perform nbq_err('limit', 'insights'); end if;
  insert into growth_insights (note_id, user_id, said_on, body) values (p_note, u, nbq_growth_today(), b);
  update growth_notes set asked_on = nbq_growth_today() where id = p_note;
  return (select coalesce(jsonb_agg(to_jsonb(i) - 'user_id' - 'note_id' order by i.said_on, i.created_at), '[]') from growth_insights i where i.note_id = p_note);
end $$;
-- 回访「下次再说」：只记 asked_on（换设备也不会马上又问）
create or replace function api_growth_ask_later(p_note uuid) returns date language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  update growth_notes set asked_on = nbq_growth_today() where id = p_note and user_id = u and kind = 'fix';
  if not found then perform nbq_err('not_found', 'note'); end if;
  return nbq_growth_today();
end $$;
revoke execute on function nbq_growth_today(), nbq_growth_tx(jsonb, int, text), nbq_growth_names(jsonb, int, text), nbq_growth_one(uuid), nbq_growth_export(uuid), nbq_growth_wipe(timestamptz),
  api_growth_get(), api_growth_save(jsonb), api_growth_del(uuid), api_growth_insight(uuid, text), api_growth_ask_later(uuid) from public, anon, authenticated;
grant execute on function api_growth_get(), api_growth_save(jsonb), api_growth_del(uuid), api_growth_insight(uuid, text), api_growth_ask_later(uuid) to nbq_user;
grant execute on function nbq_growth_today(), nbq_growth_tx(jsonb, int, text), nbq_growth_names(jsonb, int, text), nbq_growth_one(uuid), nbq_growth_export(uuid), nbq_growth_wipe(timestamptz),
  api_growth_get(), api_growth_save(jsonb), api_growth_del(uuid), api_growth_insight(uuid, text), api_growth_ask_later(uuid) to nbq_service;

-- 导出与注销：以下两个函数是 20261121_racket_series 的版本原样，只各加一行（growth）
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
                  from messages m join users s on s.id = m.sender_id where thread_member(m.thread_id, u) and (m.sender_id = u or not m.hidden)),
    'my_preferences', (select coalesce(jsonb_agg(jsonb_build_object('player', o.nickname, 'pref', p.pref, 'updated_at', p.updated_at)), '[]') from player_prefs p join users o on o.id = p.target_id where p.user_id = u),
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
    'sideline', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'publish_at', p.publish_at, 'city', p.city, 'body', p.body,
                   'topic', t.title, 'floor', p.floor, 'venue', v.name, 'tone', p.tone, 'replies_open', p.replies_open,
                   'photos', (select coalesce(jsonb_agg(ph.storage_key order by ph.idx), '[]') from sb_photos ph where ph.post_id = p.id),
                   'balls', p.balls, 'replies', p.replies, 'views', p.views, 'shares', p.shares) order by p.created_at), '[]')
                from sb_posts p left join sb_topics t on t.id = p.topic_id left join venues v on v.id = p.venue_id where p.user_id = u and p.deleted_at is null),
      'replies', (select coalesce(jsonb_agg(jsonb_build_object('post', r.post_id, 'to', o.nickname, 'body', r.body, 'at', r.created_at) order by r.created_at), '[]')
                  from sb_replies r left join users o on o.id = r.to_user where r.user_id = u and r.deleted_at is null),
      'balls_given', (select coalesce(jsonb_agg(jsonb_build_object('post', b.post_id, 'at', b.created_at) order by b.created_at), '[]') from sb_balls b where b.user_id = u),
      'not_interested', (select coalesce(jsonb_agg(jsonb_build_object('post', h.post_id, 'reason', h.reason, 'at', h.created_at) order by h.created_at), '[]') from sb_hides h where h.user_id = u),
      'topics_started', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'at', t.created_at) order by t.created_at), '[]') from sb_topics t where t.created_by = u),
      'viewed_count', (select count(*) from sb_views w where w.viewer = u::text)),
    'account_status_history', (select coalesce(jsonb_agg(jsonb_build_object('from', l.from_status, 'to', l.to_status, 'reason', l.reason, 'at', l.created_at) order by l.created_at), '[]') from user_status_log l where l.user_id = u),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'at', n.created_at, 'read_at', n.read_at) order by n.created_at), '[]') from notifications n where n.user_id = u),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('platform', d.platform, 'push_on', d.push_endpoint is not null, 'last_active_at', d.last_active_at, 'created_at', d.created_at)), '[]') from user_devices d where d.user_id = u),
    'emails_sent', (select coalesce(jsonb_agg(jsonb_build_object('subject', e.subject, 'status', e.status, 'sent_at', e.sent_at)), '[]') from email_outbox e where e.user_id = u),
    'growth', nbq_growth_export(u),   -- 我的网球手帐（#992）
    'usage_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'screen', e.screen, 'at', e.occurred_at) order by e.occurred_at), '[]') from events e where e.user_id = u)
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
  delete from gender_changes g using users u where u.id = g.user_id and u.anonymized_at = p_now;
  delete from user_rackets r using users u where u.id = r.user_id and u.anonymized_at = p_now;
  delete from catalogue_submissions t using users u where u.id = t.user_id and u.anonymized_at = p_now;   -- 我的球拍（#60 A2）：注销即删，不保留
  delete from buddies b using users u where u.anonymized_at = p_now and u.id in (b.user_a, b.user_b);   -- 球友（#110）：注销即删，对方那边也随之消失
  perform nbq_growth_wipe(p_now);   -- 我的网球手帐（#992）：记录、笔记、体会
  delete from buddy_requests r using users u where u.anonymized_at = p_now and u.id in (r.from_user, r.to_user);
  update email_outbox e set to_email = 'deleted', status = case when e.status = 'queued' then 'skipped' else e.status end,
         skip_reason = case when e.status = 'queued' then 'email_bad' else e.skip_reason end
    from users u where u.id = e.user_id and u.anonymized_at = p_now;
  return nbq_job_log('anonymize_deleted', n, t0);
end $$;
insert into schema_migrations(version) values ('20261208_growth_logs') on conflict do nothing;
