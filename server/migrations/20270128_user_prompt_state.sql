-- 提醒系统 v2：账号级提示状态（方案 docs/design/提醒系统v2_方案.md §3；可重复执行，内容与 schema.sql 同名段落一致）。纯新增（ADR 0013）：
--   为什么：通知 / 定位「问过几次」只存本机，桌面图标首次打开是空存储、换设备也没有，会重复问；记在服务器才能按账号控制次数。
--   · user_prompt_state：每人每个提示一行，只有次数和时间（不含位置等任何内容）。前台角色读不到表，只能走下面两个函数，只看 / 改自己
--   · api_me_prompts()：读（随 /api/me 返回），时间一律毫秒；api_me_prompt_put(提示, 事件)：提示只有 push / geo，事件只有 shown / dismiss / done；时间用服务器 now()；每小时 60 次
--   · 注销匿名化时删除（触发器，不重定义匿名化任务）；user_a2hs_state 原样保留、不搬数据；数据导出由 20270211_reach_export_merge 带上它
create table if not exists user_prompt_state (
  user_id           uuid not null references users(id) on delete cascade,
  prompt_id         text not null check (prompt_id in ('push', 'geo')),
  shown_count       int not null default 0 check (shown_count between 0 and 99),
  dismiss_count     int not null default 0 check (dismiss_count between 0 and 99),
  last_shown_at     timestamptz,
  last_dismissed_at timestamptz,
  done_at           timestamptz,
  updated_at        timestamptz not null default now(),
  primary key (user_id, prompt_id)
);
alter table user_prompt_state enable row level security;
drop policy if exists svc_all on user_prompt_state; create policy svc_all on user_prompt_state to nbq_service using (true) with check (true);
revoke all on user_prompt_state from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select on user_prompt_state to nbq_service;
insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('prompt_state_hour', 'prompt_state', '1 hour', 60, false, 'rate_limited', '提示状态（通知 / 定位软提示）：每小时 60 次')
on conflict (rule) do nothing;

create or replace function api_me_prompts() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(s.prompt_id, jsonb_strip_nulls(jsonb_build_object(
    'shown_count', s.shown_count, 'dismiss_count', s.dismiss_count,
    'last_shown_at', (extract(epoch from s.last_shown_at) * 1000)::bigint,
    'last_dismissed_at', (extract(epoch from s.last_dismissed_at) * 1000)::bigint,
    'done_at', (extract(epoch from s.done_at) * 1000)::bigint))), '{}'::jsonb)
  from user_prompt_state s where s.user_id = nbq_me() $$;

create or replace function api_me_prompt_put(p_prompt text, p_event text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  if p_prompt is null or p_prompt not in ('push', 'geo') then perform nbq_err('invalid', 'prompt'); end if;
  if p_event is null or p_event not in ('shown', 'dismiss', 'done') then perform nbq_err('invalid', 'event'); end if;
  perform nbq_rate(u::text, 'prompt_state');
  insert into user_prompt_state(user_id, prompt_id) values (u, p_prompt) on conflict (user_id, prompt_id) do nothing;
  update user_prompt_state set
    shown_count       = case when p_event = 'shown' then least(shown_count + 1, 99) else shown_count end,
    last_shown_at     = case when p_event = 'shown' then now() else last_shown_at end,
    dismiss_count     = case when p_event = 'dismiss' then least(dismiss_count + 1, 99) else dismiss_count end,
    last_dismissed_at = case when p_event = 'dismiss' then now() else last_dismissed_at end,
    done_at           = case when p_event = 'done' then coalesce(done_at, now()) else done_at end,
    updated_at        = now()
  where user_id = u and prompt_id = p_prompt;
  return api_me_prompts();
end $$;
revoke execute on function api_me_prompts(), api_me_prompt_put(text, text) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_me_prompts(), api_me_prompt_put(text, text) to nbq_user, nbq_service;

create or replace function nbq_prompt_state_wipe() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from user_prompt_state where user_id = new.id; return new; end $$;
revoke execute on function nbq_prompt_state_wipe() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
drop trigger if exists trg_prompt_state_wipe on users;
create trigger trg_prompt_state_wipe after update of anonymized_at on users for each row when (new.anonymized_at is not null) execute function nbq_prompt_state_wipe();

-- 数据导出（api_export_me）的新增键统一放在 20270211_reach_export_merge：正式库晚于 20270203 执行，这里再定义会盖回旧版
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('prompt_action','提示','提醒 v2 的提示出现、点了主按钮、点了「暂不」（开关开着时；关了使用数据的人不记）','id(push/geo/install), action(shown/primary/dismiss), open','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;

insert into schema_migrations(version) values ('20270128_user_prompt_state') on conflict do nothing;
