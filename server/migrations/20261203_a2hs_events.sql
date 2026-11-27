-- 添加到桌面事件（#808 PR D，可重复执行；内容与 schema.sql 同名段落一致）。只加两个事件名 + 漏斗多两行旁支（第 5、6 步）；不改表结构、不改函数签名、不改旧事件。
create or replace function pwa_install_funnel(p_from timestamptz, p_to timestamptz)
returns table(step int, name text, people bigint) language sql stable security definer set search_path = public as $$
  with s1 as (select distinct user_id from sessions where device='mobile' and not coalesce(standalone,false) and user_id is not null
               and started_at >= p_from and started_at < p_to),
  s2 as (select * from s1 where user_id in (select user_id from events where event='a2hs_open' and occurred_at >= p_from and occurred_at < p_to)),
  s3 as (select * from s2 where user_id in (select user_id from sessions where standalone and user_id is not null)
                            or user_id in (select id from users where installed_at is not null)),
  s4 as (select * from s3 where user_id in (select user_id from sessions where standalone and started_at > now() - interval '7 days'))
  select 1, '在手机浏览器里用过', (select count(*) from s1) union all select 2, '打开过添加引导', (select count(*) from s2)
  union all select 3, '已添加到主屏幕', (select count(*) from s3) union all select 4, '最近 7 天还从主屏幕打开', (select count(*) from s4)
  -- 旁支（不是漏斗里的下一步，可能比第 4 步多）：被新提示策略挡下的人 / 被问过「桌面上已经有了吗」的人（#808 PR D）
  union all select 5, '（旁支）提示被策略挡下', (select count(distinct user_id) from events where event='a2hs_suppressed' and user_id is not null and occurred_at >= p_from and occurred_at < p_to)
  union all select 6, '（旁支）被问「桌面上已经有了吗」', (select count(distinct user_id) from events where event='a2hs_ask' and user_id is not null and occurred_at >= p_from and occurred_at < p_to)
$$;
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('a2hs_suppressed','安装','添加到桌面提示被策略挡下（只在开了 NBQ_A2HS_POLICY_ON 的设备上记；每页面会话每入口 + 原因一次）','entry(gate/card/notif/applied/invite/wx/wxbar), reason(confirmed/claimed/backoff/session_budget/budget/lifetime_cap/gate_seen/no_install_event/ask_claimed/ask_expired)','client','active',null),
 ('a2hs_ask','安装','弹出「桌面上已经有南伴球了吗？」自述屏（每页面会话每入口一次）','entry','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;
-- 旧事件补登 props：a2hs_open/go/back 的 via(gate/other)、login_open 的 gate(skip)（#829 第 1 项，并进 PR D）
update event_definitions set props='env, via(gate/other)' where event='a2hs_open';
update event_definitions set props='via(gate/other)' where event in ('a2hs_go','a2hs_back');
update event_definitions set props='trigger(apply/create/invite/chat/manual/sideline/...), gate(skip)' where event='login_open';
insert into schema_migrations(version) values ('20261203_a2hs_events') on conflict do nothing;
