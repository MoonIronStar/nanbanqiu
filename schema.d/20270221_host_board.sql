
-- ============ 本周球局单（迁移 20270221_host_board，内容与迁移文件一致） ============
-- 本周球局单第 ② 步（Issue #2125）：清单链接、从清单直接加入、发局上限 5 → 10、埋点。只增不删，可重复运行。
--   · host_boards：一人一张清单（随机码）。前台账号不能直接读写，只走下面的函数。停用：update host_boards set active = false where host_id = …
--   · api_board_join：清单里的场次直接加入；屏蔽、女生局、满员、「少遇到」、水平区间和原来一样，只是不要求发起人开「不用我确认」。
--   · 撤回：后台开 off_board（清单接口 404、前台入口收起）；表和函数留着无害；上限改回：rate_rules.max_hits 与 api_game_create 里的 10。

create table if not exists host_boards (
  host_id    uuid primary key references users(id) on delete cascade,
  code       text not null unique check (code ~ '^[a-z0-9]{12}$'),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table host_boards enable row level security;
drop policy if exists svc_all on host_boards; create policy svc_all on host_boards to nbq_service using (true) with check (true);
drop policy if exists admin_read on host_boards; create policy admin_read on host_boards for select to nbq_admin using (true);
revoke all on host_boards from public, anon, authenticated, nbq_viewer, nbq_user;
grant all on host_boards to nbq_service;
grant select on host_boards to nbq_admin;

-- 取自己的清单码，没有就生成
create or replace function api_board_mine() returns text language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); c text;
begin
  insert into host_boards(host_id, code) values (u, substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) on conflict (host_id) do nothing;
  select code into c from host_boards where host_id = u;
  return c;
end $$;

-- 清单码 → 发起人。停用、发起人注销 / 封禁 = 没有
create or replace function nbq_board_host(p_code text) returns uuid language sql stable security definer set search_path = public as $$
  select b.host_id from host_boards b join users u on u.id = b.host_id where b.code = p_code and b.active and u.status not in ('deleted','banned')
$$;

-- 清单只列今天起 7 天（墨尔本日期）里还没开打的场次
create or replace function nbq_board_until() returns timestamptz language sql stable set search_path = public as $$
  select (mel_today() + 7)::timestamp at time zone 'Australia/Melbourne'
$$;

create or replace function api_board_join(p_code text, p_game uuid) returns text language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); h uuid := nbq_board_host(p_code); g games; r numeric;
begin
  if h is null or not exists (select 1 from games where id = p_game and host_id = h and starts_at < nbq_board_until()) then perform nbq_err('not_found'); end if;
  g := nbq_join_checks(p_game, 'join');
  if g.starts_at <= now() then perform nbq_err('join_not_allowed', 'started'); end if;
  select utr into r from users where id = u;
  if r not between g.utr_min and g.utr_max then perform nbq_err('level_mismatch'); end if;
  if exists (select 1 from player_prefs where user_id = g.host_id and target_id = u and pref = 'less') then perform nbq_err('join_not_allowed', 'less'); end if;
  perform nbq_rate(u::text, 'apply', p_game::text);
  insert into game_participants(game_id, user_id, role, status, via, approved_at, decided_at, created_at)
  values (p_game, u, 'player', 'approved', 'instant', now(), now(), now())
  on conflict (game_id, user_id) do update set status = 'approved', via = 'instant', approved_at = now(), decided_at = now(), created_at = now(),
     left_at = null, expired_at = null, decline_reason = null, decline_note = null, message = null
   where game_participants.status in ('withdrawn','left','rejected','expired');
  perform nbq_notify(g.host_id, 'joined', p_game, u);
  return 'approved';
end $$;

revoke all on function api_board_mine(), api_board_join(text, uuid), nbq_board_host(text), nbq_board_until() from public, anon, authenticated, nbq_viewer;
grant execute on function api_board_mine(), api_board_join(text, uuid) to nbq_user, nbq_service;
grant execute on function nbq_board_host(text), nbq_board_until() to nbq_user, nbq_service;

-- 注销满 30 天匿名化时，清单一起删（30 天内恢复账号，原链接照旧能用）
create or replace function nbq_board_wipe() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from host_boards where host_id = new.id; return new; end $$;
drop trigger if exists users_board_wipe on users;
create trigger users_board_wipe after update of anonymized_at on users for each row when (new.anonymized_at is not null) execute function nbq_board_wipe();

-- 发局上限：进行中 10 场在下面的函数里；每天 10 场（rate_rules）单独走迁移 20270217（和建触发器同批会要求整库备份）

create or replace function api_game_create(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_gate('create'); me users; g uuid; st timestamptz := (p->>'starts_at')::timestamptz; dur int := coalesce((p->>'duration_min')::int, 90);
        typ text := p->>'game_type'; lo numeric := (p->>'utr_min')::numeric; hi numeric := (p->>'utr_max')::numeric; fl int := coalesce((p->>'filled')::int, 0);
        tg text[] := coalesce(array(select jsonb_array_elements_text(p->'tags')), '{}'); jm text := coalesce(p->>'join_mode', 'approve');
begin
  select * into me from users where id = u;
  perform nbq_check_slot(st, coalesce((select city from venues where id = (p->>'venue_id')::uuid), 'melb'));   -- 球场所在城市的当地时段
  if typ is null or typ not in ('singles','doubles','rally') then perform nbq_err('invalid', 'game_type'); end if;
  if dur not in (60, 90, 120) then perform nbq_err('invalid', 'duration_min'); end if;
  if lo is null or hi is null or lo > hi or lo < 1 or hi > 16.5 then perform nbq_err('invalid', 'utr'); end if;
  if (p->>'venue_id') is null or not exists (select 1 from venues where id = (p->>'venue_id')::uuid and status = 'active') then perform nbq_err('invalid', 'venue_id'); end if;
  if fl not between 0 and 2 or (typ <> 'doubles' and fl <> 0) then perform nbq_err('invalid', 'filled'); end if;
  if char_length(coalesce(p->>'note', '')) > 60 then perform nbq_err('invalid', 'note'); end if;
  if 'women' = any(tg) and (me.gender is distinct from 'f' or me.gender_review) then perform nbq_err('women_only'); end if;
  if jm not in ('approve','instant') or (jm = 'instant' and st - now() > interval '2 hours') then perform nbq_err('invalid', 'join_mode'); end if;
  -- 频率（⑭）：进行中的球局最多 10 个；每天发 10 个（rate_rules）
  if (select count(*) from games where host_id = u and status in ('open','full') and starts_at > now()) >= 10 then perform nbq_err('game_open_limit'); end if;
  perform nbq_rate(u::text, 'game_create');
  insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, note, created_device, visibility, filled, tags, join_mode, time_set_at)
  values (substr(md5(random()::text || clock_timestamp()::text), 1, 6), u, (p->>'venue_id')::uuid, st, dur, typ::game_type, case typ when 'doubles' then 4 else 2 end,
          lo, hi, nullif(p->>'note', ''), p->>'device', 'public', fl, tg, jm, now())
  returning id into g;
  -- 多遇到 TA 的人：TA 发了适合你的新局（水平相差 0.5 以内、女生局规则、未屏蔽、正常账号；同一人每 7 天最多 1 次）
  -- M1 总量上限（球友偏好 S2）：每人每天最多 1 条、7 天最多 3 条这类提醒；被上限挡下的也记 follow_notify（suppressed=true），不发通知
  with c as (select pp.user_id,
                    exists (select 1 from follow_notices n where n.user_id = pp.user_id and n.last_at > now() - interval '1 day')
                    or (select count(*) from follow_notices n where n.user_id = pp.user_id and n.last_at > now() - interval '7 days') >= 3 as capped
               from player_prefs pp join users x on x.id = pp.user_id
              where pp.target_id = u and pp.pref = 'more' and x.status = 'active' and x.utr between lo - 0.5 and hi + 0.5
                and (not 'women' = any(tg) or (x.gender = 'f' and not x.gender_review)) and not is_blocked(pp.user_id, u)
                and not exists (select 1 from follow_notices n where n.user_id = pp.user_id and n.target_id = u and n.last_at > now() - interval '7 days')),
       up as (insert into follow_notices(user_id, target_id, last_at) select user_id, u, now() from c where not capped
              on conflict (user_id, target_id) do update set last_at = excluded.last_at returning user_id),
       nt as (insert into notifications(user_id, kind, game_id, actor_id) select user_id, 'follow_game', g, u from up returning user_id)
  insert into server_events(event, user_id, game_id, props)
  select 'follow_notify', c.user_id, g, jsonb_build_object('host_id', u, 'suppressed', c.capped) from c;
  return g;
end $$;

-- 下载我的数据：带上自己的清单（其余与上一版相同）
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
    'game_board', (select jsonb_build_object('code', code, 'active', active, 'created_at', created_at) from host_boards where host_id = u),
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
    'moments', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'key', m.key, 'data', m.data, 'at', m.happened_at, 'seen_at', m.seen_at) order by m.happened_at), '[]') from user_moments m where m.user_id = u and m.kind <> 'init'),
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
  -- 留个时间（#1676，迁移 20270202）：我留的时间、给过我的引荐和我自己的回答；不含对方的回答和时间表。
  --   表由另一条链建：还没有这两张表的库跳过（plpgsql 到执行时才解析表名），所以两边谁先合都不会报错。
  if to_regclass('public.avail_intros') is not null then
    out := out || jsonb_build_object(
      'avail_slots', (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'part', s.part, 'city', s.city, 'lat', s.lat, 'lng', s.lng, 'at', s.created_at) order by s.day, s.part), '[]') from avail_slots s where s.user_id = u),
      'avail_intros', (select coalesce(jsonb_agg(jsonb_build_object('day', i.day, 'part', i.part, 'at', i.created_at,
                         'my_answer', case when i.user_a = u then i.a_answer else i.b_answer end, 'made_game', i.game_id is not null) order by i.created_at), '[]')
                       from avail_intros i where u in (i.user_a, i.user_b)));
  end if;
  -- 「没打成 / 我没去」（迁移 20270132，另一列）：我自己标过的场次。那列还没进库就跳过（同上：执行到时才解析列名），两列谁先合都不会报错
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'game_participants' and column_name = 'optout') then
    out := out || jsonb_build_object('optouts', (select coalesce(jsonb_agg(jsonb_build_object('game', g.share_code, 'starts_at', g.starts_at, 'kind', p.optout, 'at', p.optout_at) order by g.starts_at), '[]')
      from game_participants p join games g on g.id = p.game_id where p.user_id = u and p.optout is not null));
  end if;
  return out;
end $$;

insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('board_open','分享','打开本周球局单','games, own(0/1)','client','active',null),
 ('board_join_tap','分享','在球局单里点「加入」','game_id','client','active',null),
 ('board_share','分享','分享本周球局单','from(list/joined), ch','client','active',null)
on conflict (event) do update set status='active', category=excluded.category, description=excluded.description, props=excluded.props;

insert into schema_migrations(version) values ('20270221_host_board') on conflict do nothing;
