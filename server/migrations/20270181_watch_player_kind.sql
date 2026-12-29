-- 一起看澳网（澳网梳理 E4）：关注的球员有官方比赛 → 前一晚推一次。可重复运行。
--   本迁移只加通知种类 'watch_player'（同一事务里新枚举值不能用，55P04）；表、产生函数、过时判断在 20270182
alter type notif_kind add value if not exists 'watch_player';   -- 你关注的球员明天 / 今天有比赛（一人一天一条，几位球员合成一条；明细在 watch_player_notice）
insert into schema_migrations(version) values ('20270181_watch_player_kind') on conflict do nothing;
