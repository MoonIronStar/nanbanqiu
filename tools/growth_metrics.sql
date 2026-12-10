-- 我的网球手帐指标（#992 移交 PR-8，#1260 第 6 项）。只读，一条语句；Supabase SQL 编辑器整段运行，开放前跑一次存档，开放后第 1 / 3 / 7 天再跑。
-- 口径：
--   · 打完人次 = v_counted_games 里「结束于 7～35 天前」的人次（前台补记卡和赛后反馈都只开 7 天，更近的还没到期，不算）
--   · 记了 = 这场有本人保存过的记录。服务器带入、没动过的（auto，#1254）不算
--   · 赛后反馈完成 = game_feel.closed_at 非空（护栏：开放手帐后不能降，ADR 0025 D10）
--   · 第 2 周还在写 = 第一次动笔满 14 天的人里，第 8～14 天又动过笔的。动笔 = 笔记、体会、本人保存记录（改旧记录按最后一次保存算）
--   · 首次打开 = growth_opens（#1254，ADR 0025 D11）；只被系统带入、一条没动过的人算「没写过」
--   · 内部账号（internal_users）一律不算
with p as (
  select c.user_id, c.game_id from v_counted_games c join games g on g.id = c.game_id
   where g.starts_at + make_interval(mins => g.duration_min) between now() - interval '35 days' and now() - interval '7 days'
     and not is_internal_user(c.user_id)),
own as (
  select l.id, l.user_id, l.game_id, l.updated_at from growth_logs l
   where not l.auto and not is_internal_user(l.user_id)),
ev as (
  select user_id, updated_at as at from own
  union all select n.user_id, n.created_at from growth_notes n where not is_internal_user(n.user_id)
  union all select i.user_id, i.created_at from growth_insights i where not is_internal_user(i.user_id)),
first as (select user_id, min(at) as at from ev group by user_id),
m(ord, 指标, 分子, 分母) as (
  select 1, '打完人次里记了手帐', count(o.id), count(*) from p left join own o on o.user_id = p.user_id and o.game_id = p.game_id
  union all select 2, '打完人次里写了笔记', count(*) filter (where exists (select 1 from growth_notes n where n.log_id = o.id)), count(*)
    from p left join own o on o.user_id = p.user_id and o.game_id = p.game_id
  union all select 3, '打完人次里填完赛后反馈', count(f.closed_at), count(*) from p left join game_feel f on f.user_id = p.user_id and f.game_id = p.game_id
  union all select 4, '自己记过手帐的人（占打过球的人）', count(*) filter (where exists (select 1 from own o where o.user_id = x.user_id)), count(*) from (select distinct user_id from p) x
  union all select 5, '第 2 周还在写', count(*) filter (where exists (select 1 from ev e where e.user_id = f.user_id and e.at >= f.at + interval '7 days' and e.at < f.at + interval '14 days')), count(*)
    from first f where f.at <= now() - interval '14 days'
  union all select 6, '首次打开手帐的人里自己写过', count(*) filter (where exists (select 1 from own o where o.user_id = g.user_id)), count(*)
    from growth_opens g where not is_internal_user(g.user_id))
select 指标, 分子, 分母, round(100.0 * 分子 / nullif(分母, 0), 1) as 百分比, now() as 跑于 from m order by ord;
