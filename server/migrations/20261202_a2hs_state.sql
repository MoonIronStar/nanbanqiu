-- 添加到桌面：提示状态记在服务器（#307 第 2 步；可重复执行，内容与 schema.sql 同名段落一致）。纯新增，不改任何现有对象（ADR 0013）：
--   为什么：iOS 不给网页判断「桌面有没有图标」的接口，本机 localStorage 又会被 Safari 清掉（7 天不活跃）、换浏览器就没有；记在服务器，登录用户换设备 / 换浏览器 / 清缓存都不会被重复提示。
--   · user_a2hs_state：每个用户一行，只存计数和时间（无个人信息）。前台角色读不到表，只能走下面两个函数，只看 / 改自己
--   · api_me_a2hs()：读（随 /api/me 一起返回）。confirmed = 记过「已确认」或有从主屏幕图标打开过的会话（api_me_installed），只增不减；时间一律返回毫秒，和前台规则函数 nbqA2hsDecide 的入参一致
--   · api_me_a2hs_put(事件)：写。时间用服务器的 now()，不信客户端时钟；事件只有 shown / dismiss / claim / ask_yes / ask_no / confirm；每小时 30 次
create table if not exists user_a2hs_state (
  user_id           uuid primary key references users(id) on delete cascade,
  claimed_at        timestamptz,
  claim_ttl_days    int check (claim_ttl_days between 1 and 365),
  confirmed_at      timestamptz,
  dismiss_count     int not null default 0 check (dismiss_count between 0 and 99),
  last_dismissed_at timestamptz,
  passive_count     int not null default 0 check (passive_count between 0 and 99),
  last_passive_at   timestamptz,
  updated_at        timestamptz not null default now()
);
alter table user_a2hs_state enable row level security;
drop policy if exists svc_all on user_a2hs_state; create policy svc_all on user_a2hs_state to nbq_service using (true) with check (true);
revoke all on user_a2hs_state from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select on user_a2hs_state to nbq_service;
insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('a2hs_state_hour', 'a2hs_state', '1 hour', 30, false, 'rate_limited', '添加到桌面提示状态：每小时 30 次')
on conflict (rule) do nothing;

create or replace function api_me_a2hs() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'confirmed', (s.confirmed_at is not null) or api_me_installed(),
    'claimed_at', (extract(epoch from s.claimed_at) * 1000)::bigint, 'claim_ttl_days', s.claim_ttl_days,
    'dismiss_count', coalesce(s.dismiss_count, 0), 'last_dismissed_at', (extract(epoch from s.last_dismissed_at) * 1000)::bigint,
    'passive_count', coalesce(s.passive_count, 0), 'last_passive_at', (extract(epoch from s.last_passive_at) * 1000)::bigint))
  from (select nbq_me() as uid) u left join user_a2hs_state s on s.user_id = u.uid $$;

create or replace function api_me_a2hs_put(p_event text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  if p_event is null or p_event not in ('shown', 'dismiss', 'claim', 'ask_yes', 'ask_no', 'confirm') then perform nbq_err('invalid', 'event'); end if;
  perform nbq_rate(u::text, 'a2hs_state');
  insert into user_a2hs_state(user_id) values (u) on conflict (user_id) do nothing;
  update user_a2hs_state set
    passive_count     = case when p_event = 'shown' then least(passive_count + 1, 99) else passive_count end,
    last_passive_at   = case when p_event = 'shown' then now() else last_passive_at end,
    dismiss_count     = case when p_event = 'dismiss' then least(dismiss_count + 1, 99) else dismiss_count end,
    last_dismissed_at = case when p_event = 'dismiss' then now() else last_dismissed_at end,
    claimed_at        = case when p_event in ('claim', 'ask_yes') then now() when p_event = 'ask_no' then null else claimed_at end,
    claim_ttl_days    = case when p_event = 'claim' then 60 when p_event = 'ask_yes' then 180 when p_event = 'ask_no' then null else claim_ttl_days end,
    confirmed_at      = case when p_event = 'confirm' then coalesce(confirmed_at, now()) else confirmed_at end,   -- 只增不减：任何事件都不会清掉
    updated_at        = now()
  where user_id = u;
  return api_me_a2hs();
end $$;
revoke execute on function api_me_a2hs(), api_me_a2hs_put(text) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_me_a2hs(), api_me_a2hs_put(text) to nbq_user, nbq_service;

insert into schema_migrations(version) values ('20261202_a2hs_state') on conflict do nothing;
