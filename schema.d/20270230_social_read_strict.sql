-- 20270230 Club Social：「程序读到一致」的标准补严（#1988）。原来只比星期和开始时间，页面写着停办 / 仅限会员 / 别的结束时间或价格也算吻合。
--   · svc_social_session_times 多给编号、结束时间（when 写成「每周三 19:00–21:00」）、会员价、外人价、外人能不能去，给 server/social/verify.mjs 比
--   · 证据记下「按第几版规则比的」（rule）；低于当前版本的不算数（旧标准写进库的 match 证据随之作废），来源按 20270226 的口径在下一次作业补读
--   · 结论多一种 conflict（时间对上但有矛盾，转人工）；原文放宽到 400 字，多个星期几的每天都带上
-- 可重复运行；不删数据、不动场次。ADR 0036 不变：机器只出证据，人点通过。
-- 先跑迁移、后合代码：中间若有旧抓取作业，写的是 rule = 1，不算数。回退：重跑 20270225、20270226（新列、放宽的约束留着无害）。
alter table venue_session_reads add column if not exists rule int not null default 1;
alter table venue_session_reads drop constraint if exists venue_session_reads_level_check;
alter table venue_session_reads add constraint venue_session_reads_level_check check (level in ('match', 'conflict', 'day', 'differs', 'none'));
alter table venue_session_reads drop constraint if exists venue_session_reads_line_check;
alter table venue_session_reads add constraint venue_session_reads_line_check check (char_length(line) <= 400);

-- 当前规则版本 = verify.mjs 的 RULE（pg/social_session_reads 核对两边相等）
create or replace function social_read_rule() returns int language sql immutable set search_path = public as $$ select 2 $$;

create or replace function social_session_when(p uuid) returns text language sql stable security definer set search_path = public as $$
  select string_agg('每周' || (select string_agg(substr('一二三四五六日', d, 1), '' order by d) from unnest(t.dow) d) || coalesce(' ' || to_char(t.start_time, 'HH24:MI') || coalesce('–' || to_char(t.end_time, 'HH24:MI'), ''), ''), '；' order by t.start_time nulls last)
    from venue_session_times t where t.session_id = p and t.repeat = 'weekly' and t.dow is not null $$;

create or replace function svc_social_session_times(p_sources uuid[]) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('session', s.id, 'source', s.source_id, 'rev', s.rev, 'no', s.no, 'when', social_session_when(s.id),
           'visitors', s.visitors, 'fee_member', s.fee_member, 'fee_visitor', s.fee_visitor) order by s.no), '[]'::jsonb)
    from venue_sessions s where s.source_id = any(p_sources) and s.status = 'draft' and social_session_when(s.id) is not null $$;

create or replace function svc_social_session_reads(p jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 500 then perform nbq_err('invalid', 'reads'); end if;
  insert into venue_session_reads(session_id, source_id, rev, level, line, rule, read_at)
  select s.id, s.source_id, s.rev, e->>'level', left(e->>'line', 400), coalesce((e->>'rule')::int, 1), now()
    from jsonb_array_elements(p) e
    join venue_sessions s on s.id = (e->>'session')::uuid and s.source_id = (e->>'source')::uuid and s.rev = (e->>'rev')::int   -- 只收本来源下、读时那一版的场次
   where e->>'level' in ('match', 'conflict', 'day', 'differs', 'none')
  on conflict (session_id) do update set source_id = excluded.source_id, rev = excluded.rev, level = excluded.level, line = excluded.line, rule = excluded.rule, read_at = excluded.read_at;
  get diagnostics n = row_count;
  return n;
end $$;

-- 证据成立：草稿、来源仍是被读的那一页、版本没变、按当前规则比的、14 天内读到且吻合
create or replace function social_read_ok(s venue_sessions) returns boolean language sql stable security definer set search_path = public as $$
  select s.status = 'draft' and exists (select 1 from venue_session_reads r where r.session_id = s.id and r.source_id = s.source_id
    and r.rev = s.rev and r.level = 'match' and r.rule >= social_read_rule() and r.read_at >= now() - interval '14 days') $$;

-- 补读口径同 20270226，只多一条：旧规则的证据等于没有
create or replace function svc_social_watch_due(p_limit int default 200) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'url', z.url, 'kind', z.kind, 'venue', z.name, 'hash', z.content_hash, 'had', z.facts <> '[]'::jsonb, 'retry', z.fail_count > 0) order by z.next_fetch_at nulls first, z.id), '[]'::jsonb)
    from (select x.id, x.url, x.kind, x.content_hash, x.facts, x.fail_count, x.next_fetch_at, v.name from venue_sources x join venues v on v.id = x.venue_id
           where not svc_social_watch_off() and social_watchable(x)
             and (x.next_fetch_at is null or x.next_fetch_at <= now()
                  or (x.fetch_status = 'ok' and x.fail_count = 0 and x.facts <> '[]'::jsonb
                      and exists (select 1 from venue_sessions s where s.source_id = x.id and s.status = 'draft' and social_session_when(s.id) is not null
                                    and not exists (select 1 from venue_session_reads r where r.session_id = s.id and r.source_id = x.id and r.rev = s.rev and r.rule >= social_read_rule()))))
           order by x.next_fetch_at nulls first, x.id limit least(greatest(coalesce(p_limit, 200), 1), 500)) z $$;

revoke execute on function social_read_rule() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
grant execute on function social_read_rule() to nbq_service;

insert into schema_migrations(version) values ('20270230_social_read_strict') on conflict do nothing;
