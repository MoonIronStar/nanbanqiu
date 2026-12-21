-- 球局群聊可见范围（#1616，技能 nanbanqiu-game-chat-visibility，所有者 12-21 拍板）。可重复运行；只加不删。
--   · 新成员只看到自己最近一次通过（approved_at）之后的消息；发起人看全部。靠行级策略 msg_read，所以消息、会话列表最后一句、未读数都跟着变
--   · 成员变化写一条系统行：messages 加 sys_kind（join / leave）和 sys_user，sender_id 放宽可空；系统行不推送、不算未读、不进会话列表的最后一句
--   · 不做已读、送达这类展示他人行为的状态
-- 前后兼容：旧前台不认空发送人 → 接口默认不下发系统行，新前台带 ?sys=1 才给；回退前端不会坏
-- 回退：策略改回 20261104 之前那句（thread_member and not hidden）；触发器 drop trigger trg_gp_chat_sys；系统行留在表里不影响旧前台（接口默认过滤）
alter table messages alter column sender_id drop not null;
alter table messages add column if not exists sys_kind text check (sys_kind in ('join', 'leave'));
alter table messages add column if not exists sys_user uuid references users(id);
alter table messages drop constraint if exists messages_sys_check;
alter table messages add constraint messages_sys_check check ((sys_kind is null and sender_id is not null) or (sys_kind is not null and sender_id is null and sys_user is not null));

-- 这条消息 p_uid 看不看得到：球局群聊里，发起人全看；成员只看自己通过之后的（通过时间取 approved_at，老数据没有就退到 decided_at / created_at）。私信等其他会话不受影响
create or replace function msg_visible(p_thread uuid, p_uid uuid, p_at timestamptz) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case when t.kind <> 'game' then true
      else game_host(t.game_id, p_uid) or exists (select 1 from game_participants gp where gp.game_id = t.game_id and gp.user_id = p_uid and gp.status = 'approved'
                                                    and p_at >= coalesce(gp.approved_at, gp.decided_at, gp.created_at)) end
    from threads t where t.id = p_thread), false)
$$;
revoke execute on function msg_visible(uuid, uuid, timestamptz) from public;
grant execute on function msg_visible(uuid, uuid, timestamptz) to nbq_user, nbq_service, nbq_admin;
drop policy if exists msg_read on messages;
create policy msg_read on messages for select to nbq_user
  using (thread_member(thread_id, nbq_uid()) and msg_visible(thread_id, nbq_uid(), created_at) and (not hidden or sender_id = nbq_uid()));

-- 成员变化：有人通过 / 加入 → join；通过的人退出（或被移出）→ leave。发起人自己的行不写。聊天室没建就顺手建（一局一个，唯一索引兜底）
create or replace function gp_chat_sys() returns trigger language plpgsql security definer set search_path = public as $$
declare k text; t uuid;
begin
  if new.role <> 'player' then return null; end if;
  k := case when new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then 'join'
            when tg_op = 'UPDATE' and old.status = 'approved' and new.status <> 'approved' then 'leave' end;
  if k is null then return null; end if;
  insert into threads(kind, game_id) values ('game', new.game_id) on conflict do nothing;
  select id into t from threads where kind = 'game' and game_id = new.game_id;
  insert into messages(thread_id, sender_id, body, sys_kind, sys_user) values (t, null, k, k, new.user_id);
  return null;
end $$;
drop trigger if exists trg_gp_chat_sys on game_participants;
create trigger trg_gp_chat_sys after insert or update of status on game_participants for each row execute function gp_chat_sys();

insert into schema_migrations(version) values ('20261222_chat_visibility') on conflict do nothing;
