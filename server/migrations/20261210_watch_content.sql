-- 一月看球 M1（#1006，ADR 0028，2026-12-10）：看球配置（赛程、球员、大卡是一份 JSON）。可重复运行，纯新增。
--   · 照场边配置：一份共用草稿 → 发布成版本（前台只读最新版）→ 退回 = 把旧版再发一次；没发布过时版本号是 0
--   · 内容校验在服务端 server/watch/content.mjs；发布时把校验过的那份一起传进来，和草稿对不上（期间被改过）就拒绝
insert into admin_perms(action, label, roles, need_reason) values
 ('watch.publish', '看球：改赛程、球员、大卡，发布 / 退回版本', '{owner,operator}', false)
on conflict (action) do update set label = excluded.label, roles = excluded.roles, need_reason = excluded.need_reason;

create table if not exists watch_content (
  event_id     text not null check (event_id ~ '^[a-z][a-z0-9_-]{0,31}$'),
  version      int not null check (version > 0),
  doc          jsonb not null,
  note         text not null,
  from_version int,
  published_by uuid references admin_users(id),
  published_at timestamptz not null default now(),
  primary key (event_id, version)
);
create table if not exists watch_content_draft (
  event_id     text primary key check (event_id ~ '^[a-z][a-z0-9_-]{0,31}$'),
  doc          jsonb not null,
  base_version int not null,
  updated_by   uuid references admin_users(id),
  updated_at   timestamptz not null default now()
);
alter table watch_content enable row level security; alter table watch_content_draft enable row level security;
drop policy if exists svc_all on watch_content; create policy svc_all on watch_content to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_content; create policy adm_read on watch_content for select to nbq_admin, nbq_viewer using (true);
drop policy if exists svc_all on watch_content_draft; create policy svc_all on watch_content_draft to nbq_service using (true) with check (true);
drop policy if exists adm_read on watch_content_draft; create policy adm_read on watch_content_draft for select to nbq_admin using (true);
revoke all on watch_content, watch_content_draft from public, anon, authenticated, nbq_user, nbq_viewer, nbq_admin;
grant all on watch_content, watch_content_draft to nbq_service;
grant select on watch_content to nbq_admin, nbq_viewer;
grant select on watch_content_draft to nbq_admin;

create or replace function watch_content_version(p_event text) returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(version), 0) from watch_content where event_id = p_event $$;

-- 前台读最新版（没登录也能读）：版本没变只回 {version, same}；没发布过回 null
create or replace function watch_content_public(p_event text, p_have int default null) returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_have = c.version then jsonb_build_object('version', c.version, 'same', true)
              else jsonb_build_object('version', c.version, 'published_at', c.published_at, 'doc', c.doc) end
    from watch_content c where c.event_id = p_event order by c.version desc limit 1 $$;

-- 后台改之前：查权限、留痕、同一赛事排队；p_base = 改的时候看到的版本号
create or replace function watch_content_gate(p_what text, p_event text, p_base int, p_detail jsonb default '{}') returns uuid language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  a := nbq_admin_act('watch.publish', p_what, null, p_detail || jsonb_build_object('event', p_event));
  if (select cities from admin_users where id = a) is not null then perform nbq_err('admin_forbidden', 'city'); end if;
  perform pg_advisory_xact_lock(hashtext('nbq:watch_content:' || p_event));
  if p_base is distinct from watch_content_version(p_event) then perform nbq_err('admin_config_stale', watch_content_version(p_event)::text); end if;
  return a;
end $$;

-- 后台读：草稿（没有草稿 = 最新版）
create or replace function admin_watch_content_draft(p_event text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v watch_content; d watch_content_draft;
begin
  if nbq_admin_id() is null or not exists (select 1 from admin_users where id = nbq_admin_id() and not disabled) then perform nbq_err('admin_session_expired'); end if;
  select * into v from watch_content where event_id = p_event order by version desc limit 1;
  select * into d from watch_content_draft where event_id = p_event;
  return jsonb_build_object('version', coalesce(v.version, 0), 'published_at', v.published_at, 'doc', coalesce(d.doc, v.doc),
    'has_draft', d.event_id is not null, 'updated_at', d.updated_at, 'updated_by', (select name from admin_users where id = d.updated_by));
end $$;

-- 存整份草稿；和线上一样就删掉草稿
create or replace function admin_watch_content_save(p_event text, p_doc jsonb, p_base int) returns jsonb language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  a := watch_content_gate('draft', p_event, p_base);
  if jsonb_typeof(p_doc) is distinct from 'object' or p_doc #>> '{event,id}' is distinct from p_event then perform nbq_err('invalid', 'doc'); end if;
  if octet_length(p_doc::text) > 262144 then perform nbq_err('invalid', 'size'); end if;
  if exists (select 1 from watch_content where event_id = p_event and version = p_base and doc = p_doc) then
    delete from watch_content_draft where event_id = p_event;
  else
    insert into watch_content_draft(event_id, doc, base_version, updated_by) values (p_event, p_doc, p_base, a)
    on conflict (event_id) do update set doc = excluded.doc, base_version = excluded.base_version, updated_by = excluded.updated_by, updated_at = now();
  end if;
  return admin_watch_content_draft(p_event);
end $$;

-- 发布草稿：p_doc = 服务端刚校验过的那份；说明 1–60 字；返回新版本号
create or replace function admin_watch_content_publish(p_event text, p_doc jsonb, p_note text, p_base int) returns int language plpgsql security definer set search_path = public as $$
declare a uuid; d watch_content_draft;
begin
  a := watch_content_gate('publish', p_event, p_base, jsonb_build_object('note', btrim(coalesce(p_note, ''))));
  if char_length(btrim(coalesce(p_note, ''))) not between 1 and 60 then perform nbq_err('invalid', 'note'); end if;
  select * into d from watch_content_draft where event_id = p_event;
  if not found then perform nbq_err('invalid', 'unchanged'); end if;
  if d.doc is distinct from p_doc then perform nbq_err('admin_config_stale', p_base::text); end if;
  insert into watch_content(event_id, version, doc, note, published_by) values (p_event, p_base + 1, d.doc, btrim(p_note), a);
  delete from watch_content_draft where event_id = p_event;
  return p_base + 1;
end $$;

-- 退回到某个旧版本（新版本号，记 from_version）；没发布的草稿一起清掉
create or replace function admin_watch_content_rollback(p_event text, p_version int, p_base int, p_note text default null) returns int language plpgsql security definer set search_path = public as $$
declare a uuid; o watch_content;
begin
  a := watch_content_gate('rollback', p_event, p_base, jsonb_build_object('to', p_version));
  select * into o from watch_content where event_id = p_event and version = p_version;
  if not found then perform nbq_err('not_found', 'version'); end if;
  if p_version = p_base then perform nbq_err('invalid', 'unchanged'); end if;
  if char_length(btrim(coalesce(p_note, ''))) > 60 then perform nbq_err('invalid', 'note'); end if;
  insert into watch_content(event_id, version, doc, note, from_version, published_by)
  values (p_event, p_base + 1, o.doc, coalesce(nullif(btrim(p_note), ''), '退回到 v' || p_version), p_version, a);
  delete from watch_content_draft where event_id = p_event;
  return p_base + 1;
end $$;

create or replace function admin_watch_content_versions(p_event text, p_limit int default 20) returns table(version int, note text, published_by text, published_at timestamptz, from_version int)
language plpgsql stable security definer set search_path = public as $$
begin
  if nbq_admin_id() is null or not exists (select 1 from admin_users where id = nbq_admin_id() and not disabled) then perform nbq_err('admin_session_expired'); end if;
  return query
  select v.version, v.note, (select name from admin_users u where u.id = v.published_by), v.published_at, v.from_version
    from watch_content v where v.event_id = p_event order by v.version desc limit least(greatest(coalesce(p_limit, 20), 1), 200);
end $$;

revoke execute on function watch_content_version(text), watch_content_public(text, int), watch_content_gate(text, text, int, jsonb), admin_watch_content_draft(text),
  admin_watch_content_save(text, jsonb, int), admin_watch_content_publish(text, jsonb, text, int), admin_watch_content_rollback(text, int, int, text), admin_watch_content_versions(text, int) from public;
grant execute on function watch_content_public(text, int) to nbq_user, nbq_service, nbq_admin, nbq_viewer;
grant execute on function admin_watch_content_draft(text), admin_watch_content_versions(text, int) to nbq_admin, nbq_viewer;
grant execute on function admin_watch_content_save(text, jsonb, int), admin_watch_content_publish(text, jsonb, text, int), admin_watch_content_rollback(text, int, int, text) to nbq_admin;

insert into schema_migrations(version) values ('20261210_watch_content') on conflict do nothing;
