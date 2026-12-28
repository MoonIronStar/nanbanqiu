-- 20270216 俱乐部活动：球友提的更正被采纳后，给提交人一条站内消息「你提的更新已经改好了」（ClubSocial_体验与数据质量优化方案 §5.7 第二期，所有者 12-26 定稿：放第二期）
--   · notif_kind 加 social_fixed；notifications 加 social_no（点开去哪一场）。只加枚举值和一列可空列，旧前台不认这个种类就不显示
--   · 触发器：venue_suggestions 变成 applied（先驳回后又通过也算）、来源是球友、改的是某一场活动 → 插一条通知。机器 / 导入 / 后台自己的不发
--   · 跟着 Club Social 一起：off_social 熄灭时不发；单独停用拨 off_social_thanks。前台另看 NBQ_SOCIAL_ON（正式站关着）
--   · 新枚举值同一事务里不能用（55P04）：触发器函数体到运行时才用到
-- 可重复运行；不改已有数据。回退：drop trigger venue_suggestions_thanks on venue_suggestions;（列和枚举值留着无害）

alter type notif_kind add value if not exists 'social_fixed';   -- 你提的俱乐部活动更新改好了（附 social_no；点开去那一场）
alter table notifications add column if not exists social_no bigint;

create or replace function social_fix_thanks() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'applied' and old.status is distinct from 'applied' and new.origin = 'user' and new.user_id is not null and new.target = 'session'
     and not exists (select 1 from app_switches where key in ('off_social', 'off_social_thanks') and is_on) then
    insert into notifications(user_id, kind, social_no)
    select new.user_id, 'social_fixed', s.no from venue_sessions s where s.id = new.target_id
       and not exists (select 1 from notifications n where n.user_id = new.user_id and n.kind = 'social_fixed' and n.social_no = s.no and n.created_at > now() - interval '1 day');
  end if;
  return null;
end $$;
revoke execute on function social_fix_thanks() from public, anon, authenticated, nbq_viewer, nbq_user, nbq_admin;
drop trigger if exists venue_suggestions_thanks on venue_suggestions;
create trigger venue_suggestions_thanks after update of status on venue_suggestions for each row execute function social_fix_thanks();

insert into schema_migrations(version) values ('20270216_social_fix_thanks') on conflict do nothing;
