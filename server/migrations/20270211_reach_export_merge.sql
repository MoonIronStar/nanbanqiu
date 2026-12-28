-- 「下载我的数据」两边合并（提醒 v2 / 触达监控 #1759 与「留个时间」#1676、俱乐部更正各自重定义了 api_export_me）：
-- 20270203_avail_export 为底，只加 prompt_state、reach_state 两个键，其余逐字不变。编号排在两边之后，让它最后执行。
-- 可重复执行；回退 = 再执行 20270203_avail_export。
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
    'prompt_state', (select coalesce(jsonb_agg(to_jsonb(p) - 'user_id' order by p.prompt_id), '[]') from user_prompt_state p where p.user_id = u),
    'reach_state', (select coalesce(jsonb_agg(jsonb_build_object('signal', l.signal, 'on', l.is_on, 'reason', l.reason, 'at', l.at) order by l.id), '[]') from reach_state_log l where l.user_id = u),
    'account_status_history', (select coalesce(jsonb_agg(jsonb_build_object('from', l.from_status, 'to', l.to_status, 'reason', l.reason, 'at', l.created_at) order by l.created_at), '[]') from user_status_log l where l.user_id = u),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'at', n.created_at, 'read_at', n.read_at) order by n.created_at), '[]') from notifications n where n.user_id = u),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('platform', d.platform, 'push_on', d.push_endpoint is not null, 'last_active_at', d.last_active_at, 'created_at', d.created_at)), '[]') from user_devices d where d.user_id = u),
    'emails_sent', (select coalesce(jsonb_agg(jsonb_build_object('subject', e.subject, 'status', e.status, 'sent_at', e.sent_at)), '[]') from email_outbox e where e.user_id = u),
    -- 留个时间（#1676）：我留的时间、给过我的引荐和我自己的回答。不含对方的回答和时间表
    'avail_slots', (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'part', s.part, 'city', s.city, 'lat', s.lat, 'lng', s.lng, 'at', s.created_at) order by s.day, s.part), '[]') from avail_slots s where s.user_id = u),
    'avail_intros', (select coalesce(jsonb_agg(jsonb_build_object('day', i.day, 'part', i.part, 'at', i.created_at,
                       'my_answer', case when i.user_a = u then i.a_answer else i.b_answer end, 'made_game', i.game_id is not null) order by i.created_at), '[]')
                     from avail_intros i where u in (i.user_a, i.user_b)),
    'growth', nbq_growth_export(u),   -- 我的网球手帐（#992）
    'usage_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'screen', e.screen, 'at', e.occurred_at) order by e.occurred_at), '[]') from events e where e.user_id = u),
    -- 服务端事件（球友偏好 S2）：只有记在我名下的；不带别人的 id（follow_notify 的 host_id 去掉）
    'server_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'props', e.props - 'host_id', 'at', e.occurred_at) order by e.occurred_at), '[]') from server_events e where e.user_id = u)
  ) into out;
  return out;
end $$;

-- main 在本 PR 之后新增的提示和通知种类补进触达登记（tests/static/reach_registry 守着）。达成信号没单独做，提示条不算达成率（none），通知按看过算。
insert into reach_touch_defs(id, kind, label, goal, window_h, sort) values
 ('avail_nudge','surface','首页「留个时间」提示条','none',168,66),
 ('avail_hit','notif','留的时间有现成的局','seen',0,540), ('avail_intro','notif','有人那个时间也能打','seen',0,550), ('avail_game','notif','两人都想打，球局建好了','seen',0,560),
 ('noshow_result','notif','爽约申诉结果','seen',0,570)
on conflict (id) do update set kind = excluded.kind, label = excluded.label, goal = excluded.goal, window_h = excluded.window_h, sort = excluded.sort;

-- 「应发没发」补上能准确反推的两类；推不出的两类写原因（以 20270151_reach_monitor_gaps 为底）
create or replace function reach_missing(p_from timestamptz, p_to timestamptz)
returns table(rule text, expected bigint, missing bigint) language sql stable security definer set search_path = public as $$
  with x(o, rule, ok) as (
    select 1, '有人申请 → 发起人', exists (select 1 from notifications n where n.user_id = g.host_id and n.kind = 'request' and n.game_id = p.game_id and n.actor_id = p.user_id)
      from game_participants p join games g on g.id = p.game_id
     where p.role = 'player' and p.via = 'request' and p.status in ('pending','approved','rejected') and p.created_at >= p_from and p.created_at < p_to
    union all
    select 2, '通过申请 → 申请人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'approved' and n.game_id = p.game_id)
      from game_participants p where p.role = 'player' and p.via = 'request' and p.status in ('approved','left') and p.approved_at >= p_from and p.approved_at < p_to
    union all
    select 3, '球局取消 → 已确认的人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'game_cancelled' and n.game_id = p.game_id)
      from games g join game_participants p on p.game_id = g.id and p.role = 'player' and p.status = 'approved' where g.cancelled_at >= p_from and g.cancelled_at < p_to
    union all
    select 4, '开打前 30 分钟 → 已确认的人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'soon' and n.game_id = g.id and n.created_at >= coalesce(g.time_set_at, g.created_at))
      from games g join game_participants p on p.game_id = g.id and p.status = 'approved'
     where g.status <> 'cancelled' and g.starts_at >= p_from and g.starts_at < p_to and g.starts_at <= now() - interval '5 minutes'
       and g.created_at < g.starts_at - interval '30 minutes'
       and (case when p.role = 'host' then g.created_at else coalesce(p.approved_at, p.decided_at, p.created_at) end) < g.starts_at - interval '30 minutes'
       and (select count(*) from game_participants q where q.game_id = g.id and q.status = 'approved') + g.filled >= 2
    union all
    select 5, '婉拒申请 → 申请人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'rejected' and n.game_id = p.game_id)
      from game_participants p join games g on g.id = p.game_id
     where p.role = 'player' and p.via = 'request' and p.status = 'rejected' and coalesce(p.decline_reason, '') not in ('full_auto','timeout','blocked')
       and p.decided_at >= p_from and p.decided_at < p_to
       and not (g.status = 'cancelled' and exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'game_cancelled' and n.game_id = p.game_id))   -- 球局取消时待确认的一起结束：发的是取消提醒
    union all
    select 6, '满员没排上 → 申请人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'full' and n.game_id = p.game_id)
      from game_participants p where p.status = 'rejected' and p.decline_reason = 'full_auto' and p.decided_at >= p_from and p.decided_at < p_to
    union all
    select 7, '申请超时 → 申请人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'expired' and n.game_id = p.game_id)
      from game_participants p where p.status = 'expired' and p.decline_reason = 'timeout' and p.expired_at >= p_from and p.expired_at < p_to
    union all
    select 8, '直接加入 → 发起人', exists (select 1 from notifications n where n.user_id = g.host_id and n.kind = 'joined' and n.game_id = p.game_id and n.actor_id = p.user_id and n.created_at >= p.approved_at - interval '1 minute')
      from game_participants p join games g on g.id = p.game_id where p.via = 'instant' and p.status in ('approved','left') and p.approved_at >= p_from and p.approved_at < p_to
    union all
    select 9, '有人退出 → 发起人', exists (select 1 from notifications n where n.user_id = g.host_id and n.kind = 'player_left' and n.game_id = p.game_id and n.actor_id = p.user_id and n.created_at >= p.left_at - interval '1 minute')
      from game_participants p join games g on g.id = p.game_id where p.role = 'player' and p.status = 'left' and p.left_at >= p_from and p.left_at < p_to
    union all
    select 10, '空出位置 → 之前没排上的人', exists (select 1 from notifications n where n.user_id = r.user_id and n.kind = 'reopen' and n.game_id = r.game_id)
      from (select distinct r.user_id, r.game_id from game_participants l join games g on g.id = l.game_id join users lu on lu.id = l.user_id
              join game_participants r on r.game_id = l.game_id and r.status = 'rejected' and r.decline_reason = 'full_auto' and r.decided_at < l.left_at
             where l.role = 'player' and l.status = 'left' and l.left_at >= p_from and l.left_at < p_to and l.change_ack is distinct from 'out' and lu.status not in ('banned','deleted')
               and g.visibility = 'public' and g.status <> 'cancelled' and g.starts_at - l.left_at > interval '1 hour' and not nbq_nomeet_in_game(r.game_id, r.user_id)) r
    union all
    select 11, '改了球局 → 已确认的人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'changed' and n.game_id = c.game_id and n.created_at between c.created_at - interval '1 minute' and c.created_at + interval '1 minute')
      from game_changes c join games g on g.id = c.game_id join game_participants p on p.game_id = c.game_id and p.role = 'player' and p.status in ('approved','left')
     where c.created_at >= p_from and c.created_at < p_to and c.created_at is distinct from g.postponed_at
       and not exists (select 1 from notifications n where n.game_id = c.game_id and n.kind = 'postponed' and n.created_at between c.created_at - interval '1 minute' and c.created_at + interval '1 minute')
       and p.approved_at <= c.created_at and (p.left_at is null or p.left_at > c.created_at)
    union all
    select 12, '顺延 → 已确认的人', exists (select 1 from notifications n where n.user_id = p.user_id and n.kind = 'postponed' and n.game_id = g.id and n.created_at >= g.postponed_at - interval '1 minute')
      from games g join game_participants p on p.game_id = g.id and p.role = 'player' and p.status in ('approved','left')
     where g.postponed_at >= p_from and g.postponed_at < p_to and p.approved_at <= g.postponed_at and (p.left_at is null or p.left_at > g.postponed_at)
    union all
    select 13, '还缺人（开打前 2 小时）→ 发起人', exists (select 1 from notifications n where n.user_id = g.host_id and n.kind = 'unfilled' and n.game_id = g.id)
      from game_start_checks c join games g on g.id = c.game_id
     where c.checked_at >= p_from and c.checked_at < p_to and c.filled < c.need and g.visibility = 'public' and coalesce(g.time_set_at, g.created_at) < g.starts_at - interval '2 hours'
       and not exists (select 1 from game_participants p where p.game_id = g.id and p.left_at > g.starts_at - interval '40 minutes')   -- 临开打才有人退：定时任务来不及再提醒
    union all
    select 14, '没凑齐收场 → 发起人', exists (select 1 from notifications n where n.user_id = g.host_id and n.kind = 'unfilled_end' and n.game_id = g.id)
      from game_start_checks c join games g on g.id = c.game_id where c.checked_at >= p_from and c.checked_at < p_to and c.filled < c.need and g.visibility = 'public'
    union all
    select 15, '多遇到的人发新局 → 选了的人', exists (select 1 from notifications n where n.user_id = e.user_id and n.kind = 'follow_game' and n.game_id = e.game_id)
      from server_events e where e.event = 'follow_notify' and e.props->>'suppressed' = 'false' and e.occurred_at >= p_from and e.occurred_at < p_to
    union all
    select 16, '赛后回顾 → 打过的人', exists (select 1 from notifications n where n.user_id = c.user_id and n.kind = 'recap' and n.game_id = c.game_id)
      from v_counted_games c join games g on g.id = c.game_id join users u on u.id = c.user_id join cities ct on ct.key = u.home_city
     where g.starts_at + make_interval(mins => g.duration_min) + interval '1 hour' >= p_from and g.starts_at + make_interval(mins => g.duration_min) + interval '1 hour' < p_to
       and g.starts_at + make_interval(mins => g.duration_min) + interval '13 hours' <= now()   -- 静默时段最长到早上 8 点
    union all
    select 17, '发出邀约 → 被邀请的人', exists (select 1 from notifications n where n.user_id = i.to_user and n.kind = 'invite' and n.invite_id = i.id)
      from invites i where i.created_at >= p_from and i.created_at < p_to
    union all
    select 18, '对方换时间 → 发邀约的人', exists (select 1 from notifications n where n.user_id = i.from_user and n.kind = 'invite_counter' and n.invite_id = i.id)
      from invites i where i.countered_at >= p_from and i.countered_at < p_to
    union all
    select 19, '邀约被接受 → 另一方', exists (select 1 from notifications n where n.user_id = case when i.countered_at is not null then i.to_user else i.from_user end and n.kind = 'invite_accepted' and n.invite_id = i.id)
      from invites i where i.status = 'accepted' and i.responded_at >= p_from and i.responded_at < p_to
    union all
    select 20, '邀约被婉拒 → 另一方', exists (select 1 from notifications n where n.kind = 'invite_declined' and n.invite_id = i.id)
      from invites i where i.status = 'declined' and i.responded_at >= p_from and i.responded_at < p_to
    union all
    select 21, '邀约过期 → 在等回应的人', exists (select 1 from notifications n where n.user_id = case when i.countered_at is not null and i.counter_starts_at is not null then i.to_user else i.from_user end and n.kind = 'invite_expired' and n.invite_id = i.id)
      from invites i where i.status = 'expired' and least(i.expires_at, coalesce(i.counter_starts_at, i.starts_at)) >= p_from and least(i.expires_at, coalesce(i.counter_starts_at, i.starts_at)) < least(p_to, now() - interval '1 hour')
    union all
    select 22, '扫码申请球友 → 被扫的人', exists (select 1 from notifications n where n.user_id = b.to_user and n.kind = 'buddy_request' and n.actor_id = b.from_user and n.created_at between b.created_at - interval '1 minute' and b.created_at + interval '1 minute')
      from buddy_requests b where b.created_at >= p_from and b.created_at < p_to
    union all
    select 23, '成为球友 → 发起扫码的人', exists (select 1 from notifications n where n.user_id = b.from_user and n.kind = 'buddy_accepted' and n.actor_id = b.to_user and n.created_at >= b.responded_at - interval '1 minute')
      from buddy_requests b where b.status = 'accepted' and b.responded_at >= p_from and b.responded_at < p_to
    union all
    select 24, '加入约看 → 发起人', exists (select 1 from notifications n where n.user_id = s.user_id and n.kind = 'watch_join' and n.actor_id = m.user_id and n.sb_post_id = m.post_id)
      from watch_member m join sb_posts s on s.id = m.post_id where not m.is_host and m.user_id <> s.user_id and m.joined_at >= p_from and m.joined_at < p_to
    union all
    select 25, '点网球 → 发帖人', exists (select 1 from notifications n where n.user_id = s.user_id and n.kind = 'sb_ball' and n.sb_post_id = b.post_id)
      from sb_balls b join sb_posts s on s.id = b.post_id where b.user_id <> s.user_id and b.created_at >= p_from and b.created_at < p_to
    union all
    select 26, '回复帖子 → 发帖人', exists (select 1 from notifications n where n.user_id = s.user_id and n.kind = 'sb_reply' and n.sb_post_id = r.post_id and n.created_at >= r.created_at - interval '11 minutes')
      from sb_replies r join sb_posts s on s.id = r.post_id where r.user_id <> s.user_id and r.status = 'visible' and r.deleted_at is null and r.created_at >= p_from and r.created_at < p_to
    union all
    select 27, '回复某人 → 被回复的人', exists (select 1 from notifications n where n.user_id = r.to_user and n.kind = 'sb_reply_to' and n.sb_post_id = r.post_id and n.created_at >= r.created_at - interval '11 minutes')
      from sb_replies r join sb_posts s on s.id = r.post_id where r.to_user <> r.user_id and r.to_user <> s.user_id and r.status = 'visible' and r.deleted_at is null and r.created_at >= p_from and r.created_at < p_to
    union all
    select 28, '地点通过审核 → 提交人', exists (select 1 from notifications n where n.user_id = m.submitted_by and n.kind = 'map_ok' and n.created_at >= m.created_at - interval '1 minute')
      from map_places m where m.submitted_by is not null and m.status in ('verified','merged') and m.reviewed_at >= p_from and m.reviewed_at < p_to
    union all
    select 29, '地点未通过 → 提交人', exists (select 1 from notifications n where n.user_id = m.submitted_by and n.kind = 'map_no' and n.created_at >= m.created_at - interval '1 minute')
      from map_places m where m.submitted_by is not null and m.status = 'rejected' and m.reviewed_at >= p_from and m.reviewed_at < p_to
    union all
    select 30, '账号状态变化 → 本人', exists (select 1 from notifications n where n.user_id = l.user_id and n.kind = 'account_status' and n.created_at between l.created_at - interval '1 minute' and l.created_at + interval '1 minute')
      from user_status_log l where l.notified and l.to_status <> 'deleted' and l.from_status is distinct from 'deleted' and l.created_at >= p_from and l.created_at < p_to
    union all
    select 31, '确认爽约 → 本人', exists (select 1 from notifications n where n.user_id = v.user_id and n.kind = 'noshow' and n.game_id = v.game_id)
      from v_confirmed_noshow v join games g on g.id = v.game_id where g.starts_at >= p_from and g.starts_at < p_to
    union all
    select 32, '新消息 → 会话里的其他人', exists (select 1 from notifications n where n.user_id = m.uid and n.kind = 'chat' and n.thread_id = m.thread_id and n.created_at between m.created_at - interval '5 minutes' and m.created_at + interval '1 minute')
      from (select s.thread_id, s.created_at, s.sender_id, u.uid, t.kind
              from messages s join threads t on t.id = s.thread_id
              cross join lateral (select case when t.user_a = s.sender_id then t.user_b else t.user_a end as uid where t.kind = 'dm'
                                  union select p.user_id from game_participants p where t.kind = 'game' and p.game_id = t.game_id and p.role in ('player','host') and p.user_id <> s.sender_id
                                                 and coalesce(p.approved_at, p.created_at) <= s.created_at and (p.left_at is null or p.left_at > s.created_at)
                                  union select w.user_id from watch_post wp join watch_member w on w.post_id = wp.post_id where t.kind = 'watch' and wp.thread_id = t.id and w.user_id <> s.sender_id
                                                 and w.joined_at <= s.created_at and (w.left_at is null or w.left_at > s.created_at)) u
             where s.sys_kind is null and s.created_at >= p_from and s.created_at < p_to
               and not exists (select 1 from watch_member h where t.kind = 'watch' and h.user_id = s.sender_id and h.joined_at = s.created_at)) m   -- 加入时的打招呼不单独提醒（发的是「有人加入」）
     where m.uid is not null and not is_blocked(m.sender_id, m.uid)
       and not (m.kind = 'dm' and exists (select 1 from player_prefs pp where pp.user_id = m.uid and pp.target_id = m.sender_id and pp.pref = 'less' and pp.mute_dm))
    union all
    select 33, '引荐成局 → 发起人', exists (select 1 from notifications n where n.user_id = g.host_id and n.kind = 'avail_game' and n.game_id = g.id)
      from avail_intros ai join games g on g.id = ai.game_id where g.created_at >= p_from and g.created_at < p_to
    union all
    select 34, '爽约申诉有结果 → 申诉人', exists (select 1 from notifications n where n.user_id = ap.user_id and n.kind = 'noshow_result' and n.game_id = ap.game_id)
      from noshow_appeals ap where ap.status in ('upheld','rejected') and ap.decided_at >= p_from and ap.decided_at < p_to
  ),
  r(o, rule) as (values (1,'有人申请 → 发起人'),(2,'通过申请 → 申请人'),(3,'球局取消 → 已确认的人'),(4,'开打前 30 分钟 → 已确认的人'),(5,'婉拒申请 → 申请人'),(6,'满员没排上 → 申请人'),
    (7,'申请超时 → 申请人'),(8,'直接加入 → 发起人'),(9,'有人退出 → 发起人'),(10,'空出位置 → 之前没排上的人'),(11,'改了球局 → 已确认的人'),(12,'顺延 → 已确认的人'),(13,'还缺人（开打前 2 小时）→ 发起人'),
    (14,'没凑齐收场 → 发起人'),(15,'多遇到的人发新局 → 选了的人'),(16,'赛后回顾 → 打过的人'),(17,'发出邀约 → 被邀请的人'),(18,'对方换时间 → 发邀约的人'),(19,'邀约被接受 → 另一方'),(20,'邀约被婉拒 → 另一方'),
    (21,'邀约过期 → 在等回应的人'),(22,'扫码申请球友 → 被扫的人'),(23,'成为球友 → 发起扫码的人'),(24,'加入约看 → 发起人'),(25,'点网球 → 发帖人'),(26,'回复帖子 → 发帖人'),(27,'回复某人 → 被回复的人'),
    (28,'地点通过审核 → 提交人'),(29,'地点未通过 → 提交人'),(30,'账号状态变化 → 本人'),(31,'确认爽约 → 本人'),(32,'新消息 → 会话里的其他人'),(33,'引荐成局 → 发起人'),(34,'爽约申诉有结果 → 申诉人')),
  res as (select r.o, r.rule, count(x.ok) as expected, count(*) filter (where x.ok is false) as missing from r left join x on x.o = r.o group by r.o, r.rule
          union all select 90, '新徽章（不能反推：代码里还没有任何地方生成这类提醒）', null, null
          union all select 91, '等级提升（不能反推：代码里还没有任何地方生成这类提醒）', null, null
          union all select 92, '留的时间有现成的局（不能反推：有频率限制，会主动不发）', null, null
          union all select 93, '有人那个时间也能打（不能反推：有频率限制，会主动不发）', null, null)
  select res.rule, res.expected, res.missing from res order by res.o $$;

insert into schema_migrations(version) values ('20270211_reach_export_merge') on conflict do nothing;
