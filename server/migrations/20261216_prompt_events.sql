-- 提示协调器统一埋点（T8 #1432，方案 docs/提示与弹层系统梳理_2026-12-11.md §13；可重复执行，内容与 schema.sql 同名行一致）。
-- 只加两个事件名到字典（active）；不改表结构、不改函数、不改旧事件（a2hs_open / a2hs_ask / a2hs_suppressed / push_enable 照旧并存）。
-- open = 本次页面载入的标识（载入时生成、不写存储；不用 session_id：它 30 分钟内跨刷新不变，和「一次打开」口径不同）。
-- 回滚：update event_definitions set status='deprecated' where event in ('prompt_shown','prompt_suppressed');（只往前，不删行）
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('prompt_shown','提示','已接协调器的提示弹出（提示协调器开着时；每次弹出一条）','id(acct_block/geo_auto/push_auto/a2hs_gate/intro_bar/notif_card/push_nudge/a2hs_applied/a2hs_wxbar), level(0-3), open','client','active',null),
 ('prompt_suppressed','提示','已接协调器的提示被挡下（提示协调器开着时；同一次页面载入同一提示只记一次，取第一个原因）','id(同上), reason(held/busy/sys_budget/ctx_budget/outranked/bad), open','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;
insert into schema_migrations(version) values ('20261216_prompt_events') on conflict do nothing;
