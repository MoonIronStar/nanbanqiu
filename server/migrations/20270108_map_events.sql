-- 地图埋点（网球墙 / 公共网球场）事件字典（可重复执行，内容与 schema.sql 同名行一致）。
-- 只往字典加事件名（active）；不改表结构、不改函数、不改旧事件。
-- 回滚：update event_definitions set status='deprecated' where event in ('map_open', 'map_pin_open', 'map_place_start', 'map_place_submit', 'map_feel_submit', 'map_share');（只往前，不删行）
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('map_open','地图','打开地图页（网球墙 / 公共网球场；从不在地图页变成在）','layer(wall/court), via(share/notif/sideline/entry/other)','client','active',null),
 ('map_pin_open','地图','打开地图上一个点的详情','layer, place_no, via(link/card/notif)','client','active',null),
 ('map_place_start','地图','点了「标一个新点」并进入选位置','layer','client','active',null),
 ('map_place_submit','地图','提交标点的结果（不记位置和名字）','layer, ok, reason(失败时的服务器错误码), photo(成功时有没有图)','client','active',null),
 ('map_feel_submit','地图','给一个点写感受的结果（不记内容）','layer, ok, reason(失败时的服务器错误码), photo(成功时有没有图)','client','active',null),
 ('map_share','地图','分享地图或一个点','layer, kind(place/layer)','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props, category=excluded.category;
insert into schema_migrations(version) values ('20270108_map_events') on conflict do nothing;
