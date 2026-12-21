-- 球局群聊：新成员只看到自己最近一次通过之后的消息 + 成员变化系统行（迁移 20270101_game_chat_visibility；技能 nanbanqiu-game-chat-visibility §三、§四）。可重复运行。
--   · messages 加 kind（user / join / leave）和 subject_id（谁加入 / 退出）；系统行 sender_id 为空，前台自己拼「你加入了球局」
--   · thread_visible_from(thread, uid)：球局聊天里非发起人的可见起点 = 自己最近一次通过的时间；发起人和私信不限（返回 null）
--   · msg_read 加起点；msg_new 只许发 kind='user'；成员变化由 game_participants 触发器写系统行（聊天室已存在时才写，不推送）
--   · 不做已读 / 送达 / 输入中；系统行不进导出（导出本来就内联 users，sender_id 为空的行自然不在）
-- 回退：drop trigger trg_gp_chat_line；msg_read / msg_new 改回旧条件；系统行 delete from messages where kind <> 'user'。

alter table messages alter column sender_id drop not null;
alter table messages add column if not exists kind text not null default 'user';
alter table messages add column if not exists subject_id uuid references users(id) on delete cascade;
alter table messages drop constraint if exists messages_kind_chk;
alter table messages add constraint messages_kind_chk check (kind in ('user','join','leave') and ((kind = 'user' and sender_id is not null) or (kind <> 'user' and sender_id is null and subject_id is not null)));

create or replace function thread_visible_from(p_thread uuid, p_uid uuid) returns timestamptz language sql stable security definer set search_path = public as $$
  select case when t.kind = 'game' and not game_host(t.game_id, p_uid) then
    (select coalesce(gp.approved_at, gp.decided_at, gp.created_at) from game_participants gp where gp.game_id = t.game_id and gp.user_id = p_uid and gp.status = 'approved') end
    from threads t where t.id = p_thread
$$;
revoke execute on function thread_visible_from(uuid, uuid) from public;
grant execute on function thread_visible_from(uuid, uuid) to nbq_user, nbq_service, nbq_admin;

drop policy if exists msg_read on messages;
create policy msg_read on messages for select to nbq_user using (thread_member(thread_id, nbq_uid()) and (not hidden or sender_id = nbq_uid())
  and created_at >= coalesce(thread_visible_from(thread_id, nbq_uid()), '-infinity'::timestamptz));
drop policy if exists msg_new on messages;
create policy msg_new on messages for insert to nbq_user with check (sender_id = nbq_uid() and kind = 'user' and subject_id is null and not hidden and thread_member(thread_id, nbq_uid())
  and can_act(nbq_uid(), 'chat', (select case when t.user_a = nbq_uid() then t.user_b else t.user_a end from threads t where t.id = thread_id and t.kind = 'dm')) is null);

create or replace function gp_chat_line() returns trigger language plpgsql security definer set search_path = public as $$
declare th uuid; k text; nm text;
begin
  if new.role <> 'player' then return null; end if;
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then k := 'join';
  elsif tg_op = 'UPDATE' and old.status = 'approved' and new.status = 'left' then k := 'leave';
  else return null; end if;
  select id into th from threads where kind = 'game' and game_id = new.game_id;
  if th is null then return null; end if;
  select nickname into nm from users where id = new.user_id;
  insert into messages(thread_id, kind, subject_id, body) values (th, k, new.user_id, coalesce(nm, '球友') || case k when 'join' then ' 加入了球局' else ' 退出了球局' end);
  return null;
end $$;
drop trigger if exists trg_gp_chat_line on game_participants;
create trigger trg_gp_chat_line after insert or update of status on game_participants for each row execute function gp_chat_line();

insert into schema_migrations(version) values ('20270101_game_chat_visibility') on conflict do nothing;
