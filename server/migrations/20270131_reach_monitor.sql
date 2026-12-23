-- 触达全链路监控（方案 docs/design/触达全链路监控_方案.md；可重复执行，内容与 schema.sql 同名段落一致）。纯新增（ADR 0013）。
--   · 前台事件 touch / touch_state：每个浮层 / 条 / 卡「该出没出 → 出现 → 点了 / 暂不」和权限状态变化（关了使用数据的人前台不发）
--   · reach_touch_defs：所有要监控的触达项和各自的达成信号、观察窗口（新增触达项 / 提醒种类要在这里登记，测试守着）
--   · reach_state_log：推送订阅开 / 掉（触发器记，含发送程序清掉的失效订阅）
--   · notification_deliveries.acked_at / clicked_at + api_push_ack：设备收到 / 点开回执
--   · reach_touch_report / reach_blocked / reach_notif_report / reach_missing / reach_health：后台看板和自检（只返回次数和人数）
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('touch','提示','触达记录：出现 / 点主按钮 / 暂不 / 该出没出及原因（监控开着时；关了使用数据的人不记）','t(触达编号), s(shown/primary/dismiss/blocked), i(这一次出现的编号), r(没出的原因), c(来由), a(按钮动作)','client','active',null),
 ('touch_state','提示','目标状态变化：通知权限、定位权限、是否桌面图标（只在变化时记）','k(push_perm/geo_perm/installed), v','client','active',null)
on conflict (event) do update set category = excluded.category, description = excluded.description, props = excluded.props, source = excluded.source, status = excluded.status, replaced_by = excluded.replaced_by;

create table if not exists reach_touch_defs (
  id        text primary key,
  kind      text not null check (kind in ('surface','notif')),
  label     text not null,
  goal      text not null check (goal in ('push','install','geo','left_wechat','action','seen','none')),
  window_h  int not null default 0 check (window_h >= 0),
  sort      int not null default 0
);
insert into reach_touch_defs(id, kind, label, goal, window_h, sort) values
 ('geo_sheet','surface','定位软提示弹层','geo',24,10), ('geo_row','surface','发现页「用我的位置排序」','geo',24,20), ('geo_denied','surface','定位被拒指引','geo',168,30),
 ('push_sheet','surface','开通知弹层','push',168,40), ('push_nudge','surface','申请 / 邀约 / 发布后的提醒卡','action',168,50), ('notif_card','surface','通知页顶部卡','action',168,60),
 ('me_strip','surface','「我的」打开通知细条','push',168,70), ('applied_cta','surface','「申请已发送」里的按钮','action',168,80), ('push_denied','surface','通知被拒指引','push',168,90),
 ('a2hs_sheet','surface','放到桌面引导','install',168,100), ('a2hs_gate','surface','登录前先放到桌面','install',168,110), ('a2hs_wxbar','surface','微信顶部黄条','left_wechat',168,120),
 ('wx_guide','surface','换浏览器整屏','left_wechat',168,130), ('intro_bar','surface','首页引导条','none',0,140), ('acct_block','surface','账号状态拦截','none',0,150),
 ('request','notif','有人申请','action',0,200), ('approved','notif','申请通过','seen',0,210), ('rejected','notif','没排上','seen',0,220), ('full','notif','满员','seen',0,230),
 ('expired','notif','申请超时','seen',0,240), ('joined','notif','有人直接加入','seen',0,250), ('player_left','notif','有人退出','seen',0,260),
 ('game_cancelled','notif','球局取消','seen',0,270), ('changed','notif','球局改动','seen',0,280), ('postponed','notif','顺延','seen',0,290), ('soon','notif','开打前 30 分钟','seen',0,300),
 ('unfilled','notif','开打前还缺人','action',0,310), ('unfilled_end','notif','没凑齐','seen',0,320), ('reopen','notif','又有空位','action',0,330), ('follow_game','notif','多遇到的人发了新局','action',0,340),
 ('recap','notif','赛后回顾','action',0,350), ('invite','notif','收到邀约','action',0,360), ('invite_counter','notif','对方换时间','action',0,370), ('invite_accepted','notif','邀约被接受','seen',0,380),
 ('invite_declined','notif','邀约被婉拒','seen',0,390), ('invite_expired','notif','邀约失效','seen',0,400), ('buddy_request','notif','球友申请','action',0,410), ('buddy_accepted','notif','成为球友','seen',0,420),
 ('watch_join','notif','有人加入约看','seen',0,430), ('chat','notif','新消息','action',0,440), ('badge','notif','新徽章','seen',0,450), ('levelup','notif','等级提升','seen',0,460),
 ('noshow','notif','爽约反馈','seen',0,470), ('account_status','notif','账号状态','seen',0,480), ('sb_ball','notif','场边点赞','seen',0,490), ('sb_reply','notif','场边回复','seen',0,500),
 ('sb_reply_to','notif','场边回复我','seen',0,510), ('map_ok','notif','地点通过审核','seen',0,520), ('map_no','notif','地点未通过','seen',0,530)
on conflict (id) do update set kind = excluded.kind, label = excluded.label, goal = excluded.goal, window_h = excluded.window_h, sort = excluded.sort;
alter table reach_touch_defs enable row level security;
drop policy if exists svc_all on reach_touch_defs; create policy svc_all on reach_touch_defs to nbq_service using (true) with check (true);
revoke all on reach_touch_defs from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select on reach_touch_defs to nbq_service;

create table if not exists reach_state_log (
  id        bigserial primary key,
  user_id   uuid not null references users(id) on delete cascade,
  device_id uuid,
  signal    text not null check (signal in ('push_sub')),
  is_on     boolean not null,
  reason    text not null check (reason in ('subscribed','unsubscribed','gone','backfill')),
  at        timestamptz not null default now()
);
create index if not exists reach_state_log_u on reach_state_log(user_id, signal, at);
alter table reach_state_log enable row level security;
drop policy if exists svc_all on reach_state_log; create policy svc_all on reach_state_log to nbq_service using (true) with check (true);
revoke all on reach_state_log from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select on reach_state_log to nbq_service;

-- 订阅开 / 掉：发送程序（nbq_service）清掉的算「失效」（404 / 410 = 被系统撤销或过期），其他清掉 = 本人退订
create or replace function nbq_reach_push_log() returns trigger language plpgsql security definer set search_path = public as $$
declare was boolean := tg_op = 'UPDATE' and old.push_endpoint is not null; now_on boolean := new.push_endpoint is not null;
begin
  if was is not distinct from now_on then return new; end if;
  if tg_op = 'INSERT' and not now_on then return new; end if;
  insert into reach_state_log(user_id, device_id, signal, is_on, reason)
  values (new.user_id, new.id, 'push_sub', now_on, case when now_on then 'subscribed' when current_setting('role', true) = 'nbq_service' then 'gone' else 'unsubscribed' end);
  delete from reach_state_log where user_id = new.user_id and at < now() - interval '25 months';   -- 保存期限同事件
  return new;
end $$;
revoke execute on function nbq_reach_push_log() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
drop trigger if exists trg_reach_push_log on user_devices;
create trigger trg_reach_push_log after insert or update of push_endpoint on user_devices for each row execute function nbq_reach_push_log();
-- 上线时已经开着推送的人记一条起点（只补一次）
insert into reach_state_log(user_id, device_id, signal, is_on, reason, at)
select d.user_id, d.id, 'push_sub', true, 'backfill', coalesce(d.push_ok_at, d.created_at) from user_devices d
 where d.push_endpoint is not null and not exists (select 1 from reach_state_log l where l.device_id = d.id);
create or replace function nbq_reach_wipe() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from reach_state_log where user_id = new.id; return new; end $$;
revoke execute on function nbq_reach_wipe() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
drop trigger if exists trg_reach_wipe on users;
create trigger trg_reach_wipe after update of anonymized_at on users for each row when (new.anonymized_at is not null) execute function nbq_reach_wipe();

-- 设备收到 / 点开推送的回执：凭订阅地址认设备（只有那台设备的浏览器和发送程序知道），对不上一律静默
alter table notification_deliveries add column if not exists acked_at timestamptz;
alter table notification_deliveries add column if not exists clicked_at timestamptz;
insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('push_ack_hour', 'push_ack', '1 hour', 120, true, 'rate_limited', '推送回执：每个订阅地址每小时 120 次')
on conflict (rule) do nothing;
create or replace function api_push_ack(p_nid bigint, p_endpoint text, p_event text) returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid; dev uuid; n int;
begin
  if p_nid is null or p_endpoint is null or p_event is null or p_event not in ('shown','click') then return false; end if;
  select x.user_id into uid from notifications x where x.id = p_nid;
  if uid is null then return false; end if;
  select d.id into dev from user_devices d where d.user_id = uid and d.push_endpoint = p_endpoint limit 1;
  if dev is null then return false; end if;
  perform nbq_rate(uid::text, 'push_ack', md5(p_endpoint));
  update notification_deliveries set acked_at = coalesce(acked_at, now()), clicked_at = case when p_event = 'click' then coalesce(clicked_at, now()) else clicked_at end
   where notification_id = p_nid and device_id = dev and channel in ('push_mobile','push_desktop');
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function api_push_ack(bigint, text, text) from public, anon, authenticated, nbq_viewer, nbq_admin, nbq_user;
grant execute on function api_push_ack(bigint, text, text) to nbq_service;

-- ---------- 归因 ----------
-- 一个事件算谁的：账号；没登录的按设备匿名号经 identity_links 归到账号；归不上就按匿名号
create or replace function nbq_reach_who(p_user uuid, p_anon text) returns text language sql stable security definer set search_path = public as $$
  select coalesce(p_user::text, (select l.user_id::text from identity_links l where l.anon_id = p_anon order by l.linked_at desc limit 1), 'a:' || p_anon) $$;
revoke execute on function nbq_reach_who(uuid, text) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;

-- 目标信号流水（谁、哪个目标、开 / 关、什么时候）：只认客观来源
create or replace function nbq_reach_signals(p_from timestamptz, p_to timestamptz)
returns table(who text, goal text, is_on boolean, at timestamptz) language sql stable security definer set search_path = public as $$
  select l.user_id::text, 'push', l.is_on, l.at from reach_state_log l where l.at >= p_from and l.at < p_to
  union all
  select nbq_reach_who(e.user_id, e.anon_id), case e.props->>'k' when 'push_perm' then 'push_perm' when 'geo_perm' then 'geo' else 'install' end,
         e.props->>'v' in ('granted','on'), e.occurred_at
    from events e where e.event = 'touch_state' and e.occurred_at >= p_from and e.occurred_at < p_to and e.props->>'k' in ('push_perm','geo_perm','installed')
  union all
  select nbq_reach_who(s.user_id, s.anon_id), 'install', true, s.started_at from sessions s where s.standalone and s.started_at >= p_from and s.started_at < p_to
  union all
  select u.id::text, 'install', true, u.installed_at from users u where u.installed_at >= p_from and u.installed_at < p_to
  union all
  select nbq_reach_who(s.user_id, s.anon_id), 'left_wechat', true, s.started_at from sessions s where s.env is not null and s.env <> 'wechat' and s.started_at >= p_from and s.started_at < p_to $$;
revoke execute on function nbq_reach_signals(timestamptz, timestamptz) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;

-- 每一次出现：点了主按钮 / 暂不 / 出现时是否已经达成 / 达成（末次归因、窗口内）/ 达成后又掉了
--   p_from..p_to 按出现时间取；信号往前取 400 天（判「本来就达成了」）、往后取 8 天（最长窗口 7 天）
create or replace function nbq_reach_instances(p_from timestamptz, p_to timestamptz)
returns table(who text, touch text, iid text, env text, at timestamptz, primary_tap boolean, dismissed boolean, already boolean, achieved_at timestamptz, lost boolean)
language sql stable security definer set search_path = public as $$
  with e as materialized (
    select nbq_reach_who(x.user_id, x.anon_id) as who, x.props->>'t' as t, x.props->>'i' as i, x.props->>'s' as s, x.props->>'a' as a, x.env, x.occurred_at as at
      from events x where x.event = 'touch' and x.occurred_at >= p_from and x.occurred_at < p_to + interval '8 days'
       and x.props->>'s' in ('shown','primary','dismiss') and (x.user_id is null or not is_internal_user(x.user_id))),
  inst as materialized (
    select who, t, i, min(at) filter (where s = 'shown') as at, (array_agg(env) filter (where s = 'shown'))[1] as env,
           bool_or(s = 'primary') as pr, bool_or(s = 'dismiss') as di, max(a) filter (where s in ('primary','shown')) as act
      from e group by who, t, i having min(at) filter (where s = 'shown') >= p_from and min(at) filter (where s = 'shown') < p_to),
  g as materialized (
    select i.*, d.window_h, case when d.goal = 'action' then case coalesce(i.act, '') when 'a2hs' then 'install' when 'wxguide' then 'left_wechat' else 'push' end else d.goal end as goal
      from inst i join reach_touch_defs d on d.id = i.t and d.kind = 'surface'),
  sig as materialized (select * from nbq_reach_signals(p_from - interval '400 days', p_to + interval '8 days')),
  a as materialized (
    select g.*, coalesce((select s.is_on from sig s where s.who = g.who and s.goal = g.goal and s.at <= g.at and g.goal in ('push','geo','install') order by s.at desc limit 1), false) as already from g),
  h as (
    select a.*, case when a.goal = 'none' or a.already then null else
        (select min(s.at) from sig s where s.who = a.who and s.goal = a.goal and s.is_on and s.at > a.at and s.at <= a.at + make_interval(hours => a.window_h)
          and not exists (select 1 from a b where b.who = a.who and b.goal = a.goal and b.at > a.at and b.at < s.at)) end as achieved_at from a)
  select h.who, h.t, h.i, h.env, h.at, h.pr, h.di, h.already, h.achieved_at,
         h.achieved_at is not null and exists (select 1 from sig s where s.who = h.who and s.at > h.achieved_at and not s.is_on and (s.goal = h.goal or (h.goal = 'push' and s.goal = 'push_perm')))
    from h $$;
revoke execute on function nbq_reach_instances(timestamptz, timestamptz) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin, nbq_service;

-- 页面触达看板：每项一行合计（环境 = 全部），有数据的环境再各一行；数字是人数
create or replace function reach_touch_report(p_from timestamptz, p_to timestamptz)
returns table(touch text, label text, env text, blocked bigint, shown bigint, primary_tap bigint, dismissed bigint, ignored bigint, already bigint, achieved bigint, rate numeric, lost bigint)
language sql stable security definer set search_path = public as $$
  with i as materialized (select * from nbq_reach_instances(p_from, p_to)),
  p as (select i.touch, i.env, i.who, bool_or(i.primary_tap) as pr, bool_or(i.dismissed) as di, bool_and(i.already) as al, bool_or(i.achieved_at is not null) as ok, bool_or(i.lost) as lost
          from i group by grouping sets ((i.touch, i.env, i.who), (i.touch, i.who))),
  b as (select t, env, who from (select distinct x.props->>'t' as t, x.env, nbq_reach_who(x.user_id, x.anon_id) as who from events x
           where x.event = 'touch' and x.props->>'s' = 'blocked' and x.occurred_at >= p_from and x.occurred_at < p_to and (x.user_id is null or not is_internal_user(x.user_id))) q
         where not exists (select 1 from i where i.touch = q.t and i.who = q.who)),
  bb as (select t, env, count(distinct who) as n from b group by grouping sets ((t, env), (t))),
  s as (select touch as t, env, count(*) as shown, count(*) filter (where pr) as pr, count(*) filter (where di and not pr) as di, count(*) filter (where not pr and not di) as ig,
               count(*) filter (where al) as al, count(*) filter (where ok) as ok, count(*) filter (where lost) as lost from p group by touch, env),
  k as (select d.id as t, d.label, d.sort, d.goal, '全部'::text as env, 0 as o from reach_touch_defs d where d.kind = 'surface'
        union all select d.id, d.label, d.sort, d.goal, z.env, 1 from reach_touch_defs d join (select t, env from s where env is not null union select t, env from bb where env is not null) z on z.t = d.id where d.kind = 'surface')
  select k.t, k.label, k.env, coalesce(bb.n, 0), coalesce(s.shown, 0), coalesce(s.pr, 0), coalesce(s.di, 0), coalesce(s.ig, 0), coalesce(s.al, 0), coalesce(s.ok, 0),
         case when k.goal = 'none' or coalesce(s.shown, 0) - coalesce(s.al, 0) <= 0 then null else round(coalesce(s.ok, 0)::numeric / (s.shown - s.al), 3) end, coalesce(s.lost, 0)
    from k
    left join s on s.t = k.t and (case when k.o = 0 then s.env is null else s.env = k.env end)
    left join bb on bb.t = k.t and (case when k.o = 0 then bb.env is null else bb.env = k.env end)
   order by k.sort, k.o, k.env $$;

-- 该出没出的原因（人数）
create or replace function reach_blocked(p_from timestamptz, p_to timestamptz)
returns table(label text, reason text, people bigint) language sql stable security definer set search_path = public as $$
  select coalesce(d.label, x.props->>'t'), x.props->>'r', count(distinct nbq_reach_who(x.user_id, x.anon_id))
    from events x left join reach_touch_defs d on d.id = x.props->>'t'
   where x.event = 'touch' and x.props->>'s' = 'blocked' and x.occurred_at >= p_from and x.occurred_at < p_to and (x.user_id is null or not is_internal_user(x.user_id))
   group by 1, 2, d.sort order by d.sort, 3 desc, 2 $$;

-- 一条提醒的业务动作做了没有（种类不同，判法不同；「seen」类 = 已读或点开）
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
    else n.read_at is not null or p_clicked end $$;
revoke execute on function nbq_reach_acted(notifications, boolean) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;

-- 服务器提醒看板（按种类；数字是条数）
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
  select t.id, t.label, count(r.k), count(*) filter (where r.push), count(*) filter (where r.app), count(*) filter (where r.mail),
         count(*) filter (where not r.push and not r.app and not r.mail and not r.stuck), max(w.why), count(*) filter (where r.ack), count(*) filter (where r.click),
         count(*) filter (where r.seen), count(*) filter (where r.acted), case when count(r.k) = 0 then null else round(count(*) filter (where r.acted)::numeric / count(r.k), 3) end, count(*) filter (where r.stuck)
    from reach_touch_defs t left join r on r.k = t.id left join w on w.k = t.id where t.kind = 'notif'
   group by t.id, t.label, t.sort order by (count(r.k) = 0), t.sort $$;

-- 该发没发：按业务规则应该有、库里却没有的提醒
create or replace function reach_missing(p_from timestamptz, p_to timestamptz)
returns table(rule text, expected bigint, missing bigint) language sql stable security definer set search_path = public as $$
  with req as (select p.user_id, p.game_id, g.host_id from game_participants p join games g on g.id = p.game_id
                where p.role = 'player' and p.via = 'request' and p.status in ('pending','approved','rejected') and p.created_at >= p_from and p.created_at < p_to),
  apr as (select p.user_id, p.game_id from game_participants p where p.role = 'player' and p.via = 'request' and p.status in ('approved','left') and p.approved_at >= p_from and p.approved_at < p_to),
  can as (select p.user_id, p.game_id from games g join game_participants p on p.game_id = g.id and p.role = 'player' and p.status = 'approved'
           where g.cancelled_at >= p_from and g.cancelled_at < p_to),
  soon as (select p.user_id, p.game_id, coalesce(g.time_set_at, g.created_at) as since from games g join game_participants p on p.game_id = g.id and p.status = 'approved'
            where g.status <> 'cancelled' and g.starts_at >= p_from and g.starts_at < p_to and g.starts_at <= now() - interval '5 minutes'
              and g.created_at < g.starts_at - interval '30 minutes'
              and (case when p.role = 'host' then g.created_at else coalesce(p.approved_at, p.decided_at, p.created_at) end) < g.starts_at - interval '30 minutes'
              and (select count(*) from game_participants q where q.game_id = g.id and q.status = 'approved') + g.filled >= 2)
  select '有人申请 → 发起人', count(*), count(*) filter (where not exists (select 1 from notifications n where n.user_id = r.host_id and n.kind = 'request' and n.game_id = r.game_id and n.actor_id = r.user_id)) from req r
  union all select '通过申请 → 申请人', count(*), count(*) filter (where not exists (select 1 from notifications n where n.user_id = a.user_id and n.kind = 'approved' and n.game_id = a.game_id)) from apr a
  union all select '球局取消 → 已确认的人', count(*), count(*) filter (where not exists (select 1 from notifications n where n.user_id = c.user_id and n.kind = 'game_cancelled' and n.game_id = c.game_id)) from can c
  union all select '开打前 30 分钟 → 已确认的人', count(*), count(*) filter (where not exists (select 1 from notifications n where n.user_id = s.user_id and n.kind = 'soon' and n.game_id = s.game_id and n.created_at >= s.since)) from soon s $$;

-- 监控自检：ok / warn / crit。任一 crit 进系统报警（monitor_checks 的 reach_red）
create or replace function reach_health(p_now timestamptz default now())
returns table(code text, label text, level text, value bigint, note text) language sql stable security definer set search_path = public as $$
  with w as (select p_now - interval '24 hours' as f),
  v as (
    select 1 as o, 'silent' as code, '事件断流' as label, case when ses >= 10 and tc = 0 then 'crit' else 'ok' end as level, tc as value, '近 24 小时 ' || ses || ' 次打开、' || tc || ' 条触达记录' as note
      from (select (select count(*) from sessions s, w where s.started_at >= w.f) as ses, (select count(*) from events e, w where e.event in ('touch','touch_state') and e.occurred_at >= w.f) as tc) x
    union all
    select 2, 'ack_silent', '推送回执断流', case when sent >= 10 and ack = 0 then 'warn' else 'ok' end, ack, '近 24 小时推出 ' || sent || ' 条、收到回执 ' || ack || ' 条'
      from (select count(*) as sent, count(*) filter (where d.acked_at is not null) as ack from notification_deliveries d, w where d.channel in ('push_mobile','push_desktop') and d.at >= w.f) x
    union all
    select 3, 'missing', '该发没发', case when m > 0 then 'crit' else 'ok' end, m, '近 24 小时按业务规则应有提醒却没有生成'
      from (select coalesce(sum(r.missing), 0)::bigint as m from w, lateral reach_missing(w.f, p_now) r) x
    union all
    select 4, 'stuck', '提醒积压', case when c > 0 then 'crit' else 'ok' end, c, '到时间超过 15 分钟还没处理'
      from (select count(*) as c from notifications x where x.pushed_at is null and coalesce(x.send_after, x.created_at) < p_now - interval '15 minutes') y
    union all
    select 5, 'unknown_touch', '有未登记的触达编号', case when c > 0 then 'crit' else 'ok' end, c, '事件里的编号不在 reach_touch_defs（新触达没登记）'
      from (select count(*) as c from events e, w where e.event = 'touch' and e.occurred_at >= w.f and not exists (select 1 from reach_touch_defs d where d.id = e.props->>'t' and d.kind = 'surface')) y
    union all
    select 6, 'no_shown', '点了按钮但没有出现记录', case when c >= 5 then 'warn' else 'ok' end, c, '点主按钮 / 暂不的那一次没有对应的出现（口径对不上）'
      from (select count(*) as c from events e, w where e.event = 'touch' and e.occurred_at >= w.f and e.props->>'s' in ('primary','dismiss')
              and not exists (select 1 from events s where s.event = 'touch' and s.props->>'s' = 'shown' and s.anon_id = e.anon_id and s.props->>'i' = e.props->>'i' and s.occurred_at >= w.f - interval '1 day')) y
    union all
    select 7, 'already', '已达成还在提醒', case when c > 0 then 'warn' else 'ok' end, c, '出现时目标已经达成（不该再出）'
      from (select count(*) as c from w, lateral nbq_reach_instances(w.f, p_now) i where i.already) y
    union all
    select 8, 'v2_gap', '提醒 v2 事件与监控对不上', case when c > 0 then 'warn' else 'ok' end, c, '提醒 v2 记了出现、监控层却没记的打开次数'
      from (select count(distinct e.props->>'open') as c from events e, w where e.event = 'prompt_action' and e.props->>'action' = 'shown' and e.occurred_at >= w.f
              and not exists (select 1 from events t where t.event = 'touch' and t.anon_id = e.anon_id and t.occurred_at >= w.f - interval '1 hour')) y)
  select code, label, level, value, note from v order by o $$;

revoke execute on function reach_touch_report(timestamptz, timestamptz), reach_blocked(timestamptz, timestamptz), reach_notif_report(timestamptz, timestamptz), reach_missing(timestamptz, timestamptz), reach_health(timestamptz) from public, anon, authenticated, nbq_user;
grant execute on function reach_touch_report(timestamptz, timestamptz), reach_blocked(timestamptz, timestamptz), reach_notif_report(timestamptz, timestamptz), reach_missing(timestamptz, timestamptz), reach_health(timestamptz) to nbq_admin, nbq_viewer, nbq_service;

insert into monitor_thresholds(code, area, label, warn, crit, note) values
 ('reach_red', '系统', '触达监控有红项', 1, 1, '后台「触达监控」自检里标红的项数（断流、该发没发、积压、未登记的触达）')
on conflict (code) do update set area = excluded.area, label = excluded.label, note = excluded.note;

-- 系统监控加一项（在原函数上只加 reach_red 这一段）
create or replace function monitor_checks(p_now timestamptz default now())
returns table(code text, area text, label text, level text, value numeric, warn numeric, crit numeric, note text, city text, city_name text)
language plpgsql stable security definer set search_path = public as $$
declare v numeric; base numeric; n numeric; t monitor_thresholds; lv text; cy record;
begin
  for t in select * from monitor_thresholds m order by m.area desc, m.code loop
   for cy in select null::text k, null::text nm, 0 s where t.area <> '业务'
             union all select c.key, c.name_zh, c.sort from cities c where t.area = '业务' and c.status = 'on' order by 3 loop
    v := null; lv := 'ok';
    case t.code
    when 'jobs_stale' then
      select count(*) into v from (values ('expire_applications',5),('start_checks',5),('soon_reminders',5),('unfilled_reminders',15),('recap_notices',30),('restore_suspended',30),
                                          ('expire_invites',45),('risk_scores',150),('sb_hourly',150),('nightly',1560)) j(job, mins)
       where coalesce((select max(r.started_at) from job_runs r where r.job = j.job and r.ok), '-infinity') < p_now - make_interval(mins => j.mins);
    when 'notif_backlog' then
      select count(*) into v from notifications x where x.pushed_at is null and coalesce(x.send_after, x.created_at) < p_now - interval '5 minutes';
    when 'push_fail_rate' then
      select count(*) into n from notification_deliveries d where d.channel in ('push_mobile','push_desktop') and d.at > p_now - interval '1 hour';
      select count(*) into v from delivery_errors e where e.channel like 'push%' and e.at > p_now - interval '1 hour';
      v := case when n + v >= 20 then round(v / (n + v), 3) end;
    when 'email_bounce' then
      select count(*) filter (where o.status = 'bounced'), count(*) filter (where o.status in ('sent','bounced')) into v, n from email_outbox o where o.sent_at > p_now - interval '7 days';
      v := case when n >= 20 then round(v / n, 3) end;
    when 'email_failed' then
      select count(*) into v from delivery_errors e where e.channel = 'email' and e.at > p_now - interval '1 hour';
    when 'otp_fail' then
      select count(*) into v from rate_hits h where h.grp = 'otp_fail' and h.at > p_now - interval '1 hour';
    when 'rate_hit_spike' then
      select count(*) into n from risk_events e where e.kind = 'rate_hit' and e.at > p_now - interval '1 hour';
      select count(*) / 168.0 into base from risk_events e where e.kind = 'rate_hit' and e.at <= p_now - interval '1 hour' and e.at > p_now - interval '7 days 1 hour';
      v := case when n >= 30 then round(n / greatest(base, 1), 2) end;
    when 'client_errors' then
      select coalesce(sum(c.n), 0) into n from client_errors c where c.hour >= date_trunc('hour', p_now - interval '1 hour') and c.hour <= p_now;
      select coalesce(sum(c.n), 0) / 168.0 into base from client_errors c where c.hour < date_trunc('hour', p_now - interval '1 hour') and c.hour >= p_now - interval '7 days 1 hour';
      v := case when n >= 20 then round(n / greatest(base, 1), 2) end;
    when 'db_connections' then
      select round(count(*)::numeric / current_setting('max_connections')::numeric, 3) into v from pg_stat_activity;
    when 'long_queries' then
      select count(*) into v from pg_stat_activity a where a.state = 'active' and a.pid <> pg_backend_pid() and a.query_start < clock_timestamp() - interval '60 seconds';
    when 'restore_drill' then
      select round(extract(epoch from p_now - max(d.at)) / 86400, 1) into v from ops_drills d where d.ok;
      v := coalesce(v, 999);
    when 'fill_rate_drop' then
      select count(*), avg(case when f.full_at_start then 1.0 else 0 end) into n, v from v_game_fill f join games g on g.id = f.game_id
       where g.city = cy.k and f.starts_at > p_now - interval '24 hours' and f.starts_at <= p_now;
      select avg(case when f.full_at_start then 1.0 else 0 end) into base from v_game_fill f join games g on g.id = f.game_id, generate_series(1, 4) w
       where g.city = cy.k and f.starts_at > p_now - make_interval(days => 7 * w) - interval '24 hours' and f.starts_at <= p_now - make_interval(days => 7 * w);
      v := case when n >= 10 and base > 0 then round(v / base, 3) end;
    when 'signup_drop' then
      select count(*) into n from users u where u.home_city = cy.k and u.created_at > p_now - interval '24 hours' and u.created_at <= p_now;
      select count(*) / 4.0 into base from users u, generate_series(1, 4) w where u.home_city = cy.k and u.created_at > p_now - make_interval(days => 7 * w) - interval '24 hours' and u.created_at <= p_now - make_interval(days => 7 * w);
      v := case when base >= 10 then round(n / base, 3) end;
    when 'reports_spike' then
      select count(*) into n from reports r join users u on u.id = r.reporter_id where u.home_city = cy.k and r.created_at > p_now - interval '24 hours';
      select count(*) / 28.0 into base from reports r join users u on u.id = r.reporter_id where u.home_city = cy.k and r.created_at <= p_now - interval '24 hours' and r.created_at > p_now - interval '29 days';
      v := case when n >= 5 then round(n / greatest(base, 0.5), 2) end;
    when 'expiry_rate' then
      select count(*) filter (where p.status = 'expired'), count(*) into v, n from game_participants p join games g on g.id = p.game_id
       where g.city = cy.k and p.role = 'player' and p.decided_at > p_now - interval '7 days' and p.status in ('approved','rejected','expired') and p.via = 'request';
      v := case when n >= 20 then round(v / n, 3) end;
    when 'sender_stale' then
      if exists (select 1 from notifications x where x.pushed_at is null and coalesce(x.send_after, x.created_at) <= p_now) then
        select round(extract(epoch from p_now - h.at) / 60, 1) into v from ops_heartbeats h where h.name = 'sender';
        v := coalesce(v, 999);
      end if;
    when 'reach_red' then
      select count(*) into v from reach_health(p_now) h where h.level = 'crit';
    else null;
    end case;
    if v is not null then
      if t.code in ('fill_rate_drop','signup_drop') then
        lv := case when t.crit is not null and v <= t.crit then 'crit' when v <= t.warn then 'warn' else 'ok' end;
      else
        lv := case when t.crit is not null and v >= t.crit then 'crit' when v >= t.warn then 'warn' else 'ok' end;
      end if;
    end if;
    code := t.code; area := t.area; label := t.label; level := lv; value := v; warn := t.warn; crit := t.crit; note := t.note; city := cy.k; city_name := cy.nm;
    return next;
   end loop;
  end loop;
end $$;

-- 数据导出带上订阅开关记录（以当前版为底只多一项）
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
    'growth', nbq_growth_export(u),   -- 我的网球手帐（#992）
    'usage_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'screen', e.screen, 'at', e.occurred_at) order by e.occurred_at), '[]') from events e where e.user_id = u),
    -- 服务端事件（球友偏好 S2）：只有记在我名下的；不带别人的 id（follow_notify 的 host_id 去掉）
    'server_events', (select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'props', e.props - 'host_id', 'at', e.occurred_at) order by e.occurred_at), '[]') from server_events e where e.user_id = u)
  ) into out;
  return out;
end $$;

insert into schema_migrations(version) values ('20270131_reach_monitor') on conflict do nothing;
