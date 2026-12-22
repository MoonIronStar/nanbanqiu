-- 提醒系统 v2 看板（方案 docs/design/提醒系统v2_方案.md §4；可重复执行，内容与 schema.sql 同名段落一致）。纯新增两个只读函数，只返回次数和人数，不返回任何人。
--   · reach_segments：区间内有过会话的登录用户停在哪一步（互斥，从上到下先中先得；内部账号不算）
--   · reach_funnel：提醒 v2 的提示（push / geo / install）出现 → 点主按钮 → 点「暂不」→ 真正完成，按人去重（数据 = 前台埋点 prompt_action，开关开着时才有）
--     完成：push = 现在有推送订阅；geo = user_prompt_state 记了 done；install = 出现过的人后来从桌面图标打开过（sessions.standalone）
create or replace function reach_segments(p_from timestamptz, p_to timestamptz)
returns table(segment text, people bigint) language sql stable security definer set search_path = public as $$
  with a as (select distinct user_id from sessions where user_id is not null and started_at >= p_from and started_at < p_to and not is_internal_user(user_id)),
  f as (select a.user_id,
      exists (select 1 from user_devices d where d.user_id = a.user_id and d.push_endpoint is not null) as push_on,
      exists (select 1 from events e where e.user_id = a.user_id and e.event = 'push_enable' and e.props->>'result' in ('ok', 'heal_ok', 'denied_but_granted')) as granted,
      exists (select 1 from sessions s where s.user_id = a.user_id and s.standalone) or exists (select 1 from users u where u.id = a.user_id and u.installed_at is not null) as installed,
      exists (select 1 from sessions s where s.user_id = a.user_id and s.env = 'wechat' and s.started_at >= p_from and s.started_at < p_to) as wechat
    from a),
  g as (select case when push_on then 1 when granted then 2 when installed then 3 when wechat then 4 else 5 end as k from f),
  b(k, label) as (values (1, '通知已开'), (2, '允许过通知，现在没有订阅'), (3, '已装到桌面，通知没开'), (4, '没装，用过微信里打开'), (5, '只在浏览器里用'))
  select b.label, count(g.k) from b left join g using (k) group by b.k, b.label order by b.k $$;
create or replace function reach_funnel(p_from timestamptz, p_to timestamptz)
returns table(prompt text, shown bigint, primary_tap bigint, dismissed bigint, done bigint) language sql stable security definer set search_path = public as $$
  with e as (select x.props->>'id' as id, x.props->>'action' as act, x.user_id, coalesce(x.user_id::text, x.anon_id) as who
               from events x where x.event = 'prompt_action' and x.occurred_at >= p_from and x.occurred_at < p_to
                and (x.user_id is null or not is_internal_user(x.user_id))),
  p as (select id, who, max(user_id::text) as uid, bool_or(act = 'shown') as s, bool_or(act = 'primary') as pr, bool_or(act = 'dismiss') as di from e group by 1, 2),
  d as (select p.*, case p.id
      when 'push' then exists (select 1 from user_devices u where u.user_id::text = p.uid and u.push_endpoint is not null)
      when 'geo' then exists (select 1 from user_prompt_state u where u.user_id::text = p.uid and u.prompt_id = 'geo' and u.done_at is not null)
      when 'install' then exists (select 1 from sessions q where q.standalone and (q.user_id::text = p.uid or q.anon_id = p.who)) else false end as ok from p),
  m(id, name, k) as (values ('install', '放到桌面', 1), ('push', '开启通知', 2), ('geo', '使用位置', 3))
  select m.name, count(*) filter (where d.s), count(*) filter (where d.pr), count(*) filter (where d.di), count(*) filter (where d.s and d.ok)
    from m left join d on d.id = m.id group by m.name, m.k order by m.k $$;
revoke execute on function reach_segments(timestamptz, timestamptz), reach_funnel(timestamptz, timestamptz) from public, anon, authenticated, nbq_user, nbq_service;
grant execute on function reach_segments(timestamptz, timestamptz), reach_funnel(timestamptz, timestamptz) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20270129_reach_stats') on conflict do nothing;
