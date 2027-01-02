-- 「留个时间」统计按主动邀请的入口分行（方案_留下时间_出现逻辑_v1 §11、§14 I5）
--   原来「提示条出现 / 点开 / 关掉」把主动邀请（逛了一圈、没约上之后、打完一场）也算进去了：改成只算原来的提示条（事件里不带 trig），
--   主动邀请按 trig 各起三行：出现、点亮（÷ 出现）、关掉（÷ 出现）；被规则挡住的（act = skip）不算。只改统计函数，不动表、不动事件。
--   可重复运行。撤销：重跑 20270213_avail_pair.sql 里的 avail_stats。

create or replace function avail_stats(p_from timestamptz, p_to timestamptz)
returns table(step text, n bigint, rate numeric) language sql stable security definer set search_path = public as $$
  with e as (select x.event, x.props, x.anon_id from events x where x.event in ('avail_nudge', 'avail_open', 'avail_save', 'avail_found') and x.occurred_at >= p_from and x.occurred_at < p_to),
  c as (select count(*) filter (where event = 'avail_nudge' and props->>'trig' is null and props->>'act' = 'shown') shown,
               count(*) filter (where event = 'avail_nudge' and props->>'trig' is null and props->>'act' = 'tap') tap,
               count(*) filter (where event = 'avail_nudge' and props->>'trig' is null and props->>'act' = 'dismiss') off,
               count(distinct anon_id) filter (where event = 'avail_open') openers,
               count(distinct anon_id) filter (where event = 'avail_save' and coalesce(props->>'n', '0') <> '0') savers,
               count(*) filter (where event = 'avail_found' and props->>'act' = 'shown') found_shown,
               count(*) filter (where event = 'avail_found' and props->>'act' = 'view') found_view from e),
  -- 主动邀请（方案 §3、§11）：每个入口出现几次、点亮几次、关掉几次；被规则挡住的（act = skip）不算
  v as (select count(*) filter (where props->>'trig' = 'browse' and props->>'act' = 'shown') b_shown,
               count(*) filter (where props->>'trig' = 'browse' and props->>'act' = 'lit') b_lit,
               count(*) filter (where props->>'trig' = 'browse' and props->>'act' = 'dismiss') b_off,
               count(*) filter (where props->>'trig' = 'browse' and props->>'act' = 'shown' and props->>'peer' = '1') b_peer,
               count(*) filter (where props->>'trig' = 'miss' and props->>'act' = 'shown') m_shown,
               count(*) filter (where props->>'trig' = 'miss' and props->>'act' = 'lit') m_lit,
               count(*) filter (where props->>'trig' = 'miss' and props->>'act' = 'dismiss') m_off,
               count(*) filter (where props->>'trig' = 'after' and props->>'act' = 'shown') a_shown,
               count(*) filter (where props->>'trig' = 'after' and props->>'act' = 'lit') a_lit,
               count(*) filter (where props->>'trig' = 'after' and props->>'act' = 'dismiss') a_off from e where event = 'avail_nudge'),
  r as (select * from avail_intros where created_at >= p_from and created_at < p_to),
  i as (select count(*) intros,
               (select count(distinct x.id) from r cross join lateral (values (r.user_a), (r.user_b)) x(id)) introduced,
               count(*) filter (where a_answer is not null or b_answer is not null or ended_why = 'no') replied,
               count(*) filter (where game_id is not null) made,
               count(*) filter (where ended_why = 'no') declined,
               count(*) filter (where game_id is null and a_answer is null and b_answer is null and ended_at is null and starts_at - interval '2 hours' <= now()) silent from r),
  g as (select count(*) filter (where gm.status <> 'cancelled' and gm.starts_at <= now()) played,
               count(*) filter (where gm.status = 'cancelled') cancelled,
               count(*) filter (where gm.status = 'cancelled' or gm.starts_at <= now()) due
          from r join games gm on gm.id = r.game_id),
  p as (select (select count(distinct user_id) from avail_slots where day >= city_today(city)) holding,
               (select count(*) from users u where u.avail_quiet and u.status <> 'deleted') quiet)
  select s.step, s.n, case when s.base > 0 then round(s.n::numeric / s.base, 3) end
    from c, v, i, g, p, lateral (values
      (1, '提示条出现', c.shown, null::bigint), (2, '提示条点开', c.tap, c.shown), (3, '提示条关掉', c.off, c.shown),
      (3.01, '逛了一圈：邀请出现', v.b_shown, null), (3.02, '逛了一圈：其中有人同一天有空', v.b_peer, v.b_shown),
      (3.03, '逛了一圈：点亮了', v.b_lit, v.b_shown), (3.04, '逛了一圈：关掉', v.b_off, v.b_shown),
      (3.05, '没约上之后：邀请出现', v.m_shown, null), (3.06, '没约上之后：点亮了', v.m_lit, v.m_shown), (3.07, '没约上之后：关掉', v.m_off, v.m_shown),
      (3.08, '打完一场：邀请出现', v.a_shown, null), (3.09, '打完一场：点亮了', v.a_lit, v.a_shown), (3.10, '打完一场：关掉', v.a_off, v.a_shown),
      (4, '打开选时间的人', c.openers, null), (5, '保存了时间的人', c.savers, c.openers),
      (6, '现在还留着时间的人', p.holding, null),
      (7, '现成局弹层出现', c.found_shown, null), (8, '现成局点了看看', c.found_view, c.found_shown),
      (9, '发出引荐', i.intros, null), (10, '收到引荐的人', i.introduced, c.savers),
      (11, '有人回应的引荐', i.replied, i.intros), (12, '有人点了这次算了', i.declined, i.intros), (13, '没人回应就过期', i.silent, i.intros),
      (14, '两人都想打', i.made, i.intros),
      (15, '约好的局打成', g.played, g.due), (16, '约好的局取消', g.cancelled, g.due),
      (17, '现在关着推荐提醒的人', p.quiet, null),
      (18, '现在不进匹配池的人', (select count(*) from users u where u.status <> 'deleted' and nbq_avail_held(u.id)), null),
      (19, '开着只和女生匹配的人', (select count(*) from users u where u.avail_women_only and u.status <> 'deleted'), null)) s(k, step, n, base)
   order by s.k $$;

revoke execute on function avail_stats(timestamptz, timestamptz) from public, nbq_user;
grant execute on function avail_stats(timestamptz, timestamptz) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20270302_avail_stats_trig') on conflict do nothing;
