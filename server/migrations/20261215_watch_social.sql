-- 一月看球 M2（#1006，ADR 0028，2026-12-15）：关注、我要去、投票、看球帖扩展表。可重复运行，纯新增（不改旧行为）。
--   · sb_posts 加 scene：null = 场边（所有旧行），'ao27' = 看球。本迁移不写入任何看球帖；场边读取加 scene is null 过滤在第二批 #13 随发帖接口一起上
--   · watch_post：看球帖 1:1 扩展行；约看相关列（meet_*、capacity、thread_id、cancelled_at）第三批才用，先建好避免再迁移
--   · watch_follow / watch_attend / watch_vote：只能读自己的行，写走接口函数（#12）；别人只能看聚合数字
-- 回退：整个页面由开关 off_ao 熄灭；新表无人依赖，可 drop。
alter table sb_posts add column if not exists scene text check (scene is null or scene ~ '^[a-z][a-z0-9_-]{0,31}$');
grant select (scene) on sb_posts to nbq_user;
create index if not exists sb_posts_scene on sb_posts (scene, publish_at desc, id desc) where scene is not null and status = 'visible' and deleted_at is null;

create table if not exists watch_post (
  post_id      uuid primary key references sb_posts(id) on delete cascade,
  event_id     text not null check (event_id ~ '^[a-z][a-z0-9_-]{0,31}$'),
  player_key   text check (player_key is null or player_key ~ '^[a-z0-9_-]{1,40}$'),
  session_key  text check (session_key is null or session_key ~ '^\d{4}-\d{2}-\d{2}:[dn]$'),
  meet_at      time,
  meet_place   text check (meet_place is null or char_length(meet_place) between 1 and 60),
  capacity     smallint check (capacity is null or capacity in (2,4,6)),
  thread_id    uuid references threads(id) on delete set null,
  cancelled_at timestamptz,
  created_at   timestamptz not null default now(),
  check ((meet_at is null) = (meet_place is null)),
  check (meet_at is null or session_key is not null),
  check (capacity is null or meet_at is not null)
);
create index if not exists watch_post_session on watch_post (event_id, session_key, created_at desc);
create index if not exists watch_post_player on watch_post (event_id, player_key, created_at desc);

create table if not exists watch_follow (
  user_id    uuid not null references users(id) on delete cascade,
  event_id   text not null check (event_id ~ '^[a-z][a-z0-9_-]{0,31}$'),
  player_key text not null check (player_key ~ '^[a-z0-9_-]{1,40}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, event_id, player_key)
);
create index if not exists watch_follow_player on watch_follow (event_id, player_key);

create table if not exists watch_attend (
  user_id     uuid not null references users(id) on delete cascade,
  event_id    text not null check (event_id ~ '^[a-z][a-z0-9_-]{0,31}$'),
  session_key text not null check (session_key ~ '^\d{4}-\d{2}-\d{2}:[dn]$'),
  created_at  timestamptz not null default now(),
  primary key (user_id, event_id, session_key)
);
create index if not exists watch_attend_session on watch_attend (event_id, session_key);

create table if not exists watch_vote (
  user_id    uuid not null references users(id) on delete cascade,
  event_id   text not null check (event_id ~ '^[a-z][a-z0-9_-]{0,31}$'),
  poll_id    text not null check (poll_id ~ '^[a-z0-9_-]{1,40}$'),
  choice     smallint not null check (choice between 0 and 31),
  updated_at timestamptz not null default now(),
  primary key (user_id, event_id, poll_id)
);
create index if not exists watch_vote_poll on watch_vote (event_id, poll_id, choice);

alter table watch_post enable row level security;
drop policy if exists svc_all on watch_post; create policy svc_all on watch_post to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_post; create policy adm_read on watch_post for select to nbq_admin using (true);
revoke all on watch_post from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant all on watch_post to nbq_service; grant select on watch_post to nbq_admin;
alter table watch_follow enable row level security;
drop policy if exists svc_all on watch_follow; create policy svc_all on watch_follow to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_follow; create policy adm_read on watch_follow for select to nbq_admin using (true);
revoke all on watch_follow from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant all on watch_follow to nbq_service; grant select on watch_follow to nbq_admin;
alter table watch_attend enable row level security;
drop policy if exists svc_all on watch_attend; create policy svc_all on watch_attend to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_attend; create policy adm_read on watch_attend for select to nbq_admin using (true);
revoke all on watch_attend from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant all on watch_attend to nbq_service; grant select on watch_attend to nbq_admin;
alter table watch_vote enable row level security;
drop policy if exists svc_all on watch_vote; create policy svc_all on watch_vote to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_vote; create policy adm_read on watch_vote for select to nbq_admin using (true);
revoke all on watch_vote from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant all on watch_vote to nbq_service; grant select on watch_vote to nbq_admin;
-- 前台：帖子扩展行跟着帖子的可见性；关注 / 场次 / 投票只读自己的
grant select on watch_post, watch_follow, watch_attend, watch_vote to nbq_user;
drop policy if exists watch_post_read on watch_post;
create policy watch_post_read on watch_post for select to nbq_user using (sb_post_readable(post_id, nbq_uid()));
drop policy if exists own_read on watch_follow;  create policy own_read on watch_follow for select to nbq_user using (user_id = nbq_uid());
drop policy if exists own_read on watch_attend;  create policy own_read on watch_attend for select to nbq_user using (user_id = nbq_uid());
drop policy if exists own_read on watch_vote;    create policy own_read on watch_vote   for select to nbq_user using (user_id = nbq_uid());
insert into schema_migrations(version) values ('20261215_watch_social') on conflict do nothing;
