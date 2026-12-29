-- 公共球场补收 5 处漏掉的（所有者 12-29「放宽规则一起补」），全部进后台待审核、费用留空。
--   都是 12-21 只靠 OSM 导入、12-22 撤回的点（20270109）；当天人工抽查确认过是免费公共场（server/seed/courts/truth.json）。
--   Sheahans 另有区政府设施页证据（社区使用、无需预约）；其余 4 处没有区政府页面，审核时看卫星图。
-- 可重复运行：map_import 按来源编号认点，第二次跑 same=5；已审核 / 驳回的不动。位置 © OpenStreetMap contributors（ODbL）。
--   （只调 map_import，不直接改 map_places，免得迁移前按整库备份。）
-- 撤回：select map_import_undo((select id from map_import_runs where layer = 'court' and source = 'osm' and label = 'backfill 2026-12-29'));
select map_import('court', 'osm', 'backfill 2026-12-29', '[{"refs":["osm:way/402589212"],"name":"Sheahans Road Reserve Tennis Court","lat":-37.759601,"lng":145.093457,"tier":"B","why":["council_public","https://www.manningham.vic.gov.au/arts-venues-and-recreation/places-and-spaces/find-recreation-facility-or-leisure-centre","manual:2026-12-29"],"attrs":{"courts":1,"book":"walkin"}},{"refs":["osm:way/1312411021","osm:way/1312411022"],"name":"Barry J Powell Reserve Tennis Courts","lat":-37.954011,"lng":145.196091,"tier":"B","why":["manual:2026-12-21"],"attrs":{"courts":2}},{"refs":["osm:way/1559937414","osm:way/990215400"],"name":"Montgomery Reserve Tennis Courts","lat":-37.756384,"lng":144.931653,"tier":"B","why":["manual:2026-12-21"],"attrs":{"courts":2}},{"refs":["osm:way/51792740"],"name":"Greaves Road Reserve Tennis Court","lat":-38.058025,"lng":145.315078,"tier":"B","why":["manual:2026-12-21"],"attrs":{"courts":1}},{"refs":["osm:way/1024415996"],"name":"Middlefield Drive Reserve Tennis Court","lat":-37.802196,"lng":145.150478,"tier":"B","why":["manual:2026-12-21"],"attrs":{"courts":1}}]'::jsonb);

insert into schema_migrations(version) values ('20270214_courts_backfill_5') on conflict do nothing;
