-- 20270174 俱乐部活动：发布闸门挪到库里统一拦（原来只有 admin_social_verify「核对过，上线」一条路查，改来源 / 改时间 / 直接写表能绕过）
-- 规则与 20270171 同：怎么参加写清楚、有能回头查的来源、时间规则里写了几点开始。
-- 只在「变成上线」或「上线的活动改了来源 / 参加方式 / 时间规则」时查；已上线的改别的不受影响。直接插一条「上线」会被拦（此时还没有时间规则）：先建草稿。
-- venue_session_times_set 改成先插新的、再删旧的，这样普通触发器就能查（中间不会出现「一条时间都没有」）。
-- 可重复运行；不改任何已有数据。回退：drop trigger venue_sessions_gate on venue_sessions; drop trigger venue_session_times_gate on venue_session_times;

create or replace function social_gate_check(p_session uuid, p_source boolean, p_access boolean, p_times boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s venue_sessions;
begin
  select * into s from venue_sessions where id = p_session;
  if not found or s.status <> 'active' then return; end if;
  if (p_access and s.access = 'unknown') or (p_times and not exists (select 1 from venue_session_times t where t.session_id = s.id)) then perform nbq_err('invalid', 'access'); end if;
  if p_source and not social_source_ok(s.source_id) then perform nbq_err('invalid', 'source'); end if;
  if p_times and not exists (select 1 from venue_session_times t where t.session_id = s.id and t.start_time is not null) then perform nbq_err('invalid', 'start'); end if;
end $$;

create or replace function social_gate_session() returns trigger language plpgsql security definer set search_path = public as $$
declare up boolean := tg_op = 'INSERT';   -- 变成上线：三项全查
begin
  if not up then up := old.status is distinct from 'active'; end if;
  if up then perform social_gate_check(new.id, true, true, true);
  else perform social_gate_check(new.id, old.source_id is distinct from new.source_id, old.access is distinct from new.access, false); end if;
  return null;
end $$;

create or replace function social_gate_times() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform social_gate_check(old.session_id, false, false, true);
  return null;
end $$;

create or replace function venue_session_times_set(p_session uuid, t jsonb) returns void language plpgsql security definer set search_path = public as $$
declare e jsonb; stale uuid[] := array(select id from venue_session_times where session_id = p_session);
begin
  for e in select * from jsonb_array_elements(t) loop
    insert into venue_session_times(session_id, repeat, dow, month_week, on_date, start_time, end_time, valid_from, valid_to, note)
    values (p_session, e->>'repeat',
      case when jsonb_typeof(e->'dow') = 'array' then (select array_agg(y::smallint) from jsonb_array_elements_text(e->'dow') y) end,
      case when jsonb_typeof(e->'month_week') = 'array' then (select array_agg(y::smallint) from jsonb_array_elements_text(e->'month_week') y) end,
      nullif(e->>'on_date', '')::date, nullif(e->>'start', '')::time, nullif(e->>'end', '')::time,
      nullif(e->>'valid_from', '')::date, nullif(e->>'valid_to', '')::date, nullif(e->>'note', ''));
  end loop;
  delete from venue_session_times where id = any(stale);
end $$;

drop trigger if exists venue_sessions_gate on venue_sessions;
create trigger venue_sessions_gate after insert or update of status, source_id, access on venue_sessions
  for each row execute function social_gate_session();
drop trigger if exists venue_session_times_gate on venue_session_times;
create trigger venue_session_times_gate after update or delete on venue_session_times
  for each row execute function social_gate_times();

revoke execute on function social_gate_check(uuid, boolean, boolean, boolean), social_gate_session(), social_gate_times() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function social_gate_check(uuid, boolean, boolean, boolean), social_gate_session(), social_gate_times() to nbq_service;

insert into schema_migrations(version) values ('20270174_venue_social_gate_db') on conflict do nothing;
