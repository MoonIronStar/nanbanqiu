-- N1（提示系统梳理 §12）：分辨症状 A 是 H1 / H2 / H3 哪一个。只读，三条语句，Supabase SQL 编辑器分别运行（所有者执行，协作者无库权限）。
-- 12-15 起不用所有者手动跑：Actions → smoke → Run workflow（main），query 填本文件名、issue 填 1312，结果自动贴到 #1312（只读连接，结果公开）。
-- 口径：近 14 天；内部账号不算；只数人 / 会话，不取手机号等个人信息。
-- 读法：
--   Q1 的「source=pwa 但 standalone=0」占比高 → H1（detectEnv 太窄，N2 直接修）
--   Q2 的「同一人既有图标会话、又有浏览器会话」人数多 → H3（跨容器没同步；N2 #1324 只在服务器已确认时有用，根治要「问过了 / 已装」账号级，待所有者定）
--   Q3 看 a2hs_suppressed 的原因分布：confirmed / claimed 占多 = 策略在起作用；几乎没有 = 老开关没开
-- Q1 会话里 source=pwa 与 standalone 的组合
select coalesce(props->>'source','(空)') as source,
       coalesce(props->>'standalone','(空)') as standalone,
       count(*) as sessions, count(distinct coalesce(user_id::text, anon_id)) as people
  from events
 where event = 'session_start' and occurred_at > now() - interval '14 days'
   and (user_id is null or not is_internal_user(user_id))
 group by 1, 2 order by sessions desc;

-- Q2 同一个登录用户：既有图标会话、又有浏览器会话（= 同一人跨容器）的人数，及其浏览器会话里被推「放到桌面」的情况
with s as (
  select user_id, (props->>'standalone') in ('1','true') as sa, count(*) n
    from events
   where event = 'session_start' and user_id is not null and occurred_at > now() - interval '14 days'
     and not is_internal_user(user_id)
   group by 1, 2)
select count(*) filter (where both_) as 同一人两种容器, count(*) as 登录人数
  from (select user_id, bool_or(sa) and bool_or(not sa) as both_ from s group by 1) t;

-- Q3 被策略挡下的原因分布（只在开了 NBQ_A2HS_POLICY_ON 的设备上有）
select props->>'reason' as reason, props->>'entry' as entry, count(*) as n, count(distinct anon_id) as devices
  from events
 where event = 'a2hs_suppressed' and occurred_at > now() - interval '14 days'
 group by 1, 2 order by n desc;
