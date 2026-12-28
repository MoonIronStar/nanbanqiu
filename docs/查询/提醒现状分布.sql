-- 提醒现状分布（提醒系统 v2 方案 §4）：现在的用户停在哪一步。只读，不依赖任何迁移，正式库可直接跑（所有者执行）。
--   Supabase SQL 编辑器逐条运行；也可 Actions → smoke → Run workflow（main），query 填本文件名。
-- 口径：近 30 天有会话的人；内部账号不算；只数人，不取任何个人信息。
--   「已装」= 有过 standalone 会话或 users.installed_at；「通知开」= user_devices 里有推送订阅（系统权限只在手机上，服务器看不到，只能看订阅）。
--   关了使用数据的人不写事件 / 会话归属，这里数不到。

-- Q1 登录用户按人群（互斥，从上到下先中先得）
with active as (
  select distinct user_id from sessions
   where user_id is not null and started_at > now() - interval '30 days' and not is_internal_user(user_id)),
f as (
  select a.user_id,
    exists (select 1 from user_devices d where d.user_id = a.user_id and d.push_endpoint is not null) as push_on,
    exists (select 1 from sessions s where s.user_id = a.user_id and s.standalone)
      or exists (select 1 from users u where u.id = a.user_id and u.installed_at is not null) as installed,
    exists (select 1 from sessions s where s.user_id = a.user_id and s.env = 'wechat' and s.started_at > now() - interval '30 days') as wechat,
    exists (select 1 from events e where e.user_id = a.user_id and e.event = 'push_enable' and e.props->>'result' in ('ok', 'heal_ok', 'denied_but_granted')) as once_granted
    from active a)
select case
    when push_on then '1 通知已开'
    when once_granted then '2 允许过通知，现在没有订阅'
    when installed then '3 已装到桌面，通知没开'
    when wechat then '4 只在微信等浏览器里（用过微信）'
    else '5 仅网页浏览器' end as 人群,
  count(*) as 人数
  from f group by 1 order by 1;

-- Q2 匿名访客（没登录过）按打开环境：看有多少人停在「看一眼就走」
select coalesce(env, '(空)') as env, coalesce(standalone, false) as 桌面图标打开, count(distinct anon_id) as 设备数
  from sessions s
 where started_at > now() - interval '30 days'
   and not exists (select 1 from identity_links l where l.anon_id = s.anon_id)
 group by 1, 2 order by 设备数 desc;

-- Q3 各类提示相关事件近 30 天人数（点了什么、开成没有）
select event, coalesce(props->>'result', props->>'entry', props->>'id', '') as detail,
       count(*) as 次数, count(distinct coalesce(user_id::text, anon_id)) as 人数
  from events
 where event in ('a2hs_open', 'a2hs_ask', 'a2hs_suppressed', 'push_enable', 'prompt_shown', 'prompt_suppressed')
   and occurred_at > now() - interval '30 days'
   and (user_id is null or not is_internal_user(user_id))
 group by 1, 2 order by 1, 人数 desc;
