-- 20270302 Club Social：已上线的场次也逐场和原页比对，对不上的往待审队列放一条提醒（#1988）。原来只比草稿，上线以后原页改了时间、停办，只有整页指纹变了才提醒，说不出是哪一场。
--   · svc_social_session_times 连已上线（active）的一起给，并带 status（抓取作业分开计数）
--   · svc_social_session_reads 多收两个可选键：why（哪里矛盾）、run（抓取批次，后台能整批驳回）；已上线且 conflict / differs 的放提醒
--   · 同一场只留一条待审的比对提醒（再读到就更新那条）；我们的值和页面原文都没变、人已经处理过（通过 / 驳回 / 重复）的不再提
-- ADR 0036 不变：只放提醒，不改场次的状态、字段、版本和核对日。「整批上线」只认草稿（social_read_ok），不受影响。
-- 可重复运行；不改已有数据；权限沿用（create or replace 不动授权）。回退：重跑 20270230 里的同名函数，已放的提醒可按批次驳回。
create or replace function svc_social_session_times(p_sources uuid[]) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('session', s.id, 'source', s.source_id, 'rev', s.rev, 'no', s.no, 'status', s.status, 'when', social_session_when(s.id),
           'visitors', s.visitors, 'fee_member', s.fee_member, 'fee_visitor', s.fee_visitor) order by s.no), '[]'::jsonb)
    from venue_sessions s where s.source_id = any(p_sources) and s.status in ('draft', 'active') and social_session_when(s.id) is not null $$;

create or replace function svc_social_session_reads(p jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int; c record; ev jsonb;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 500 then perform nbq_err('invalid', 'reads'); end if;
  if exists (select 1 from jsonb_array_elements(p) e where e->>'run' is not null and e->>'run' !~ '^[0-9A-Za-z:._-]{1,40}$') then perform nbq_err('invalid', 'run'); end if;
  insert into venue_session_reads(session_id, source_id, rev, level, line, rule, read_at)
  select s.id, s.source_id, s.rev, e->>'level', left(e->>'line', 400), coalesce((e->>'rule')::int, 1), now()
    from jsonb_array_elements(p) e
    join venue_sessions s on s.id = (e->>'session')::uuid and s.source_id = (e->>'source')::uuid and s.rev = (e->>'rev')::int   -- 只收本来源下、读时那一版的场次
   where e->>'level' in ('match', 'conflict', 'day', 'differs', 'none')
  on conflict (session_id) do update set source_id = excluded.source_id, rev = excluded.rev, level = excluded.level, line = excluded.line, rule = excluded.rule, read_at = excluded.read_at;
  get diagnostics n = row_count;
  for c in select s.id, s.venue_id, s.rev, x.kind, x.url, e->>'level' as level, e->>'run' as run,
                  '和原页对不上（' || coalesce(nullif(left(e->>'why', 20), ''), case e->>'level' when 'differs' then '时间不同' else '有矛盾' end) || '）。我们写的：' || social_session_when(s.id)
                    || '，会员 ' || coalesce(trim_scale(s.fee_member)::text, '没写') || ' / 外人 ' || coalesce(trim_scale(s.fee_visitor)::text, '没写') || '；页面：' || left(coalesce(e->>'line', ''), 200) as note
             from jsonb_array_elements(p) e
             join venue_sessions s on s.id = (e->>'session')::uuid and s.source_id = (e->>'source')::uuid and s.rev = (e->>'rev')::int
             join venue_sources x on x.id = s.source_id
            where s.status = 'active' and e->>'level' in ('conflict', 'differs') and coalesce((e->>'rule')::int, 1) >= social_read_rule() and social_session_when(s.id) is not null
  loop
    continue when exists (select 1 from venue_suggestions g where g.target = 'session' and g.target_id = c.id and g.origin = 'machine' and g.status <> 'pending' and g.evidence->>'note' = c.note);
    ev := jsonb_strip_nulls(jsonb_build_object('kind', c.kind, 'url', c.url, 'note', c.note, 'read', c.level, 'run', c.run));
    update venue_suggestions set evidence = ev, base_rev = c.rev
     where target = 'session' and target_id = c.id and origin = 'machine' and op = 'flag' and status = 'pending' and evidence ? 'read';   -- read = 比对提醒；球友说没开的那种不动
    if not found then
      insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
      values (c.venue_id, null, jsonb_build_object('v', 2), 'machine', 'session', c.id, 'flag', '{}'::jsonb, ev, c.rev);
    end if;
  end loop;
  return n;
end $$;

insert into schema_migrations(version) values ('20270302_social_live_reads') on conflict do nothing;
