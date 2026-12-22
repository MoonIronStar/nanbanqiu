-- 「想打」撮合（Issue #1676，体验优化方案）第 1 步：只加一个通知类型。单独成一个文件：枚举新值要先提交，下一个文件才能用。
-- 只增不改，可重复执行。撤销：枚举值删不掉也不用删，没有数据引用时它不起任何作用。
alter type notif_kind add value if not exists 'want_match';

insert into schema_migrations(version) values ('20270120_want_kind') on conflict do nothing;
