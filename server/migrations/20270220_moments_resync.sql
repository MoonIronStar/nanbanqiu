-- 游戏化合并列车（#1862）：按当前代码重建两个函数（迁移 20270220）。
--   20270122–20270210 在测试库早先记过、这次跳过，测试库停在旧定义（api_export_me 还可能被后来的迁移覆盖），db-parity 报两库不一致。
--   定义与 20270123（nbq_scan_play）、20270210（api_export_me）一字不差；可重复执行，不改任何数据。

create or replace function nbq_scan_play(p_uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare first_run boolean := not exists (select 1 from user_moments where user_id = p_uid and kind = 'init' and key = 'play');
        old timestamptz := now() - interval '2 days'; st jsonb := nbq_user_stats(p_uid); r record; n_quiet int := 0; fresh boolean;
begin
  -- 结束不满 48 小时的场次先不庆祝（这期间还能反馈没来 / 撤场，和 NBQ_CEL48_ON 同口径）；由全部场次推出的徽章和等级也等它过了再算
  fresh := exists (select 1 from v_counted_games v join games g on g.id = v.game_id where v.user_id = p_uid and g.starts_at + make_interval(mins => g.duration_min) > now() - interval '48 hours');
  for r in
    with c as (
      select v.game_id, v.role, v.venue_id, ve.short_name as venue, v.starts_at, v.starts_at at time zone city_tz(ve.city) as wall,
             row_number() over (order by v.starts_at, v.game_id) as n,
             row_number() over (partition by v.role = 'host' order by v.starts_at, v.game_id) as nh
      from v_counted_games v join venues ve on ve.id = v.venue_id join games g on g.id = v.game_id
      where v.user_id = p_uid and g.starts_at + make_interval(mins => g.duration_min) <= now() - interval '48 hours'),
    night as (select starts_at, row_number() over (order by starts_at) as i from c where extract(hour from wall) * 60 + extract(minute from wall) >= 19 * 60),
    early as (select starts_at, row_number() over (order by starts_at) as i from c where extract(hour from wall) * 60 + extract(minute from wall) <= 8 * 60),
    last as (select max(starts_at) as at from c)
    select 'first_game' as kind, '' as key, jsonb_build_object('venue', venue) as data, starts_at as at from c where n = 1
    union all select 'games', c.n::text, jsonb_build_object('n', c.n, 'venue', venue, 'mates',
             (select count(distinct p.user_id) from c c2 join game_participants p on p.game_id = c2.game_id and p.user_id <> p_uid and p.status = 'approved' where c2.n <= c.n)), starts_at
      from c where c.n in (5, 10, 25, 50, 100, 200, 300, 400, 500)
    union all select 'first_host', '', jsonb_build_object('venue', venue), starts_at from c where role = 'host' and nh = 1
    union all select 'host10', '', '{}', starts_at from c where role = 'host' and nh = 10
    union all select 'night', '', '{}', starts_at from night where i = 5
    union all select 'early', '', '{}', starts_at from early where i = 5
    union all select 'surface', '', '{}', at from last where (st->>'surfaces')::int >= 3 and (first_run or not fresh)
    union all select 'explorer', '', '{}', at from last where (st->>'clubs')::int >= 5 and (first_run or not fresh)
    union all select 'streak', '', '{}', at from last where (st->>'streak')::int >= 4 and (first_run or not fresh)
    union all select 'accepted', '', jsonb_build_object('venue', ve.short_name), x.approved_at
      from (select game_id, approved_at from game_participants where user_id = p_uid and role = 'player' and status = 'approved' and approved_at is not null order by approved_at limit 1) x
      join games g on g.id = x.game_id join venues ve on ve.id = g.venue_id
  loop
    if not exists (select 1 from user_moments where user_id = p_uid and kind = r.kind and key = r.key) then
      perform nbq_moment_put(p_uid, r.kind, r.key, r.data, r.at, first_run and r.at < old);
      if first_run and r.at < old then n_quiet := n_quiet + 1; end if;
    end if;
  end loop;
  -- 等级：第一次扫时库里刚算出来的级别是历史，静默
  for r in select level, reached_at from user_level_log where user_id = p_uid and level > 1 and (first_run or not fresh) loop
    perform nbq_moment_put(p_uid, 'level', r.level::text, jsonb_build_object('level', r.level), r.reached_at, first_run);
  end loop;
  if first_run then
    if n_quiet > 0 then perform nbq_moment_put(p_uid, 'recap', 'play', jsonb_build_object('games', st->'played', 'mates', st->'mates', 'clubs', st->'clubs'), now(), false); end if;
    perform nbq_moment_put(p_uid, 'init', 'play', '{}', now(), true);
  end if;
end $$;
revoke execute on function nbq_scan_play(uuid) from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;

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

insert into schema_migrations(version) values ('20270220_moments_resync') on conflict do nothing;
