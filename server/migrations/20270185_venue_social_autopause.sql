-- 20270185 俱乐部活动：去后一问连续两条「没开」→ 自动暂停待核（ClubSocial_数据与运营方案 §9「唯一建议的自动下架动作，只减不增」）
-- 规则：上线中的活动，自上次被人改过（核对 / 编辑 / 改状态都会更新 updated_at）以来、21 天内，登录满 24 小时的球友在「和写的一样吗」里的回答，
--   每人只取最新一条（「没去」不算），按时间最近的两位都答「没开」→ 改成暂停、下次核对日提到今天、审核队列里留一条机器提醒。
--   只把活动从前台撤下，不改任何内容；恢复 = 后台核对后改回上线（核对会更新 updated_at，旧回答不再算）。ADR 0036 管抓取，这里不涉及抓取。
-- 开关：off_social_autopause，迁移里先插成「开」= 不自动暂停（新功能默认关）；后台开关页关掉它才生效。
-- 每天由 server/social/check.mjs 调一次（metrics.yml social-check）。可重复运行；不改已有数据。
-- 回退：后台开关页把 off_social_autopause 拨回「开」即停；函数可 drop。

insert into app_switches(key, is_on) values ('off_social_autopause', true) on conflict (key) do nothing;

create or replace function svc_social_autopause(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; done bigint[] := '{}';
begin
  if exists (select 1 from app_switches where key = 'off_social_autopause' and is_on) then
    return jsonb_build_object('on', false, 'paused', '[]'::jsonb);
  end if;
  for r in
    with f as (
      select s.id, s.no, s.venue_id, e.props->>'ans' as ans, e.occurred_at,
             row_number() over (partition by s.id, e.user_id order by e.occurred_at desc) as rn
        from venue_sessions s
        join events e on e.event = 'social_feedback' and e.props->>'no' = s.no::text
        join users u on u.id = e.user_id
       where s.status = 'active'
         and e.occurred_at > s.updated_at and e.occurred_at > p_now - interval '21 days' and e.occurred_at <= p_now
         and e.props->>'ans' in ('same', 'time', 'price', 'closed')
         and u.created_at <= e.occurred_at - interval '24 hours'),
    k as (select id, no, venue_id, ans, row_number() over (partition by id order by occurred_at desc) as k from f where rn = 1)
    select id, no, venue_id from k where k <= 2 group by id, no, venue_id having count(*) = 2 and bool_and(ans = 'closed')
  loop
    update venue_sessions set status = 'paused', next_check_at = mel_today(), rev = rev + 1, updated_at = p_now
     where id = r.id and status = 'active';
    if not found then continue; end if;
    perform venue_social_sync(r.venue_id);
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (r.venue_id, null, jsonb_build_object('v', 2), 'machine', 'session', r.id, 'flag', '{}'::jsonb,
            jsonb_build_object('kind', 'feedback', 'note', '两位球友去过后都说「没开」，已自动暂停；核对后在活动状态里改回上线'));
    done := done || r.no;
  end loop;
  return jsonb_build_object('on', true, 'paused', to_jsonb(done));
end $$;
revoke execute on function svc_social_autopause(timestamptz) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_autopause(timestamptz) to nbq_service, nbq_collector;

insert into schema_migrations(version) values ('20270185_venue_social_autopause') on conflict do nothing;
