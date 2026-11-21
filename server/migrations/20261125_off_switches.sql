-- 前台新功能远程熄灭（#514 T6，ADR 0017；可重复执行，内容与 schema.sql 同名段落一致）。只加不改（ADR 0013）：
--   · app_switches 的 key 约束放宽：原四个固定开关，或 off_<功能名>（is_on = true 表示对全体关掉该功能，之后加功能不再需要迁移）
--   · admin_set_switch：认 off_* 并在没有该行时新建（默认关）
--   · app_switches_get：固定开关照旧全部返回；off_* 只返回已开的（旧前端忽略未知键）
alter table app_switches drop constraint if exists app_switches_key_check;
alter table app_switches add constraint app_switches_key_check check (key in ('register_paused','maintenance','sms_paused','photos_paused') or key ~ '^off_[a-z0-9_]{1,40}$');
create or replace function admin_set_switch(p_key text, p_on boolean, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare adm uuid;
begin
  if p_key is null or p_on is null or not (p_key in ('register_paused','maintenance','sms_paused','photos_paused') or p_key ~ '^off_[a-z0-9_]{1,40}$') then perform nbq_err('invalid', 'switch'); end if;
  adm := nbq_admin_act('switch.set', p_key, p_reason, jsonb_build_object('on', p_on));
  insert into app_switches(key, is_on, updated_at, updated_by) values (p_key, p_on, now(), adm)
    on conflict (key) do update set is_on = excluded.is_on, updated_at = now(), updated_by = adm;
end $$;
create or replace function app_switches_get() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, is_on), '{}') from app_switches where key !~ '^off_' or is_on $$;

insert into schema_migrations(version) values ('20261125_off_switches') on conflict do nothing;
