-- 「留个时间」（Issue #1676）第 5 步：补齐方案里承诺、第一版没做的几项。只增不改数据，可重复执行。
--   ① 推荐类提醒可以单独关（users.avail_quiet；关了只是不提醒，首页照样看得到引荐）。
--   ② 开着的引荐，任一方那个时段有了别的局 → 结束（方案 §4），不再占着对方「同时只有一条」的名额。
--   ③ 提示条进提示看板（prompt_shown / prompt_suppressed 认 avail_nudge）。
--   ④ 后台看四个数的函数 avail_stats：只有次数和比例，没有人。
--   撤销：drop trigger trg_avail_taken on games; drop trigger trg_avail_taken_join on game_participants;
--     drop function nbq_avail_taken(), api_avail_notify(boolean), avail_stats(timestamptz, timestamptz); 其余函数重跑 20270202 / 20261225 即回原样（列留着无人读）。

alter table users add column if not exists avail_quiet boolean not null default false;

create or replace function nbq_avail_push(p_user uuid, p_kind notif_kind, p_game uuid, p_actor uuid, p_city text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if (select avail_quiet from users where id = p_user) then return false; end if;   -- 本人关了推荐提醒：页面里照样看得到
  if exists (select 1 from notifications n where n.user_id = p_user and n.kind in ('avail_hit', 'avail_intro')
              and (n.created_at at time zone city_tz(p_city))::date = city_today(p_city)) then return false; end if;
  perform nbq_notify(p_user, p_kind, p_game, p_actor);
  return true;
end $$;

create or replace function api_avail_state(p_city text default 'melb') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := nbq_me(); today date := city_today(p_city); slots jsonb; last jsonb; intro jsonb; gone jsonb;
begin
  if not exists (select 1 from cities where key = p_city) then perform nbq_err('invalid', 'city'); end if;
  if nbq_avail_off() then return jsonb_build_object('off', true, 'slots', '[]'::jsonb, 'last', '[]'::jsonb, 'intro', null, 'gone', null); end if;
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, part), '[]') into slots
    from avail_slots where user_id = u and city = p_city and nbq_avail_to(city, day, part) - interval '1 hour' > now() and day <= today + 6;
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, part), '[]') into last
    from avail_slots s where user_id = u and city = p_city and nbq_avail_to(city, day, part) - interval '1 hour' <= now() and day >= today - 7
      and not exists (select 1 from avail_intros i where u in (i.user_a, i.user_b) and i.day = s.day and i.part = s.part and i.game_id is not null)
      and not nbq_avail_busy(u, s.city, s.day, s.part);
  select jsonb_build_object(
      'id', i.id, 'day', i.day, 'part', i.part, 'starts_at', i.starts_at, 'game_id', i.game_id,
      'mine', case when i.user_a = u then i.a_answer else i.b_answer end,
      'area', v.suburb,
      'courts', case when i.game_id is null then '[]'::jsonb else
         (select coalesce(jsonb_agg(c.name order by x.n), '[]') from generate_series(1, 2) x(n)
            join venues c on c.id = nbq_avail_venue(i.city,
                 (select round(avg(lat), 2) from avail_slots s where s.user_id in (i.user_a, i.user_b) and s.day = i.day and s.part = i.part),
                 (select round(avg(lng), 2) from avail_slots s where s.user_id in (i.user_a, i.user_b) and s.day = i.day and s.part = i.part),
                 i.user_a, i.user_b, x.n)) end,
      'other', jsonb_build_object('id', o.id, 'nickname', o.nickname, 'last_initial', o.last_initial, 'utr', o.utr,
                 'avatar_kind', o.avatar_kind, 'avatar_animal', o.avatar_animal, 'avatar_color', o.avatar_color, 'seal_roll', o.seal_roll, 'member_no', o.member_no))
    into intro
    from avail_intros i
    join users o on o.id = case when i.user_a = u then i.user_b else i.user_a end
    left join venues v on v.id = i.venue_id
    left join games g on g.id = i.game_id
   where u in (i.user_a, i.user_b) and i.city = p_city
     and ((nbq_avail_open(i) and nbq_avail_ok(i.user_a, i.user_b)) or (g.id is not null and g.status <> 'cancelled' and i.starts_at > now()
          and not exists (select 1 from game_participants p where p.game_id = g.id and p.user_id = u and p.status in ('left','rejected','withdrawn'))))
   order by (i.game_id is null) desc, i.starts_at limit 1;
  select jsonb_build_object('id', i.id, 'day', i.day, 'part', i.part, 'starts_at', i.starts_at) into gone
    from avail_intros i
   where u in (i.user_a, i.user_b) and i.city = p_city and i.game_id is null
     and (case when i.user_a = u then i.a_answer else i.b_answer end) = 'yes'
     and (i.ended_at is not null or i.starts_at - interval '2 hours' <= now())
     and coalesce(i.ended_at, i.starts_at - interval '2 hours') > now() - interval '48 hours'
   order by i.created_at desc limit 1;
  return jsonb_build_object('off', false, 'slots', slots, 'last', last, 'intro', intro, 'gone', gone,
                            'notify', not coalesce((select avail_quiet from users where id = u), false));
end $$;

create or replace function api_avail_notify(p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_me();
begin
  if p_on is null then perform nbq_err('invalid', 'on'); end if;
  perform nbq_rate(u::text, 'avail');
  update users set avail_quiet = not p_on where id = u;
  return jsonb_build_object('notify', p_on);
end $$;

-- 有人进了一场局：和这个时段撞上的开着引荐结束。两人都答了「想打」的那条正在建局，不动它。出任何错都不能影响发局和加入
create or replace function nbq_avail_taken() returns trigger language plpgsql security definer set search_path = public as $$
declare w uuid;
begin
  begin
    w := case when tg_table_name = 'games' then (to_jsonb(new)->>'host_id')::uuid else (to_jsonb(new)->>'user_id')::uuid end;
    update avail_intros i set ended_at = now(), ended_why = 'conflict'
     where w in (i.user_a, i.user_b) and i.game_id is null and i.ended_at is null and i.starts_at > now()
       and not (i.a_answer is not distinct from 'yes' and i.b_answer is not distinct from 'yes')
       and nbq_avail_busy(w, i.city, i.day, i.part);
  exception when others then
    raise warning 'avail_taken skipped: %', sqlstate;
  end;
  return null;
end $$;
drop trigger if exists trg_avail_taken on games;
create trigger trg_avail_taken after insert on games for each row execute function nbq_avail_taken();
drop trigger if exists trg_avail_taken_join on game_participants;
create trigger trg_avail_taken_join after insert or update of status on game_participants for each row when (new.status = 'approved') execute function nbq_avail_taken();

create or replace function prompt_opens(p_from timestamptz, p_to timestamptz)
returns table(prompts text, n bigint) language sql stable security definer set search_path = public as $$
  with o as (select e.anon_id, e.props->>'open' as op, count(distinct e.props->>'id') filter (where e.event = 'prompt_shown') as n
               from events e
              where e.event in ('prompt_shown', 'prompt_suppressed') and e.occurred_at >= p_from and e.occurred_at < p_to and coalesce(e.props->>'open', '') <> ''
                and e.props->>'id' in ('acct_block', 'geo_auto', 'push_auto', 'a2hs_gate', 'intro_bar', 'notif_card', 'push_nudge', 'a2hs_applied', 'a2hs_wxbar', 'avail_nudge')
              group by 1, 2),
  b(k, label) as (values (0, '0 个'), (1, '1 个'), (2, '2 个'), (3, '3 个及以上'))
  select b.label, count(o.op) from b left join o on least(o.n, 3) = b.k group by b.k, b.label order by b.k $$;
create or replace function prompt_by_id(p_from timestamptz, p_to timestamptz)
returns table(prompt text, shown bigint, suppressed bigint, held bigint, busy bigint, sys_budget bigint, ctx_budget bigint, outranked bigint, other bigint)
language sql stable security definer set search_path = public as $$
  with m(id, name, k) as (values ('acct_block', '账号受限提示', 1), ('geo_auto', '定位询问', 2), ('push_auto', '推送询问', 3), ('a2hs_gate', '登录前放到桌面', 4),
         ('intro_bar', '首页引导条', 5), ('notif_card', '通知页顶部卡', 6), ('push_nudge', '申请 / 邀约后的提醒卡', 7), ('a2hs_applied', '申请后放到桌面', 8), ('a2hs_wxbar', '微信里换浏览器横条', 9), ('avail_nudge', '留个时间提示条', 10)),
  e as (select x.event, x.props->>'id' as id, x.props->>'reason' as r from events x
         where x.event in ('prompt_shown', 'prompt_suppressed') and x.occurred_at >= p_from and x.occurred_at < p_to)
  select m.name, count(*) filter (where e.event = 'prompt_shown'), count(*) filter (where e.event = 'prompt_suppressed'),
         count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'held'), count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'busy'),
         count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'sys_budget'), count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'ctx_budget'),
         count(*) filter (where e.event = 'prompt_suppressed' and e.r = 'outranked'),
         count(*) filter (where e.event = 'prompt_suppressed' and coalesce(e.r, '') not in ('held', 'busy', 'sys_budget', 'ctx_budget', 'outranked'))
    from m left join e on e.id = m.id group by m.name, m.k order by m.k $$;
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('prompt_shown','提示','已接协调器的提示弹出（提示协调器开着时；每次弹出一条）','id(acct_block/geo_auto/push_auto/a2hs_gate/intro_bar/notif_card/push_nudge/a2hs_applied/a2hs_wxbar/avail_nudge), level(0-3), open','client','active',null),
 ('prompt_suppressed','提示','已接协调器的提示被挡下（提示协调器开着时；同一次页面载入同一提示只记一次，取第一个原因）','id(同上), reason(held/busy/sys_budget/ctx_budget/outranked/bad), open','client','active',null)
on conflict (event) do update set props = excluded.props;
insert into event_definitions(event, category, description, props, source, status, replaced_by) values
 ('avail_notify','留个时间','开 / 关推荐提醒','on(0/1)','client','active',null)
on conflict (event) do update set status='active', description=excluded.description, props=excluded.props;

create or replace function avail_stats(p_from timestamptz, p_to timestamptz)
returns table(step text, n bigint, rate numeric) language sql stable security definer set search_path = public as $$
  with e as (select x.event, x.props from events x where x.event in ('avail_nudge', 'avail_open', 'avail_save') and x.occurred_at >= p_from and x.occurred_at < p_to),
  c as (select count(*) filter (where event = 'avail_nudge' and props->>'act' = 'shown') shown,
               count(*) filter (where event = 'avail_nudge' and props->>'act' = 'tap') tap,
               count(*) filter (where event = 'avail_nudge' and props->>'act' = 'dismiss') off,
               count(*) filter (where event = 'avail_open') opened,
               count(*) filter (where event = 'avail_save' and coalesce(props->>'n', '0') <> '0') saved from e),
  i as (select count(*) intros, count(*) filter (where game_id is not null) made from avail_intros where created_at >= p_from and created_at < p_to)
  select s.step, s.n, case when s.base > 0 then round(s.n::numeric / s.base, 3) end
    from c, i, lateral (values (1, '提示条出现', c.shown, null::bigint), (2, '提示条点开', c.tap, c.shown), (3, '提示条关掉', c.off, c.shown),
                              (4, '打开选时间', c.opened, null), (5, '保存了时间', c.saved, c.opened),
                              (6, '发出引荐', i.intros, null), (7, '两人都想打', i.made, i.intros),
                              (8, '现在关着推荐提醒的人', (select count(*) from users u where u.avail_quiet), null)) s(k, step, n, base)
   order by s.k $$;

revoke all on function nbq_avail_push(uuid, notif_kind, uuid, uuid, text), nbq_avail_taken() from public;
revoke all on function api_avail_state(text), api_avail_notify(boolean) from public;
grant execute on function api_avail_state(text), api_avail_notify(boolean) to nbq_user;
revoke execute on function avail_stats(timestamptz, timestamptz), prompt_opens(timestamptz, timestamptz), prompt_by_id(timestamptz, timestamptz) from public, nbq_user, nbq_service;
grant execute on function avail_stats(timestamptz, timestamptz), prompt_opens(timestamptz, timestamptz), prompt_by_id(timestamptz, timestamptz) to nbq_admin, nbq_viewer;

insert into schema_migrations(version) values ('20270205_avail_followup') on conflict do nothing;
