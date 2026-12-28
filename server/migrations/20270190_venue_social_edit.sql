-- 20270190 俱乐部活动：后台直接改场次（草稿和上线）（方案 ClubSocial_数据与运营方案 §12.5 第 1 项）。可重复运行；纯新增一个函数。
-- 不另开一条写路：改动记成一条 admin 来源的修改、当场通过（admin_social_review），所以和队列同一套版本冲突、发布闸门、留痕、撤回。
-- 来源用 admin_social_source、状态用 admin_social_verify，这里都不许改。回退：不调用即可，留着无害。

create or replace function admin_social_session_set(p_no bigint, p_rev int, p jsonb, p_verified boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s venue_sessions; old jsonb; new jsonb; ch jsonb := '{}'::jsonb; k text; nid uuid; times jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' or p = '{}'::jsonb then perform nbq_err('invalid', 'changes'); end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('title', 'title_zh', 'kind', 'access', 'visitors', 'audience', 'level_band', 'utr_min', 'utr_max', 'level_text', 'format',
       'fee_member', 'fee_visitor', 'fee_note', 'first_free', 'trial_note', 'includes', 'bring', 'how_to_join', 'join_url',
       'organizer_name', 'organizer_url', 'note', 'times') then perform nbq_err('invalid', k); end if;
  end loop;
  select * into s from venue_sessions where no = p_no and status <> 'ended' for update;
  if not found then perform nbq_err('not_found'); end if;
  if s.rev is distinct from p_rev then perform nbq_err('venue_stale', s.rev::text); end if;
  if p ? 'times' and not social_times_ok(p->'times') then perform nbq_err('invalid', 'times'); end if;
  old := to_jsonb(s);
  begin new := to_jsonb(jsonb_populate_record(s, p - 'times'));   -- 先按列的类型归一（文字 9 与数值 9.00 算同一个值）
  exception when others then perform nbq_err('invalid', 'changes'); end;
  for k in select jsonb_object_keys(p - 'times') loop
    if new->k is distinct from old->k then ch := ch || jsonb_build_object(k, jsonb_build_object('old', old->k, 'new', new->k)); end if;
  end loop;
  if p ? 'times' then
    times := venue_session_times_json(s.id);
    if (select jsonb_agg(jsonb_strip_nulls(e) order by jsonb_strip_nulls(e)::text) from jsonb_array_elements(times) e)
       is distinct from (select jsonb_agg(jsonb_strip_nulls(e) order by jsonb_strip_nulls(e)::text) from jsonb_array_elements(p->'times') e) then
      ch := ch || jsonb_build_object('times', jsonb_build_object('old', times, 'new', p->'times'));
    end if;
  end if;
  if ch = '{}'::jsonb then perform nbq_err('invalid', 'nochange'); end if;
  insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
  values (s.venue_id, null, jsonb_build_object('v', 2), 'admin', 'session', s.id, 'update', ch, '{}'::jsonb, s.rev) returning id into nid;
  return admin_social_review(nid, 'apply', jsonb_build_object('verified', coalesce(p_verified, false)));
end $$;

revoke execute on function admin_social_session_set(bigint, int, jsonb, boolean) from public, anon, authenticated, nbq_viewer, nbq_user;
grant execute on function admin_social_session_set(bigint, int, jsonb, boolean) to nbq_admin;

insert into schema_migrations(version) values ('20270190_venue_social_edit') on conflict do nothing;
