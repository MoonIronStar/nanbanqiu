-- 爽约申诉的补充说明（盘查 打完球之后 P1-5）：接口一直收 note，但函数只校验长度、没有存。加一列并存下来，后台申诉列表可看。
--   只加列、整体替换一个函数（权限沿用）；可重复执行。回退：列留着无害，函数换回上一版即可。
alter table noshow_appeals add column if not exists note text check (char_length(note) <= 200);
create or replace function api_noshow_appeal(p_game uuid, p_reason text, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  if not exists (select 1 from v_confirmed_noshow where game_id = p_game and user_id = u) then perform nbq_err('forbidden'); end if;
  if p_reason not in ('came','told','other') then perform nbq_err('invalid', 'reason'); end if;
  if char_length(coalesce(p_note, '')) > 200 then perform nbq_err('invalid', 'note'); end if;
  insert into noshow_appeals(game_id, user_id, reason, note) values (p_game, u, p_reason, nullif(btrim(p_note), '')) on conflict do nothing;
  if not found then perform nbq_err('state_changed'); end if;
end $$;
insert into schema_migrations(version) values ('20270137_noshow_note') on conflict do nothing;
