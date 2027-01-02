-- 20270226 Club Social 抓取补读：草稿还没有「这一版」的逐场证据，它的来源不等 6 天、下一次作业就读（迁移 20270225 的后续）。
--   为什么：20270225 上线前刚读过的来源要 6 天后才再读，整批上线的证据白等一周；以后后台改了草稿（版本变了）也一样。
--   只放宽到期条件：来源上次读到了事实（fetch_status = ok、facts 非空）、没在失败退避中（fail_count = 0），
--   且下面有「能比对、却没有当前版本证据」的草稿（和 svc_social_session_times 同一口径）。读过一次、证据写进库就不再补读，
--   所以每个页面最多多读一次；读不出事实、打不开、被拒的照旧走原来的退避，不会天天抓。其余（robots、不换 UA、停抓开关、名单）不变。
--   可重复运行；不改数据；权限沿用（create or replace 不动授权）。回退：重跑 20270192_venue_social_stop.sql 里的同名函数。
create or replace function svc_social_watch_due(p_limit int default 200) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'url', z.url, 'kind', z.kind, 'venue', z.name, 'hash', z.content_hash, 'had', z.facts <> '[]'::jsonb, 'retry', z.fail_count > 0) order by z.next_fetch_at nulls first, z.id), '[]'::jsonb)
    from (select x.id, x.url, x.kind, x.content_hash, x.facts, x.fail_count, x.next_fetch_at, v.name from venue_sources x join venues v on v.id = x.venue_id
           where not svc_social_watch_off() and social_watchable(x)
             and (x.next_fetch_at is null or x.next_fetch_at <= now()
                  or (x.fetch_status = 'ok' and x.fail_count = 0 and x.facts <> '[]'::jsonb
                      and exists (select 1 from venue_sessions s where s.source_id = x.id and s.status = 'draft' and social_session_when(s.id) is not null
                                    and not exists (select 1 from venue_session_reads r where r.session_id = s.id and r.source_id = x.id and r.rev = s.rev))))
           order by x.next_fetch_at nulls first, x.id limit least(greatest(coalesce(p_limit, 200), 1), 500)) z $$;

insert into schema_migrations(version) values ('20270226_social_watch_catchup') on conflict do nothing;
