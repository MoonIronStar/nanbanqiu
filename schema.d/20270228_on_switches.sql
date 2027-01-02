-- 20270228 前台功能远程开放（#1988，ADR 0017 修订 1）：app_switches 多认一类键 on_<功能名>，is_on = true 表示「对全体开放这个正式站默认关着的功能」。
--   · 键约束、admin_set_switch：放宽到 on_*（库只管键名格式；哪些能开由后台接口的登记名单 REMOTE_ON 管，现在只有 on_social）
--   · app_switches_get：on_* 和 off_* 一样只返回已开的（旧前端忽略未知键）
-- 不插行、不改数据 = 合并后仍是未开放。可重复运行。
-- 回退：delete from app_switches where key like 'on\_%'; 再重跑 20261125_off_switches.sql（有 on_* 行时旧约束加不上）。
alter table app_switches drop constraint if exists app_switches_key_check;
alter table app_switches add constraint app_switches_key_check check (key in ('register_paused','maintenance','sms_paused','photos_paused') or key ~ '^(off|on)_[a-z0-9_]{1,40}$');
create or replace function admin_set_switch(p_key text, p_on boolean, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare adm uuid;
begin
  if p_key is null or p_on is null or not (p_key in ('register_paused','maintenance','sms_paused','photos_paused') or p_key ~ '^(off|on)_[a-z0-9_]{1,40}$') then perform nbq_err('invalid', 'switch'); end if;
  adm := nbq_admin_act('switch.set', p_key, p_reason, jsonb_build_object('on', p_on));
  insert into app_switches(key, is_on, updated_at, updated_by) values (p_key, p_on, now(), adm)
    on conflict (key) do update set is_on = excluded.is_on, updated_at = now(), updated_by = adm;
end $$;
create or replace function app_switches_get() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, is_on), '{}') from app_switches where key !~ '^(off|on)_' or is_on $$;

insert into schema_migrations(version) values ('20270228_on_switches') on conflict do nothing;
