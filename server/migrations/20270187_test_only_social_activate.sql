-- 只给测试库跑的一次性数据脚本，永远不合并进 main（所有者 12-27：测试环境的 Club Social 草稿场次全部通过，方便看前台）。
-- 只放过能过发布闸门的草稿（知道怎么参加、有开始时间、有合格来源）；verified_at 在测试库里不代表真的核对过。
-- 回退：update venue_sessions set status = 'draft', verified_at = null, next_check_at = null where status = 'active'; 再对这些球场跑 venue_social_sync。
update venue_sessions s
   set status = 'active', verified_at = mel_today(), next_check_at = mel_today() + 75 + (s.no % 31)::int, rev = s.rev + 1, updated_at = now()
 where s.status = 'draft' and s.access <> 'unknown' and social_source_ok(s.source_id)
   and exists (select 1 from venue_session_times t where t.session_id = s.id and t.start_time is not null);

select venue_social_sync(x.venue_id) from (select distinct venue_id from venue_sessions where status = 'active') x;

insert into schema_migrations(version) values ('20270187_test_only_social_activate') on conflict do nothing;
