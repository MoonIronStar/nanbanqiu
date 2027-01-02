-- 本周球局单（#2125 ②）：每天发局上限 5 → 10。单独一个迁移：和建触发器同批会要求整库备份，超过正式库体积上限。
--   可重复运行；改回：update rate_rules set max_hits = 5 where rule = 'game_day';
update rate_rules set max_hits = 10, note = '发局：每天 10 个（墨尔本自然日，0 点清零）' where rule = 'game_day' and max_hits = 5;

insert into schema_migrations(version) values ('20270222_board_day_limit') on conflict do nothing;
