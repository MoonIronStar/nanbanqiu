-- 「留个时间」（Issue #1676）第 1 步：三个通知类型。单独成一个文件：枚举新值要先提交，下一个文件才能用。
-- 只增不改，可重复执行。撤销：枚举值删不掉也不用删，没有数据引用时它不起任何作用。
--   avail_hit = 你留的时间有现成的局 / 空出名额了 · avail_intro = 有人那个时间也能打 · avail_game = 两人都想打，球局建好了
alter type notif_kind add value if not exists 'avail_hit';
alter type notif_kind add value if not exists 'avail_intro';
alter type notif_kind add value if not exists 'avail_game';

insert into schema_migrations(version) values ('20270201_avail_kinds') on conflict do nothing;
