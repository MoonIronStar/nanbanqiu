
-- ============ 随缘匹配过滤 ①（迁移 20270211_avail_filter，内容与迁移文件一致） ============
-- 随缘匹配过滤 ①（Issue #1676，方案 docs/design/方案_随缘匹配_匹配机制_v1.md §2 P3 P4、§3 S2、§6）：只换函数、不改表、不改数据，可重复执行。
--   两个判断函数，所有出口（引荐 / 首页浅绿 / 引荐卡片 / 点想打建局 / 通知复查 / 现成的局提醒）只认它们：
--     nbq_avail_barred(a, b)  两人之间永远不配的情况（双向）：不再碰面、少遇到、任一方举报过另一方、任一方反馈过另一方爽约。
--     nbq_avail_held(u)       本人不进匹配池：账号审核中 / 受限 / 暂停 / 封禁 / 注销。
--   排除原因不回给任何接口。撤销：重跑 20270202 的 nbq_avail_ok、20270210 的 nbq_avail_hit；drop function nbq_avail_barred(uuid, uuid), nbq_avail_held(uuid), nbq_avail_hit_ok(uuid, uuid)（发送程序一起回退）;

create or replace function nbq_avail_barred(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select is_blocked(a, b)
     or exists (select 1 from player_prefs p where p.pref = 'less' and ((p.user_id = a and p.target_id = b) or (p.user_id = b and p.target_id = a)))
     -- 举报（驳回也算）：直接举报对方、举报对方的私信 / 群聊消息或场边帖子、回复
     or exists (select 1 from reports r join (values (a, b), (b, a)) d(f, t) on r.reporter_id = d.f
                 where (r.target_type = 'user' and r.target_id = d.t::text)
                    or (r.target_type = 'message' and exists (select 1 from messages m where m.sender_id = d.t and m.id::text = r.target_id))
                    or (r.target_type = 'sb_post' and exists (select 1 from sb_posts s where s.user_id = d.t and s.id::text = r.target_id))
                    or (r.target_type = 'sb_reply' and exists (select 1 from sb_replies s where s.user_id = d.t and s.id::text = r.target_id))
                    -- 球局群聊里点举报记的是这场局：局里的发起人和参加过的人都算（拿不准就不配）
                    or (r.target_type = 'game' and (exists (select 1 from games g where g.id::text = r.target_id and g.host_id = d.t)
                         or exists (select 1 from game_participants p where p.game_id::text = r.target_id and p.user_id = d.t and p.status in ('approved', 'left')))))
     -- 爽约反馈（没到「确认」也算）；申诉成立的那一次除外
     or exists (select 1 from noshow_reports n join (values (a, b), (b, a)) d(f, t) on n.reporter_id = d.f and n.target_id = d.t
                 where not exists (select 1 from noshow_appeals x where x.game_id = n.game_id and x.user_id = n.target_id and x.status = 'upheld'))
     or exists (select 1 from game_participants p join games g on g.id = p.game_id join (values (a, b), (b, a)) d(f, t) on g.host_id = d.f and p.user_id = d.t
                 where p.attendance = 'no_show'
                   and not exists (select 1 from noshow_appeals x where x.game_id = p.game_id and x.user_id = p.user_id and x.status = 'upheld'))
$$;

create or replace function nbq_avail_held(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from users x where x.id = u
                  and (x.status in ('review', 'limited', 'banned', 'deleted') or (x.status = 'suspended' and x.status_until > now())))
$$;

-- 「现成的局」给不给这个人看：发起人在匹配池里，且与发起人、已加入 / 待确认的人逐个过「两人之间」。入队时和发送前各查一次
create or replace function nbq_avail_hit_ok(p_user uuid, p_game uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from games g where g.id = p_game and not nbq_avail_held(g.host_id)
    and not exists (select 1 from (select g.host_id as m union select p.user_id from game_participants p where p.game_id = g.id and p.status in ('approved', 'pending')) x
                     where x.m <> p_user and nbq_avail_barred(p_user, x.m)))
$$;

create or replace function nbq_avail_ok(a uuid, b uuid, p_pact boolean default true) returns boolean language sql stable security definer set search_path = public as $$
  select a <> b
     and exists (select 1 from users x join users y on y.id = b
                  where x.id = a and abs(x.utr - y.utr) <= 1.5
                    and (not p_pact or (x.pact_accepted_at is not null and y.pact_accepted_at is not null))
                    and (y.pact_accepted_at is not null)
                    and x.invite_from <> 'none' and y.invite_from <> 'none'
                    and ((x.invite_from = 'all' and y.invite_from = 'all') or nbq_played_together(a, b)))
     and can_act(a, 'apply') is null and can_act(b, 'apply') is null
     and not nbq_avail_held(a) and not nbq_avail_held(b)
     and not nbq_avail_barred(a, b)
$$;

create or replace function nbq_avail_hit() returns trigger language plpgsql security definer set search_path = public as $$
declare tz text; d date; h time; pt int; r record;
begin
  begin
    if new.visibility <> 'public' or new.status <> 'open' or nbq_avail_off() or new.starts_at <= now() + interval '2 hours' then return null; end if;
    tz := city_tz(new.city); d := (new.starts_at at time zone tz)::date; h := (new.starts_at at time zone tz)::time;
    pt := case when h < time '06:00' or h >= time '22:00' then null when h < time '09:00' then 0 when h < time '12:00' then 1 when h < time '17:00' then 2 when h < time '19:00' then 3 else 4 end;
    if pt is null then return null; end if;
    for r in select s.user_id from avail_slots s join users x on x.id = s.user_id
              where s.city = new.city and s.day = d and s.part = pt and s.user_id <> new.host_id
                and x.utr between new.utr_min and new.utr_max
                and (not coalesce('women' = any(new.tags), false) or (x.gender = 'f' and not x.gender_review))
                and coalesce((select st_distance(v.location, st_makepoint(s.lng::float8, s.lat::float8)::geography) from venues v where v.id = new.venue_id), 0) <= 15000
                and can_act(x.id, 'apply') is null and not nbq_nomeet_conflict(new.id, x.id)
                and nbq_avail_hit_ok(x.id, new.id)
                and not exists (select 1 from game_participants p where p.game_id = new.id and p.user_id = x.id)
                and not nbq_avail_busy(x.id, new.city, d, pt)
              order by s.created_at limit 20 loop
      perform nbq_avail_push(r.user_id, 'avail_hit', new.id, new.host_id, new.city);
    end loop;
  exception when others then
    raise warning 'avail_hit skipped: %', sqlstate;
  end;
  return null;
end $$;

revoke all on function nbq_avail_barred(uuid, uuid), nbq_avail_held(uuid), nbq_avail_hit_ok(uuid, uuid), nbq_avail_hit() from public;
grant execute on function nbq_avail_hit_ok(uuid, uuid) to nbq_service;

insert into schema_migrations(version) values ('20270211_avail_filter') on conflict do nothing;
