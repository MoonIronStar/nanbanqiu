-- 触达监控补缺口（方案 docs/design/触达全链路监控_方案.md §4 §5；可重复执行，内容与 schema.sql 末尾同名段落一致）。只改监控自己的东西。
--   · 「应发没发」从 4 类扩到业务表能反推的全部种类；推不出的单独成行写原因（应发 / 漏发为空）
--   · 电脑端「在手机上接收提醒」卡单独登记；改时间 / 顺延、有人加入约看改按「做了事」判达成
update reach_touch_defs set goal = 'action' where id in ('changed','postponed','watch_join');
update reach_touch_defs set label = '发现页定位行（电脑端 = 定位提示卡）' where id = 'geo_row';
insert into reach_touch_defs(id, kind, label, goal, window_h, sort) values
 ('web_phone_card','surface','电脑端「在手机上接收提醒」卡','push',168,65)
on conflict (id) do update set kind = excluded.kind, label = excluded.label, goal = excluded.goal, window_h = excluded.window_h, sort = excluded.sort;

create or replace function nbq_reach_acted(n notifications, p_clicked boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case n.kind::text
    when 'request' then exists (select 1 from game_participants p where p.game_id = n.game_id and p.user_id = n.actor_id and p.status in ('approved','rejected','left') and p.decided_at >= n.created_at and coalesce(p.decline_reason, '') not in ('full_auto','timeout'))
    when 'invite' then exists (select 1 from invites i where i.id = n.invite_id and i.status in ('accepted','declined','counter'))
    when 'invite_counter' then exists (select 1 from invites i where i.id = n.invite_id and i.status in ('accepted','declined'))
    when 'chat' then exists (select 1 from thread_reads t where t.thread_id = n.thread_id and t.user_id = n.user_id and t.last_read_at >= n.created_at)
    when 'buddy_request' then exists (select 1 from buddy_requests b where b.from_user = n.actor_id and b.to_user = n.user_id and b.status in ('accepted','ignored') and b.created_at <= n.created_at + interval '1 minute')
    when 'recap' then exists (select 1 from game_feel f where f.game_id = n.game_id and f.user_id = n.user_id and f.closed_at is not null) or exists (select 1 from impressions m where m.game_id = n.game_id and m.from_id = n.user_id)
    when 'follow_game' then exists (select 1 from game_participants p where p.game_id = n.game_id and p.user_id = n.user_id and p.created_at >= n.created_at)
    when 'reopen' then exists (select 1 from game_participants p where p.game_id = n.game_id and p.user_id = n.user_id and p.created_at >= n.created_at)
    when 'unfilled' then exists (select 1 from games g where g.id = n.game_id and (g.cancelled_at >= n.created_at or g.time_set_at >= n.created_at
        or g.filled + (select count(*) from game_participants p where p.game_id = g.id and p.status = 'approved') >= g.capacity))
    -- 改时间 / 顺延要当事人点「照常来 / 来不了」（change_ack）；没改时间的改动没有可做的事，按看过算
    when 'changed' then case when exists (select 1 from game_changes c where c.game_id = n.game_id and c.fields ? 'starts_at' and c.created_at between n.created_at - interval '1 minute' and n.created_at + interval '1 minute')
        then exists (select 1 from game_participants p where p.game_id = n.game_id and p.user_id = n.user_id and p.change_ack in ('ok','out'))
        else n.read_at is not null or p_clicked end
    when 'postponed' then exists (select 1 from game_participants p where p.game_id = n.game_id and p.user_id = n.user_id and p.change_ack in ('ok','out'))
    -- 有人加入约看：发起人之后读了组聊天
    when 'watch_join' then exists (select 1 from watch_post w join thread_reads t on t.thread_id = w.thread_id where w.post_id = n.sb_post_id and t.user_id = n.user_id and t.last_read_at >= n.created_at)
    else n.read_at is not null or p_clicked end $$;

-- 服务器提醒看板：名称后标明这一类按什么算达成
create or replace function reach_notif_report(p_from timestamptz, p_to timestamptz)
returns table(kind text, label text, created bigint, pushed bigint, in_app bigint, emailed bigint, not_sent bigint, not_sent_why text, acked bigint, clicked bigint, seen bigint, acted bigint, rate numeric, stuck bigint)
language sql stable security definer set search_path = public as $$
  with n as materialized (select x.* from notifications x where x.created_at >= p_from and x.created_at < p_to and not is_internal_user(x.user_id)),
  d as materialized (select n.id, bool_or(v.channel in ('push_mobile','push_desktop')) as push, bool_or(v.channel = 'in_app') as app, bool_or(v.channel = 'email') as mail,
              bool_or(v.acked_at is not null) as ack, bool_or(v.clicked_at is not null) as click, (array_agg(v.reason) filter (where v.channel = 'none'))[1] as why
         from n left join notification_deliveries v on v.notification_id = n.id group by n.id),
  o as materialized (select distinct (e.props->>'notif_id') as nid from events e where e.event = 'notif_open' and e.occurred_at >= p_from and e.props->>'notif_id' ~ '^\d+$'),
  r as materialized (select n.kind::text as k, coalesce(d.push, false) as push, coalesce(d.app, false) as app, coalesce(d.mail, false) as mail, coalesce(d.ack, false) as ack,
              coalesce(d.click, false) or exists (select 1 from o where o.nid = n.id::text) as click, n.read_at is not null as seen, d.why,
              n.pushed_at is null and coalesce(n.send_after, n.created_at) < now() - interval '15 minutes' as stuck,
              nbq_reach_acted(n::notifications, coalesce(d.click, false) or exists (select 1 from o where o.nid = n.id::text)) as acted
         from n join d on d.id = n.id),
  w as (select k, mode() within group (order by why) as why from r where not push and not app and not mail and why is not null group by k)
  select t.id, t.label || case when t.goal = 'seen' then '·看过' else '·做事' end, count(r.k), count(*) filter (where r.push), count(*) filter (where r.app), count(*) filter (where r.mail),
         count(*) filter (where not r.push and not r.app and not r.mail and not r.stuck), max(w.why), count(*) filter (where r.ack), count(*) filter (where r.click),
         count(*) filter (where r.seen), count(*) filter (where r.acted), case when count(r.k) = 0 then null else round(count(*) filter (where r.acted)::numeric / count(r.k), 3) end, count(*) filter (where r.stuck)
    from reach_touch_defs t left join r on r.k = t.id left join w on w.k = t.id where t.kind = 'notif'
   group by t.id, t.label, t.goal, t.sort order by (count(r.k) = 0), t.sort $$;

-- 该发没发：逐类从业务表反推应有几条，再和通知表对。时间上留了定时任务 / 静默时段的余量；推不出的种类 expected / missing 为空、规则名里写原因。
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
  ),
  r(o, rule) as (values (1,'有人申请 → 发起人'),(2,'通过申请 → 申请人'),(3,'球局取消 → 已确认的人'),(4,'开打前 30 分钟 → 已确认的人'),(5,'婉拒申请 → 申请人'),(6,'满员没排上 → 申请人'),
    (7,'申请超时 → 申请人'),(8,'直接加入 → 发起人'),(9,'有人退出 → 发起人'),(10,'空出位置 → 之前没排上的人'),(11,'改了球局 → 已确认的人'),(12,'顺延 → 已确认的人'),(13,'还缺人（开打前 2 小时）→ 发起人'),
    (14,'没凑齐收场 → 发起人'),(15,'多遇到的人发新局 → 选了的人'),(16,'赛后回顾 → 打过的人'),(17,'发出邀约 → 被邀请的人'),(18,'对方换时间 → 发邀约的人'),(19,'邀约被接受 → 另一方'),(20,'邀约被婉拒 → 另一方'),
    (21,'邀约过期 → 在等回应的人'),(22,'扫码申请球友 → 被扫的人'),(23,'成为球友 → 发起扫码的人'),(24,'加入约看 → 发起人'),(25,'点网球 → 发帖人'),(26,'回复帖子 → 发帖人'),(27,'回复某人 → 被回复的人'),
    (28,'地点通过审核 → 提交人'),(29,'地点未通过 → 提交人'),(30,'账号状态变化 → 本人'),(31,'确认爽约 → 本人'),(32,'新消息 → 会话里的其他人')),
  res as (select r.o, r.rule, count(x.ok) as expected, count(*) filter (where x.ok is false) as missing from r left join x on x.o = r.o group by r.o, r.rule
          union all select 90, '新徽章（不能反推：代码里还没有任何地方生成这类提醒）', null, null
          union all select 91, '等级提升（不能反推：代码里还没有任何地方生成这类提醒）', null, null)
  select res.rule, res.expected, res.missing from res order by res.o $$;

insert into schema_migrations(version) values ('20270151_reach_monitor_gaps') on conflict do nothing;
