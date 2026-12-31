-- 20270225 Club Social：程序读原页的逐场比对证据 + 后台整批通过（所有者 12-31「可以」：读到且和草稿一致的整批上线；台账 D:no-letters-read-ta）。
--   ADR 0036 不变：机器只出证据，人点通过。admin_social_verify_read（20270218）原来只记一句声明、不核对程序读到了什么；整批通过改为服务端逐条核证据。
--   · venue_session_reads：每个场次最近一次程序读它的来源页的比对结果（吻合 / 只对上星期 / 时间不同 / 没提）、读到的那一行、读取时间
--   · svc_social_session_times(ids)：抓取作业取「这些来源下草稿场次的时间」，格式同核对清单（每周三 19:00；多段用「；」）
--   · svc_social_session_reads(jsonb)：抓取作业上报比对结果（只收本来源下的场次；不改场次本身）
--   · admin_social_read_matches()：列 14 天内程序读到且吻合的草稿；admin_social_verify_batch(nos)：逐条再核证据，过了才走 admin_social_verify_read
-- 可重复运行；纯新增。回退：新函数、新表留着无害（前台不读）。
create table if not exists venue_session_reads (
  session_id uuid primary key references venue_sessions(id) on delete cascade,
  source_id  uuid not null references venue_sources(id) on delete cascade,
  rev        int not null,                                   -- 读的时候场次的版本；场次改过（时间、来源等）证据就作废
  level      text not null check (level in ('match', 'day', 'differs', 'none')),
  line       text check (char_length(line) <= 200),
  read_at    timestamptz not null default now()
);
alter table venue_session_reads enable row level security;
drop policy if exists svc_all on venue_session_reads;
create policy svc_all on venue_session_reads to nbq_service using (true) with check (true);
revoke all on venue_session_reads from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant select, insert, update on venue_session_reads to nbq_service;

create or replace function social_session_when(p uuid) returns text language sql stable security definer set search_path = public as $$
  select string_agg('每周' || (select string_agg(substr('一二三四五六日', d, 1), '' order by d) from unnest(t.dow) d) || coalesce(' ' || to_char(t.start_time, 'HH24:MI'), ''), '；' order by t.start_time nulls last)
    from venue_session_times t where t.session_id = p and t.repeat = 'weekly' and t.dow is not null $$;

create or replace function svc_social_session_times(p_sources uuid[]) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('session', s.id, 'source', s.source_id, 'rev', s.rev, 'when', social_session_when(s.id)) order by s.no), '[]'::jsonb)
    from venue_sessions s where s.source_id = any(p_sources) and s.status = 'draft' and social_session_when(s.id) is not null $$;

create or replace function svc_social_session_reads(p jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 500 then perform nbq_err('invalid', 'reads'); end if;
  insert into venue_session_reads(session_id, source_id, rev, level, line, read_at)
  select s.id, s.source_id, s.rev, e->>'level', left(e->>'line', 200), now()
    from jsonb_array_elements(p) e
    join venue_sessions s on s.id = (e->>'session')::uuid and s.source_id = (e->>'source')::uuid and s.rev = (e->>'rev')::int   -- 只收本来源下、读时那一版的场次
   where e->>'level' in ('match', 'day', 'differs', 'none')
  on conflict (session_id) do update set source_id = excluded.source_id, rev = excluded.rev, level = excluded.level, line = excluded.line, read_at = excluded.read_at;
  get diagnostics n = row_count;
  return n;
end $$;

-- 证据成立：草稿、来源仍是被读的那一页、版本没变（改过就要重读）、14 天内读到且吻合
create or replace function social_read_ok(s venue_sessions) returns boolean language sql stable security definer set search_path = public as $$
  select s.status = 'draft' and exists (select 1 from venue_session_reads r where r.session_id = s.id and r.source_id = s.source_id
    and r.rev = s.rev and r.level = 'match' and r.read_at >= now() - interval '14 days') $$;

create or replace function admin_social_read_matches() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('no', s.no, 'rev', s.rev, 'title', s.title, 'venue', v.name, 'when', social_session_when(s.id),
           'url', x.url, 'line', r.line, 'read_at', r.read_at) order by v.name, s.no)
      from venue_sessions s join venues v on v.id = s.venue_id join venue_sources x on x.id = s.source_id join venue_session_reads r on r.session_id = s.id
     where social_read_ok(s)), '[]'::jsonb);
end $$;

create or replace function admin_social_verify_batch(p_nos bigint[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare s venue_sessions; ok bigint[] := '{}'; skip bigint[] := '{}';
begin
  if nbq_admin_id() is null then perform nbq_err('admin_session_expired'); end if;
  if p_nos is null or cardinality(p_nos) = 0 or cardinality(p_nos) > 100 then perform nbq_err('invalid', 'nos'); end if;
  for s in select * from venue_sessions where no = any(p_nos) order by no loop
    if social_read_ok(s) then
      begin
        perform admin_social_verify_read(s.no, 'active', null, s.rev, false);
        ok := ok || s.no;
      exception when others then skip := skip || s.no;   -- 闸门 / 版本不过：这一条不上线，别的照常
      end;
    else skip := skip || s.no; end if;
  end loop;
  return jsonb_build_object('applied', to_jsonb(ok), 'skipped', to_jsonb(skip));
end $$;

revoke execute on function social_session_when(uuid), social_read_ok(venue_sessions), svc_social_session_times(uuid[]), svc_social_session_reads(jsonb),
  admin_social_read_matches(), admin_social_verify_batch(bigint[]) from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function svc_social_session_times(uuid[]), svc_social_session_reads(jsonb) to nbq_service, nbq_collector;
grant execute on function admin_social_read_matches() to nbq_admin, nbq_viewer;
grant execute on function admin_social_verify_batch(bigint[]) to nbq_admin;

insert into schema_migrations(version) values ('20270225_social_session_reads') on conflict do nothing;
