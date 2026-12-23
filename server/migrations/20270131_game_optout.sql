-- 「这场没打成 / 我没去」（打完球之后盘查 P0-4、P1-4，已定事项 1、2）：只加列、换视图和函数，可重复执行。
--   optout：rain = 我这场没打成（只撤我自己的场次）；me = 我没去（按临时退出记，不算爽约）；off = 发起人说全场没打成。
alter table game_participants add column if not exists optout text check (optout in ('rain','me','off'));
alter table game_participants add column if not exists optout_at timestamptz;
alter table games add column if not exists called_off_at timestamptz;

create or replace view v_confirmed_noshow as
with r as (
  select p.game_id, p.user_id from game_participants p where p.attendance = 'no_show'
  union
  select n.game_id, n.target_id
  from noshow_reports n join games g on g.id=n.game_id
  group by n.game_id, n.target_id, g.host_id, g.capacity
  having bool_or(n.reporter_id = g.host_id) or count(*) >= 2 or g.capacity = 2
)
select r.game_id, r.user_id, g.starts_at
from r join games g on g.id=r.game_id
where not exists (select 1 from game_participants o where o.game_id=r.game_id and o.user_id=r.user_id and o.optout in ('me','off'))
  and not exists (select 1 from noshow_appeals a where a.game_id=r.game_id and a.user_id=r.user_id and a.status in ('pending','upheld'));

create or replace view v_counted_games as
select p.user_id, p.game_id, p.role, g.starts_at, g.venue_id, g.host_id
from game_participants p join games g on g.id=p.game_id
where p.status = 'approved' and g.status <> 'cancelled' and p.optout is null
  and g.starts_at + make_interval(mins => g.duration_min) <= now()
  and (g.filled > 0 or exists (select 1 from game_participants o where o.game_id=p.game_id and o.user_id<>p.user_id and o.status='approved'))
  and not ((p.attendance is not distinct from 'no_show'
            or exists (select 1 from noshow_reports n where n.game_id = p.game_id and n.target_id = p.user_id and (n.reporter_id = g.host_id or g.capacity = 2))
            or (select count(*) from noshow_reports n where n.game_id = p.game_id and n.target_id = p.user_id) >= 2)
           and not exists (select 1 from noshow_appeals a where a.game_id = p.game_id and a.user_id = p.user_id and a.status in ('pending','upheld')));

create or replace function api_noshow_report(p_game uuid, p_target uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); e timestamptz := nbq_played_in(p_game, u); confirmed boolean;
begin
  if p_target = u or not exists (select 1 from game_participants where game_id = p_game and user_id = p_target and status = 'approved') then perform nbq_err('not_in_game'); end if;
  if e < now() - interval '48 hours' then perform nbq_err('noshow_window_closed'); end if;
  if exists (select 1 from game_participants where game_id = p_game and user_id = p_target and optout in ('me','off')) then perform nbq_err('state_changed'); end if;
  insert into noshow_reports(game_id, target_id, reporter_id) values (p_game, p_target, u) on conflict do nothing;
  confirmed := exists (select 1 from v_confirmed_noshow where game_id = p_game and user_id = p_target);
  if confirmed and not exists (select 1 from notifications where user_id = p_target and kind = 'noshow' and game_id = p_game) then
    perform nbq_notify(p_target, 'noshow', p_game, null);
  end if;
  return confirmed;
end $$;

-- 开打后到结束后 48 小时内
create or replace function api_game_optout(p_game uuid, p_kind text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); g games; me_row game_participants; r record;
begin
  if p_kind is null or p_kind not in ('rain','me','off') then perform nbq_err('invalid', 'kind'); end if;
  select * into g from games where id = p_game for update;
  select * into me_row from game_participants where game_id = p_game and user_id = u and status = 'approved';
  if g.id is null or me_row.user_id is null or g.status = 'cancelled' then perform nbq_err('not_in_game'); end if;
  if now() < g.starts_at or now() > g.starts_at + make_interval(mins => g.duration_min) + interval '48 hours' then perform nbq_err('state_changed'); end if;
  if g.called_off_at is not null then perform nbq_err('state_changed'); end if;
  if p_kind = 'off' then
    -- 有人已经反馈发起人没来时，发起人不能靠「全场没打成」把反馈抹掉
    if g.host_id <> u or exists (select 1 from noshow_reports where game_id = p_game and target_id = u) then perform nbq_err('state_changed'); end if;
    update games set called_off_at = now() where id = p_game;
    update game_participants set optout = 'off', optout_at = now() where game_id = p_game and status = 'approved';
    for r in select user_id from game_participants where game_id = p_game and status = 'approved' and user_id <> u loop
      if not exists (select 1 from notifications where user_id = r.user_id and kind = 'game_cancelled' and game_id = p_game) then
        perform nbq_notify(r.user_id, 'game_cancelled', p_game, u);
      end if;
    end loop;
  else
    update game_participants set optout = p_kind, optout_at = now() where game_id = p_game and user_id = u;
  end if;
end $$;

create or replace function api_game_optout_undo(p_game uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me(); g games; mine text;
begin
  select * into g from games where id = p_game for update;
  select optout into mine from game_participants where game_id = p_game and user_id = u and status = 'approved';
  if mine is null then perform nbq_err('state_changed'); end if;
  if now() > g.starts_at + make_interval(mins => g.duration_min) + interval '48 hours' then perform nbq_err('state_changed'); end if;
  if mine = 'off' then
    if g.host_id <> u then perform nbq_err('state_changed'); end if;
    update games set called_off_at = null where id = p_game;
    update game_participants set optout = null, optout_at = null where game_id = p_game and optout = 'off';
  else
    update game_participants set optout = null, optout_at = null where game_id = p_game and user_id = u;
  end if;
end $$;

revoke execute on function api_game_optout(uuid, text), api_game_optout_undo(uuid) from public, anon, authenticated, nbq_viewer;
grant execute on function api_game_optout(uuid, text), api_game_optout_undo(uuid) to nbq_user, nbq_service;

insert into schema_migrations(version) values ('20270131_game_optout') on conflict do nothing;
