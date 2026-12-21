-- 提示协调器看板第二版（T8 #1432 独立复核后改口径；可重复执行，内容与 schema.sql 同名段落一致）。只用 create or replace 换两个函数的算法，输出列不变，不改表、不动已有数据。
--   为什么另起一版：20261224_prompt_stats 已在测试库按第一版跑过并记为完成，原文件改了不会重跑；输出列不变才能 create or replace，不用 drop。
--   数据 = 前台埋点 prompt_shown / prompt_suppressed（#1539，提示协调器开着时才发）；「一次打开」= 同一台设备（anon_id）同一个 props.open（页面载入时生成）。
--   · prompt_opens：每次打开出了几个提示（0 / 1 / 2 / 3 个及以上，四行总在，没数据时全 0），验证 §1.4 第 2 条「一次打开最多一个自动提示」；按出过的不同提示个数（同一提示重复上报只算 1 个）；只有被挡、没出提示的打开算 0 个；未登记的提示编号、没带 open 的事件不计
--   · prompt_by_id：每个提示出现几次、被挡几次和被挡原因（9 行总在，没出现过的全 0；只认已登记的 9 个提示编号；按事件条数，没带 open 的也算）
--   · 只返回次数，不返回任何人；定义者身份运行，只读角色可调用
create or replace function prompt_opens(p_from timestamptz, p_to timestamptz)
returns table(prompts text, n bigint) language sql stable security definer set search_path = public as $$
  with o as (select e.anon_id, e.props->>'open' as op, count(distinct e.props->>'id') filter (where e.event = 'prompt_shown') as n
               from events e
              where e.event in ('prompt_shown', 'prompt_suppressed') and e.occurred_at >= p_from and e.occurred_at < p_to and coalesce(e.props->>'open', '') <> ''
                and e.props->>'id' in ('acct_block', 'geo_auto', 'push_auto', 'a2hs_gate', 'intro_bar', 'notif_card', 'push_nudge', 'a2hs_applied', 'a2hs_wxbar')
              group by 1, 2),
  b(k, label) as (values (0, '0 个'), (1, '1 个'), (2, '2 个'), (3, '3 个及以上'))
  select b.label, count(o.op) from b left join o on least(o.n, 3) = b.k group by b.k, b.label order by b.k $$;
create or replace function prompt_by_id(p_from timestamptz, p_to timestamptz)
returns table(prompt text, shown bigint, suppressed bigint, held bigint, busy bigint, sys_budget bigint, ctx_budget bigint, outranked bigint, other bigint)
language sql stable security definer set search_path = public as $$
  with m(id, name, k) as (values ('acct_block', '账号受限提示', 1), ('geo_auto', '定位询问', 2), ('push_auto', '推送询问', 3), ('a2hs_gate', '登录前放到桌面', 4),
         ('intro_bar', '首页引导条', 5), ('notif_card', '通知页顶部卡', 6), ('push_nudge', '申请 / 邀约后的提醒卡', 7), ('a2hs_applied', '申请后放到桌面', 8), ('a2hs_wxbar', '微信里换浏览器横条', 9)),
  e as (select x.event, x.props->>'id' as id, x.props->>'reason' as r from events x
         where x.event in ('prompt_shown', 'prompt_suppressed') and x.occurred_at >= p_from and x.occurred_at < p_to)
  select m.name, count(*) filter (where e.event = 'prompt_shown'), count(*) filter (where e.event = 'prompt_suppressed'),
         count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'held'), count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'busy'),
         count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'sys_budget'), count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'ctx_budget'),
         count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'outranked'),
         count(*) filter (where e.event = 'prompt_suppressed' and coalesce(e.r, '') not in ('held', 'busy', 'sys_budget', 'ctx_budget', 'outranked'))
    from m left join e on e.id = m.id group by m.name, m.k order by m.k $$;
revoke execute on function prompt_opens(timestamptz, timestamptz) from public, nbq_user, nbq_service;
revoke execute on function prompt_by_id(timestamptz, timestamptz) from public, nbq_user, nbq_service;
grant execute on function prompt_opens(timestamptz, timestamptz) to nbq_admin, nbq_viewer;
grant execute on function prompt_by_id(timestamptz, timestamptz) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20261225_prompt_stats_v2') on conflict do nothing;
