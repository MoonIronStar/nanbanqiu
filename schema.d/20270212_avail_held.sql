
-- ============ 随缘匹配过滤 ②（迁移 20270212_avail_held，内容与迁移文件一致） ============
-- 随缘匹配过滤 ②（Issue #1676，方案 §3 S3–S8）：只换一个函数，不改表、不改数据，可重复执行。
--   本人不进匹配池：账号状态（S2）之外，再加风险分高、近期爽约 / 临时退出、举报核实或多人待处理、多人少遇到。到期自动恢复。
--   单个人的一次举报或反馈只影响他和对方两个人（见 nbq_avail_barred），不会让对方被全站排除。
--   撤销：重跑 20270211 的 nbq_avail_held；drop function nbq_avail_reports(uuid);

-- 针对这个人的举报：直接举报本人，或举报他的消息、场边帖子、回复、他发起的球局（后台也算在发起人头上）
create or replace function nbq_avail_reports(u uuid) returns setof reports language sql stable security definer set search_path = public as $$
  select r.* from reports r
   where (r.target_type = 'user' and r.target_id = u::text)
      or (r.target_type = 'message' and exists (select 1 from messages m where m.sender_id = u and m.id::text = r.target_id))
      or (r.target_type = 'sb_post' and exists (select 1 from sb_posts s where s.user_id = u and s.id::text = r.target_id))
      or (r.target_type = 'sb_reply' and exists (select 1 from sb_replies s where s.user_id = u and s.id::text = r.target_id))
      or (r.target_type = 'game' and exists (select 1 from games g where g.id::text = r.target_id and g.host_id = u))
$$;

create or replace function nbq_avail_held(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from users x where x.id = u
                  and (x.status in ('review', 'limited', 'banned', 'deleted') or (x.status = 'suspended' and x.status_until > now())))
     -- 风险分高（≥60，每小时重算）；运营把这人的提醒全部「忽略」= 误报（后台改的是 risk_alerts）
     or exists (select 1 from user_risk k where k.user_id = u and k.level = 'high' and k.status <> 'ignored'
                  and (not exists (select 1 from risk_alerts z where z.user_id = u) or exists (select 1 from risk_alerts z where z.user_id = u and z.status <> 'ignored')))
     -- 90 天内确认爽约 ≥2 次
     or (select count(*) from v_confirmed_noshow n where n.user_id = u and n.starts_at > now() - interval '90 days') >= 2
     -- 30 天内开打前 24 小时内退出 ≥3 次（与风险规则 late_leave 同一口径）
     or (select count(*) from game_participants p join games g on g.id = p.game_id
          where p.user_id = u and p.status = 'left' and coalesce(p.change_ack, '') <> 'out' and p.left_at > now() - interval '30 days'
            and p.left_at - coalesce(p.approved_at, p.decided_at, p.created_at) > interval '10 minutes' and g.starts_at - p.left_at <= interval '24 hours') >= 3
     -- 90 天内有经后台处理属实的举报
     or exists (select 1 from nbq_avail_reports(u) r where r.status = 'actioned' and coalesce(r.handled_at, r.created_at) > now() - interval '90 days')
     -- 两个不同的人在 30 天内先后举报、都还没处理
     or exists (select 1 from nbq_avail_reports(u) r join nbq_avail_reports(u) s on s.reporter_id <> r.reporter_id
                 where r.status = 'open' and s.status = 'open' and s.created_at between r.created_at - interval '30 days' and r.created_at + interval '30 days')
     -- 90 天内被 ≥3 人少遇到（不守约 / 不舒服 / 没填原因；水平、打法不合不算）
     or (select count(*) from player_prefs p where p.target_id = u and p.pref = 'less' and coalesce(p.reason, 'reliability') in ('reliability', 'uncomfortable')
          and p.updated_at > now() - interval '90 days') >= 3
$$;

revoke all on function nbq_avail_reports(uuid), nbq_avail_held(uuid) from public;

insert into schema_migrations(version) values ('20270212_avail_held') on conflict do nothing;
