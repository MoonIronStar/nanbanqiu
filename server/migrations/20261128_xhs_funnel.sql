-- 每日球局海报 PR 7：小红书扫码 → 申请 → 成局 的统计（ADR 0018 §4 归因；可重复执行，内容与 schema.sql 同名段落一致）。纯新增：一个统计函数，不改任何表、不动已有数据。
--   · 扫码 = session_start 事件里 props.source 以 xhs_ 开头（海报二维码带 ?source=xhs_<MMDD>，前台早已把 source 记进事件，不用改前台）
--   · 每一行 = 一个 source（xhs_1125 = 11-25 那天的海报；xhs_join = 招募海报），只返回人数 / 次数，不返回任何人
--   · 谁扫的：事件自带 user_id，没有就取这台设备在扫码后 7 天内第一次登录的账号（identity_links 按时间找，不把同设备的两个人合并）
--   · 注册 = 扫码后 7 天内账号被创建；申请 = 扫码后 7 天内在任一球局提交申请 / 直接加入；成局 = 其中被接受（approved）的人
--   · 统计函数口径：定义者身份运行，只读角色可调用；时间窗口按扫码发生的时间
create or replace function xhs_funnel(p_from timestamptz, p_to timestamptz)
returns table(campaign text, sessions bigint, people bigint, signups bigint, applicants bigint, joined bigint)
language sql stable security definer set search_path = public as $$
  with s as (
    select left(e.props->>'source', 24) as src, e.session_id, e.anon_id, e.occurred_at as at,
           coalesce(e.user_id, (select l.user_id from identity_links l where l.anon_id = e.anon_id and l.linked_at >= e.occurred_at and l.linked_at < e.occurred_at + interval '7 days' order by l.linked_at limit 1)) as uid
      from events e
     where e.event = 'session_start' and e.occurred_at >= p_from and e.occurred_at < p_to and (e.props->>'source') like 'xhs\_%')
  select s.src, count(distinct s.session_id), count(distinct s.anon_id),
         count(distinct s.uid) filter (where exists (select 1 from users u where u.id = s.uid and u.created_at >= s.at and u.created_at < s.at + interval '7 days')),
         count(distinct s.uid) filter (where exists (select 1 from game_participants p where p.user_id = s.uid and p.role = 'player' and p.created_at >= s.at and p.created_at < s.at + interval '7 days')),
         count(distinct s.uid) filter (where exists (select 1 from game_participants p where p.user_id = s.uid and p.role = 'player' and p.status = 'approved' and p.created_at >= s.at and p.created_at < s.at + interval '7 days'))
    from s group by s.src order by s.src desc $$;
revoke execute on function xhs_funnel(timestamptz, timestamptz) from public, nbq_user, nbq_service;
grant execute on function xhs_funnel(timestamptz, timestamptz) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20261128_xhs_funnel') on conflict do nothing;
