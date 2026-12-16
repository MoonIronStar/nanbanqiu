-- 一月看球 M3（#1006，ADR 0028，第三批 #23）：约看成员表、聊天线程加 watch 类型、通知加「有人加入」。可重复运行，纯新增（不改旧行为）。
--   · watch_member：约看帖的成员（含发起人）。退出 / 被移出都留行（left_at、removed），名额只数「left_at 为空」的人；写走接口函数（#24），前台只读自己的行
--   · threads.kind 加 'watch'：组聊天线程。watch 线程不挂球局也不挂私信双方，由 watch_post.thread_id 指向它（一帖一线程）；thread_member / api_message_send / nbq_chat_notify 对 watch 的处理在 #25，
--     在那之前 thread_member 对 watch 一律为假（前台读不到、发不了），所以本迁移不会让任何人多看到东西
--   · notif_kind 加 'watch_join'：只加枚举值，不在本迁移里用它（同一事务里新枚举值不能用，55P04）；产生函数与推送规则在 #25
-- 回退：整个约看由开关 off_ao_meet 熄灭；watch 线程和 watch_member 此时无数据，可 drop 表、还原两条 threads 约束。
alter table threads drop constraint if exists threads_kind_check;
alter table threads add constraint threads_kind_check check (kind in ('game','dm','watch'));
alter table threads drop constraint if exists threads_check;
alter table threads add constraint threads_check check (
  (kind = 'game' and game_id is not null)
  or (kind = 'dm' and user_a is not null and user_b is not null and user_a < user_b)
  or (kind = 'watch' and game_id is null and user_a is null and user_b is null));
create unique index if not exists watch_post_thread_uq on watch_post (thread_id) where thread_id is not null;

alter type notif_kind add value if not exists 'watch_join';   -- 有人加入了你的约看（附 sb_post_id；新前台点开去搭子组，旧前台打开帖子）

create table if not exists watch_member (
  post_id   uuid not null references watch_post(post_id) on delete cascade,
  user_id   uuid not null references users(id) on delete cascade,
  is_host   boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at   timestamptz,
  removed   boolean not null default false,
  primary key (post_id, user_id),
  check (not removed or left_at is not null)
);
create index if not exists watch_member_user on watch_member (user_id, joined_at desc) where left_at is null;
create unique index if not exists watch_member_host_uq on watch_member (post_id) where is_host;

alter table watch_member enable row level security;
drop policy if exists svc_all on watch_member; create policy svc_all on watch_member to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_member; create policy adm_read on watch_member for select to nbq_admin using (true);
revoke all on watch_member from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant all on watch_member to nbq_service; grant select on watch_member to nbq_admin;
-- 前台：只读自己的行（组里别人是谁、有几人，走 #24 的接口函数并过滤屏蔽）
grant select on watch_member to nbq_user;
drop policy if exists own_read on watch_member; create policy own_read on watch_member for select to nbq_user using (user_id = nbq_uid());
insert into schema_migrations(version) values ('20261216_watch_member') on conflict do nothing;
