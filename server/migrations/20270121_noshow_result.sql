-- 爽约申诉结果通知本人（#195，迁移 20270121_noshow_result）：通知类型加 noshow_result，admin_noshow_appeal 处理成功后发一条。
--   纯新增类型 + 替换一个函数，不改表、不改数据，可重复运行。
alter type notif_kind add value if not exists 'noshow_result';

create or replace function admin_noshow_appeal(p_game uuid, p_user uuid, p_status text, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare adm uuid;
begin
  if p_status not in ('upheld','rejected') then perform nbq_err('invalid', 'status'); end if;
  if not exists (select 1 from noshow_appeals where game_id = p_game and user_id = p_user) then perform nbq_err('not_found'); end if;
  adm := nbq_admin_act('report.handle', 'noshow:' || p_game || ':' || p_user, p_note, jsonb_build_object('status', p_status));
  update noshow_appeals set status = p_status, decided_by = adm, decided_at = now(), admin_note = nullif(btrim(coalesce(p_note, '')), '')
   where game_id = p_game and user_id = p_user and status = 'pending';
  if not found then perform nbq_err('state_changed'); end if;
  perform nbq_notify(p_user, 'noshow_result', p_game, null);   -- 结果通知本人（#195）
end $$;

insert into schema_migrations(version) values ('20270121_noshow_result') on conflict do nothing;
